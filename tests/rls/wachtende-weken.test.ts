/**
 * Een ingediende week raakt niet weg als je je startdag verzet of als ze voorbij is — QS8-1011.
 *
 * ⚠️ **De naad, met de functies van de app zelf** (de vorm van `doorloop.test.ts`): `zetWeekStartdag()` verzet de dag,
 *    `beoordeel()` stelt de vraag, `fetchWeekdoelen()` is de gewone lijst en `fetchWachtendeWeken()` het blok eronder.
 *    De belofte is niet "de query filtert goed" maar: **elke eigen week die op een buddy wacht staat op precies één
 *    plek, en van daaruit komen de punten alsnog.**
 *
 * ⚠️ Beide richtingen en twee weekstarts (domeinregel 1): een startdag die later valt en een die eerder valt geven een
 *    andere afgesloten week, en alleen samen bewijzen ze dat het blok niet op één datum leunt.
 *
 * IJKING: zie `docs/decisions/2026-12-23-een-ingediende-week-blijft-in-beeld.md`.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { closableUserCycleSince, localDateIn, now, addDays, weekdayOf, type IsoDate, type UserClock } from '../../src/shared/time';

import { datumOver } from './datums';
import {
  adminDb,
  createTestUser,
  koppelDoel,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { proefCode } from './proefid';

const OPZET_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;
const TZ = 'Europe/Amsterdam';

let actief: TestUser | null = null;

vi.mock('../../src/lib/supabase', () => ({
  supabase: () => {
    if (actief === null) throw new Error('wachtende-weken: er is geen actieve gebruiker gezet');
    return actief.db;
  },
}));

async function als<T>(wie: TestUser, stap: () => Promise<T>): Promise<T> {
  const vorige = actief;
  actief = wie;
  try {
    return await stap();
  } finally {
    actief = vorige;
  }
}

function moet<T>(uit: { data: T; error: { message: string } | null }, wat: string): NonNullable<T> {
  if (uit.error || uit.data === null || uit.data === undefined) throw new Error(`${wat}: ${uit.error?.message ?? 'geen rij'}`);
  return uit.data;
}

const vandaag = localDateIn(TZ, now());
/** De klok van iemand wiens week `dagen` geleden begon. */
const klokVan = (dagen: number): UserClock => ({ weekStartDay: weekdayOf(addDays(vandaag, -dagen)), tz: TZ as never });

interface Proef {
  readonly eigenaar: TestUser;
  readonly buddy: TestUser;
  readonly doelId: string;
  readonly groepId: string;
  readonly weekId: string;
  readonly voltooiingId: string;
  /** De startdatum waarop de week is ingediend. */
  readonly start: IsoDate;
}

/** Eigenaar en buddy in één groep, een gekoppeld doel, en een week die via `rondAf()` is ingediend. */
async function proef(naam: string, nr: number, begonnen: number): Promise<Proef> {
  const { rondAf } = await import('../../src/modules/completions');
  const [eigenaar, buddy] = [await createTestUser(`${naam}-eig`), await createTestUser(`${naam}-bud`)];
  const start = addDays(vandaag, -begonnen);
  const db = adminDb();

  const profiel = await db.from('profiles').update({ tz: TZ, week_start_day: weekdayOf(start) }).in('id', [eigenaar.id, buddy.id]);
  if (profiel.error) throw new Error(profiel.error.message);

  const doel = moet(
    await db.from('goals').insert({ owner_id: eigenaar.id, title: 'Doel', target_date: datumOver(300) }).select('id').single(),
    'doel',
  );
  const groep = moet(
    await db.from('groups').insert({ name: 'G', created_by: buddy.id, invite_code: proefCode(naam.slice(0, 2), nr) }).select('id').single(),
    'groep',
  );
  registreerGroep(groep.id);
  const lid = await db.from('group_members').upsert(
    [
      { group_id: groep.id, user_id: buddy.id, role: 'admin' as const, status: 'active' as const },
      { group_id: groep.id, user_id: eigenaar.id, role: 'member' as const, status: 'active' as const },
    ],
    { onConflict: 'group_id,user_id' },
  );
  if (lid.error) throw new Error(lid.error.message);
  const koppel = await koppelDoel(db, { goal_id: doel.id, group_id: groep.id });
  if (koppel.error) throw new Error(koppel.error.message);

  const week = moet(
    await db.from('weekly_goals').insert({ goal_id: doel.id, title: 'Week', cycle_start_date: start }).select('id').single(),
    'week',
  );
  const af = await als(eigenaar, () => rondAf(week.id, eigenaar.id, { achieved_level: 'ceiling', note: 'Klaar' }));
  if (!af.ok) throw new Error(`afronden: ${af.melding}`);

  return { eigenaar, buddy, doelId: doel.id, groepId: groep.id, weekId: week.id, voltooiingId: af.waarde.id, start };
}

/** Wat Vandaag toont: de gewone lijst, en het blok eronder dat die lijst overslaat. */
async function inBeeld(wie: TestUser, klok: UserClock) {
  const { fetchWachtendeWeken, fetchWeekdoelen } = await import('../../src/modules/goals');
  const lijst = await als(wie, () => fetchWeekdoelen(wie.id, closableUserCycleSince(klok, now(), '2020-01-01T00:00:00Z')));
  const blok = await als(wie, () => fetchWachtendeWeken(wie.id, lijst.map((w) => w.id)));
  return { lijst: lijst.map((w) => w.id), blok: blok.map((w) => w.id) };
}

async function stel(p: Proef, status: 'more_info' | 'approved', voltooiing = p.voltooiingId) {
  const { beoordeel } = await import('../../src/modules/completions');
  const uit = await als(p.buddy, () =>
    beoordeel(voltooiing, p.groepId, p.buddy.id, { status, comment: status === 'more_info' ? 'Hoe ging het?' : null }),
  );
  if (!uit.ok) throw new Error(`oordeel: ${uit.melding}`);
  return uit.waarde;
}

