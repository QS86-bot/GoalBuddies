// @vitest-environment jsdom
import { createElement, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { nl } from '@/shared/i18n/nl';
import { now, userCycle } from '@/shared/time';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Een gehaalde mijlpaal wordt gevierd, op het moment zelf en hoogstens één keer per eigen week; een afgerond doel
 * altijd — QS8-1066, K08 (besluiten Quinten 24-12-2026).
 *
 * ⚠️ De naad: de echte `Mijlpalen` uit het doelscherm, de echte `useMoment()` en de echte `Viering`. Nagebootst zijn
 *    alleen de lezing van de mijlpalen, het zetten van de status en de badges.
 *
 * IJKING — met de hand, 24-12-2026, één mutatie per grendel:
 *   A  `moment.vier('mijlpaal')` weg uit `zetStatus` -> rood: 'afvinken viert'.
 *   B  `status === 'done'` weg (ook terugzetten viert) -> rood: 'terugzetten viert niet'.
 *   C  de prestatieregel altijd tonen -> rood: 'zonder nieuwe badge'.
 *   D  bij een mislukte eerste lezing toch vergelijken met een lege lijst -> rood: 'is de eerste lezing mislukt'.
 *   E  `claimMijlpaalViering` vergelijkt de week niet -> rood: 'een tweede mijlpaal in dezelfde week'.
 *   F  de `catch` geeft `true` -> rood: 'een onleesbare opslag'.
 *   G  `doel` ook langs de weekgrens -> rood: 'een afgerond doel wordt altijd gevierd'.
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
  opslag: new Map<string, string>(),
  opslagKapot: false,
  weekStart: 1,
  status: 'todo' as string,
  badges: [] as { badge: string; earned_at: string }[][],
  eersteMislukt: false,
  gezet: [] as string[],
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (k: string) =>
      db.opslagKapot && k === 'goalbuddies.viering-mijlpaal' ? Promise.reject(new Error('kapot')) : Promise.resolve(db.opslag.get(k) ?? null),
    setItem: (k: string, w: string) => {
      db.opslag.set(k, w);
      return Promise.resolve();
    },
    removeItem: (k: string) => {
      db.opslag.delete(k);
      return Promise.resolve();
    },
  },
}));
vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: db.weekStart } }),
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
  db.opslag = new Map();
  db.opslagKapot = false;
  db.weekStart = 1;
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

  it.each([1, 0] as const)('een tweede mijlpaal in dezelfde eigen week viert niet (startdag %i)', async (dag) => {
    db.weekStart = dag;
    db.status = 'todo';
    db.badges = [[], []];
    db.opslag.set('goalbuddies.viering-mijlpaal', userCycle({ weekStartDay: dag, tz: 'Europe/Amsterdam' as never }, now()).startDate);
    await toonEnDruk(nl['mijlpalenblok.zet_gehaald']);
    expect(db.gezet).toEqual(['done']);
    expect(tekst()).not.toContain(nl['viering.mijlpaal.titel']);
  });

  it('een mijlpaal van vorige week telt niet mee: deze week mag weer', async () => {
    db.status = 'todo';
    db.badges = [[], []];
    db.opslag.set('goalbuddies.viering-mijlpaal', '2020-01-06');
    await toonEnDruk(nl['mijlpalenblok.zet_gehaald']);
    expect(tekst()).toContain(nl['viering.mijlpaal.titel']);
  });

  it('een onleesbare opslag telt als al gevierd', async () => {
    db.status = 'todo';
    db.opslagKapot = true;
    await toonEnDruk(nl['mijlpalenblok.zet_gehaald']);
    expect(tekst()).not.toContain(nl['viering.mijlpaal.titel']);
  });

  it('een afgerond doel wordt altijd gevierd, ook na een mijlpaalfeestje deze week', async () => {
    db.badges = [[], []];
    db.opslag.set('goalbuddies.viering-mijlpaal', userCycle({ weekStartDay: 1, tz: 'Europe/Amsterdam' as never }, now()).startDate);
    const { useMoment, MomentViering } = await import('@/schermen/doel');
    const { Button } = await import('@/shared/ui');
    function Proef() {
      const m = useMoment();
      return createElement(Fragment, null, createElement(MomentViering, { m }), createElement(Button, { onPress: () => m.vier('doel') } as never, 'vier'));
    }
    await renderScherm(Proef);
    for (let i = 0; i < 3; i += 1) await wacht();
    knop('vier')!.click();
    for (let i = 0; i < 4; i += 1) await wacht();
    expect(tekst()).toContain(nl['viering.doel.titel']);
  });
});
