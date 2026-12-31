// @vitest-environment jsdom
import { createElement, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { opmaaktaal, t, tAantal } from '@/shared/i18n';
import { addDays, freezeNow, toonDatum, unfreezeNow, type Gebruikerscyclus, type IsoDate } from '@/shared/time';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Kop, zin en kaart van Vandaag noemen dezelfde week, ook in de coulance — QS8-1100.
 *
 * Besluit Quinten (31-12-2026, optie 1): in de coulance blijft de kop "Week van …" de vorige week tonen, net als de
 * kaarten, en valt het duwtje weg. Dat telde de dagen van de lopende week ("Nog 7 dagen in je week").
 *
 * ⚠️ **De naad, en niet de onderdelen.** `weekregel()`, `DuwtjeRegel` en `KaartenLijst` krijgen hier allemaal dezelfde
 *    `useVandaag()`, en alleen de netwerkgrens is vervangen. Elk onderdeel kon apart kloppen terwijl ze samen twee
 *    weken noemden; dat was de fout.
 *
 * ⚠️ Twee week-starts (domeinregel 1), elk vier uur na zijn eigen weekwissel, en elk ook buiten de coulance: daar
 *    blijft het duwtje staan.
 *
 * IJKING — met de hand, 31-12-2026, telkens één mutatie:
 *   A  `DuwtjeRegel` zonder `v.coulance` -> rood: 2 (de zin in de coulance).
 *   B  `weekregel()` leest `v.cyclus` in plaats van `v.afTeSluiten` -> rood: 2 (de kop in de coulance).
 *   C  `DuwtjeRegel` geeft altijd `null` -> rood: 2 (buiten de coulance).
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

const { Text } = await import('react-native');
const { useVandaag } = await import('@/schermen/vandaag/useVandaag');
const { KaartenLijst } = await import('@/schermen/vandaag/delen');
const { DuwtjeRegel } = await import('@/schermen/vandaag/DuwtjeRegel');
const { weekregel } = await import('@/schermen/vandaag/kop-vorm');

afterEach(() => {
  ruimAllesOp();
  unfreezeNow();
});

const gevallen = [
  // Maandag 23 november 2026, 05:00 in Amsterdam; de week begon om 00:00 lokaal.
  { naam: 'maandag', dag: 1, nu: '2026-11-23T04:00:00Z', vers: '2026-11-23T02:00:00Z', week: '2026-11-23', vorige: '2026-11-16' },
  // Donderdag 31 december 2026, 05:00 in Amsterdam: het geval van de live meting.
  { naam: 'donderdag', dag: 4, nu: '2026-12-31T04:00:00Z', vers: '2026-12-31T02:00:00Z', week: '2026-12-31', vorige: '2026-12-24' },
] as const;

const profiel = (dag: number, created_at: string) => ({ week_start_day: dag, tz: 'Europe/Amsterdam', created_at });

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

/** Elke zin die het duwtje kan zeggen (`duwtje-vorm.ts`), voor elk aantal dagen. */
const duwtjes = () => [
  t('duwtje.vloer_genoeg'),
  t('duwtje.klein_beginnen'),
  t('duwtje.tien_minuten'),
  t('duwtje.een_ding'),
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => tAantal('duwtje.dagen_over', n, { n })),
];

const kopVoor = (start: string) => t('vandaag.eyebrow_week', { datum: toonDatum(start as IsoDate, opmaaktaal()) });
const labels = () => [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'));

/** De week van de kaart: de strook op de kaart eindigt op de laatste dag van die week. */
const kaartweek = (start: string) => labels().includes(t('ritme.strook_open', { datum: addDays(start as IsoDate, 6) }));

function Scherm() {
  const v = useVandaag();
  return createElement(
    Fragment,
    null,
    createElement(Text, null, weekregel(v)),
    createElement(DuwtjeRegel, { v }),
    createElement(KaartenLijst, { v }),
  );
}

describe('kop, zin en kaart op Vandaag — QS8-1100', () => {
  beforeEach(async () => {
    // jsdom kent geen `matchMedia`, en dan geeft react-native-web geen abonnement terug.
    const { AccessibilityInfo } = await import('react-native');
    vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  });

  for (const g of gevallen) {
    it(`noemen in de coulance alle drie de vorige week (startdag ${g.naam})`, async () => {
      freezeNow(new Date(g.nu));
      db.profiel = profiel(g.dag, '2026-01-01T00:00:00Z');
      db.weekdoelen = [weekdoel(g.vorige)];
      db.checkins = [];

      const scherm = await renderScherm(Scherm);
      await scherm.wacht();

      expect(scherm.tekst()).toContain(kopVoor(g.vorige));
      expect(scherm.tekst()).not.toContain(kopVoor(g.week));
      expect(kaartweek(g.vorige)).toBe(true);
      expect(kaartweek(g.week)).toBe(false);
      for (const zin of duwtjes()) expect(scherm.tekst()).not.toContain(zin);
    });

    it(`noemen buiten de coulance alle drie de lopende week (startdag ${g.naam})`, async () => {
      freezeNow(new Date(g.nu));
      // Een account van na de weekwissel heeft geen vorige week, dus geen coulance.
      db.profiel = profiel(g.dag, g.vers);
      db.weekdoelen = [weekdoel(g.week)];
      db.checkins = [];

      const scherm = await renderScherm(Scherm);
      await scherm.wacht();

      expect(scherm.tekst()).toContain(kopVoor(g.week));
      expect(kaartweek(g.week)).toBe(true);
      expect(duwtjes().some((zin) => scherm.tekst().includes(zin))).toBe(true);
    });
  }
});
