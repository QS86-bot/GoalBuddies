import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Lukt de claim niet, dan gaat er niets naar de provider — QS8-979.
 *
 * ⚠️ De database weigert een te oude job op de stap `queued` naar `running`
 *    (migratie 0367). Dat houdt alleen geld tegen als de Doelcoach eerst claimt en
 *    bij een fout stopt. Dit is die helft: de echte handler, met een nagemaakte
 *    database en een spy op `fetch`. De andere helft staat in
 *    `tests/rls/ai-budget.test.ts`.
 *
 * ⚠️ Dit toetst de bron en niet de gedeployde functie.
 */
type Uitkomst = { data: { id: string }[] | null; error: { message: string } | null };

const db = vi.hoisted(() => ({ claim: null as unknown, updates: [] as Record<string, unknown>[] }));

const JOB = {
  id: 'j-1', user_id: 'u-1', goal_id: null, kind: 'plan', status: 'queued',
  input: { zin: 'Een marathon lopen', streefdatum: '2027-06-01', toestemming: 'niet_gevoelig' },
};

vi.mock('../edge/supabase-js-stub', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u-1' } } }) },
    from: (tabel: string) => {
      let uitkomst: unknown = { data: null, error: null };
      const keten = {
        select: () => keten,
        eq: () => keten,
        update: (rij: Record<string, unknown>) => {
          db.updates.push(rij);
          if (rij.status === 'running') uitkomst = db.claim;
          return keten;
        },
        maybeSingle: async () => ({ data: tabel === 'ai_jobs' ? JOB : { locale: 'nl' }, error: null }),
        then: (klaar: (u: unknown) => unknown) => klaar(uitkomst),
      };
      return keten;
    },
  }),
}));

const provider = vi.fn();

async function start(claim: Uitkomst): Promise<Response> {
  db.claim = claim;
  let handler: ((v: Request) => Response | Promise<Response>) | undefined;
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (s: string) => (s === 'SUPABASE_URL' ? 'https://db.example' : s.startsWith('SENTRY') ? undefined : 'sleutel') },
    serve: (f: typeof handler) => void (handler = f),
  };
  const naam = 'doelcoach';
  await import(`../../supabase/functions/${naam}/index.ts`);
  return handler!(
    new Request('https://x.example', { method: 'POST', headers: { Authorization: 'Bearer x' }, body: '{"job_id":"j-1"}' }),
  );
}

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

describe('de claim van de Doelcoach', () => {
  it.each<[string, Uitkomst]>([
    ['de database weigert de job', { data: null, error: { message: 'ai_job_te_oud' } }],
    ['een andere aanroep was eerder', { data: [], error: null }],
  ])('%s: 409, geen verzoek naar de provider en niets op done', async (_naam, claim) => {
    const antwoord = await start(claim);
    expect(antwoord.status).toBe(409);
    expect(provider).not.toHaveBeenCalled();
    expect(db.updates).toEqual([{ status: 'running' }]);
  });

  it('lukt de claim, dan gaat er precies één verzoek naar de provider', async () => {
    const antwoord = await start({ data: [{ id: 'j-1' }], error: null });
    expect(antwoord.status).toBe(200);
    expect(provider).toHaveBeenCalledTimes(1);
  });
});
