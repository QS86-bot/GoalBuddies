// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import { freezeNow, unfreezeNow } from '@/shared/time';

import { focus, renderScherm, ruimAllesOp } from './scherm';

/**
 * Vandaag in drie zones — QS8-1062 (K03, K20, K21, K22, K23, K27).
 *
 * ⚠️ Op de naad: het echte routebestand met de echte `useVandaag()` en de echte blokken. Alleen de netwerkgrens is
 *    vervangen.
 *
 * IJKING — met de hand, 24-12-2026, telkens één mutatie:
 *   A  `useState(false)` -> `useState(true)` in `MeerZone` -> rood: 4 (Meer dicht, leeg prestatieblok, beide heldtests).
 *   B  de legenda als gewone regel per doel terug in `DoelStandKaart` -> rood: 'één keer bij drie doelen'.
 *   C  `if (badges.length === 0) return null` uit `BadgeBlok` -> rood: 'staat er niet zonder prestatie'.
 *   D  `huddledagKaarten()` filtert niet op de dag -> rood: beide tijdzones.
 *   E  het statusfilter uit `HuddleBlok` -> rood: beide tijdzones (de slapende groep).
 *   F  `heldPlek()` geeft altijd 'boven' -> rood: 'een dag later alleen in Meer'.
 */
// QS8-1065: de kaart na het indienen leest de meldingenstand, en die trekt expo-notifications mee.
vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: () => Promise.resolve(null), setItem: () => Promise.resolve(), removeItem: () => Promise.resolve() },
}));

const db = vi.hoisted(() => ({
  badges: [] as Record<string, unknown>[],
  groepen: [] as Record<string, unknown>[],
  held: null as null | { held: string; wanneer: Date },
}));

vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<typeof import('@/modules/auth')>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({
    profiel: {
      id: 'ik', week_start_day: 1, tz: 'Europe/Amsterdam', created_at: '2026-01-01T00:00:00Z',
      focus_areas: ['werk'], what_breaks_it: [], minutes_per_day: 10, when_i_do_it: null, feeling: null, feeling_own: null,
    },
    loading: false, error: null, herlaad: () => undefined,
  }),
}));
vi.mock('@/modules/completions', async (echt) => ({
  ...(await echt<typeof import('@/modules/completions')>()),
  useTeBeoordelen: () => ({ aantal: 0, mislukt: false, loading: false }),
  fetchAfvinkingenPerWeekdoel: () => Promise.resolve(new Map()),
  fetchAfgevinktOp: () => Promise.resolve(new Set()),
  fetchBevestigingsstanden: () => Promise.resolve(new Map()),
  fetchDagzetten: () => Promise.resolve([]),
  bewijseisVoorDoel: () => Promise.resolve('none'),
}));
const stand = (goalId: string) => [goalId, { goalId, huidigeReeks: 6, besteReeks: 6, punten: 5, weekpas: null }] as const;
vi.mock('@/modules/goals', async (echt) => ({
  ...(await echt<typeof import('@/modules/goals')>()),
  fetchWeekdoelen: () => Promise.resolve([]),
  fetchWachtendeWeken: () => Promise.resolve([]),
  fetchDoelStanden: () => Promise.resolve(new Map([stand('g1'), stand('g2'), stand('g3')])),
  fetchDoelnamen: () =>
    Promise.resolve(new Map(['g1', 'g2', 'g3'].map((id) => [id, { title: `Doel ${id}`, category: '' }]))),
  fetchBadges: () => Promise.resolve(db.badges),
  fetchDoorschuifbaar: () => Promise.resolve([]),
  fetchIngeschovenDezeCyclus: () => Promise.resolve(new Set()),
  fetchPuntenDezeWeek: () => Promise.resolve(0),
  fetchWeekpasVensters: () => Promise.resolve(new Map()),
  fetchAdempauzeRoutes: () => Promise.resolve(new Map()),
  fetchMijnProefplan: () => Promise.resolve(null),
}));
vi.mock('@/modules/buddies', async (echt) => ({
  ...(await echt<typeof import('@/modules/buddies')>()),
  fetchMijnGroepen: () => Promise.resolve(db.groepen),
}));
vi.mock('@/modules/commitments', async (echt) => ({
  ...(await echt<typeof import('@/modules/commitments')>()),
  fetchGetuigenissen: () => Promise.resolve([]),
}));
vi.mock('@/modules/helden', async (echt) => ({
  ...(await echt<typeof import('@/modules/helden')>()),
  laatsteVerschijning: () => Promise.resolve(db.held),
}));
vi.mock('@/schermen/porren/PorKaart', () => ({ PorKaart: () => null }));

const Vandaag = (await import('../../app/(tabs)/index')).default;

async function toon() {
  const scherm = await renderScherm(Vandaag);
  await scherm.wacht();
  await scherm.wacht();
  return scherm;
}

const koppen = () => [...document.querySelectorAll('[role="heading"]')].map((e) => e.textContent);
const zones = () => [t('vandaag.zone_nu'), t('vandaag.zone_week'), t('vandaag.zone_meer')];
const keer = (tekst: string, zin: string) => tekst.split(zin).length - 1;
const meerKnop = () => document.querySelector(`[aria-label="${t('vandaag.meer_open')}"]`);

