// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { now, userCycle } from '@/shared/time';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Vandaag openen stuurt niets naar de AI — QS8-965, besluit van Quinten van 22-12-2026.
 *
 * ⚠️ De echte `useVandaag()` met de echte modules; alleen de Supabase-client is nagemaakt. De stand is precies die waarin de tip
 *    vroeger vanzelf vertrok: een goedgekeurd weekdoel, een volgende mijlpaal en nog geen tip. De test eist ook dat hij die
 *    mijlpaal echt ophaalt, anders is nul aanroepen niets waard.
 *
 * IJKING: de tabel in `docs/decisions/2026-12-22-eerst-de-vraag-dan-de-ai.md`.
 */
const spies = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn(), tabellen: [] as string[], rijen: {} as Record<string, unknown[]> }));

vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('@/lib/supabase', () => {
  const vraag = (tabel: string) => {
    spies.tabellen.push(tabel);
    const uitslag = { data: spies.rijen[tabel] ?? [], error: null, count: 0 };
    const keten: unknown = new Proxy({}, {
      get: (_d, naam) => {
        if (naam === 'then') return (klaar: (u: unknown) => unknown) => Promise.resolve(uitslag).then(klaar);
        if (naam === 'maybeSingle' || naam === 'single') return async () => ({ data: uitslag.data[0] ?? null, error: null });
        return () => keten;
      },
    });
    return keten;
  };
  const kanaal = { on: () => kanaal, subscribe: () => kanaal };
  return {
    supabase: () => ({
      from: vraag,
      rpc: (naam: string, ...rest: unknown[]) => {
        spies.rpc(naam, ...rest);
        return vraag(`rpc:${naam}`);
      },
      functions: { invoke: (...a: unknown[]) => { spies.invoke(...a); return Promise.resolve({ data: null, error: null }); } },
      channel: () => kanaal,
      removeChannel: async () => 'ok',
    }),
  };
});
const profiel = { id: 'u-1', tz: 'Europe/Amsterdam', week_start_day: 1, created_at: '2026-01-01T00:00:00Z' };
vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({ profiel, loading: false, error: null, refresh: async () => undefined }),
}));

const { useVandaag } = await import('@/schermen/vandaag/useVandaag');

function Proef() {
  useVandaag();
  return createElement('div');
}

beforeEach(() => {
  spies.rpc.mockReset();
  spies.invoke.mockReset();
  spies.tabellen.length = 0;
  const start = userCycle({ tz: profiel.tz, weekStartDay: 1 }, now()).startDate;
  spies.rijen['weekly_goals'] = [{ id: 'w-1', goal_id: 'g-1', title: 'Drie dagen niet roken', status: 'approved', cycle_start: start }];
  spies.rijen['milestones'] = [{ id: 'm-1', goal_id: 'g-1', title: 'Een maand', status: 'todo', order_index: 1, target_date: null, description: null }];
});
afterEach(ruimAllesOp);

describe('Vandaag openen', () => {
  it('vraagt geen AI-job aan en roept geen Edge Function aan', async () => {
    const s = await renderScherm(Proef);
    await vi.waitFor(() => expect(spies.tabellen).toContain('milestone_tips'));
    for (let i = 0; i < 5; i += 1) await s.wacht();
    expect(spies.rpc.mock.calls.filter(([naam]) => naam === 'vraag_ai_job')).toEqual([]);
    expect(spies.invoke).not.toHaveBeenCalled();
  });
});
