import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BUDGET_OP } from '../../src/shared/aitoestemming';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';

/**
 * Wat de Doelcoach doet als het dagbudget op is, en wat een mislukte maar betaalde job boekt — QS8-1004.
 *
 * ⚠️ De echte handler, met een nagemaakte database en een spy op `fetch`. Dat de database een start boven het budget
 *    echt weigert, en met deze tekst, staat in `tests/rls/ai-budget-start.test.ts`.
 *
 * ⚠️ Dit toetst de bron en niet de gedeployde functie.
 */
const db = vi.hoisted(() => ({
  claimfout: null as { message: string } | null,
  locale: 'nl' as string | null,
  taak: {} as Record<string, unknown>,
  updates: [] as Record<string, unknown>[],
}));

const PLAN = { zin: 'Een marathon lopen' as unknown, streefdatum: '2027-06-01', toestemming: 'niet_gevoelig' };
const JOB = { id: 'j-1', user_id: 'u-1', goal_id: null, status: 'queued' };

vi.mock('../edge/supabase-js-stub', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u-1' } } }) },
    from: (tabel: string) => {
      let uitkomst: unknown = { data: [{ id: 'j-1' }], error: null };
      const keten = {
        select: () => keten,
        eq: () => keten,
        update: (rij: Record<string, unknown>) => {
          db.updates.push(rij);
          if (rij.status === 'running' && db.claimfout) uitkomst = { data: null, error: db.claimfout };
          return keten;
        },
        maybeSingle: async () => ({ data: rij(tabel), error: null }),
        then: (klaar: (u: unknown) => unknown) => klaar(uitkomst),
      };
      return keten;
    },
  }),
}));

/**
 * Wat de nagemaakte database per tabel teruggeeft.
 *
 * ⚠️ Sinds QS8-974 leest `doelcoach` bij een job over een bestaand doel eerst `doel_gevoeligheid`, en zonder antwoord
 *    weigert hij. Een "nee" laat de job naar de provider gaan, en daar gaat het hier om.
 */
function rij(tabel: string): Record<string, unknown> {
  if (tabel === 'ai_jobs') return { ...JOB, ...db.taak };
  if (tabel === 'doel_gevoeligheid') return { antwoord: 'nee' };
  return { locale: db.locale };
}

const provider = vi.fn();

async function start(): Promise<Response> {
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

const antwoordt = (romp: Record<string, unknown>) =>
  provider.mockImplementation(async () => new Response(JSON.stringify(romp)));

const TEKST = [{ type: 'text', text: '{}' }];
/** 1.000 tokens in en 8.000 uit, aan 200 en 1000 cent per miljoen. */
const VERBRUIK = { input_tokens: 1000, output_tokens: 8000 };
const GEBOEKT = { ...VERBRUIK, cost_cents: 8.2 };

beforeEach(() => {
  vi.resetModules();
  Object.assign(db, { claimfout: null, locale: 'nl', updates: [], taak: { kind: 'plan', input: PLAN } });
  provider.mockReset();
  antwoordt({ stop_reason: 'end_turn', content: TEKST, usage: VERBRUIK });
  vi.stubGlobal('fetch', provider);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as unknown as { Deno?: unknown }).Deno;
});

