import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { afterAll, describe, expect, it } from 'vitest';

import { ANTWOORD_NEE, PSQL_OMGEVING, psql, psqlBasisArgumenten, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Twee herberekeningen van dezelfde reeks tegelijk verliezen niets — QS8-981 (regel 18, de naad).
 *
 * De naad: de rollover roept `herbereken_reeks()` rechtstreeks aan, terwijl een weekpas of een goedkeuring dezelfde
 * reeks in haar eigen transactie herrekent. Op 0354 las de rollover eerst en wachtte ze daarna pas, op de rij in
 * `user_streaks`. Dan schreef ze haar oude uitkomst over de nieuwe heen. Sinds 0404 neemt de functie eerst het profiel
 * en het doel, en leest ze pas daarna.
 *
 * ⚠️ **De andere helft is dat er geen nieuwe 40P01 bij komt.** Vijf SQL-functies roepen haar aan. Ze houden profiel en
 *    doel dan al vast, dus voor hen is het geen nieuw slot. Komt er een aanroeper bij, dan wordt de lijst rood en hoort
 *    hij in `AANROEPERS`. De verwijdering en de drie stappen van de rollover nemen sinds 0404 het profiel vóór het doel.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 23-12-2026, lokale stack, telkens daarna het origineel terug):
 *
 *    1. `herbereken_reeks()` van 0354, of alleen het slot op het doel weg → rood: de weekpas (reeks 0 in plaats van 2)
 *       en de goedkeuring (2 in plaats van 3).
 *    2. Alleen het slot op het profiel weg → rood: `herbereken_reeks()` "in de cascade" en de badge, op `40P01`.
 *    3. De twee regels omgekeerd → rood: `herbereken_reeks()` "in de cascade", op `40P01`.
 *    4. `verwijder_mijn_account()` van 0403 → vier rood: de drie "na het archiveren van een sologroep" en de badge.
 *       `sluit_verstreken_weken_af()` van 0354 of `keur_vastgelopen_goedkeuringen_goed()` van 0267 → rood: telkens haar
 *       eigen twee gevallen.
 *    5. In de verwijdering ook `auth.users` vooraf op slot → rood: de badge.
 *    6. Een aanroeper die het doel pas ná de herberekening neemt → rood: `zet_weekpas_achteraf_in` ("VRIJ goals").
 *    7. De foreign key van `week_pass_events` naar het profiel weg → rood: `zet_weekpas_achteraf_in` ("VRIJ profiles").
 *    8. Een zesde functie die `herbereken_reeks()` aanroept → rood: de lijst.
 *
 *    ⚠️ **Niet bewaakt:** de zwaarte van het slot op het doel (📏 een `for update` blijft groen), en dat de verwijdering
 *    het profiel ná haar groepen neemt en niet ervoor.
 */

const METEN = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'herbereken_reeks'",
  import.meta.url,
);
const TIMEOUT = 60_000;

const personen: string[] = [];
const groepen: string[] = [];

interface Opstelling {
  readonly eigenaar: string;
  readonly buddy: string;
  readonly groep: string;
  readonly doel: string;
  /** De voltooiing van de lopende week, tien dagen geleden ingediend. */
  readonly voltooiing: string;
}

const claims = (wie: string) =>
  `select set_config('request.jwt.claims', '{"sub":"${wie}","role":"authenticated"}', false);`;

/**
 * Een doel met twee gehaalde weken, één gemiste week met een open venster en een weekpas, en een lopende week die op
 * goedkeuring wacht. De startdag is de dag van vandaag, zodat `current_date` het begin van de lopende cyclus is.
 */
