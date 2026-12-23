import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { afterAll, describe, expect, it } from 'vitest';

import { PSQL_OMGEVING, psql, psqlBasisArgumenten, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een accountverwijdering loopt niet vast op wie tegelijk iets met haar groep doet — QS8-963 (regel 18, de naad).
 *
 * De naad: twee correcte functies die dezelfde rijen in omgekeerde volgorde vergrendelen. Wie een lid uitzet, een
 * verzoek inwilligt of een organisatie archiveert, neemt eerst de organisatie of de groep (`for update`) en daarna een
 * rij van dat lid. `verwijder_mijn_account()` had de rijen van het lid al vast en vroeg daarna pas de groep en de
 * organisatie, via `groups.created_by … set null` of de herhaalde foreign-keycontrole op `team_goals`. Postgres brak
 * er dan één af met `40P01`.
 *
 * ⚠️ **De rem maakt het venster breed.** Sessie C houdt een rij van het lid vast waar de cascade langs komt vóórdat ze
 *    de groep vraagt. De verwijdering staat daar stil, de tegenspeler start, en dan laat C los. Elke sessie heeft een
 *    eigen `application_name`, en de test eist dat beide sessies ook echt wachtten: anders meet hij niets.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 22-12-2026, lokale stack, telkens één blok uit de functie van
 *    0403 weg en daarna het origineel terug; "rood" is `deadlock detected`, tenzij er iets anders staat):
 *
 *    1. Het lichaam van 0322 (geen van de drie blokken) → alle negen rood: acht op de deadlock, `archiveer_groep()` op
 *       "wacht niet op de verwijdering".
 *    2. Alleen het organisatieblok weg (het voorstel uit het issue: alleen de groepen) → rood: archiveer_organisatie en
 *       zet_organisatielid_uit.
 *    3. Alleen het groepenblok weg → zes rood: verwijder_lid (twee), de drie takken, en archiveer_groep ("wacht niet").
 *    4. Alleen het verzoekenblok weg → rood: beslis_lidmaatschapsverzoek.
 *
 *    5. In het groepenblok één tak weg (maker, actief lid, of de drie van `team_goals` samen) → rood: telkens alleen het
 *       geval van die tak onderaan.
 *
 *    ⚠️ **Niet bewaakt:** de zwaarte van de lock (`for key share`) en de volgorde op id. En de race hangt aan de
 *    volgorde waarin Postgres de foreign keys afvuurt; die volgt de OID van de trigger en dus de opbouw van de database.
 *
 *    ⚠️ `archiveer_groep()` geeft vandaag geen deadlock: hij raakt geen rij van een ander lid. Dat verandert met de
 *    trigger van QS8-892 (`afronding_vervalt_bij_archief`). 📏 Met die trigger erbij is hij op 1 en 3 wél rood op
 *    `deadlock detected`, en op 0403 groen. Daarvoor staat hij hier.
 */

const METEN = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'verwijder_mijn_account'",
  import.meta.url,
);
const TIMEOUT = 60_000;

const orgs: string[] = [];
const groepen: string[] = [];
const personen: string[] = [];

interface Opstelling {
  readonly beheerder: string;
  readonly lid: string;
  readonly org: string;
  readonly team: string;
  readonly gewoon: string;
  readonly verzoek: string;
}

const claims = (wie: string) =>
  `select set_config('request.jwt.claims', '{"sub":"${wie}","role":"authenticated"}', false);`;

/**
 * Een beheerder (per geval een eigen, vanwege de dagrem op organisaties) en een lid met een team, een open
 * afrondaanvraag, een zelfgemaakte gewone groep, een lidmaatschapsverzoek en een doel.
 */