describe('het dagbudget is op bij de start', () => {
  // ⚠️ Sinds QS8-1061 (punt 8) een code en geen zin, in elke taal dezelfde: de app vertaalt hem. De zin die de
  //    gebruiker leest is daarom de zin van `coach.daglimiet`, in zijn eigen taal; dat toetst het tweede geval.
  it.each(['nl', 'en', null])('taal %s: niets naar de provider, en de job draagt de code', async (locale) => {
    Object.assign(db, { locale, claimfout: { message: 'ai_budget_op' } });

    const uit = await start();

    expect(await uit.json()).toMatchObject({ ok: false, reason: 'quota_reached' });
    expect(provider).not.toHaveBeenCalled();
    expect(db.updates).toEqual([
      { status: 'running' },
      expect.objectContaining({ status: 'failed', error: BUDGET_OP, cost_cents: 0 }),
    ]);
  });

  it.each([
    ['nl', nl['coach.daglimiet']],
    ['en', en['coach.daglimiet']],
  ] as const)('de code wordt in het %s de zin van de app', async (taal, zin) => {
    const { zetTaal } = await import('../../src/shared/i18n');
    const { aiFoutmelding } = await import('../../src/modules/ai/foutmelding');
    zetTaal(taal);
    expect(aiFoutmelding(BUDGET_OP)).toBe(zin);
    zetTaal('nl');
  });

  it('een andere weigering is geen vol budget: 409 en de job blijft ongemoeid', async () => {
    db.claimfout = { message: 'iets_anders' };

    expect((await start()).status).toBe(409);
    expect(provider).not.toHaveBeenCalled();
    expect(db.updates).toEqual([{ status: 'running' }]);
  });
});

/**
 * ⚠️ `ai_invoer_max()` begrenst de invoer in de database op 8.000 tekens. Die grens zegt alleen iets over de rekening als
 *    de prompt niet harder groeit dan de invoer. 📏 Met inspringing werden 7.801 tekens er 7,8 miljoen (security-review).
 */
describe('een diep geneste invoer blijft in de prompt zo groot als in de database', () => {
  const nest = () => {
    let diep: unknown = Array.from({ length: 2900 }, () => 0);
    for (let i = 0; i < 1000; i += 1) diep = [diep];
    return diep;
  };

  it.each([
    ['plan', { ...PLAN, zin: nest() }],
    // ⚠️ `doel` en niet `titel`: sinds QS8-974 gaan alleen de velden van `doelVoorDeAi()` mee naar de prompt.
    ['milestones', { doel: nest() }],
    ['weekly_goals', { doel: nest() }],
  ])('%s', async (kind, input) => {
    const doel = kind === 'plan' ? {} : { goal_id: 'g-1' };
    db.taak = { kind, input, ...doel };
    const promptlengte = async () => {
      await start();
      const verzoek = provider.mock.calls.at(-1)?.[1] as { body: string };
      return (JSON.parse(verzoek.body) as { messages: { content: string }[] }).messages[0]!.content.length;
    };
    const metNest = await promptlengte();
    vi.resetModules();
    db.taak = { kind, input: { ...input, zin: 'x', doel: 'x' }, ...doel };

    expect(metNest - (await promptlengte())).toBeLessThan(8_000);
  });
});

describe('een mislukte job die wel betaald is', () => {
  it.each([
    ['afgekapt', { stop_reason: 'max_tokens', content: TEKST }],
    ['geweigerd door het model', { stop_reason: 'refusal', content: [] }],
    ['zonder tekst', { stop_reason: 'end_turn', content: [] }],
    ['geen geldige JSON', { stop_reason: 'end_turn', content: [{ type: 'text', text: '{' }] }],
  ])('%s: het echte bedrag staat op de rij', async (_naam, romp) => {
    antwoordt({ ...romp, usage: VERBRUIK });
    await start();
    expect(db.updates.at(-1)).toMatchObject({ status: 'failed', ...GEBOEKT });
  });

  it.each([
    ['een time-out', async () => Promise.reject(new Error('afgebroken'))],
    ['een storing', async () => new Response('overbelast', { status: 529 })],
  ])('%s: geen bedrag, dus het voorschot telt', async (_naam, doe) => {
    provider.mockImplementation(doe);
    await start();
    expect(db.updates.at(-1)).toMatchObject({ status: 'failed' });
    expect(db.updates.at(-1)).not.toHaveProperty('cost_cents');
  });

  it('een geslaagde job boekt hetzelfde bedrag', async () => {
    await start();
    expect(db.updates.at(-1)).toMatchObject({ status: 'done', ...GEBOEKT });
  });
});
