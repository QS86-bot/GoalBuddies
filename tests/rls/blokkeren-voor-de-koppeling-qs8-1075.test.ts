import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql } from './psql-stack';

/**
 * Blokkeren vóór een koppeling — QS8-1075, AC4 van QS8-790.
 *
 * ⚠️⚠️ **De belofte: wie je vanuit de zoekresultaten blokkeert, komt nooit met je in een automatisch
 *    gevormde groep.** Dat is de naad van dit issue: de knop op de zoekkaart roept `blokkeer()` aan met de
 *    `id` uit `zoek_mensen()`, en de matcher leest `user_blocks`. Elk van die drie is elders getoetst
 *    (`tests/rls/buddywachtrij-geblokkeerde-start.test.ts` zet de blokkade met `psql` als eigenaar); hier
 *    loopt de keten als de gebruiker zelf, met zijn eigen JWT, van zoeken tot koppelen.
 *
 * ⚠️ **Beide kanten.** De matcher vraagt of er tussen twee mensen een blokkade staat, niet wie hem zette.
 *    De geblokkeerde mag dus ook niet bij de blokkeerder belanden als híj de oudste aanmelder is.
 *
 * ⚠️ **En de toets is niet triviaal groen.** Elk geval eist ook dat de blokkeerder wél in een groep
 *    belandt: een matcher die niemand koppelt, koppelt ook geen geblokkeerde.
 *
 * 📏 IJKING (24-12-2026) — in `vorm_een_buddygroep()` `where public.blokkade_tussen(…)` veranderd in
 *    `where false and public.blokkade_tussen(…)`: de twee matchertoetsen werden rood, de zoektoets bleef
 *    groen (die gaat over `zoek_mensen()`).
 */

const TIMEOUT = 240_000;
const CATEGORIE = 'creativity';

let a: TestUser;
let b: TestUser;
let anderen: TestUser[] = [];

function lijst(gebruikers: readonly TestUser[]): string {
  return gebruikers.map((u) => `'${u.id}'::uuid`).join(',');
}

/** Eén wachtende rij per gebruiker in dezelfde bak, oudste eerst in lijstvolgorde. */
function zetOpDeWachtrij(gebruikers: readonly TestUser[]): void {
  psql(`
    with gebruiker as (
      select u, ord from unnest(array[${lijst(gebruikers)}]) with ordinality as t(u, ord)
    ), nieuw as (
      insert into goals (owner_id, title, category, target_date)
      select g.u, 'blokkeren-voor-koppeling-' || g.ord, '${CATEGORIE}', current_date + 40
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

function draaiMatcher(): void {
  psql(`select public.vorm_buddygroepen(current_date, 20)`);
}

/** De leden van de automatische groep waar deze gebruiker in zit. */
function groepVan(wie: TestUser): string[] {
  const ruw = psql(
    `select coalesce(string_agg(m2.user_id::text, ','), '')
     from group_members m1
     join groups g on g.id = m1.group_id and g.automatisch
     join group_members m2 on m2.group_id = g.id
     where m1.user_id = '${wie.id}'`,
  ).trim();
  return ruw === '' ? [] : ruw.split(',');
}

function ruimOp(): void {
  const iedereen = lijst([a, b, ...anderen]);
  psql(`delete from groups g where g.automatisch and exists (
          select 1 from group_members m where m.group_id = g.id and m.user_id = any(array[${iedereen}]))`);
  psql(`delete from goal_match_queue where user_id = any(array[${iedereen}])`);
  psql(`delete from goals where owner_id = any(array[${iedereen}])`);
  psql(`delete from user_blocks where blocker_id = any(array[${iedereen}])`);
}

/** Zoek `wie` op naam als `zoeker`, en blokkeer hem met de id van de zoekkaart: de route van de knop. */
async function zoekEnBlokkeer(zoeker: TestUser, naam: string): Promise<string> {
  const gevonden = await zoeker.db.rpc('zoek_mensen', { p_term: naam, p_limit: 20, p_offset: 0 });
  expect(gevonden.error).toBeNull();
  const rij = (gevonden.data ?? []).find((r) => r.display_name === naam);
  expect(rij).toBeDefined();
  const id = rij?.id ?? '';

  const uit = await zoeker.db.rpc('blokkeer', { p_user: id });
  expect(uit.error).toBeNull();
  expect(uit.data).toEqual({ ok: true });
  return id;
}

describe.skipIf(!rlsTestsConfigured)('blokkeren vanuit zoeken, vóór een koppeling — QS8-1075', () => {
  beforeAll(async () => {
    a = await createTestUser('blokvk-a');
    b = await createTestUser('blokvk-b');
    anderen = [];
    for (const naam of ['c', 'd', 'e', 'f']) anderen.push(await createTestUser(`blokvk-${naam}`));
    psql(`update profiles set week_start_day = 2 where id in (${lijst([a, b, ...anderen])})`);
    psql(`update profiles set display_name = 'Blokvk Anna', vindbaar = true where id = '${a.id}'`);
    psql(`update profiles set display_name = 'Blokvk Bram', vindbaar = true where id = '${b.id}'`);
  }, TIMEOUT);

  afterEach(() => ruimOp(), TIMEOUT);

  afterAll(async () => {
    ruimOp();
    await removeTestUsers();
  }, TIMEOUT);

  // Sinds 0450 (QS8-1084, besluit Quinten 30-12-2026) verbergt een blokkade alleen wie jíj blokkeerde: Bram vindt
  // Anna dus nog, zodat hij haar kan terug blokkeren en niet aan haar verdwijnen afleest dat zij hem blokkeerde.
  it('wie Anna via de zoekkaart blokkeert, verdwijnt daarna uit haar zoekresultaten, en zij niet uit de zijne', async () => {
    expect(await zoekEnBlokkeer(a, 'Blokvk Bram')).toBe(b.id);

    const doorAnna = await a.db.rpc('zoek_mensen', { p_term: 'Blokvk', p_limit: 20, p_offset: 0 });
    const doorBram = await b.db.rpc('zoek_mensen', { p_term: 'Blokvk', p_limit: 20, p_offset: 0 });
    expect((doorAnna.data ?? []).map((r) => r.id)).not.toContain(b.id);
    expect((doorBram.data ?? []).map((r) => r.id)).toContain(a.id);
  }, TIMEOUT);

  it('de matcher zet de blokkeerder in een groep, en nooit met wie zij blokkeerde', async () => {
    await zoekEnBlokkeer(a, 'Blokvk Bram');
    zetOpDeWachtrij([a, b, ...anderen]);
    draaiMatcher();

    expect(groepVan(a).length).toBeGreaterThan(0);
    expect(groepVan(a)).not.toContain(b.id);
    expect(groepVan(b)).not.toContain(a.id);
  }, TIMEOUT);

  it('ook als de geblokkeerde de oudste aanmelder is, komt hij niet bij de blokkeerder', async () => {
    await zoekEnBlokkeer(a, 'Blokvk Bram');
    zetOpDeWachtrij([b, a, ...anderen]);
    draaiMatcher();

    expect(groepVan(b).length + groepVan(a).length).toBeGreaterThan(0);
    expect(groepVan(a)).not.toContain(b.id);
    expect(groepVan(b)).not.toContain(a.id);
  }, TIMEOUT);
});
