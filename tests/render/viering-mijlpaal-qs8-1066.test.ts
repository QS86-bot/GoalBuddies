// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { nl } from '@/shared/i18n/nl';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Een gehaalde mijlpaal wordt gevierd, op het moment zelf — QS8-1066, K08 (besluit Quinten 24-12-2026).
 *
 * ⚠️ De naad: de echte `Mijlpalen` uit het doelscherm, de echte `useMoment()` en de echte `Viering`. Nagebootst zijn
 *    alleen de lezing van de mijlpalen, het zetten van de status en de badges.
 *
 * IJKING — met de hand, 24-12-2026, één mutatie per grendel:
 *   A  `moment.vier('mijlpaal')` weg uit `zetStatus` -> rood: 'afvinken viert'.
 *   B  `status === 'done'` weg (ook terugzetten viert) -> rood: 'terugzetten viert niet'.
 *   C  de prestatieregel altijd tonen -> rood: 'zonder nieuwe badge'.
 *   D  bij een mislukte eerste lezing toch vergelijken met een lege lijst -> rood: 'is de eerste lezing mislukt'.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [], error: null }) }) }) }),
  }),
}));

const db = vi.hoisted(() => ({
  status: 'todo' as string,
  badges: [] as { badge: string; earned_at: string }[][],
  eersteMislukt: false,
  gezet: [] as string[],
}));

vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
  useSession: () => ({ userId: 'u-1' }),
}));
vi.mock('@/modules/goals', async (orig) => ({
  ...(await orig<object>()),
  fetchMijlpalen: async () => [
    { id: 'm-1', title: 'Inschrijven', description: null, status: db.status, order_index: 1, target_date: null, completed_at: new Date().toISOString() },
  ],
  zetMijlpaalStatus: async (_id: string, status: string) => {
    db.gezet.push(status);
    return { ok: true };
  },
  fetchBadges: async () => {
    if (db.eersteMislukt) {
      db.eersteMislukt = false;
      throw new Error('weg');
    }
    return db.badges.shift() ?? [];
  },
}));

const wacht = () => new Promise((r) => setTimeout(r, 0));
const tekst = () => document.body.textContent ?? '';
const knop = (naam: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
    (k) => k.textContent === naam || k.getAttribute('aria-label') === naam,
  );

async function toonEnDruk(naam: string) {
  const { Mijlpalen } = await import('../../app/doel/[id]');
  const doel = { id: 'd-1', owner_id: 'u-1', title: 'Doel', target_date: '2027-04-15', status: 'active' };
  await renderScherm(() =>
    createElement(Mijlpalen, { doel: doel as never, groepen: [], onKlaar: () => {}, onCoach: () => {} }),
  );
  for (let i = 0; i < 3; i += 1) await wacht();
  knop(naam)!.click();
  for (let i = 0; i < 4; i += 1) await wacht();
}

const BADGE = { badge: 'eerste_week', earned_at: '2026-12-24T10:00:00Z' };

beforeEach(() => {
  vi.resetModules();
  db.gezet = [];
  db.eersteMislukt = false;
});
afterEach(() => ruimAllesOp());

describe('een gehaalde mijlpaal vieren (QS8-1066, K08)', () => {
  it('afvinken viert, en zonder nieuwe badge staat er geen prestatieregel', async () => {
    db.status = 'todo';
    db.badges = [[BADGE], [BADGE]];
    await toonEnDruk(nl['mijlpalenblok.zet_gehaald']);
    expect(db.gezet).toEqual(['done']);
    expect(tekst()).toContain(nl['viering.mijlpaal.titel']);
    expect(tekst()).not.toContain(nl['viering.prestatie']);
  });

  it('kwam er een badge bij, dan de regel en de knop, zonder getal', async () => {
    db.status = 'todo';
    db.badges = [[], [BADGE]];
    await toonEnDruk(nl['mijlpalenblok.zet_gehaald']);
    expect(tekst()).toContain(nl['viering.prestatie']);
    expect(knop(nl['viering.prestatie_bekijken'])).toBeDefined();
    const alert = document.querySelector('[role="alert"]')?.textContent ?? '';
    expect(alert).not.toMatch(/\d/);
  });

  it('is de eerste lezing mislukt, dan geen prestatieregel: liever niets dan iets wat niet klopt', async () => {
    db.status = 'todo';
    db.eersteMislukt = true;
    db.badges = [[BADGE]];
    await toonEnDruk(nl['mijlpalenblok.zet_gehaald']);
    expect(tekst()).toContain(nl['viering.mijlpaal.titel']);
    expect(tekst()).not.toContain(nl['viering.prestatie']);
  });

  it('terugzetten viert niet', async () => {
    db.status = 'done';
    db.badges = [[], [BADGE]];
    await toonEnDruk(nl['mijlpalenblok.toch_niet']);
    expect(db.gezet).toEqual(['todo']);
    expect(tekst()).not.toContain(nl['viering.mijlpaal.titel']);
  });
});