function opzet(): Opstelling {
  const lid = randomUUID();
  const beheerder = randomUUID();
  personen.push(lid, beheerder);
  const uit = psql(`
    insert into auth.users (id, email) values
      ('${lid}', 'lockvolgorde-${lid}@proef.nl'), ('${beheerder}', 'lockvolgorde-${beheerder}@proef.nl');
    insert into public.organisatie_aanmakers (user_id, reden) values ('${beheerder}', 'RLS-suite (QS8-963)');
    create temp table s (org uuid, team uuid, gewoon uuid, doel uuid);
    insert into s default values;
    ${claims(beheerder)}
    update s set org = (public.maak_organisatie('Lockvolgorde BV')->>'organization_id')::uuid;
    update s set team = (public.maak_teamgroep(org, 'Lockvolgorde')->>'group_id')::uuid;
    ${claims(lid)}
    select public.word_organisatielid((select invite_code from public.organizations where id = (select org from s)));
    select public.join_group_with_code((select invite_code from public.groups where id = (select team from s)));
    update s set doel = (public.maak_teamdoel(team, 'Lockvolgorde', current_date + 90)->>'team_goal_id')::uuid;
    select set_config('request.jwt.claims', '', false);
    -- De aanvraag rechtstreeks: via de RPC vraagt ze een aandeel met een gedane stap, en dat meet hier niets.
    -- session_replication_role en geen uitgezette trigger: die eerste geldt alleen voor deze transactie (QS8-481).
    begin;
    set local session_replication_role = replica;
    update public.team_goals set afronding_gevraagd_door = '${lid}', afronding_gevraagd_op = now()
     where id = (select doel from s);
    commit;
    insert into public.groups (name, created_by, invite_code)
      values ('Lockvolgorde gewoon', '${lid}', public.generate_invite_code());
    update s set gewoon = (select id from public.groups where created_by = '${lid}');
    insert into public.group_members (group_id, user_id, role, status)
      select gewoon, u::uuid, r, 'active' from s, (values ('${lid}', 'member'), ('${beheerder}', 'admin')) x (u, r)
      on conflict (group_id, user_id) do update set role = excluded.role;
    insert into public.goals (owner_id, title, target_date) values ('${lid}', 'Rem', current_date + 90);
    insert into public.ai_jobs (user_id, kind, input, input_hash) values ('${lid}', 'milestones', '{}', '${lid}');
    insert into public.group_join_requests (group_id, user_id) select gewoon, '${lid}' from s;
    select 'IDS|' || org || '|' || team || '|' || gewoon || '|' ||
           (select id from public.group_join_requests where user_id = '${lid}') from s;
  `);
  const [, org, team, gewoon, verzoek] = uit
    .split('\n')
    .find((r) => r.startsWith('IDS|'))!
    .split('|') as [string, string, string, string, string];
  orgs.push(org);
  groepen.push(team, gewoon);
  return { beheerder, lid, org, team, gewoon, verzoek };
}

interface Sessie {
  readonly proces: ChildProcess;
  readonly klaar: Promise<string>;
}

/** Een eigen psql-sessie met een naam die `pg_stat_activity` toont. */
function sessie(naam: string, sql: string, open = false): Sessie {
  const proces = spawn('psql', psqlBasisArgumenten(), { env: { ...PSQL_OMGEVING, PGAPPNAME: naam } });
  let uit = '';
  proces.stdout.on('data', (d: Buffer) => (uit += d.toString()));
  proces.stderr.on('data', (d: Buffer) => (uit += d.toString()));
  const klaar = new Promise<string>((los) => proces.on('close', () => los(uit)));
  proces.stdin.write(`${sql}\n`);
  if (!open) proces.stdin.end();
  return { proces, klaar };
}

/** Een RPC zoals de app hem aanroept: als `authenticated`, in één transactie. */
function alsLid(wie: string, aanroep: string): string {
  return `begin; set local role authenticated; ${claims(wie)} select 'UIT|' || (${aanroep})::text; commit;`;
}

async function wachtTot(vraag: string, wat: string): Promise<void> {
  const tot = Date.now() + 10_000;
  while (Date.now() < tot) {
    if (psql(vraag).trim() === 't') return;
    await new Promise((los) => setTimeout(los, 50));
  }
  throw new Error(`${wat}; deze test meet dan niets`);
}

const wachtOp = (wie: string, op: string) => `
  select exists (select 1 from pg_stat_activity w join pg_stat_activity b on b.pid = any (pg_blocking_pids(w.pid))
                  where w.application_name = '${wie}' and b.application_name = '${op}')`;

/** Laat de verwijdering halverwege stilstaan, start de tegenspeler, laat los, en geef beide uitkomsten terug. */
async function race(o: Opstelling, remrij: 'ai_jobs' | 'goals', tegenspeler: string): Promise<[string, string]> {
  const merk = o.lid.slice(0, 8);
  const [rem, weg, tegen] = [`rem-${merk}`, `weg-${merk}`, `tegen-${merk}`];
  const kolom = remrij === 'goals' ? 'owner_id' : 'user_id';
  const c = sessie(rem, `begin; select 1 from public.${remrij} where ${kolom} = '${o.lid}' for update;`, true);
  try {
    await wachtTot(
      `select exists (select 1 from pg_stat_activity where application_name = '${rem}' and state = 'idle in transaction')`,
      'de rem houdt zijn rij niet vast',
    );
    const a = sessie(weg, alsLid(o.lid, 'public.verwijder_mijn_account()'));
    await wachtTot(wachtOp(weg, rem), 'de verwijdering staat niet stil op de rem');
    const b = sessie(tegen, alsLid(o.beheerder, tegenspeler));
    await wachtTot(wachtOp(tegen, weg), 'de tegenspeler wacht niet op de verwijdering');
    c.proces.stdin?.end('rollback;\n');
    return await Promise.all([a.klaar, b.klaar]);
  } finally {
    c.proces.stdin?.end();
    await c.klaar;
  }
}

/** Een beheerder zet het lid uit, langs de RPC van de app. */
function zetUit(o: Opstelling, groep: string): void {
  psql(alsLid(o.beheerder, `public.verwijder_lid('${groep}', '${o.lid}', true)`));
}

