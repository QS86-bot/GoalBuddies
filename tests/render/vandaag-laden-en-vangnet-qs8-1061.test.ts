// @vitest-environment jsdom
import { createElement, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Vandaag: eerst laden, dan pas leeg (QS8-1061, punt 14), en "1 weekpas" in het enkelvoud (punt 1).
 *
 * ⚠️ Op de naad: de echte `useVandaag()` geeft zijn stand aan de echte `KaartenLijst` en `TellersBlok`. Alleen de
 *    netwerkgrens is vervangen, zoals in `vandaag-coulance.test.ts`. `useWeek()` begint met een lege lijst, dus een
 *    test op `KaartenLijst` met een zelfgemaakte `v` zag dit niet.
 */
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const db = vi.hoisted(() => ({
  weekdoelen: null as null | ((rijen: Record<string, unknown>[]) => void),
  voorraad: 0,
}));

vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<typeof import('@/modules/auth')>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({ profiel: { week_start_day: 1, tz: 'Europe/Amsterdam', created_at: '2026-01-01T00:00:00Z' } }),
}));
vi.mock('@/modules/completions', async (echt) => ({
  ...(await echt<typeof import('@/modules/completions')>()),
  fetchAfvinkingenPerWeekdoel: () => Promise.resolve(new Map()),
  fetchAfgevinktOp: () => Promise.resolve(new Set()),
  fetchBevestigingsstanden: () => Promise.resolve(new Map()),
  fetchDagzetten: () => Promise.resolve([]),
  bewijseisVoorDoel: () => Promise.resolve('none'),
}));
vi.mock('@/modules/goals', async (echt) => ({
  ...(await echt<typeof import('@/modules/goals')>()),
  // Blijft hangen tot de test hem loslaat: zo is "tijdens het laden" een toestand en geen race.
  fetchWeekdoelen: () => new Promise((klaar) => (db.weekdoelen = klaar)),
  fetchWachtendeWeken: () => Promise.resolve([]),
  fetchDoelStanden: () =>
    Promise.resolve(new Map([['g1', { goal_id: 'g1', huidigeReeks: 1, weekpas: { voorraad: db.voorraad } }]])),
  fetchDoelnamen: () => Promise.resolve(new Map([['g1', { titel: 'Hardlopen', categorie: '' }]])),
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

const { useVandaag } = await import('@/schermen/vandaag/useVandaag');
const { KaartenLijst } = await import('@/schermen/vandaag/delen');
const { TellersBlok } = await import('@/schermen/vandaag/Tellers');

function Scherm() {
  const v = useVandaag();
  return createElement(Fragment, null, createElement(TellersBlok, { v }), createElement(KaartenLijst, { v }));
}

beforeEach(async () => {
  db.weekdoelen = null;
  db.voorraad = 0;
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
});
afterEach(ruimAllesOp);

describe('Vandaag: de lege staat komt pas na het laden (QS8-1061, punt 14)', () => {
  it('toont tijdens het laden de laadstaat, en daarna pas "Nog geen weekdoelen"', async () => {
    const scherm = await renderScherm(Scherm);
    await scherm.wacht();

    expect(db.weekdoelen).not.toBeNull();
    expect(scherm.tekst()).not.toContain(t('vandaag.leeg_titel'));
    expect(document.querySelector('[role="progressbar"]')).not.toBeNull();

    db.weekdoelen!([]);
    await scherm.wacht();
    expect(scherm.tekst()).toContain(t('vandaag.leeg_titel'));
  });
});

describe('Vandaag: het vangnet telt in het enkelvoud (QS8-1061, punt 1)', () => {
  it.each([
    [0, 'tellers.vangnet_uitleg_nul'],
    [1, 'tellers.vangnet_uitleg_een'],
    [2, 'tellers.vangnet_uitleg'],
  ] as const)('%i weekpas: %s', async (voorraad, sleutel) => {
    db.voorraad = voorraad;
    const scherm = await renderScherm(Scherm);
    await scherm.wacht();
    const andere = (['tellers.vangnet_uitleg_nul', 'tellers.vangnet_uitleg_een', 'tellers.vangnet_uitleg'] as const).filter(
      (k) => k !== sleutel,
    );
    const teksten = [...document.querySelectorAll('body *')].map((e) => (e.textContent ?? '').trim());
    expect(teksten).toContain(t(sleutel));
    for (const k of andere) expect(teksten).not.toContain(t(k));
  });
});
