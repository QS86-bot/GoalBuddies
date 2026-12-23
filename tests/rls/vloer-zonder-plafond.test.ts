/**
 * Een vloer in dagen zonder plafond wordt op de vloer beoordeeld — QS8-991, migratie 0391.
 *
 * ⚠️⚠️ **De belofte is de geboekte punt en niet de foutcode.** 📏 Tot 0391 liet `weekly_goals_dagen_geordend` "vloer 3,
 *    plafond leeg" door, want `null between 1 and 7` is NULL en een CHECK keurt NULL goed. `niveau_uit_dagen()` keek
 *    alleen naar `ceiling_days`: nul afvinkingen, plafond claimen, goedkeuren, +2. Elk onderdeel was los verdedigbaar;
 *    het gat zat ertussen. Daarom loopt de keten hier door tot in `points_ledger`, met echte JWT's en twee week-starts.
 *
 * IJKING: zie de tabel in `docs/decisions/2026-12-23-een-vloer-zonder-plafond.md`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, now, userCycle } from '../../src/shared/time';
import { adminDb, createTestUser, koppelDoel, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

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

    const link = await koppelDoel(anna.db, { goal_id: doelId, group_id: groepId });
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

  async function maakWeek(dagen: Dagen): Promise<string> {
    const uit = await anna.db.from('weekly_goals').insert(week(dagen)).select('id').single();
    if (uit.error) throw new Error(`weekdoel: ${uit.error.message}`);
    return uit.data.id;
  }

  /** ⚠️ Als service_role: de hele week, los van welke dag het vandaag is (QS8-944 weigert een dag in de toekomst). */
  async function vink(weekId: string, aantal: number): Promise<void> {
    if (aantal === 0) return;
    const rijen = Array.from({ length: aantal }, (_, i) => ({
      weekly_goal_id: weekId,
      local_date: addDays(cyclus.startDate, i),
    }));
    const uit = await adminDb().from('day_checkins').insert(rijen);
    if (uit.error) throw new Error(`afvinken: ${uit.error.message}`);
  }

  /** `wie` claimt het plafond van deze week. */
  const claimPlafond = (weekId: string, wie: TestUser) =>
    wie.db
      .from('completions')
      .insert({
        weekly_goal_id: weekId,
        user_id: wie.id,
        achieved_level: 'ceiling',
        note: 'af',
        cycle_start_date: cyclus.startDate,
      })
      .select('id, achieved_level')
      .single();

  async function bramKeurtGoed(completionId: string): Promise<void> {
    const keur = await bram.db.from('completion_approvals').insert({
      completion_id: completionId,
      group_id: groepId,
      approver_id: bram.id,
      subject_id: anna.id,
      status: 'approved',
    });
    if (keur.error) throw new Error(`goedkeuring: ${keur.error.message}`);
  }

  async function boekingen(weekId: string) {
    const uit = await adminDb()
      .from('points_ledger')
      .select('delta, reason')
      .eq('ref_type', 'weekly_goal')
      .eq('ref_id', weekId);
    if (uit.error) throw new Error(`boekingen: ${uit.error.message}`);
    return uit.data;
  }

  it.each([0, 2])(
    'vloer 3 en %s dagen: niets in te dienen en geen punt',
    async (dagen) => {
      const id = await maakWeek({ floor_days: 3, ceiling_days: null });
      await vink(id, dagen);

      const poging = await claimPlafond(id, anna);
      // ⚠️ Lukt het indienen toch, dan loopt de keten door: rood hoort te zeggen wat het kost.
      if (poging.data !== null) await bramKeurtGoed(poging.data.id);

      expect(await boekingen(id), `vloer 3 en ${dagen} dagen leverde punten op`).toEqual([]);
      expect(poging.error?.code).toBe('23514');
      expect(poging.error?.message).toContain(`${dagen} van de 3 dagen`);
    },
    TEST_TIMEOUT,
  );

  it.each([3, 7])(
    'vloer 3 en %s dagen: +1, ook als de client het plafond claimt',
    async (dagen) => {
      const id = await maakWeek({ floor_days: 3, ceiling_days: null });
      await vink(id, dagen);

      const vol = await claimPlafond(id, anna);
      if (vol.error) throw new Error(`voltooiing: ${vol.error.message}`);
      expect(vol.data.achieved_level).toBe('floor');

      await bramKeurtGoed(vol.data.id);
      expect(await boekingen(id)).toEqual([{ delta: 1, reason: 'completion_approved_floor' }]);
    },
    TEST_TIMEOUT,
  );

  /** ⚠️ Domeinregel 7: een before-trigger antwoordt vóór de policy. QS8-983 dicht dit voor elke week; hier de nieuwe vorm. */
  it(
    'vertelt een groepsgenoot niet hoeveel dagen er afgevinkt zijn',
    async () => {
      const id = await maakWeek({ floor_days: 3, ceiling_days: null });
      await vink(id, 2);

      const poging = await claimPlafond(id, bram);
      expect(poging.error?.code).toBe('42501');
      expect(poging.error?.message).not.toContain('dagen');
    },
    TEST_TIMEOUT,
  );

  it.each<[number | null, number | null, boolean]>([
    [null, null, true],
    [1, null, true],
    [7, null, true],
    [null, 7, true],
    [3, 5, true],
    [4, 4, true],
    // 📏 De CHECK van 0140 liet de eerste twee door: NULL telt in een CHECK als waar.
    [8, null, false],
    [99, null, false],
    [0, null, false],
    [null, 0, false],
    [null, 8, false],
    [5, 4, false],
  ])(
    'vloer %s en plafond %s: toegestaan is %s',
    async (floor_days, ceiling_days, mag) => {
      const uit = await anna.db.from('weekly_goals').insert(week({ floor_days, ceiling_days })).select('id');
      expect(uit.error?.code ?? null).toBe(mag ? null : '23514');
      if (!mag) expect(uit.error?.message).toContain('weekly_goals_dagen_geordend');
    },
    TEST_TIMEOUT,
  );

  it(
    'telt in het puntenplafond van het doel voor 1, en een week met plafond voor 2',
    async () => {
      const doel = await anna.db
        .from('goals')
        .insert({ owner_id: anna.id, title: 'Puntenplafond', target_date: addDays(cyclus.startDate, 60) })
        .select('id')
        .single();
      if (doel.error) throw new Error(`doel: ${doel.error.message}`);

      const maximumNa = async (dagen: Dagen) => {
        const uit = await anna.db.from('weekly_goals').insert({ ...week(dagen), goal_id: doel.data.id });
        if (uit.error) throw new Error(`weekdoel: ${uit.error.message}`);
        // Sinds 0420 (QS8-1040) bij het lezen geteld, in de view van de eigenaar.
        const rij = await anna.db.from('mijn_doelvelden').select('max_points').eq('id', doel.data.id).single();
        if (rij.error) throw new Error(`doel lezen: ${rij.error.message}`);
        return rij.data.max_points;
      };

      expect(await maximumNa({ floor_days: 3, ceiling_days: null })).toBe(1);
      expect(await maximumNa({ floor_days: 3, ceiling_days: 5 })).toBe(3);
      expect(await maximumNa({ floor_days: null, ceiling_days: null })).toBe(5);

      // ⚠️ Geen client mag de dagen bijwerken; verandert er toch iets, dan volgt de som.
      const plafondWeg = await adminDb().from('weekly_goals').update({ ceiling_days: null }).eq('goal_id', doel.data.id).eq('ceiling_days', 5).select('id');
      expect(plafondWeg.data).toHaveLength(1);
      const na = await anna.db.from('mijn_doelvelden').select('max_points').eq('id', doel.data.id).single();
      expect(na.data?.max_points).toBe(4);
    },
    TEST_TIMEOUT,
  );
});