function opzet({ venster = '48 hours', gekoppeld = true } = {}): Opstelling {
  const o: Opstelling = {
    eigenaar: randomUUID(),
    buddy: randomUUID(),
    groep: randomUUID(),
    doel: randomUUID(),
    voltooiing: randomUUID(),
  };
  personen.push(o.eigenaar, o.buddy);
  groepen.push(o.groep);
  const lopend = randomUUID();
  psql(`
    insert into auth.users (id, email) values
      ('${o.eigenaar}', 'reeksrace-${o.eigenaar}@proef.nl'), ('${o.buddy}', 'reeksrace-${o.buddy}@proef.nl');
    begin;
    -- Geschiedenis neerzetten, geen handelingen naspelen: alleen deze transactie slaat triggers over (QS8-481).
    set local session_replication_role = replica;
    update public.profiles set tz = 'UTC', week_start_day = extract(dow from current_date) where id = '${o.eigenaar}';
    insert into public.groups (id, name, created_by, invite_code)
      values ('${o.groep}', 'Reeksrace', '${o.buddy}', public.generate_invite_code());
    insert into public.group_members (group_id, user_id, role, status)
      values ('${o.groep}', '${o.buddy}', 'admin', 'active'), ('${o.groep}', '${o.eigenaar}', 'member', 'active');
    insert into public.goals (id, owner_id, title, target_date)
      values ('${o.doel}', '${o.eigenaar}', 'Reeksrace', current_date + 90);
    ${gekoppeld ? `${ANTWOORD_NEE} insert into public.goal_group_links (goal_id, group_id) values ('${o.doel}', '${o.groep}');` : ''}
    insert into public.weekly_goals (id, goal_id, title, cycle_start_date, status, beoordeelbaar) values
      (gen_random_uuid(), '${o.doel}', 'w1', current_date - 21, 'approved', true),
      (gen_random_uuid(), '${o.doel}', 'w2', current_date - 14, 'approved', true),
      (gen_random_uuid(), '${o.doel}', 'w3', current_date - 7,  'missed',   true),
      ('${lopend}',       '${o.doel}', 'w4', current_date,      'pending',  true);
    insert into public.completions (id, weekly_goal_id, user_id, achieved_level, cycle_start_date, submitted_at)
      values ('${o.voltooiing}', '${lopend}', '${o.eigenaar}', 'ceiling', current_date, now() - interval '10 days');
    insert into public.week_pass_events (user_id, goal_id, event, cycle_start_date)
      values ('${o.eigenaar}', '${o.doel}', 'granted', current_date - 21);
    insert into public.weekpas_vensters (goal_id, cycle_start_date, user_id, venster_tot)
      values ('${o.doel}', current_date - 7, '${o.eigenaar}', clock_timestamp() + interval '${venster}');
    commit;
  `);
  return o;
}

interface Sessie {
  readonly proces: ChildProcess;
  readonly klaar: Promise<string>;
}

/** Een eigen psql-sessie met een naam die `pg_stat_activity` toont. Blijft open tot `slot()` of `end()`. */
function sessie(naam: string, sql: string): Sessie {
  const proces = spawn('psql', psqlBasisArgumenten(true), { env: { ...PSQL_OMGEVING, PGAPPNAME: naam } });
  let uit = '';
  proces.stdout.on('data', (d: Buffer) => (uit += d.toString()));
  proces.stderr.on('data', (d: Buffer) => (uit += d.toString()));
  const klaar = new Promise<string>((los) => proces.on('close', () => los(uit)));
  proces.stdin.write(`${sql}\n`);
  return { proces, klaar };
}

function slot(s: Sessie, laatste: 'commit' | 'rollback'): Promise<string> {
  if (s.proces.stdin?.writable === true) s.proces.stdin.end(`${laatste};\n`);
  return s.klaar;
}

async function wachtTot(vraag: string, wat: string): Promise<void> {
  const tot = Date.now() + 10_000;
  while (Date.now() < tot) {
    if (psql(vraag).trim() === 't') return;
    await new Promise((los) => setTimeout(los, 50));
  }
  throw new Error(`${wat}; deze test meet dan niets`);
}

/** De sessie is klaar met haar opdrachten en houdt haar transactie open. Een afgebroken transactie telt niet. */
const houdtVast = (wie: string) =>
  `select exists (select 1 from pg_stat_activity where application_name = '${wie}' and state = 'idle in transaction')`;

const wachtOp = (wie: string, op: string) => `
  select exists (select 1 from pg_stat_activity w join pg_stat_activity b on b.pid = any (pg_blocking_pids(w.pid))
                  where w.application_name = '${wie}' and b.application_name = '${op}')`;

const herbereken = (o: Opstelling) => `select public.herbereken_reeks('${o.eigenaar}', '${o.doel}');`;

const keurGoed = (o: Opstelling) => `
  ${claims(o.buddy)}
  insert into public.completion_approvals (completion_id, group_id, approver_id, status)
    values ('${o.voltooiing}', '${o.groep}', '${o.buddy}', 'approved');`;

const zetWeekpasIn = (o: Opstelling) => `
  ${claims(o.eigenaar)}
  select 'UIT|' || public.zet_weekpas_achteraf_in('${o.doel}', current_date - 7)::text;`;

