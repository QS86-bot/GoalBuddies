// @vitest-environment jsdom
import { createElement, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Vandaag: tijdens het laden een skelet in de vorm van de kaarten, geen wieltje en geen lege staat — QS8-1069 (E2 17).
 *
 * ⚠️ Op de naad, net als `vandaag-laden-en-vangnet-qs8-1061.test.ts`: de echte `useVandaag()` voedt de echte
 *    `KaartenLijst`. Alleen de netwerkgrens is vervangen. Een test op `KaartSkelet` alleen zag niet of Vandaag hem
 *    ook gebruikt.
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

const skeletten = () => document.querySelectorAll('[data-testid="kaartskelet"]').length;

describe('Vandaag: een skelet zolang de weekdoelen laden (QS8-1069)', () => {
  it('toont twee kaartskeletten onder één laadlabel, en daarna de lege staat zonder skelet', async () => {
    const scherm = await renderScherm(Scherm);
    await scherm.wacht();

    expect(db.weekdoelen).not.toBeNull();
    expect(skeletten()).toBe(2);
    const laden = document.querySelectorAll('[role="progressbar"]');
    expect([...laden].some((e) => e.getAttribute('aria-label') === t('algemeen.laden') && e.querySelector('[data-testid="kaartskelet"]'))).toBe(true);
    expect(scherm.tekst()).not.toContain(t('vandaag.leeg_titel'));

    db.weekdoelen!([]);
    await scherm.wacht();
    expect(skeletten()).toBe(0);
    expect(scherm.tekst()).toContain(t('vandaag.leeg_titel'));
  });
});