beforeEach(async () => {
  db.badges = [];
  db.groepen = [];
  db.held = null;
  focus.aan = false;
  freezeNow(new Date('2026-12-03T12:00:00Z'));
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
});
afterEach(() => {
  ruimAllesOp();
  unfreezeNow();
});

describe('Vandaag in drie zones (K03)', () => {
  it('toont de drie zonekoppen in volgorde, met Meer dicht', async () => {
    db.badges = [{ badge: 'streak_4' }];
    const scherm = await toon();

    expect(koppen().filter((k) => zones().includes(k as string))).toEqual(zones());
    expect(meerKnop()?.getAttribute('aria-expanded')).toBe('false');
    expect(scherm.tekst()).not.toContain(t('badge.kop'));

    await scherm.klik(t('vandaag.meer_open'));
    expect(scherm.tekst()).toContain(t('badge.kop'));
    expect(document.querySelector(`[aria-label="${t('vandaag.meer_dicht')}"]`)?.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('Je stand (K21)', () => {
  it('draagt de puntenlegenda één keer bij drie doelen, achter de i', async () => {
    const scherm = await toon();
    expect(scherm.tekst()).toContain('Doel g3');
    expect(scherm.tekst()).not.toContain(t('punten.uitleg'));

    const knop = document.querySelector<HTMLElement>(
      `[aria-label="${t('toelichting.label', { onderwerp: t('vandaag.stand') })}"]`,
    );
    const { act } = await import('react');
    await act(async () => knop?.click());
    expect(keer(scherm.tekst(), t('punten.uitleg'))).toBe(1);
  });
});

describe('het prestatieblok (K27)', () => {
  it('staat er niet zonder prestatie', async () => {
    const scherm = await toon();
    await scherm.klik(t('vandaag.meer_open'));
    expect(scherm.tekst()).not.toContain(t('badge.kop'));
    expect(scherm.tekst()).toContain(t('vandaag.meer_leeg'));
  });
});

describe('de reeks in de kop (K22)', () => {
  it('toont een chip met het getal en een volledige zin voor de schermlezer', async () => {
    await toon();
    const chip = document.querySelector('[data-testid="reekschip"]');
    expect(chip?.getAttribute('aria-label')).toBe('6 weken op rij');
    expect(chip?.textContent).toBe('6');
    expect(document.querySelector<HTMLElement>('[data-testid="reeksbalk"]')?.style.width).toBe('50%');
  });
});

describe('de held (K23)', () => {
  const naam = () => t('held.strix.naam');

  it('staat bovenaan op de dag zelf, vóór de zones', async () => {
    db.held = { held: 'strix', wanneer: new Date('2026-12-03T08:00:00Z') };
    const scherm = await toon();
    expect(scherm.tekst().indexOf(naam())).toBeGreaterThan(-1);
    expect(scherm.tekst().indexOf(naam())).toBeLessThan(scherm.tekst().indexOf(t('vandaag.zone_nu')));
    await scherm.klik(t('vandaag.meer_open'));
    expect(keer(scherm.tekst(), naam())).toBe(1);
  });

  it('staat een dag later alleen in Meer', async () => {
    db.held = { held: 'strix', wanneer: new Date('2026-12-02T08:00:00Z') };
    const scherm = await toon();
    expect(scherm.tekst()).not.toContain(naam());
    await scherm.klik(t('vandaag.meer_open'));
    expect(scherm.tekst().indexOf(naam())).toBeGreaterThan(scherm.tekst().indexOf(t('vandaag.zone_meer')));
  });
});

describe('de huddledagkaart (K20)', () => {
  // 3 december 2026 12:00 UTC: in Amsterdam donderdag (4), in Auckland al vrijdag (5).
  const groep = (name: string, huddle_day: number, tz: string, status = 'active') => ({
    id: name, name, huddle_day, tz, status,
  });

  it.each([
    ['Europe/Amsterdam', 4, 5],
    ['Pacific/Auckland', 5, 4],
  ] as const)('staat er alleen op de huddledag in de tijd van de groep (%s)', async (tz, wel, niet) => {
    db.groepen = [groep('Wel', wel, tz), groep('Niet', niet, tz), groep('Slaapt', wel, tz, 'sleeping')];
    const scherm = await toon();
    expect(scherm.tekst()).toContain(t('vandaag.huddle_kop', { groep: 'Wel' }));
    expect(scherm.tekst()).not.toContain(t('vandaag.huddle_kop', { groep: 'Niet' }));
    expect(scherm.tekst()).not.toContain(t('vandaag.huddle_kop', { groep: 'Slaapt' }));
  });

  it('toont ten hoogste twee kaarten en gaat naar de weekafsluiting', async () => {
    db.groepen = ['a', 'b', 'c'].map((n) => groep(n, 4, 'Europe/Amsterdam'));
    const scherm = await toon();
    expect(scherm.knoppen().filter((k) => k === t('vandaag.huddle_knop'))).toHaveLength(2);
    await scherm.klik(t('vandaag.huddle_knop'));
    const { router } = await import('./scherm');
    expect(router.push).toHaveBeenCalledWith('/groep/weekafsluiting/a');
  });
});
