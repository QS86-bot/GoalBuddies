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
const spies = vi.hoisted(() => ({ upsert: vi.fn(), insertDoel: vi.fn(), rpc: vi.fn(), meld: vi.fn(), fout: null as unknown }));

const DOEL = '00000000-0000-4000-8000-000000000001';
const VELDEN_VAN_EEN_DOEL = ['available_hours_per_week', 'category', 'description', 'identity_statement', 'owner_id', 'ritme', 'target_date', 'title'];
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
      return { error: spies.fout };
    };
    k.single = async () => ({ data: { id: DOEL, title: PLAN.title }, error: null });
    k.maybeSingle = async () => ({
      data: tabel === 'ai_jobs' ? { id: 'j-1', status: 'done', output: PLAN, error: null } : null,
      error: null,
    });
    k.then = (klaar: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(klaar);
    return k;
  };
  return {
    supabase: () => ({
      rpc: async (...a: unknown[]) => {
        spies.rpc(...a);
        return { data: { ok: true, job_id: 'j-1' }, error: null };
      },
      functions: { invoke: async () => ({ data: null, error: null }) },
      from: keten,
    }),
  };
});
vi.mock('@/lib/observability', () => ({ reportError: (...a: unknown[]) => spies.meld(...a) }));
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

async function planBevestigen(keuze: string, tijdensWachten?: string): Promise<GerenderdScherm> {
  const { default: Scherm } = await import('../../app/doel/plan');
  const s = await renderScherm(Scherm);

  const veld = document.querySelector('textarea');
  if (veld === null) throw new Error('Geen tekstveld.');
  const zet = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  const typ = (tekst: string) =>
    act(async () => {
      zet.call(veld, tekst);
      veld.dispatchEvent(new Event('input', { bubbles: true }));
    });
  await typ('Meer wandelen');
  await tik(document.querySelector(`[aria-label^="${t('plan.wanneer')}"][role="button"]`), 'de datumknop');
  await tik(document.querySelector(`[aria-label="${t('datumkeuze.volgende_maand')}"]`), 'volgende maand');
  const dagen = [...document.querySelectorAll('[role="button"]')].filter((e) => /^\d{1,2}$/.test(e.textContent ?? ''));
  await tik(dagen.at(-1), 'een dag');
  await tik([...document.querySelectorAll('[role="radio"]')].find((e) => e.textContent === keuze), keuze);

  await s.klik(keuze === t('gevoelig.ja') ? t('plan.toestemming_ja') : t('plan.maak'));
  if (tijdensWachten !== undefined) await typ(tijdensWachten);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2100);
  });
  // K31 (QS8-1068): bij het voorstel staat dat bewerken later kan, en de knop zegt hetzelfde.
  expect(s.tekst()).toContain('Je kunt elke stap later nog wijzigen.');
  expect(s.knoppen()).toContain('Zo is het goed, ik pas het straks nog aan');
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
  spies.rpc.mockReset();
  spies.meld.mockReset();
  spies.fout = null;
  router.replace.mockClear();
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
  ] as const)('%s wordt na "Zo is het goed" bewaard als %s, en nergens anders', async (sleutel, waarde) => {
    await planBevestigen(t(sleutel));
    expect(spies.upsert).toHaveBeenCalledExactlyOnceWith('doel_gevoeligheid', { goal_id: DOEL, antwoord: waarde }, { onConflict: 'goal_id' });
    // Precies deze velden: een antwoord dat hier bij komt, leest een gekoppelde groep, de provider of Sentry.
    expect(Object.keys(spies.insertDoel.mock.calls[0]![0] as object).sort()).toEqual(VELDEN_VAN_EEN_DOEL);
    expect(spies.insertDoel.mock.calls[0]![0]).toMatchObject({ title: PLAN.title, description: null, identity_statement: null });
    expect(spies.rpc.mock.calls[0]![1]).toEqual({
      p_kind: 'plan',
      p_goal_id: null,
      p_input: {
        zin: 'Meer wandelen',
        streefdatum: expect.any(String),
        toestemming: waarde === 'ja' ? 'gevoelig_met_toestemming' : 'niet_gevoelig',
      },
    });
    expect(spies.meld).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/doel/samen?doel=${DOEL}`);
  });

  it('typen tijdens het wachten laat "Zo is het goed" werken, met het antwoord van toen', async () => {
    await planBevestigen(t('gevoelig.ja'), 'Meer wandelen!');
    expect(spies.upsert).toHaveBeenCalledExactlyOnceWith('doel_gevoeligheid', { goal_id: DOEL, antwoord: 'ja' }, { onConflict: 'goal_id' });
  });

  it('mislukt het bewaren, dan ga je naar het doel (de vraag komt terug zodra je het deelt)', async () => {
    spies.fout = { code: '500', message: 'x' };
    await planBevestigen(t('gevoelig.ja'));
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(`/doel/${DOEL}`);
    expect(JSON.stringify(spies.meld.mock.calls.map((c) => c.slice(1)))).not.toMatch(/antwoord|"ja"|gevoelig_/);
  });
});
