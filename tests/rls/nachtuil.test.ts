import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, nachtuilVenster, type UserClock } from '../../src/shared/time';
import { utcFromZoned } from '../../src/shared/time/zoned';

import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

/**
 * De nachtuilvraag op de naad met de database — QS8-930.
 *
 * ⚠️ **De belofte is een eigenschap van het geheel.** `nachtuilVenster()` zegt
 *    welke dag gisteren is en in welke week die valt; de trigger
 *    `afvinking_binnen_de_cyclus()` (0140) beslist of een afvinking op die dag bij
 *    dat weekdoel mag. Klopt het eerste en weigert het tweede, dan vraagt de app
 *    "heb je gisteren nog iets gedaan?" en wordt het antwoord geweigerd. Geen van
 *    beide is dan kapot; alleen de naad.
 *
 * ⚠️ Twee tijdzones en twee weekstarts, en telkens de ochtend na de weekwissel:
 *    het geval waarin gisteren in de vorige week valt.
 *
 * ⚠️ **Geen punt.** Gisteren afvinken boekt niets in `points_ledger`; punten
 *    ontstaan pas bij afronden en goedkeuren. De laatste toets houdt dat vast.
 *
 * IJKING — met de hand gedraaid op 22-12-2026, tegen de lokale stack:
 *   in `afvinking_binnen_de_cyclus()` de bovengrens `start_datum + 6` naar `+ 5`
 *   → 2 rood: 'gisteren vinkt af op het weekdoel van gisterens week', voor
 *     beide gevallen. De laatste dag van de week is precies de nachtuildag.
 */

const TIMEOUT = 60_000;

interface Geval {
  readonly naam: string;
  readonly klok: UserClock;
  readonly at: Date;
}

// Weken ver in het verleden, zodat niets hiervan elders meetelt.
const GEVALLEN: readonly Geval[] = [
  {
    naam: 'Amsterdam, weekstart maandag, maandag 05:00',
    klok: { weekStartDay: 1, tz: 'Europe/Amsterdam' },
    at: utcFromZoned('Europe/Amsterdam', 2024, 2, 12, 5, 0),
  },
  {
    naam: 'Los Angeles, weekstart zondag, zondag 07:30',
    klok: { weekStartDay: 0, tz: 'America/Los_Angeles' },
    at: utcFromZoned('America/Los_Angeles', 2024, 2, 11, 7, 30),
  },
];

let eigenaar: TestUser;
let goalId: string;

async function ritmeWeek(start: string): Promise<string> {
  const rij = await adminDb()
    .from('weekly_goals')
    .insert({ goal_id: goalId, title: `NACHTUIL ${start}`, cycle_start_date: start, floor_days: 1, ceiling_days: 5 })
    .select('id')
    .single();
  if (rij.error || rij.data === null) throw new Error(`weekdoel: ${rij.error?.message}`);
  return rij.data.id;
}

describe.skipIf(!rlsTestsConfigured)('de nachtuilvraag en de afvinkgrens', () => {
  beforeAll(async () => {
    eigenaar = await createTestUser('nachtuil');
    const doel = await adminDb()
      .from('goals')
      .insert({ owner_id: eigenaar.id, title: 'NACHTUIL proefdoel', target_date: '2030-01-01', ritme: 'daily' })
      .select('id')
      .single();
    if (doel.error || doel.data === null) throw new Error(`doel: ${doel.error?.message}`);
    goalId = doel.data.id;
  }, TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, TIMEOUT);

  it.each(GEVALLEN)('gisteren vinkt af op het weekdoel van gisterens week ($naam)', async (g) => {
    const v = nachtuilVenster(g.klok, g.at);
    expect(v?.vorigeCyclus).toBe(true);
    if (v === null) return;

    const week = await ritmeWeek(v.cyclusVanGisteren.startDate);
    const uit = await eigenaar.db.from('day_checkins').insert({ weekly_goal_id: week, local_date: v.gisteren });

    expect(uit.error).toBeNull();
  }, TIMEOUT);

  it.each(GEVALLEN)('en niet op het weekdoel van de nieuwe week ($naam)', async (g) => {
    const v = nachtuilVenster(g.klok, g.at);
    if (v === null) throw new Error('verwacht een nachtuilvenster');

    const nieuw = await ritmeWeek(addDays(v.cyclusVanGisteren.endDate, 1));
    const uit = await eigenaar.db.from('day_checkins').insert({ weekly_goal_id: nieuw, local_date: v.gisteren });

    expect(uit.error?.code).toBe('23514');
  }, TIMEOUT);

  it('afvinken boekt geen punt', async () => {
    const punten = await adminDb().from('points_ledger').select('id').eq('user_id', eigenaar.id);
    expect(punten.error).toBeNull();
    expect(punten.data).toEqual([]);
  }, TIMEOUT);
});

