import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql } from './psql-stack';

/**
 * Een geblokkeerde start houdt de bak niet meer tegen — QS8-836, migratie 0348.
 *
 * ⚠️⚠️ **De belofte: bestaat er in een bak een geldige groep, dan wordt die
 *    gevormd, ook als de oudste aanmelder de anderen geblokkeerd heeft.** Op
 *    0302 begon `vorm_een_buddygroep()` altijd bij de oudste rij. A blokkeert B
 *    en C, D staat erbij: na A vielen B en C af, en twee leden is geen groep.
 *    📏 Dit bestand was op 0302 rood.
 *
 * ⚠️ En de spiegelzijde, die even zwaar weegt: de nieuwe pogingen mogen nooit
 *    iemand koppelen met wie hij blokkeerde, en wie vandaag al gekoppeld wordt,
 *    blijft dat met dezelfde mensen.
 *
 * ⚠️ Wachtrij en blokkades staan er met `psql` als eigenaar: `zoek_buddies_aan()`
 *    heeft een daglimiet en `user_blocks` alleen de blokkeerder als schrijver.
 *    De aanmelding zelf staat in `tests/rls/buddywachtrij.test.ts`.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 240_000;

let a: TestUser;
let b: TestUser;
let c: TestUser;
let d: TestUser;
let e: TestUser;
let f: TestUser;
let g: TestUser;
let h: TestUser;

function lijst(gebruikers: readonly TestUser[]): string {
  return gebruikers.map((u) => `'${u.id}'::uuid`).join(',');
}

/** Eén wachtende rij per gebruiker in dezelfde bak, oudste eerst in lijstvolgorde. */
function zetOpDeWachtrij(gebruikers: readonly TestUser[], categorie: string): void {
  psql(`
    with gebruiker as (
      select u, ord from unnest(array[${lijst(gebruikers)}]) with ordinality as t(u, ord)
    ), nieuw as (
      insert into goals (owner_id, title, category, target_date)
      select g.u, 'geblokkeerde-start-' || g.ord, '${categorie}', current_date + 40
      from gebruiker g
      returning id, owner_id
    ), antwoord as (
      insert into doel_gevoeligheid (goal_id, user_id, antwoord) select id, owner_id, 'nee' from nieuw
    )
    insert into goal_match_queue (goal_id, user_id, status, created_at, expires_at)
    select n.id, n.owner_id, 'wachtend',
           now() - interval '1 hour' + make_interval(secs => g.ord),
           now() + interval '13 days'
    from nieuw n join gebruiker g on g.u = n.owner_id`);
}

/**
 * Eén wachtende rij met eigen categorie, leeftijd en verloop, en zijn id. Voor de
 * directe aanroep van `vorm_een_buddygroep()`: via de matcher komen een andere
 * categorie, dag of een verlopen rij nooit in dezelfde lijst, want de bakquery
 * filtert ze al — en dan raakt geen test de toetsen in een latere poging.
 */
function rij(wie: TestUser, categorie: string, minutenGeleden: number, verlopen = false): string {
  return psql(`
    with nieuw as (
      insert into goals (owner_id, title, category, target_date)
      values ('${wie.id}', 'geblokkeerde-start-direct', '${categorie}', current_date + 40)
      returning id, owner_id
    ), antwoord as (
      insert into doel_gevoeligheid (goal_id, user_id, antwoord) select id, owner_id, 'nee' from nieuw
    )
    insert into goal_match_queue (goal_id, user_id, status, created_at, expires_at)
    select id, '${wie.id}', 'wachtend', now() - make_interval(mins => ${minutenGeleden}),
           ${verlopen ? "now() - interval '1 minute'" : "now() + interval '13 days'"}
    from nieuw
    returning id`).trim().split('\n')[0]?.trim() ?? '';
}

function blokkeer(wie: TestUser, wien: readonly TestUser[]): void {
  psql(
    `insert into user_blocks (blocker_id, blocked_id)
     select '${wie.id}'::uuid, x from unnest(array[${lijst(wien)}]) as x
     on conflict do nothing`,
  );
}

function draaiMatcher(): { gevormd: number } {
  return JSON.parse(psql(`select public.vorm_buddygroepen(current_date, 20)::text`).trim()) as {
    gevormd: number;
  };
}

function status(wie: TestUser): string {
  return psql(
    `select coalesce(string_agg(status, ','), '') from goal_match_queue where user_id = '${wie.id}'`,
  ).trim();
}

/** De leden van de automatische groep waar deze gebruiker in zit, gesorteerd op id. */
function groepVan(wie: TestUser): string[] {
  const ruw = psql(
    `select coalesce(string_agg(m2.user_id::text, ',' order by m2.user_id), '')
     from group_members m1
     join groups g on g.id = m1.group_id and g.automatisch
     join group_members m2 on m2.group_id = g.id
     where m1.user_id = '${wie.id}'`,
  ).trim();
  return ruw === '' ? [] : ruw.split(',');
}

