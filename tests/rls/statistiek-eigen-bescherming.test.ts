/**
 * De eigen weekkalender leest alleen jouw eigen beschermde weken — QS8-936.
 *
 * ⚠️ **Dit is het verschil met `completions`.** `completions_select` laat een groepsgenoot andermans rijen
 *    wél lezen (hij moet kunnen goedkeuren); `breathers_select` (0307) en `week_pass_events_select` doen dat
 *    niet. Een weekpas of adempauze is het privé spoor van een gemiste week (domeinregel 7), dus ook zonder
 *    `user_id`-filter krijgt een groepsgenoot hier nul rijen. Wordt dat ooit anders, dan is deze test het alarm.
 *
 * ⚠️ **De naadtest staat onderaan:** de rijen die PostgREST echt teruggeeft gaan ongewijzigd naar
 *    `weekkalender()`. Een gewijzigde kolomnaam of datumvorm wordt hier rood en niet pas op het scherm.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { weekkalender } from '../../src/schermen/statistiek/weekkalender-vorm';
import { addDays, userCycle, type IsoDate } from '../../src/shared/time';
import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

const SETUP_TIMEOUT = 240_000;
const KLOK = { weekStartDay: 1, tz: 'Europe/Amsterdam' } as const;

describe.skipIf(!rlsTestsConfigured)('QS8-936 — de kalender leest alleen eigen bescherming', () => {
  let anna: TestUser;
  let bram: TestUser;
  let carla: TestUser;
  let pauzeStart: IsoDate;
  let pasWeek: IsoDate;

  const pauzes = (wie: TestUser, van: string) =>
    wie.db.from('breathers').select('starts_cycle,ends_cycle').eq('user_id', van).order('starts_cycle', { ascending: false }).range(0, 499);
  const passen = (wie: TestUser, van: string) =>
    wie.db
      .from('week_pass_events')
      .select('cycle_start_date')
      .eq('user_id', van)
      .eq('event', 'spent')
      .order('cycle_start_date', { ascending: false })
      .range(0, 499);

  beforeAll(async () => {
    [anna, bram, carla] = await Promise.all([
      createTestUser('qs936-anna'),
      createTestUser('qs936-bram'),
      createTestUser('qs936-carla'),
    ]);
    const groep = await anna.db.rpc('create_group', { group_name: 'Beschermingsproef' });
    const uit = (groep.data ?? {}) as { ok?: boolean; group?: { id: string; invite_code: string } };
    if (groep.error || uit.ok !== true || uit.group === undefined) throw new Error(`groep: ${groep.error?.message ?? 'geen groep'}`);
    registreerGroep(uit.group.id);
    const mee = await bram.db.rpc('join_group_with_code', { code: uit.group.invite_code });
    if (mee.error) throw new Error(`lid worden: ${mee.error.message}`);

    const huidige = userCycle(KLOK, new Date());
    pauzeStart = addDays(huidige.startDate, -14);
    pasWeek = addDays(huidige.startDate, -28);
    const doel = await anna.db
      .from('goals')
      .insert({ owner_id: anna.id, title: 'Beschermingsdoel', target_date: addDays(huidige.startDate, 90) })
      .select('id')
      .single();
    if (doel.error || doel.data === null) throw new Error(`doel: ${doel.error?.message}`);
    // ⚠️ Via `adminDb()`: dit bestand toetst wie de rij mag lézen, niet de schrijfroute.
    const p = await adminDb()
      .from('breathers')
      .insert({ user_id: anna.id, goal_id: doel.data.id, starts_cycle: pauzeStart, ends_cycle: addDays(pauzeStart, 7) });
    if (p.error) throw new Error(`pauze: ${p.error.message}`);
    const w = await adminDb()
      .from('week_pass_events')
      .insert({ user_id: anna.id, goal_id: doel.data.id, event: 'spent', cycle_start_date: pasWeek });
    if (w.error) throw new Error(`pas: ${w.error.message}`);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('de eigenaar krijgt haar eigen pauze en haar verbruikte pas', async () => {
    expect((await pauzes(anna, anna.id)).data).toHaveLength(1);
    expect((await passen(anna, anna.id)).data).toHaveLength(1);
  });

  it('een groepsgenoot krijgt met Annas id nul rijen en geen fout, ook zonder filter van zijn kant', async () => {
    for (const lees of [pauzes, passen]) {
      const { data, error } = await lees(bram, anna.id);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
  });

  it('een niet-lid krijgt hetzelfde nul rijen', async () => {
    for (const lees of [pauzes, passen]) {
      const { data, error } = await lees(carla, anna.id);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
  });

  it('NAAD: de rijen uit PostgREST maken, ongewijzigd, de juiste weken beschermd', async () => {
    const [p, w] = await Promise.all([pauzes(anna, anna.id), passen(anna, anna.id)]);
    const huidige = userCycle(KLOK, new Date());
    const eerste = userCycle(KLOK, new Date(Date.now() - 60 * 86_400_000));
    const cellen = weekkalender(KLOK, eerste, huidige, [], { pauzes: p.data ?? [], passen: w.data ?? [] });
    const beschermd = cellen.filter((c) => c.staat === 'beschermd').map((c) => c.start);
    expect(beschermd).toContain(pauzeStart);
    expect(beschermd).toContain(pasWeek);
  });
});