const verwijder = (o: Opstelling) =>
  `${claims(o.eigenaar)} select 'UIT|' || public.verwijder_mijn_account()::text;`;

/** Een sessie die haar opdrachten afmaakt en dan sluit. */
function losse(naam: string, sql: string): Sessie {
  const s = sessie(naam, sql);
  s.proces.stdin?.end();
  return s;
}

const reeks = (o: Opstelling) =>
  psql(`select current_streak from public.user_streaks where goal_id = '${o.doel}'`).trim();

/**
 * De eigenaar of zijn buddy doet iets en heeft nog niet gecommit; de rollover herrekent intussen dezelfde reeks.
 * `voorRollover` is een voorwaarde die eerst waar moet zijn.
 */
async function race(o: Opstelling, handeling: string, voorRollover?: string): Promise<[string, string]> {
  const merk = o.doel.slice(0, 8);
  const [mens, rollover] = [`mens-${merk}`, `rollover-${merk}`];
  const a = sessie(mens, `begin; ${handeling}`);
  try {
    await wachtTot(houdtVast(mens), 'de handeling houdt haar transactie niet open');
    if (voorRollover !== undefined) await wachtTot(voorRollover, 'de voorwaarde voor de rollover wordt niet waar');
    const b = losse(rollover, herbereken(o));
    await wachtTot(wachtOp(rollover, mens), 'de rollover wacht niet op de handeling');
    return [await slot(a, 'commit'), await b.klaar];
  } finally {
    await slot(a, 'rollback');
  }
}

/** De vijf SQL-aanroepers van `herbereken_reeks()`, elk met de stand waarin hij haar echt bereikt. */
const AANROEPERS: Readonly<Record<string, { zet: () => Opstelling; roep: (o: Opstelling) => string }>> = {
  award_points_on_approval: { zet: () => opzet(), roep: keurGoed },
  // Batch M: QS8-926 (0387) voegde deze aanroeper toe, naast QS8-981 (0404). Zelf afvinken in een groep zonder
  // goedkeuring: de week staat dan nog op todo, en de trigger op completions roept de functie aan.
  bevestig_week_zelf: {
    zet: () => {
      const o = opzet();
      psql(`update public.weekly_goals set status = 'todo'
              where id = (select weekly_goal_id from public.completions where id = '${o.voltooiing}')`);
      return o;
    },
    roep: (o) => `select public.bevestig_week_zelf('${o.voltooiing}');`,
  },
  keur_vastgelopen_goedkeuringen_goed: {
    zet: () => opzet({ gekoppeld: false }),
    roep: (o) => `select public.keur_vastgelopen_goedkeuringen_goed(7, array['${o.eigenaar}']::uuid[]);`,
  },
  plan_adempauze: {
    zet: () => opzet(),
    roep: (o) => `${claims(o.eigenaar)} select public.plan_adempauze('${o.doel}', current_date - 7, current_date - 7);`,
  },
  trek_goedkeuring_in: {
    zet: () => {
      const o = opzet();
      psql(keurGoed(o));
      return o;
    },
    roep: (o) => `${claims(o.buddy)} select public.trek_goedkeuring_in(id)
      from public.completion_approvals where completion_id = '${o.voltooiing}';`,
  },
  zet_weekpas_achteraf_in: { zet: () => opzet(), roep: zetWeekpasIn },
};

/** Wat de rollover voor één eigenaar doet en daarbij zijn doel en zijn profiel vastneemt. */
const ROLLOVER: readonly { naam: string; zet: (o: Opstelling) => void; roep: (o: Opstelling) => string }[] = [
  { naam: 'herbereken_reeks()', zet: () => undefined, roep: herbereken },
  {
    naam: 'sluit_verstreken_weken_af()',
    zet: (o) => void psql(`update public.weekly_goals set status = 'todo' where goal_id = '${o.doel}' and status = 'missed'`),
    roep: (o) => `select public.sluit_verstreken_weken_af('${o.eigenaar}', current_date);`,
  },
  {
    naam: 'keur_vastgelopen_goedkeuringen_goed()',
    zet: () => undefined,
    roep: (o) => `select public.keur_vastgelopen_goedkeuringen_goed(7, array['${o.eigenaar}']::uuid[]);`,
  },
];

