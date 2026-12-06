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
    )
    insert into goal_match_queue (goal_id, user_id, status, created_at, expires_at)
    select n.id, n.owner_id, 'wachtend',
           now() - interval '1 hour' + make_interval(secs => g.ord),
           now() + interval '13 days'
    from nieuw n join gebruiker g on g.u = n.owner_id`);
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
  const iedereen = lijst([a, b, c, d]);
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
    psql(`update profiles set week_start_day = 2 where id in (${lijst([a, b, c, d])})`);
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
});