/**
 * Drie leden die maar langs één tak van het groepenblok te vinden zijn. In `opzet()` is het lid maker, actief lid en
 * aanvrager tegelijk, en dan dekt elke tak de andere af (securityreview QS8-963, M1).
 */
const TAKKEN: readonly [string, (o: Opstelling) => void, (o: Opstelling) => string][] = [
  ['alleen maker, al uitgezet', (o) => zetUit(o, o.gewoon), (o) => o.gewoon],
  [
    'alleen op een teamdoel genoemd, al uitgezet',
    (o) => {
      zetUit(o, o.team);
      psql(`
        begin;
        set local session_replication_role = replica;
        update public.team_goals
           set status = 'completed', created_by = '${o.lid}',
               afronding_gevraagd_door = '${o.beheerder}', afronding_gevraagd_op = now(),
               afronding_goedgekeurd_door = '${o.lid}', afronding_goedgekeurd_op = now()
         where group_id = '${o.team}';
        commit;`);
    },
    (o) => o.team,
  ],
  [
    'alleen actief lid, met een gebeurtenis die twee keer naar hem wijst',
    (o) =>
      void psql(`
        delete from public.team_goals where group_id = '${o.team}';
        insert into public.group_events (group_id, actor_id, subject_id, event_type)
          values ('${o.team}', '${o.lid}', '${o.lid}', 'member_left');`),
    (o) => o.team,
  ],
];

describe.skipIf(!METEN)('een accountverwijdering loopt niet vast op haar groep of organisatie (QS8-963)', () => {
  afterAll(() => {
    const lijst = (ids: readonly string[]) => (ids.length > 0 ? ids : [randomUUID()]).map((i) => `'${i}'`).join(',');
    psql(`
      delete from public.team_goals where group_id in (${lijst(groepen)});
      delete from public.chat_messages where group_id in (${lijst(groepen)});
      delete from public.group_events where group_id in (${lijst(groepen)});
      delete from public.group_members where group_id in (${lijst(groepen)});
      delete from public.groups where id in (${lijst(groepen)});
      delete from public.organization_role_events where organization_id in (${lijst(orgs)});
      delete from public.organization_members where organization_id in (${lijst(orgs)});
      delete from public.organizations where id in (${lijst(orgs)});
      delete from public.dagtellers where sleutel in (${lijst([...personen, ...orgs])});
      delete from auth.users where id in (${lijst(personen)});
    `);
  }, TIMEOUT);

  // `uitkomst` is wat de tegenspeler hoort te zeggen nadat het lid weg is.
  it.each<[string, 'ai_jobs' | 'goals', (o: Opstelling) => string, RegExp]>([
    ['archiveer_organisatie()', 'ai_jobs', (o) => `public.archiveer_organisatie('${o.org}', true)`, /"ok": true/],
    [
      'zet_organisatielid_uit()',
      'ai_jobs',
      (o) => `public.zet_organisatielid_uit('${o.org}', '${o.lid}')`,
      /"niet_toegestaan"/,
    ],
    ['verwijder_lid() in een team', 'ai_jobs', (o) => `public.verwijder_lid('${o.team}', '${o.lid}', true)`, /"not_member"/],
    [
      'verwijder_lid() in een gewone groep die het lid maakte',
      'goals',
      (o) => `public.verwijder_lid('${o.gewoon}', '${o.lid}', true)`,
      /"not_member"/,
    ],
    [
      'beslis_lidmaatschapsverzoek()',
      'goals',
      (o) => `public.beslis_lidmaatschapsverzoek('${o.verzoek}', 'accepted')`,
      /"not_found"/,
    ],
    ['archiveer_groep() van een team', 'ai_jobs', (o) => `public.archiveer_groep('${o.team}', true)`, /"ok": true/],
  ])(
    'tegen %s: allebei klaar, geen 40P01, en het account is weg',
    async (_naam, remrij, tegenspeler, uitkomst) => {
      const o = opzet();
      const [verwijdering, tegen] = await race(o, remrij, tegenspeler(o));

      expect(`${verwijdering}\n${tegen}`).not.toMatch(/ERROR|deadlock/);
      expect(verwijdering).toMatch(/UIT\|.*"ok": true/);
      expect(tegen).toMatch(uitkomst);
      expect(psql(`select count(*) from auth.users where id = '${o.lid}'`).trim()).toBe('0');
    },
    TIMEOUT,
  );

  it.each(TAKKEN)(
    'vindt de groep van een lid, %s: geen 40P01 tegen verwijder_lid()',
    async (_naam, bereidVoor, groep) => {
      const o = opzet();
      bereidVoor(o);
      const [verwijdering, tegen] = await race(o, 'goals', `public.verwijder_lid('${groep(o)}', '${o.lid}', true)`);

      expect(`${verwijdering}\n${tegen}`).not.toMatch(/ERROR|deadlock/);
      expect(verwijdering).toMatch(/UIT\|.*"ok": true/);
      expect(tegen).toMatch(/"not_member"/);
    },
    TIMEOUT,
  );
});
