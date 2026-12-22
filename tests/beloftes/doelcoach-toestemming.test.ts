import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AI_TOESTEMMINGEN, ZONDER_TOESTEMMING } from '../../src/shared/aitoestemming';

/**
 * `doelcoach` stuurt een plan-job zonder antwoord op de gezondheidsvraag niet naar de provider — QS8-965.
 *
 * ⚠️ De echte handler, met een nagemaakte database en een spy op `fetch`. De spy is de belofte: gaat er een verzoek naar
 *    de provider of niet. Dat het scherm het eerst vraagt, staat in `tests/render/doelplan-vraagt-eerst.test.ts`.
 *
 * ⚠️ Niet gemeten: de gedeployde functie. Die loopt achter tot iemand haar deployt.
 */
const db = vi.hoisted(() => ({
  job: null as Record<string, unknown> | null,
  updates: [] as Record<string, unknown>[],
}));

vi.mock('../edge/supabase-js-stub', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u-1' } } }) },
    from: (tabel: string) => {
      const keten = {
        select: () => keten,
        eq: () => keten,
        update: (rij: Record<string, unknown>) => {
          db.updates.push(rij);
          return keten;
        },
        maybeSingle: async () => ({ data: tabel === 'ai_jobs' ? db.job : { locale: 'nl' }, error: null }),
        then: (klaar: (u: unknown) => unknown) => klaar({ data: [{ id: 'j-1' }], error: null }),
      };
      return keten;
    },
  }),
}));

const provider = vi.fn();

async function roepAan(kind: string, input: unknown): Promise<Record<string, unknown>> {
  db.job = { id: 'j-1', user_id: 'u-1', goal_id: null, kind, status: 'queued', input };
  let handler: ((v: Request) => Response | Promise<Response>) | undefined;
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (s: string) => (s === 'SUPABASE_URL' ? 'https://db.example' : s.startsWith('SENTRY') ? undefined : 'sleutel') },
    serve: (f: typeof handler) => void (handler = f),
  };
  const naam = 'doelcoach';
  await import(`../../supabase/functions/${naam}/index.ts`);
  const antwoord = await handler!(
    new Request('https://x.example', { method: 'POST', headers: { Authorization: 'Bearer x' }, body: '{"job_id":"j-1"}' }),
  );
  return (await antwoord.json()) as Record<string, unknown>;
}

const prompts = () =>
  provider.mock.calls.filter(([url]) => String(url).includes('api.anthropic.com')).map(([, o]) => String((o as { body: string }).body));

beforeEach(() => {
  vi.resetModules();
  db.updates = [];
  provider.mockReset().mockImplementation(async () =>
    new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{}' }], usage: {} })),
  );
  vi.stubGlobal('fetch', provider);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as unknown as { Deno?: unknown }).Deno;
});

const ZIN = 'Stoppen met drinken';

describe('een plan-job zonder geldig antwoord', () => {
  it.each([
    ['geen antwoord', { zin: ZIN, streefdatum: '2027-06-01' }],
    ['een onbekend antwoord', { zin: ZIN, streefdatum: '2027-06-01', toestemming: 'gevoelig' }],
  ])('%s: niets naar de provider, en de job staat op failed zonder kosten', async (_naam, input) => {
    const uit = await roepAan('plan', input);
    expect(provider).not.toHaveBeenCalled();
    expect(uit).toMatchObject({ ok: false, reason: 'toestemming_ontbreekt' });
    expect(db.updates).toEqual([expect.objectContaining({ status: 'failed', error: ZONDER_TOESTEMMING, cost_cents: 0 })]);
  });
});

describe('een plan-job met antwoord', () => {
  it.each(AI_TOESTEMMINGEN)('%s: één aanroep, met de zin en zonder het antwoord', async (toestemming) => {
    await roepAan('plan', { zin: ZIN, streefdatum: '2027-06-01', toestemming });
    expect(prompts()).toHaveLength(1);
    expect(prompts()[0]).toContain(ZIN);
    expect(prompts()[0]).not.toContain('toestemming');
    expect(prompts()[0]).not.toContain('gevoelig');
    expect(db.updates.at(-1)).toMatchObject({ status: 'done' });
  });

  it('een andere soort job verandert niet', async () => {
    await roepAan('weekly_goals', { titel: 'x' });
    expect(prompts()).toHaveLength(1);
  });
});