function ruimOp(): void {
  const iedereen = lijst([a, b, c, d, e, f, g, h]);
  psql(`delete from groups g where g.automatisch and exists (
          select 1 from group_members m where m.group_id = g.id and m.user_id = any(array[${iedereen}]))`);
  psql(`delete from goal_match_queue where user_id = any(array[${iedereen}])`);
  psql(`delete from goals where owner_id = any(array[${iedereen}])`);
  psql(`delete from user_blocks where blocker_id = any(array[${iedereen}])`);
}

describe.skipIf(!rlsTestsConfigured)('een geblokkeerde start — QS8-836', () => {
  beforeAll(async () => {
    a = await createTestUser('startblok-a');
    b = await createTestUser('startblok-b');
    c = await createTestUser('startblok-c');
    d = await createTestUser('startblok-d');
    e = await createTestUser('startblok-e');
    f = await createTestUser('startblok-f');
    g = await createTestUser('startblok-g');
    h = await createTestUser('startblok-h');
    psql(`update profiles set week_start_day = 2 where id in (${lijst([a, b, c, d, e, f, g, h])})`);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    ruimOp();
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'de oudste blokkeert twee anderen: de andere drie worden gekoppeld, hij wacht',
    () => {
      ruimOp();
      zetOpDeWachtrij([a, b, c, d], 'creativity');
      blokkeer(a, [b, c]);

      expect(draaiMatcher().gevormd).toBe(1);
      expect(groepVan(b)).toEqual([b.id, c.id, d.id].sort());
      expect(status(a)).toBe('wachtend');
      // Nooit samen met wie hij blokkeerde.
      expect(groepVan(a)).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'de oudste blokkeert iedereen: er bestaat geen groep, en er komt er geen',
    () => {
      ruimOp();
      zetOpDeWachtrij([a, b, c, d], 'creativity');
      blokkeer(a, [b, c, d]);
      blokkeer(b, [c]);

      // B, C en D zouden samen drie zijn, maar B blokkeert C.
      expect(draaiMatcher().gevormd).toBe(0);
      for (const wie of [a, b, c, d]) expect(status(wie)).toBe('wachtend');
    },
    TEST_TIMEOUT,
  );

  it(
    'zonder blokkade verandert er niets: de oudste vier vormen de groep, zoals op 0302',
    () => {
      ruimOp();
      zetOpDeWachtrij([a, b, c, d], 'creativity');

      expect(draaiMatcher().gevormd).toBe(1);
      expect(groepVan(a)).toEqual([a.id, b.id, c.id, d.id].sort());
    },
    TEST_TIMEOUT,
  );

  it(
    'de volgorde blijft: met zes wachtenden zonder blokkade vormen de oudste vijf de groep',
    () => {
      ruimOp();
      zetOpDeWachtrij([a, b, c, d, e, f], 'creativity');

      expect(draaiMatcher().gevormd).toBe(1);
      expect(groepVan(a)).toEqual([a.id, b.id, c.id, d.id, e.id].sort());
      expect(status(f)).toBe('wachtend');
    },
    TEST_TIMEOUT,
  );

  it(
    'in een latere poging gelden dag, categorie, verloop en blokkade net zo goed',
    () => {
      ruimOp();
      // Week-startdag 4 voor B: een andere dag dan de rest.
      psql(`update profiles set week_start_day = 4 where id = '${b.id}'`);
      try {
        const rijen = [
          rij(a, 'creativity', 60),       // oudste; blokkeert E en F
          rij(b, 'creativity', 55),       // andere week-startdag
          rij(c, 'fitness', 50),          // andere categorie
          rij(d, 'creativity', 45, true), // verlopen
          rij(e, 'creativity', 40),
          rij(f, 'creativity', 35),
          rij(g, 'creativity', 30),       // blokkeert A, de andere richting
          rij(h, 'creativity', 25),       // blokkeert E
        ];
        blokkeer(a, [e, f]);
        blokkeer(g, [a]);
        blokkeer(h, [e]);

        const groep = psql(
          `select coalesce(public.vorm_een_buddygroep(array[${rijen.map((r) => `'${r}'::uuid`).join(',')}])::text, '')`,
        ).trim();

        expect(groep).not.toBe('');
        expect(groepVan(e)).toEqual([e.id, f.id, g.id].sort());
        for (const wie of [a, b, c, d, h]) expect(groepVan(wie)).toEqual([]);
        expect(psql(`select huddle_day from groups where id = '${groep}'`).trim()).toBe('2');
      } finally {
        psql(`update profiles set week_start_day = 2 where id = '${b.id}'`);
      }
    },
    TEST_TIMEOUT,
  );
});
