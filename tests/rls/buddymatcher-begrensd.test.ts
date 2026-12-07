import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql } from './psql-stack';

/**
 * De buddymatcher is begrensd — QS8-854, migratie 0349.
 *
 * ⚠️⚠️ **Twee beloftes, en ze bestaan om de duur van een run.** 📏 Lokaal kostte een wachtrij met 336 onvormbare
 *    bakken op 0348 40,5 s per run; met deze migratie 13,5 s (zie de kop van 0349 en QS8-854).
 *    1. `vorm_een_buddygroep()` probeert hoogstens tien startrijen. Een bak die alleen vanaf startrij 11 kan vormen,
 *       vormt deze run níet: dat is de prijs, en die staat hier vast zodat hij niet stil verschuift.
 *    2. `vorm_buddygroepen()` stopt met SQLSTATE `57014` zodra het tijdsbudget op is, en laat dan niets achter.
 *
 * ⚠️ De directe aanroep van `vorm_een_buddygroep()` en niet de matcher: in de matcher zou een andere bak van een
 *    andere test de uitslag kunnen kleuren, en de grens zit in deze functie.
 *
 * IJKING (07-12-2026), mutatie per grendel, tegen een lokale database met 0349:
 *   - `least(v_n, 10)` → `v_n` (de lus van 0348): precies "startrij 11 vormt niet" valt om.
 *   - `least(v_n, 10)` → `least(v_n, 9)`: precies "startrij 10 vormt wel" valt om.
 *   - de `raise` uit de budgettoets gehaald: precies "een op budget geeft 57014" valt om.
 * Niet getoetst: dat `goalbuddies.matcher_budget_s` het budget alleen kan verlagen (`least(60, …)`). Daarvoor moet
 *   een test 60 s wachten; de grens staat in één regel van de migratie en in zijn kop.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 240_000;
const CATEGORIE = 'skills';

const gebruikers: TestUser[] = [];

function lijst(wie: readonly TestUser[]): string {
  return wie.map((u) => `'${u.id}'::uuid`).join(',');
}

/** Eén wachtende rij per gebruiker in dezelfde bak, oudste eerst in lijstvolgorde; geeft de rij-ids terug. */
function zetOpDeWachtrij(wie: readonly TestUser[]): string[] {
  return psql(`
    with gebruiker as (
      select u, ord from unnest(array[${lijst(wie)}]) with ordinality as t(u, ord)
    ), nieuw as (
      insert into goals (owner_id, title, category, target_date)
      select g.u, 'begrensd-' || g.ord, '${CATEGORIE}', current_date + 40
      from gebruiker g
      returning id, owner_id
    ), rij as (
      insert into goal_match_queue (goal_id, user_id, status, created_at, expires_at)
      select n.id, n.owner_id, 'wachtend',
             now() - interval '1 hour' + make_interval(secs => g.ord),
             now() + interval '13 days'
      from nieuw n join gebruiker g on g.u = n.owner_id
      returning id, created_at
    )
    select string_agg(id::text, ',' order by created_at) from rij`)
    .trim()
    .split(',');
}

/** Elk van `blokkeerders` blokkeert iedereen in `iedereen` behalve zichzelf. */
function blokkeerIedereen(blokkeerders: readonly TestUser[], iedereen: readonly TestUser[]): void {
  psql(`insert into user_blocks (blocker_id, blocked_id)
        select a, b from unnest(array[${lijst(blokkeerders)}]) a, unnest(array[${lijst(iedereen)}]) b
        where a <> b on conflict do nothing`);
}

function vorm(rijen: readonly string[]): string {
  return psql(
    `select coalesce(public.vorm_een_buddygroep(array[${rijen.map((r) => `'${r}'::uuid`).join(',')}])::text, '')`,
  ).trim();
}

function ruimOp(): void {
  const iedereen = lijst(gebruikers);
  psql(`delete from groups g where g.automatisch and exists (
          select 1 from group_members m where m.group_id = g.id and m.user_id = any(array[${iedereen}]))`);
  psql(`delete from goal_match_queue where user_id = any(array[${iedereen}])`);
  psql(`delete from goals where owner_id = any(array[${iedereen}])`);
  psql(`delete from user_blocks where blocker_id = any(array[${iedereen}])`);
}

describe.skipIf(!rlsTestsConfigured)('de buddymatcher is begrensd — QS8-854', () => {
  beforeAll(async () => {
    for (let i = 0; i < 13; i++) gebruikers.push(await createTestUser(`begrensd-${i}`));
    psql(`update profiles set week_start_day = 5 where id in (${lijst(gebruikers)})`);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    ruimOp();
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'startrij 11 vormt niet: tien blokkeerders vooraan, drie die samen kunnen erachter',
    () => {
      ruimOp();
      const blokkeerders = gebruikers.slice(0, 10);
      const rijen = zetOpDeWachtrij(gebruikers);
      blokkeerIedereen(blokkeerders, gebruikers);

      expect(vorm(rijen)).toBe('');
    },
    TEST_TIMEOUT,
  );

  it(
    'startrij 10 vormt wel: negen blokkeerders vooraan, drie die samen kunnen erachter',
    () => {
      ruimOp();
      const twaalf = gebruikers.slice(0, 12);
      const rijen = zetOpDeWachtrij(twaalf);
      blokkeerIedereen(twaalf.slice(0, 9), twaalf);

      expect(vorm(rijen)).not.toBe('');
      const leden = psql(
        `select string_agg(m.user_id::text, ',' order by m.user_id) from group_members m
         join groups g on g.id = m.group_id and g.automatisch
         where m.user_id = any(array[${lijst(twaalf)}])`,
      ).trim();
      expect(leden.split(',')).toEqual(twaalf.slice(9).map((u) => u.id).sort());
    },
    TEST_TIMEOUT,
  );

  it(
    'een op budget geeft 57014 en laat de wachtrij staan',
    () => {
      ruimOp();
      zetOpDeWachtrij(gebruikers.slice(0, 3));

      // ⚠️ Een NOTICE gaat naar stderr; de uitkomst gaat daarom via een temp-tabel naar stdout.
      const uitkomst = psql(`
        create temp table uitkomst (tekst text);
        do $$
        begin
          perform set_config('goalbuddies.matcher_budget_s', '0', true);
          perform public.vorm_buddygroepen(current_date, 20);
          insert into uitkomst values ('geen fout');
        exception when query_canceled then
          insert into uitkomst values ('57014: ' || sqlerrm);
        end $$;
        select tekst from uitkomst`);
      expect(uitkomst).toContain('57014: vorm_buddygroepen: tijdsbudget op');
      expect(
        psql(`select count(*) from goal_match_queue
              where user_id = any(array[${lijst(gebruikers.slice(0, 3))}]) and status = 'wachtend'`).trim(),
      ).toBe('3');
    },
    TEST_TIMEOUT,
  );
});
