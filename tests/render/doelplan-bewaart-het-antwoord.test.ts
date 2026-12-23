// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, router, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * Wie een plan laat maken, krijgt de gezondheidsvraag één keer — QS8-1007.
 *
 * ⚠️ De spy zit op de Supabase-client en niet op `pasPlanToe()`: scherm, plan en `zetGevoeligheid()` zijn hier echt. Zo
 *    gaat de test van de keuze op het scherm tot de rij voor `doel_gevoeligheid`. De rij zelf (RLS, `gevoelig` afgeleid)
 *    bewaakt `tests/rls/doel-gevoeligheid.test.ts`.
 *
 * IJKING: de `zetGevoeligheid()` in `pasPlanToe()` weggehaald -> beide gevallen rood.
 */
const spies = vi.hoisted(() => ({ upsert: vi.fn(), insertDoel: vi.fn() }));

const PLAN = { title: 'Elke dag een half uur wandelen', category: 'health', milestones: [] };

vi.mock('@/lib/supabase', () => {
  const keten = (tabel: string) => {
    const k: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit', 'in', 'is', 'gte', 'lte', 'neq']) k[m] = () => k;
    k.insert = (rij: unknown) => {
      if (tabel === 'goals') spies.insertDoel(rij);
      return k;
    };
    k.upsert = async (...a: unknown[]) => {
      spies.upsert(tabel, ...a);
      return { error: null };
    };
    k.single = async () => ({ data: { id: '00000000-0000-4000-8000-000000000001', title: PLAN.title }, error: null });
    k.maybeSingle = async () => ({
      data: tabel === 'ai_jobs' ? { id: 'j-1', status: 'done', output: PLAN, error: null } : null,
      error: null,
    });
    k.then = (klaar: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(klaar);
    return k;
  };
  return {
    supabase: () => ({
      rpc: async () => ({ data: { ok: true, job_id: 'j-1' }, error: null }),
      functions: { invoke: async () => ({ data: null, error: null }) },
      from: keten,
    }),
  };
});
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 }, loading: false }),
  userClock: () => ({ tz: 'Europe/Amsterdam', weekStartDay: 1 }),
}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

async function tik(el: Element | undefined | null, wat: string): Promise<void> {
  if (!el) throw new Error(`Niet gevonden: ${wat}`);
  await act(async () => (el as HTMLElement).click());
}

async function planBevestigen(keuze: string): Promise<GerenderdScherm> {
  const { default: Scherm } = await import('../../app/doel/plan');
  const s = await renderScherm(Scherm);

  const veld = document.querySelector('textarea');
  if (veld === null) throw new Error('Geen tekstveld.');
  const zet = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  await act(async () => {
    zet.call(veld, 'Meer wandelen');
    veld.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await tik(document.querySelector(`[aria-label^="${t('plan.wanneer')}"][role="button"]`), 'de datumknop');
  await tik(document.querySelector(`[aria-label="${t('datumkeuze.volgende_maand')}"]`), 'volgende maand');
  const dagen = [...document.querySelectorAll('[role="button"]')].filter((e) => /^\d{1,2}$/.test(e.textContent ?? ''));
  await tik(dagen.at(-1), 'een dag');
  await tik([...document.querySelectorAll('[role="radio"]')].find((e) => e.textContent === keuze), keuze);

  await s.klik(keuze === t('gevoelig.ja') ? t('plan.toestemming_ja') : t('plan.maak'));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2100);
  });
  await s.klik(t('plan.goed_zo'));
  return s;
}

beforeEach(async () => {
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => {} } as never);
  Object.assign(router, { canGoBack: () => false });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  spies.upsert.mockReset();
  spies.insertDoel.mockReset();
});
afterEach(() => {
  ruimAllesOp();
  vi.useRealTimers();
});

describe('het antwoord van /doel/plan staat bij het doel', () => {
  it.each([
    ['gevoelig.ja', 'ja'],
    ['gevoelig.nee', 'nee'],
    ['gevoelig.liever_niet', 'liever_niet'],
  ] as const)('%s wordt na "Zo is het goed" bewaard als %s', async (sleutel, waarde) => {
    await planBevestigen(t(sleutel));
    expect(spies.insertDoel).toHaveBeenCalledTimes(1);
    expect(spies.upsert).toHaveBeenCalledExactlyOnceWith(
      'doel_gevoeligheid',
      { goal_id: '00000000-0000-4000-8000-000000000001', antwoord: waarde },
      { onConflict: 'goal_id' },
    );
  });
});
