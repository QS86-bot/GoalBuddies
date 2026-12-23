import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { afterAll, describe, expect, it } from 'vitest';

import { PSQL_OMGEVING, psql, psqlBasisArgumenten, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Twee herberekeningen van dezelfde reeks tegelijk verliezen niets — QS8-981 (regel 18, de naad).
 *
 * De naad: de rollover roept `herbereken_reeks()` rechtstreeks aan, terwijl een weekpas of een goedkeuring dezelfde
 * reeks in haar eigen transactie herrekent. Op 0354 las de rollover eerst en wachtte ze daarna pas, op de rij in
 * `user_streaks`. Dan schreef ze haar oude uitkomst over de nieuwe heen. Sinds 0367 neemt de functie eerst het profiel
 * en het doel, en leest ze pas daarna.
 *
 * ⚠️ **De andere helft is dat er geen nieuwe 40P01 bij komt.** Vijf SQL-functies roepen haar aan. Ze houden profiel en
 *    doel dan al vast, dus voor hen is het geen nieuw slot. De laatste zes gevallen bewaken dat: komt er een aanroeper
 *    bij, dan wordt de lijst rood en hoort hij in `AANROEPERS`.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 23-12-2026, lokale stack, telkens daarna het origineel terug):
 *
 *    1. Het lichaam van 0354 → rood: de weekpas (reeks 0 in plaats van 2) en de goedkeuring (2 in plaats van 3).
 *    2. Alleen het slot op het doel weg → dezelfde twee rood.
 *    3. Alleen het slot op het profiel weg, of de twee regels omgekeerd → rood: de accountverwijdering, op `40P01`.
 *    4. De trigger `weekly_goals_recalc_max_points` uit → rood: `trek_goedkeuring_in` ("VRIJ goals").
 *    5. De foreign key van `week_pass_events` naar het profiel weg → rood: `zet_weekpas_achteraf_in` ("VRIJ profiles").
 *    6. Een zesde functie die `herbereken_reeks()` aanroept → rood: de lijst.
 *
 *    ⚠️ **Niet bewaakt:** de zwaarte van het slot op het doel. 📏 Een `for update` blijft groen.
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
    ${gekoppeld ? `insert into public.goal_group_links (goal_id, group_id) values ('${o.doel}', '${o.groep}');` : ''}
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
    const b = sessie(rollover, herbereken(o));
    b.proces.stdin?.end();
    await wachtTot(wachtOp(rollover, mens), 'de rollover wacht niet op de handeling');
    return [await slot(a, 'commit'), await b.klaar];
  } finally {
    await slot(a, 'rollback');
  }
}

/** De vijf SQL-aanroepers van `herbereken_reeks()`, elk met de stand waarin hij haar echt bereikt. */
const AANROEPERS: Readonly<Record<string, { zet: () => Opstelling; roep: (o: Opstelling) => string }>> = {
  award_points_on_approval: { zet: () => opzet(), roep: keurGoed },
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

  it(
    'een eerste herberekening loopt niet vast op een accountverwijdering',
    async () => {
      const o = opzet();
      const merk = o.doel.slice(0, 8);
      const [rem, weg, rollover] = [`rem-${merk}`, `weg-${merk}`, `rollover-${merk}`];
      // De cascade komt langs group_members vóór goals: de verwijdering staat daar stil mét het profiel in handen,
      // en zonder het doel. Een rem op een tabel die later komt (ai_jobs) meet niets: dan is het doel al weg.
      const c = sessie(rem, `begin; select 1 from public.group_members where user_id = '${o.eigenaar}' for update;`);
      try {
        await wachtTot(houdtVast(rem), 'de rem houdt zijn rij niet vast');
        const a = sessie(weg, `${claims(o.eigenaar)} select 'UIT|' || public.verwijder_mijn_account()::text;`);
        a.proces.stdin?.end();
        await wachtTot(wachtOp(weg, rem), 'de verwijdering staat niet stil op de rem');
        const b = sessie(rollover, herbereken(o));
        b.proces.stdin?.end();
        await wachtTot(wachtOp(rollover, weg), 'de herberekening wacht niet op de verwijdering');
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
      const wie = `roeper-${o.doel.slice(0, 8)}`;
      // Een lege herbereken_reeks, alleen zichtbaar in deze transactie: wat nu vastzit, nam de aanroeper zelf.
      const a = sessie(
        wie,
        `begin;
         create or replace function public.herbereken_reeks(p_user_id uuid, p_goal_id uuid) returns void
           language plpgsql security definer set search_path = public, pg_temp
           as $f$ begin raise notice 'BEREIKT'; end; $f$;
         ${roep(o)}`,
      );
      try {
        await wachtTot(houdtVast(wie), `${naam} houdt zijn transactie niet open`);
        const vast = (tabel: string, id: string, sterkte: string) =>
          `do $$ begin perform 1 from public.${tabel} where id = '${id}' for ${sterkte} nowait;
             raise exception 'VRIJ ${tabel}'; exception when lock_not_available then null; end $$;`;
        expect(() => psql(vast('goals', o.doel, 'no key update'))).not.toThrow();
        expect(() => psql(vast('profiles', o.eigenaar, 'update'))).not.toThrow();
      } finally {
        expect(await slot(a, 'rollback')).toMatch(/BEREIKT/);
      }
    },
    TIMEOUT,
  );
});
