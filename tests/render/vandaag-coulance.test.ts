// @vitest-environment jsdom
import { createElement, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t, tAantal } from '@/shared/i18n';
import { addDays, freezeNow, unfreezeNow, type Gebruikerscyclus, type IsoDate } from '@/shared/time';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De naad van QS8-806: het profiel gaat met zijn `created_at` de klok in.
 *
 * ⚠️ **Waarom deze test er is naast die van `shared/time` en `modules/goals`.**
 *    Die twee bewijzen dat de functies het account kúnnen meenemen. Ze bleven
 *    groen als het Vandaag-scherm er een vaste datum of een lege string in
 *    stopte — en dan zag een account van vijf minuten oud de kaart "Je vorige
 *    week loopt nog even door" gewoon weer. Onwrikbare regel 18, vraag 1: de
 *    test hoort óp de naad, niet alleen aan weerszijden ervan.
 *
 * ⚠️ Twee week-starts, elk op zijn eigen rollover plus vier uur (domeinregel 1).
 *
 * IJKING — met de hand, 23-11-2026, over deze test, `src/shared/time/cycle.test.ts`
 * en `src/modules/goals/cycles.test.ts` samen (57 tests):
 *   A  `tijdVan()` geeft een vaste oude datum door i.p.v. `profiel.created_at`
 *      -> rood: alleen de twee 'nieuw account'-gevallen hieronder; shared/time en
 *      goals blijven groen. Dat is de naad.
 *   B  `existedBeforeCycle()` met `<=` -> rood: (a) de grens.
 *   C  `existedBeforeCycle()` vergelijkt de UTC-datum -> rood: (a) en (c) middernacht.
 *   D  `existedBeforeCycle()` geeft altijd `true` -> rood: 7, in alle drie de bestanden.
 *   E  `afsluitbareCyclus()` negeert `sinds` -> rood: 4, in goals en hier.
 */

vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

/** De netwerkgrens: welke rijen er in de database staan, en wie er kijkt. */
const db = vi.hoisted(() => ({
  profiel: null as Record<string, unknown> | null,
  weekdoelen: [] as Record<string, unknown>[],
  checkins: [] as { weekly_goal_id: string; local_date: string }[],
}));

vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<typeof import('@/modules/auth')>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({ profiel: db.profiel }),
}));
vi.mock('@/modules/completions', async (echt) => ({
  ...(await echt<typeof import('@/modules/completions')>()),
  // Filtert op het gevraagde venster, zoals de query in `afvinken.ts` doet.
  fetchAfvinkingenPerWeekdoel: (c: Gebruikerscyclus) => {
    const perDoel = new Map<string, string[]>();
    for (const r of db.checkins) {
      if (r.local_date < c.startDate || r.local_date > c.endDate) continue;
      perDoel.set(r.weekly_goal_id, [...(perDoel.get(r.weekly_goal_id) ?? []), r.local_date]);
    }
    return Promise.resolve(perDoel);
  },
  fetchAfgevinktOp: () => Promise.resolve(new Set()),
  fetchBevestigingsstanden: () => Promise.resolve(new Map()),
  fetchDagzetten: () => Promise.resolve([]),
  bewijseisVoorDoel: () => Promise.resolve('none'),
}));
vi.mock('@/modules/goals', async (echt) => ({
  ...(await echt<typeof import('@/modules/goals')>()),
  fetchWeekdoelen: () => Promise.resolve(db.weekdoelen),
  fetchWachtendeWeken: () => Promise.resolve([]),
  fetchDoelStanden: () => Promise.resolve(new Map()),
  fetchDoelnamen: () => Promise.resolve(new Map()),
  fetchBadges: () => Promise.resolve([]),
  fetchDoorschuifbaar: () => Promise.resolve([]),
  fetchIngeschovenDezeCyclus: () => Promise.resolve(new Set()),
  fetchPuntenDezeWeek: () => Promise.resolve(0),
  fetchWeekpasVensters: () => Promise.resolve(new Map()),
  fetchAdempauzeRoutes: () => Promise.resolve(new Map()),
}));
vi.mock('@/modules/commitments', async (echt) => ({
  ...(await echt<typeof import('@/modules/commitments')>()),
  fetchGetuigenissen: () => Promise.resolve([]),
}));
vi.mock('@/modules/helden', async (echt) => ({
  ...(await echt<typeof import('@/modules/helden')>()),
  laatsteVerschijning: () => Promise.resolve(null),
}));

const { tijdVan } = await import('@/schermen/vandaag/tijd-vorm');
const { useVandaag } = await import('@/schermen/vandaag/useVandaag');
const { KaartenLijst } = await import('@/schermen/vandaag/delen');
const { WeekstrookBlok } = await import('@/schermen/vandaag/Weekstrook');

afterEach(() => {
  ruimAllesOp();
  unfreezeNow();
});