/** De twee plekken waar de verwijdering stilstaat: één zonder het doel in handen, en één met. */
const REMMEN: readonly {
  naam: string;
  gekoppeld: boolean;
  zet: (o: Opstelling) => void;
  rijslot: (o: Opstelling) => string;
}[] = [
  {
    // De cascade komt langs group_members vóór goals. Een tabel die later komt (ai_jobs) meet niets: dan is het doel al
    // weg.
    naam: 'in de cascade, vóór het doel',
    gekoppeld: false,
    zet: () => undefined,
    rijslot: (o) => `select 1 from public.group_members where user_id = '${o.eigenaar}' for update;`,
  },
  {
    // Het opruimen van de eigen strafberichten zit tussen het archiveren van de sologroep en de delete.
    naam: 'na het archiveren van een sologroep',
    gekoppeld: true,
    zet: (o) =>
      void psql(`
        update public.group_members set role = 'admin' where user_id = '${o.eigenaar}';
        delete from public.group_members where user_id = '${o.buddy}';
        insert into public.chat_messages (group_id, type, system_event, subject_id, body)
          values ('${o.groep}', 'system', 'commitment_due', '${o.eigenaar}', 'rem');`),
    rijslot: (o) => `select 1 from public.chat_messages where subject_id = '${o.eigenaar}' for update;`,
  },
];

