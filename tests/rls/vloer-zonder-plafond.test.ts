/**
 * Een vloer in dagen bestaat niet zonder plafond in dagen — QS8-991.
 *
 * ⚠️⚠️ **De belofte is de geboekte punt en niet de foutcode.** `weekly_goals_dagen_geordend` (0140) liet "vloer 3,
 *    plafond leeg" door: `null between 1 and 7` is NULL, en een CHECK keurt NULL goed. `niveau_uit_dagen()` kijkt
 *    alleen naar `ceiling_days`, dus zo'n week telde geen dagen en was met nul afvinkingen op plafond in te dienen.
 *    De CHECK en de trigger waren los verdedigbaar; het gat zat ertussen. Daarom loopt de keten hier door tot in
 *    `points_ledger`, met echte JWT's en twee week-starts (domeinregel 1).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, now, userCycle } from '../../src/shared/time';
import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;
const TZ = 'Europe/Amsterdam';

interface Dagen {
  readonly floor_days: number | null;
  readonly ceiling_days: number | null;
}

describe.skipIf(!rlsTestsConfigured).each([
  { naam: 'maandag', startdag: 1 as const },
  { naam: 'zondag', startdag: 0 as const },
])('een vloer in dagen zonder plafond, week begint op $naam', ({ naam, startdag }) => {
  const cyclus = userCycle({ weekStartDay: startdag, tz: TZ }, now());

  let anna: TestUser;
  let bram: TestUser;
  let groepId: string;
  let doelId: string;

  beforeAll(async () => {
    anna = await createTestUser(`vloerleeg-anna-${naam}`);
    bram = await createTestUser(`vloerleeg-bram-${naam}`);

    const profiel = await adminDb()
      .from('profiles')
      .update({ week_start_day: startdag, tz: TZ })
      .eq('id', anna.id);
    if (profiel.error) throw new Error(`profiel: ${profiel.error.message}`);

    const g = await anna.db.rpc('create_group', { group_name: 'Vloer zonder plafond' });
    const uit = (g.data ?? {}) as { ok?: boolean; group?: { id: string; invite_code: string } };
    if (uit.ok !== true || !uit.group) throw new Error(`groep: ${JSON.stringify(g)}`);
    groepId = uit.group.id;

    const mee = await bram.db.rpc('join_group_with_code', { code: uit.group.invite_code });
    if (mee.error) throw new Error(`meedoen: ${mee.error.message}`);

    const doel = await anna.db
      .from('goals')
      .insert({
        owner_id: anna.id,
        title: 'Vloer zonder plafond',
        target_date: addDays(cyclus.startDate, 60),
        ritme: 'times_per_week',
      })
      .select('id')
      .single();
    if (doel.error) throw new Error(`doel: ${doel.error.message}`);
    doelId = doel.data.id;

    const link = await anna.db.from('goal_group_links').insert({ goal_id: doelId, group_id: groepId });
    if (link.error) throw new Error(`koppeling: ${link.error.message}`);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  const week = (dagen: Dagen) => ({
    goal_id: doelId,
    title: 'Hardlopen',
    cycle_start_date: cyclus.startDate,
    ...dagen,
  });

  /** Nul afvinkingen, plafond claimen, Bram keurt goed. Geeft terug wat er geboekt is. */
  async function puntenZonderAfvinking(weekId: string) {
    const vol = await anna.db
      .from('completions')
      .insert({
        weekly_goal_id: weekId,
        user_id: anna.id,
        achieved_level: 'ceiling',
        note: 'af',
        cycle_start_date: cyclus.startDate,
      })
      .select('id')
      .single();

    if (vol.data !== null) {
      const keur = await bram.db.from('completion_approvals').insert({
        completion_id: vol.data.id,
        group_id: groepId,
        approver_id: bram.id,
        subject_id: anna.id,
        status: 'approved',
      });
      if (keur.error) throw new Error(`goedkeuring: ${keur.error.message}`);
    }

    const uit = await adminDb()
      .from('points_ledger')
      .select('delta, reason')
      .eq('ref_type', 'weekly_goal')
      .eq('ref_id', weekId);
    if (uit.error) throw new Error(`boekingen: ${uit.error.message}`);
    return uit.data;
  }

  it(
    'vloer 3 zonder plafond levert zonder afvinking geen punt op, en wordt geweigerd',
    async () => {
      const poging = await anna.db
        .from('weekly_goals')
        .insert(week({ floor_days: 3, ceiling_days: null }))
        .select('id')
        .single();

      // ⚠️ Komt de rij er toch in, dan loopt de keten door: rood hoort te zeggen wat het kost.
      const geboekt = poging.data === null ? [] : await puntenZonderAfvinking(poging.data.id);
      expect(geboekt, 'een week met vloer 3 en nul afvinkingen leverde punten op').toEqual([]);

      expect(poging.error?.code).toBe('23514');
      expect(poging.error?.message).toContain('weekly_goals_dagen_geordend');
    },
    TEST_TIMEOUT,
  );
});
