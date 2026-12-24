// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import { freezeNow, unfreezeNow } from '@/shared/time';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De weekviering op Vandaag — QS8-1066, K08 (besluit Quinten 24-12-2026): hoogstens één keer per eigen week, onthouden
 * op het toestel, met een zin die per week wisselt, en "week {n} op rij" alleen als dat getal deze week meetelt.
 *
 * ⚠️ De naad: `useVandaag()` haalt de standen op, `KaartenLijst` geeft de reeks door, en de echte `WeekdoelKaart` beslist
 *    met de echte opslaghook. Alleen de netwerkgrens en `AsyncStorage` zijn vervangen.
 *
 * IJKING — met de hand, 24-12-2026, één mutatie per grendel:
 *   A  `useWeekViering` vergelijkt de opgeslagen week niet -> rood: 'een tweede bezoek in dezelfde week'.
 *   B  het gedeelde slot `geclaimdeWeken` weg -> rood: 'twee goedgekeurde doelen'.
 *   C  `.catch` laat de viering toch toe -> rood: 'een onleesbare opslag'.
 *   D  `reeksVoorWeek` kijkt niet naar `laatsteCyclus` -> rood: 'een reeks van een eerdere week'.
 */

vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
// Vandaag trekt sinds QS8-1065B de pushbron mee, en expo-constants draait niet in jsdom (naad batch R4b).
vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const db = vi.hoisted(() => ({
  profiel: null as Record<string, unknown> | null,
  weekdoelen: [] as Record<string, unknown>[],
  niveaus: new Map<string, 'floor' | 'ceiling'>(),
  standen: new Map<string, unknown>(),
  opslag: new Map<string, string>(),
  opslagKapot: false,
}));

vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<typeof import('@/modules/auth')>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({ profiel: db.profiel }),
}));
vi.mock('@/modules/completions', async (echt) => ({
  ...(await echt<typeof import('@/modules/completions')>()),
  fetchAfvinkingenPerWeekdoel: () => Promise.resolve(new Map()),
  fetchAfgevinktOp: () => Promise.resolve(new Set()),
  fetchBevestigingsstanden: () => Promise.resolve(new Map()),
  fetchIngediendeNiveaus: (ids: readonly string[]) =>
    Promise.resolve(new Map([...db.niveaus].filter(([id]) => ids.includes(id)))),
  fetchDagzetten: () => Promise.resolve([]),
  fetchVragen: () => Promise.resolve([]),
  bewijseisVoorDoel: () => Promise.resolve('none'),
}));
vi.mock('@/modules/goals', async (echt) => ({
  ...(await echt<typeof import('@/modules/goals')>()),
  fetchWeekdoelen: () => Promise.resolve(db.weekdoelen),
  fetchDoelStanden: () => Promise.resolve(db.standen),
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


vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (s: string) =>
      db.opslagKapot && s === 'goalbuddies.viering-week'
        ? Promise.reject(new Error('kapot'))
        : Promise.resolve(db.opslag.get(s) ?? null),
    setItem: (s: string, w: string) => {
      db.opslag.set(s, w);
      return Promise.resolve();
    },
    removeItem: (s: string) => {
      db.opslag.delete(s);
      return Promise.resolve();
    },
  },
}));

const { useVandaag, KaartenLijst } = await import('@/schermen/vandaag');
const { vergeetGevierdeWeken } = await import('@/shared/ui');

function Scherm() {
  return createElement(KaartenLijst, { v: useVandaag() });
}

const weekdoel = (id: string, goal: string, start: string) => ({
  id,
  goal_id: goal,
  title: 'Hardlopen',
  status: 'approved',
  floor_text: null,
  ceiling_text: 'vijf keer',
  floor_days: null,
  ceiling_days: null,
  cycle_start_date: start,
});

async function toon() {
  const scherm = await renderScherm(Scherm);
  for (let i = 0; i < 5; i += 1) await scherm.wacht();
  const tekst = scherm.tekst();
  ruimAllesOp();
  return tekst;
}

const ZINNEN = () => [t('viering.wissel.week_binnen'), t('viering.wissel.staat')];
const telZinnen = (tekst: string) => ZINNEN().reduce((n, z) => n + tekst.split(z).length - 1, 0);

beforeEach(async () => {
  freezeNow(new Date('2026-11-25T11:00:00Z'));
  vergeetGevierdeWeken();
  db.opslag = new Map();
  db.opslagKapot = false;
  db.standen = new Map();
  db.niveaus = new Map();
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
});

afterEach(() => {
  ruimAllesOp();
  unfreezeNow();
});

for (const g of [
  { naam: 'maandag', dag: 1, start: '2026-11-23', zin: () => t('viering.wissel.staat') },
  { naam: 'zondag', dag: 0, start: '2026-11-22', zin: () => t('viering.wissel.week_binnen') },
]) {
  describe(`de weekviering (startdag ${g.naam})`, () => {
    beforeEach(() => {
      db.profiel = { week_start_day: g.dag, tz: 'Europe/Amsterdam', created_at: '2026-01-01T00:00:00Z' };
      db.weekdoelen = [weekdoel('w1', 'g1', g.start)];
    });

    it('viert een goedgekeurde week één keer, met de zin van die week, en onthoudt dat', async () => {
      const tekst = await toon();
      expect(tekst).toContain(g.zin());
      expect(db.opslag.get('goalbuddies.viering-week')).toBe(g.start);
    });

    it('een tweede bezoek in dezelfde week viert niet opnieuw', async () => {
      await toon();
      vergeetGevierdeWeken();
      expect(telZinnen(await toon())).toBe(0);
    });

    it('twee goedgekeurde doelen in dezelfde week: één viering', async () => {
      db.weekdoelen = [weekdoel('w1', 'g1', g.start), weekdoel('w2', 'g2', g.start)];
      expect(telZinnen(await toon())).toBe(1);
    });

    it('een onleesbare opslag telt als al gevierd', async () => {
      db.opslagKapot = true;
      expect(telZinnen(await toon())).toBe(0);
    });

    it('een reeks die deze week meetelt, staat erbij als getal', async () => {
      db.standen = new Map([['g1', { goalId: 'g1', huidigeReeks: 4, besteReeks: 4, punten: 8, weekpas: null, laatsteCyclus: g.start }]]);
      expect(await toon()).toContain(t('viering.wissel.op_rij', { n: 4 }));
    });

    it('een reeks van een eerdere week noemt geen getal', async () => {
      db.standen = new Map([['g1', { goalId: 'g1', huidigeReeks: 4, besteReeks: 4, punten: 8, weekpas: null, laatsteCyclus: '2026-11-16' }]]);
      const tekst = await toon();
      expect(tekst).not.toContain(t('viering.wissel.op_rij', { n: 4 }));
      expect(tekst).toContain(g.zin());
    });
  });
}
