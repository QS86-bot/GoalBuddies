// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * Statistiek blijft nooit eindeloos laden — QS8-1025.
 *
 * ⚠️ **De naad is het scherm met zijn eigen hook.** Alleen de Supabase-client is nagemaakt; `useStatistiek()`,
 *    `fetchEigenVoltooiingsmomenten()`, `fetchEigenBeschermdeWeken()`, `useAsync()` en `AsyncView` zijn de echte. De fout
 *    zat in hoe het scherm die twee aan elkaar knoopte: elk onderdeel deed wat het beloofde, en het geheel laadde
 *    voorgoed (onwrikbare regel 16). Een test van `standVoor()` alleen kan dat niet zien.
 */

const IK = '00000000-0000-4000-a000-000000000001';

const db = vi.hoisted(() => ({ faalOp: null as string | null, gevraagd: [] as string[] }));

/** Elke methode geeft de keten terug; awaiten levert de uitkomst van die tabel. */
function keten(tabel: string): unknown {
  const uit = db.faalOp === tabel ? { data: null, error: { message: 'kapot', code: '57014' } } : { data: [], error: null };
  const k: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'gte', 'lte', 'order', 'range']) k[m] = () => k;
  k.then = (ok: (u: unknown) => unknown, nee?: (e: unknown) => unknown) => Promise.resolve(uit).then(ok, nee);
  return k;
}

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    from: (tabel: string) => {
      db.gevraagd.push(tabel);
      return keten(tabel);
    },
    // Sinds 0420 (QS8-969) komen je eigen voltooiingen uit `mijn_voltooiingsmomenten()` en niet uit de tabel; voor
    // deze test is het dezelfde bron.
    rpc: (naam: string) => {
      const tabel = naam === 'mijn_voltooiingsmomenten' ? 'completions' : naam;
      db.gevraagd.push(tabel);
      return keten(tabel);
    },
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: IK }),
  useProfiel: () => ({ profiel: { id: IK, tz: 'Europe/Amsterdam', week_start_day: 1 }, loading: false, error: null, herlaad: () => {} }),
  userClock: (p: { week_start_day: number; tz: string }) => ({ weekStartDay: p.week_start_day, tz: p.tz }),
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'));
  db.faalOp = null;
  db.gevraagd = [];
});

afterEach(() => {
  ruimAllesOp();
  vi.useRealTimers();
});

async function open(): Promise<GerenderdScherm> {
  const { default: Scherm } = await import('../../app/statistiek');
  const s = await renderScherm(Scherm);
  await s.wacht();
  await s.wacht();
  return s;
}

const laadt = () => document.querySelector('[role="progressbar"]') !== null;

describe('Statistiek laadt niet eindeloos (QS8-1025)', () => {
  it.each(['completions', 'breathers', 'week_pass_events'])('mislukt %s, dan staat de foutstaat er en geen lader', async (tabel) => {
    db.faalOp = tabel;
    const s = await open();
    expect(db.gevraagd).toContain(tabel);
    expect(laadt()).toBe(false);
    expect(s.tekst()).toContain(t('laden.kop_mislukt'));
    expect(s.knoppen()).toContain(t('laden.opnieuw'));
  });

  it('zonder gegevens staat de lege staat er, met zijn symboolrondje (QS8-998)', async () => {
    const s = await open();
    expect(laadt()).toBe(false);
    expect(s.tekst()).toContain(t('statistiek.leeg_titel'));
    // Het rondje van de lege staat zelf, en niet een rondje elders op het scherm: zijn ouder draagt de titel.
    const rondjes = [...document.querySelectorAll<HTMLElement>('[data-testid="symboolrondje"]')];
    expect(rondjes.some((r) => r.parentElement?.parentElement?.textContent?.includes(t('statistiek.leeg_titel')))).toBe(true);
  });

  it('opnieuw proberen na een fout laadt opnieuw en toont dan de lege staat', async () => {
    db.faalOp = 'completions';
    const s = await open();
    db.faalOp = null;
    await s.klik(t('laden.opnieuw'));
    await s.wacht();
    await s.wacht();
    expect(laadt()).toBe(false);
    expect(s.tekst()).not.toContain(t('laden.kop_mislukt'));
    expect(s.tekst()).toContain(t('statistiek.leeg_titel'));
  });
});
