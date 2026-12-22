import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { ANTWOORD_NEE, psql } from './psql-stack';

/**
 * Eén persoon met veel doelen houdt een bak niet meer tegen — QS8-870.
 *
 * ⚠️⚠️ **De belofte zit op de naad tussen twee stappen in `vorm_buddygroepen()`**: de grens van 50 rijen per bak en
 *    de ontdubbeling per persoon. Elk klopte op zich. Maar de wachtrij begrenst per doel en niet per persoon, en de
 *    grens kwam vóór de ontdubbeling: één persoon met 50 doelen in één bak vulde die 50 alleen, er bleef één persoon
 *    over, en de bak werd elk uur overgeslagen. Daarom gaat deze test door de matcher zelf en niet door
 *    `vorm_een_buddygroep()`.
 *
 * ⚠️ De doelen staan er met `psql` als eigenaar en met `session_replication_role = replica`: de daggrens op doelen
 *    (`doelen_dagplafond`) laat geen 55 doelen op één dag toe, en het gaat hier om de wachtrij en niet om die grens.
 *    De wachtrijrijen zelf gaan er zonder replica in, zodat hun eigen triggers wél draaien.
 *
 * IJKING (09-12-2026), tegen een lokale database:
 *   - de migratie van QS8-870 niet toegepast (het lichaam van #880 terug) -> rood: 'de drie erachter worden gekoppeld'
 *   - in de nieuwe CTE `limit 50` -> `limit 2`                            -> rood: 'de drie erachter worden gekoppeld'
 *   - `distinct on (q.user_id)` weggehaald uit per_persoon                 -> rood: 'de drie erachter worden gekoppeld'
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 240_000;
const CATEGORIE = 'study';
const VEEL = 55;

let veel: TestUser;
let b: TestUser;
let c: TestUser;
let d: TestUser;

function lijst(wie: readonly TestUser[]): string {
  return wie.map((u) => `'${u.id}'::uuid`).join(',');
}

/** `aantal` wachtende doelen voor één persoon, `minutenGeleden` oud (het eerste het oudst). */
function wachtrij(wie: TestUser, aantal: number, minutenGeleden: number): void {
  psql(`
    set session_replication_role = replica;
    insert into goals (owner_id, title, category, target_date)
    select '${wie.id}', 'per-persoon-' || n, '${CATEGORIE}', current_date + 40 from generate_series(1, ${aantal}) n;
    set session_replication_role = origin;
    ${ANTWOORD_NEE}
    insert into goal_match_queue (goal_id, user_id, status, created_at, expires_at)
    select g.id, g.owner_id, 'wachtend',
           now() - make_interval(mins => ${minutenGeleden}) + make_interval(secs => row_number() over (order by g.title)::int),
           now() + interval '13 days'
    from goals g where g.owner_id = '${wie.id}' and g.title like 'per-persoon-%';`);
}

function ruimOp(): void {
  const iedereen = lijst([veel, b, c, d]);
  psql(`delete from groups g where g.automatisch and exists (
          select 1 from group_members m where m.group_id = g.id and m.user_id = any(array[${iedereen}]))`);
  psql(`delete from goal_match_queue where user_id = any(array[${iedereen}])`);
  psql(`delete from goals where owner_id = any(array[${iedereen}])`);
}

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

describe.skipIf(!rlsTestsConfigured)('één persoon met veel doelen houdt een bak niet tegen — QS8-870', () => {
  beforeAll(async () => {
    veel = await createTestUser('per-persoon-veel');
    b = await createTestUser('per-persoon-b');
    c = await createTestUser('per-persoon-c');
    d = await createTestUser('per-persoon-d');
    psql(`update profiles set week_start_day = 6 where id in (${lijst([veel, b, c, d])})`);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    ruimOp();
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'de drie erachter worden gekoppeld, samen met de persoon met veel doelen',
    () => {
      ruimOp();
      wachtrij(veel, VEEL, 120);
      wachtrij(b, 1, 30);
      wachtrij(c, 1, 20);
      wachtrij(d, 1, 10);

      psql(`select public.vorm_buddygroepen(current_date, 20)`);

      expect(groepVan(b)).toEqual([veel, b, c, d].map((u) => u.id).sort());
      // Hij telt één keer: één rij gekoppeld, de rest blijft wachten.
      expect(
        psql(`select count(*) filter (where status = 'gekoppeld') || '/' || count(*) filter (where status = 'wachtend')
              from goal_match_queue where user_id = '${veel.id}'`).trim(),
      ).toBe(`1/${VEEL - 1}`);
    },
    TEST_TIMEOUT,
  );
});