const gevallen = [
  // Maandag 23 november 2026, 05:00 in Amsterdam; de week begon om 00:00 lokaal.
  { naam: 'maandag', dag: 1, nu: '2026-11-23T04:00:00Z', vers: '2026-11-23T02:00:00Z', week: '2026-11-23', vorige: '2026-11-16' },
  // Zondag 22 november 2026, 05:00 in Amsterdam; de week begon om 00:00 lokaal.
  { naam: 'zondag', dag: 0, nu: '2026-11-22T04:00:00Z', vers: '2026-11-22T02:00:00Z', week: '2026-11-22', vorige: '2026-11-15' },
] as const;

const profiel = (dag: number, created_at: string) => ({ week_start_day: dag, tz: 'Europe/Amsterdam', created_at });

describe('Vandaag rekent met de aanmaakdatum van het account — QS8-806', () => {
  for (const g of gevallen) {
    it(`toont een nieuw account geen vorige week (startdag ${g.naam})`, () => {
      freezeNow(new Date(g.nu));
      const tijd = tijdVan(profiel(g.dag, g.vers));

      expect(tijd.coulance).toBe(false);
      expect(tijd.afTeSluitenStart).toBe(g.week);
      expect(tijd.afTeSluitenStart).toBe(tijd.cyclusStart);
    });

    it(`houdt de kaart voor een account van vóór de rollover (startdag ${g.naam})`, () => {
      freezeNow(new Date(g.nu));
      const tijd = tijdVan(profiel(g.dag, '2026-01-01T00:00:00Z'));

      expect(tijd.coulance).toBe(true);
      expect(tijd.afTeSluitenStart).toBe(g.vorige);
      expect(tijd.cyclusStart).toBe(g.week);
    });
  }

  it('geeft zonder profiel niets', () => {
    const tijd = tijdVan(null);
    expect(tijd.coulance).toBe(false);
    expect(tijd.afTeSluiten).toBeNull();
  });
});

/**
 * De kaarten van vorige week lezen de dagen van vorige week — QS8-942.
 *
 * ⚠️ De naad: `useVandaag()` kiest de weekdoelen, haalt de afvinkingen, en
 *    `KaartenLijst` geeft de week aan de dagstrook. Alleen de netwerkgrens is
 *    vervangen. De weekstrook erboven moet de lopende week blijven tonen.
 *
 * IJKING — met de hand, 22-12-2026, telkens één mutatie:
 *   A  `delen.tsx` geeft `v.cyclus.startDate` als `cyclusStart` -> rood: 2 (de kaart).
 *   B  `useAfvinkingen()` haalt de kaartdagen uit `cyclus` -> rood: 2 (de kaart).
 *   C  `Weekstrook` leest `v.afvinkingen` -> rood: 2 (de weekstrook).
 *   D  de cirkel staat er altijd -> rood: 4 (geen cirkel in de coulance).
 *   E  `ritmeStand()` toont "nog x dagen" ook na de week -> rood: 2.
 */
function Scherm() {
  const v = useVandaag();
  return createElement(Fragment, null, createElement(WeekstrookBlok, { v }), createElement(KaartenLijst, { v }));
}

const weekdoel = (start: string) => ({
  id: 'w1',
  goal_id: 'g1',
  title: 'Hardlopen',
  status: 'todo',
  floor_text: 'twee keer',
  ceiling_text: 'vijf keer',
  floor_days: 2,
  ceiling_days: 5,
  cycle_start_date: start,
});