/** Van `vanaf` dagen geleden naar `naar` dagen geleden: de ene schuift de startdag op, de andere zet hem terug. */
const wissels = [
  { naam: 'naar een latere dag', nr: 1, vanaf: 3, naar: 1 },
  { naam: 'naar een eerdere dag', nr: 2, vanaf: 1, naar: 4 },
] as const;

describe.runIf(rlsTestsConfigured)('een ingediende week blijft te beantwoorden — QS8-1011', () => {
  const proeven = new Map<number, Proef>();

  beforeAll(async () => {
    for (const w of wissels) proeven.set(w.nr, await proef(`ww${w.nr}`, w.nr, w.vanaf));
  }, OPZET_TIMEOUT);

  afterAll(async () => {
    actief = null;
    await removeTestUsers();
  }, OPZET_TIMEOUT);

  for (const w of wissels) {
    it(`na het verzetten ${w.naam}: vraag, antwoord, goedkeuring, punten`, async () => {
      const { zetWeekStartdag } = await import('../../src/modules/auth/profile');
      const { dienOpnieuwIn, fetchVragen } = await import('../../src/modules/completions');
      const p = proeven.get(w.nr)!;

      // Vóór de wissel staat de week in de gewone lijst, en dus niet in het blok.
      const eerst = await inBeeld(p.eigenaar, klokVan(w.vanaf));
      expect(eerst).toEqual({ lijst: [p.weekId], blok: [] });

      const verzet = await als(p.eigenaar, () => zetWeekStartdag(p.eigenaar.id, klokVan(w.vanaf), klokVan(w.naar).weekStartDay));
      expect(verzet.ok, verzet.ok ? '' : verzet.melding).toBe(true);
      await stel(p, 'more_info');

      const daarna = await inBeeld(p.eigenaar, klokVan(w.naar));
      expect(daarna).toEqual({ lijst: [], blok: [p.weekId] });
      expect((await als(p.eigenaar, () => fetchVragen(p.weekId))).map((v) => v.comment)).toEqual(['Hoe ging het?']);

      const opnieuw = await als(p.eigenaar, () => dienOpnieuwIn(p.weekId, 'ceiling', 'Vier keer gelopen'));
      if (!opnieuw.ok) throw new Error(opnieuw.melding);
      // Zolang er niet beslist is blijft ze staan.
      expect((await inBeeld(p.eigenaar, klokVan(w.naar))).blok).toEqual([p.weekId]);

      await stel(p, 'approved', opnieuw.waarde);
      expect((await inBeeld(p.eigenaar, klokVan(w.naar))).blok).toEqual([]);

      const punten = moet(await adminDb().from('points_ledger').select('delta').eq('user_id', p.eigenaar.id), 'punten');
      expect(punten.reduce((som, r) => som + r.delta, 0)).toBe(2);
      const reeks = moet(await adminDb().from('user_streaks').select('current_streak').eq('goal_id', p.doelId).single(), 'reeks');
      expect(reeks.current_streak).toBe(1);
    }, TEST_TIMEOUT);
  }

  it('toont een week weer als de buddy zijn goedkeuring intrekt', async () => {
    const { trekGoedkeuringIn } = await import('../../src/modules/completions');
    const p = await proef('wi', 3, 2);
    const oordeel = await stel(p, 'approved');
    // De klok staat al op een andere startdag: de gewone lijst vraagt deze week niet op.
    expect(await inBeeld(p.eigenaar, klokVan(0))).toEqual({ lijst: [], blok: [] });

    const terug = await als(p.buddy, () => trekGoedkeuringIn(oordeel));
    expect(terug.ok, terug.ok ? '' : terug.melding).toBe(true);
    expect(await inBeeld(p.eigenaar, klokVan(0))).toEqual({ lijst: [], blok: [p.weekId] });
  }, TEST_TIMEOUT);

  it('toont voorbije weken, nieuwste eerst, en alleen wat wacht', async () => {
    const p = await proef('wv', 4, 2);
    const rijen = [
      { dagen: 21, status: 'pending' as const },
      { dagen: 14, status: 'pending' as const },
      { dagen: 7, status: 'approved' as const },
      { dagen: 28, status: 'missed' as const },
    ];
    const ids = moet(
      await adminDb()
        .from('weekly_goals')
        .insert(rijen.map((r) => ({ goal_id: p.doelId, title: `-${r.dagen}`, status: r.status, cycle_start_date: addDays(p.start, -r.dagen) })))
        .select('id, title'),
      'oude weken',
    );
    const id = (titel: string) => ids.find((r) => r.title === titel)!.id;

    expect(await inBeeld(p.eigenaar, klokVan(2))).toEqual({ lijst: [p.weekId], blok: [id('-14'), id('-21')] });
  }, TEST_TIMEOUT);

  it('toont nooit de week van een groepsgenoot, al mag je die wel lezen', async () => {
    const { fetchWachtendeWeken } = await import('../../src/modules/goals');
    const p = await proef('wg', 5, 2);

    // Zonder deze regel bewijst de lege lijst alleen dat RLS de rij verbergt.
    const leesbaar = await p.buddy.db.from('weekly_goals').select('id').eq('id', p.weekId);
    expect(leesbaar.data).toHaveLength(1);

    expect(await als(p.buddy, () => fetchWachtendeWeken(p.buddy.id, []))).toEqual([]);
    expect((await als(p.eigenaar, () => fetchWachtendeWeken(p.eigenaar.id, []))).map((w) => w.id)).toEqual([p.weekId]);
  }, TEST_TIMEOUT);
});