describe.skipIf(!METEN)('een herberekening van de reeks verliest geen gelijktijdige wijziging (QS8-981)', () => {
  afterAll(() => {
    const lijst = (ids: readonly string[]) => (ids.length > 0 ? ids : [randomUUID()]).map((i) => `'${i}'`).join(',');
    psql(`
      delete from public.chat_messages where group_id in (${lijst(groepen)});
      delete from public.group_members where group_id in (${lijst(groepen)});
      delete from public.groups where id in (${lijst(groepen)});
      delete from public.dagtellers where sleutel in (${lijst(personen)});
      delete from auth.users where id in (${lijst(personen)});
    `);
  }, TIMEOUT);

  it(
    'een weekpas in de laatste seconde van het venster redt de reeks, ook als de rollover tegelijk herrekent',
    async () => {
      const o = opzet({ venster: '2 seconds' });
      const [pas, rollover] = await race(
        o,
        zetWeekpasIn(o),
        `select venster_tot < clock_timestamp() from public.weekpas_vensters where goal_id = '${o.doel}'`,
      );

      expect(`${pas}\n${rollover}`).not.toMatch(/ERROR/);
      expect(pas).toMatch(/UIT\|.*"ok": true/);
      expect(reeks(o)).toBe('2');
    },
    TIMEOUT,
  );

  it(
    'een goedkeuring telt mee, ook als de rollover tegelijk herrekent',
    async () => {
      const o = opzet();
      psql(zetWeekpasIn(o));
      expect(reeks(o)).toBe('2');
      const [goedkeuring, rollover] = await race(o, keurGoed(o));

      expect(`${goedkeuring}\n${rollover}`).not.toMatch(/ERROR/);
      expect(reeks(o)).toBe('3');
    },
    TIMEOUT,
  );

  // De verwijdering staat stil op een rem en heeft dan al iets in handen wat de rollover nodig heeft.
  it.each(REMMEN.flatMap((rem) => ROLLOVER.map((stap) => [stap.naam, rem.naam, stap, rem] as const)))(
    '%s loopt niet vast op een accountverwijdering %s',
    async (_stap, _rem, stap, plek) => {
      const o = opzet({ gekoppeld: plek.gekoppeld });
      stap.zet(o);
      plek.zet(o);
      const merk = o.doel.slice(0, 8);
      const [rem, weg, rollover] = [`rem-${merk}`, `weg-${merk}`, `rollover-${merk}`];
      const c = sessie(rem, `begin; ${plek.rijslot(o)}`);
      try {
        await wachtTot(houdtVast(rem), 'de rem houdt zijn rij niet vast');
        const a = losse(weg, verwijder(o));
        await wachtTot(wachtOp(weg, rem), 'de verwijdering staat niet stil op de rem');
        const b = losse(rollover, stap.roep(o));
        await wachtTot(wachtOp(rollover, weg), 'de rollover wacht niet op de verwijdering');
        await slot(c, 'rollback');
        const [verwijdering, reken] = await Promise.all([a.klaar, b.klaar]);

        expect(`${verwijdering}\n${reken}`).not.toMatch(/40P01|deadlock/);
        expect(verwijdering).toMatch(/UIT\|.*"ok": true/);
      } finally {
        await slot(c, 'rollback');
      }
    },
    TIMEOUT,
  );

  it(
    'verdient een nieuwe badge zonder vast te lopen op een accountverwijdering',
    async () => {
      const o = opzet();
      const merk = o.doel.slice(0, 8);
      const [rem, weg, rollover] = [`rem-${merk}`, `weg-${merk}`, `rollover-${merk}`];
      // Vier gehaalde weken zonder reeks: deze herberekening geeft streak_4, en badges wijst naar auth.users.
      psql(`
        begin;
        set local session_replication_role = replica;
        insert into public.weekly_goals (goal_id, title, cycle_start_date, status) values
          ('${o.doel}', 'w-1', current_date - 35, 'approved'), ('${o.doel}', 'w0', current_date - 28, 'approved');
        commit;`);
      const c = sessie(rem, `begin; select 1 from public.goals where id = '${o.doel}' for update;`);
      try {
        await wachtTot(houdtVast(rem), 'de rem houdt het doel niet vast');
        const b = losse(rollover, `begin; ${herbereken(o)} select 'BADGE|' || count(*) from public.badges
          where user_id = '${o.eigenaar}' and badge = 'streak_4'; commit;`);
        await wachtTot(wachtOp(rollover, rem), 'de herberekening staat niet stil op het doel');
        const a = losse(weg, verwijder(o));
        await wachtTot(wachtOp(weg, rollover), 'de verwijdering wacht niet op de herberekening');
        await slot(c, 'rollback');
        const [verwijdering, reken] = await Promise.all([a.klaar, b.klaar]);

        expect(`${verwijdering}\n${reken}`).not.toMatch(/40P01|deadlock/);
        expect(reken).toMatch(/BADGE\|1/);
        expect(verwijdering).toMatch(/UIT\|.*"ok": true/);
      } finally {
        await slot(c, 'rollback');
      }
    },
    TIMEOUT,
  );

  it('kent elke SQL-aanroeper van herbereken_reeks()', () => {
    const gevonden = psql(`
      select proname from pg_proc
       where pronamespace = 'public'::regnamespace
         and proname <> 'herbereken_reeks'
         and regexp_replace(prosrc, '--[^\\n]*', '', 'g') ~ 'herbereken_reeks\\s*\\('
       order by proname`);
    expect(gevonden.trim().split('\n')).toEqual(Object.keys(AANROEPERS).sort());
  });

  it.each(Object.entries(AANROEPERS))(
    '%s houdt profiel en doel al vast vóór de herberekening',
    async (naam, { zet, roep }) => {
      const o = zet();
      const merk = o.doel.slice(0, 8);
      const [wie, poort] = [`roeper-${merk}`, `poort-${merk}`];
      const sleutel = `hashtextextended('${o.doel}/QS8-981', 0)`;
      const c = sessie(poort, `begin; select pg_advisory_xact_lock(${sleutel});`);
      try {
        await wachtTot(houdtVast(poort), 'de poort is niet dicht');
        // Een herbereken_reeks die alleen wacht, zichtbaar in deze ene transactie. We meten terwijl de aanroeper daar
        // staat: een slot dat hij pas erna neemt, telt dus niet mee.
        const a = losse(
          wie,
          `begin;
           create or replace function public.herbereken_reeks(p_user_id uuid, p_goal_id uuid) returns void
             language plpgsql security definer set search_path = public, pg_temp
             as $f$ begin perform pg_advisory_xact_lock(${sleutel}); end; $f$;
           ${roep(o)}
           rollback;`,
        );
        await wachtTot(wachtOp(wie, poort), `${naam} bereikt herbereken_reeks() niet`);
        const vast = (tabel: string, id: string, sterkte: string) =>
          `do $$ begin perform 1 from public.${tabel} where id = '${id}' for ${sterkte} nowait;
             raise exception 'VRIJ ${tabel}'; exception when lock_not_available then null; end $$;`;
        expect(() => psql(vast('goals', o.doel, 'no key update'))).not.toThrow();
        expect(() => psql(vast('profiles', o.eigenaar, 'update'))).not.toThrow();
        await slot(c, 'rollback');
        expect(await a.klaar).not.toMatch(/ERROR/);
      } finally {
        await slot(c, 'rollback');
      }
    },
    TIMEOUT,
  );
});