const labels = () => [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'));

describe('een ritme-kaart in de coulance — QS8-942', () => {
  beforeEach(async () => {
    // jsdom kent geen `matchMedia`, en dan geeft react-native-web geen abonnement terug.
    const { AccessibilityInfo } = await import('react-native');
    vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  });

  for (const g of gevallen) {
    it(`toont de dagen van de week van het weekdoel (startdag ${g.naam})`, async () => {
      freezeNow(new Date(g.nu));
      db.profiel = profiel(g.dag, '2026-01-01T00:00:00Z');
      db.weekdoelen = [weekdoel(g.vorige)];
      const dagen = [g.vorige, addDays(g.vorige as IsoDate, 2)];
      db.checkins = dagen.map((local_date) => ({ weekly_goal_id: 'w1', local_date }));

      const scherm = await renderScherm(Scherm);
      await scherm.wacht();

      expect(scherm.tekst()).toContain(tAantal('ritme.dagen_gehaald', 5, { gehaald: 2, plafond: 5 }));
      for (const datum of dagen) expect(labels()).toContain(t('ritme.strook_af', { datum }));
      // De strook op de kaart is die van vorige week, niet de lopende.
      expect(labels()).toContain(t('ritme.strook_open', { datum: addDays(g.vorige as IsoDate, 6) }));
      expect(labels()).not.toContain(t('ritme.strook_open', { datum: g.week }));
    });
  }

  // Het label van de cirkel eindigt op zijn toestand, dus op het begin zoeken.
  const cirkel = () => labels().some((l) => l?.startsWith(t('ritme.vink_af_label', { titel: 'Hardlopen' })));
  const nogTotDeVloer = (aantal: number) => tAantal('ritme.vloer_nog_niet', aantal);

  for (const g of gevallen) {
    it(`heeft in de coulance geen dagcirkel en geen "nog x dagen" (startdag ${g.naam})`, async () => {
      freezeNow(new Date(g.nu));
      db.profiel = profiel(g.dag, '2026-01-01T00:00:00Z');
      db.weekdoelen = [weekdoel(g.vorige)];
      db.checkins = [{ weekly_goal_id: 'w1', local_date: g.vorige }];

      const scherm = await renderScherm(Scherm);
      await scherm.wacht();

      expect(scherm.tekst()).toContain('Hardlopen');
      expect(cirkel()).toBe(false);
      expect(scherm.tekst()).not.toContain(nogTotDeVloer(1));
      expect(scherm.tekst()).toContain(tAantal('ritme.dagen_gehaald', 5, { gehaald: 1, plafond: 5 }));
    });

    it(`houdt "Vloer gehaald" in de coulance (startdag ${g.naam})`, async () => {
      freezeNow(new Date(g.nu));
      db.profiel = profiel(g.dag, '2026-01-01T00:00:00Z');
      db.weekdoelen = [weekdoel(g.vorige)];
      db.checkins = [0, 1].map((n) => ({ weekly_goal_id: 'w1', local_date: addDays(g.vorige as IsoDate, n) }));

      const scherm = await renderScherm(Scherm);
      await scherm.wacht();

      expect(scherm.tekst()).toContain(t('ritme.vloer_gehaald'));
      expect(cirkel()).toBe(false);
    });

    it(`heeft in de lopende week wel cirkel en vloerregel (startdag ${g.naam})`, async () => {
      freezeNow(new Date(g.nu));
      // Een account van na de rollover heeft geen vorige week, dus geen coulance.
      db.profiel = profiel(g.dag, g.vers);
      db.weekdoelen = [weekdoel(g.week)];
      db.checkins = [];

      const scherm = await renderScherm(Scherm);
      await scherm.wacht();

      expect(cirkel()).toBe(true);
      expect(scherm.tekst()).toContain(nogTotDeVloer(2));
    });

    it(`zegt "1 dag" als er nog één dag tot de vloer is, QS8-985 (startdag ${g.naam})`, async () => {
      freezeNow(new Date(g.nu));
      db.profiel = profiel(g.dag, g.vers);
      db.weekdoelen = [weekdoel(g.week)];
      db.checkins = [{ weekly_goal_id: 'w1', local_date: g.week }];

      const scherm = await renderScherm(Scherm);
      await scherm.wacht();

      expect(scherm.tekst()).toContain('Nog 1 dag tot je vloer.');
    });
  }

  for (const g of gevallen) {
    // QS8-991: een vloer en geen plafond. De cirkel wordt nooit vol, want +2 is er niet te halen.
    it.each([
      [2, '2 dagen afgevinkt. Je vloer is 3.', 'Vloer nog niet gehaald.'],
      [3, '3 dagen afgevinkt. Je vloer is 3.', 'Vloer gehaald: je week telt.'],
      [7, '7 dagen afgevinkt. Je vloer is 3.', 'Vloer gehaald: je week telt.'],
    ])(`telt zonder plafond %s dagen tegen de vloer (startdag ${g.naam})`, async (aantal, tekst, stand) => {
      freezeNow(new Date(g.nu));
      db.profiel = profiel(g.dag, g.vers);
      db.weekdoelen = [{ ...weekdoel(g.week), floor_days: 3, ceiling_days: null }];
      db.checkins = Array.from({ length: aantal }, (_, n) => ({
        weekly_goal_id: 'w1',
        local_date: addDays(g.week as IsoDate, n),
      }));

      const scherm = await renderScherm(Scherm);
      await scherm.wacht();

      expect(scherm.tekst()).toContain(tekst);
      expect(document.querySelector('[role="checkbox"]')?.getAttribute('aria-label')).toContain(stand);
      expect(scherm.tekst().includes(nogTotDeVloer(1))).toBe(aantal === 2);
      expect(scherm.tekst().includes(t('ritme.vloer_gehaald'))).toBe(aantal >= 3);
      expect(scherm.tekst()).not.toContain(t('ritme.plafond_gehaald'));
    });
  }

  for (const g of gevallen) {
    it(`houdt de weekstrook op de lopende week (startdag ${g.naam})`, async () => {
      freezeNow(new Date(g.nu));
      db.profiel = profiel(g.dag, '2026-01-01T00:00:00Z');
      db.weekdoelen = [weekdoel(g.vorige)];
      db.checkins = [{ weekly_goal_id: 'w2', local_date: g.week }];

      const scherm = await renderScherm(Scherm);
      await scherm.wacht();

      expect(labels().filter((l) => l?.includes(t('weekstrook.dag_actief')))).toHaveLength(1);
      expect(scherm.tekst()).not.toContain(t('weekstrook.leeg'));
    });
  }
});
