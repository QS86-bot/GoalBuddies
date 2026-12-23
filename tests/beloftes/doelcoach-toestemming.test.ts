import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AI_TOESTEMMINGEN,
  ANTWOORD_ONLEESBAAR,
  MET_TOESTEMMING,
  TIP_STAAT_UIT,
  TOESTEMMING_NODIG,
  ZONDER_TOESTEMMING,
} from '../../src/shared/aitoestemming';

/**
 * `doelcoach` stuurt een plan-job zonder antwoord op de gezondheidsvraag, en elke mijlpaaltip, niet naar de provider — QS8-965.
 * Bij de Doelcoach en de weekdoelen leest hij het antwoord zelf uit `doel_gevoeligheid` — QS8-974.
 *
 * ⚠️ De echte handler, met een nagemaakte database en een spy op `fetch`. De spy is de belofte: gaat er een verzoek naar
 *    de provider of niet. Dat het scherm het eerst vraagt, staat in `tests/render/doelplan-vraagt-eerst.test.ts`.
 *
 * ⚠️ Niet gemeten: de gedeployde functie. Die loopt achter tot iemand haar deployt.
 */
const db = vi.hoisted(() => ({
  job: null as Record<string, unknown> | null,
  updates: [] as Record<string, unknown>[],
  /** De rijen van `doel_gevoeligheid`, en of het lezen mislukt. */
  antwoorden: [] as { goal_id: string; user_id: string; antwoord: string }[],
  leesfout: false,
  /** Wie de job heeft en hoe hij ervoor staat, en of de claim nog lukt. */
  eigenaar: 'u-1',
  status: 'queued',
  claimLukt: true,
}));
/** Een bruikbare mijlpaal van deze gebruiker: zonder rij strandt de job vanzelf, en dan zegt nul aanroepen niets. */
const MIJLPAAL = vi.hoisted(() => ({
  title: 'Een maand', description: null, target_date: null,
  goals: { title: 'Stoppen met drinken', category: 'self_care', owner_id: 'u-1' },
}));

vi.mock('../edge/supabase-js-stub', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u-1' } } }) },
    from: (tabel: string) => {
      const filters: Record<string, unknown> = {};
      // ⚠️ De filters tellen echt mee: zonder dat blijft een vergeten `user_id` of `goal_id` hier groen.
      const antwoord = () =>
        db.leesfout
          ? { data: null, error: { message: 'kapot' } }
          : { data: db.antwoorden.find((r) => Object.entries(filters).every(([k, v]) => r[k as 'goal_id'] === v)) ?? null, error: null };
      const keten = {
        select: () => keten,
        eq: (kolom: string, waarde: unknown) => {
          filters[kolom] = waarde;
          return keten;
        },
        update: (rij: Record<string, unknown>) => {
          db.updates.push(rij);
          return keten;
        },
        maybeSingle: async () => {
          if (tabel === 'doel_gevoeligheid') return antwoord();
          return { data: tabel === 'ai_jobs' ? db.job : tabel === 'milestones' ? MIJLPAAL : { locale: 'nl' }, error: null };
        },
        upsert: async () => ({ error: null }),
        then: (klaar: (u: unknown) => unknown) => klaar({ data: db.claimLukt ? [{ id: 'j-1' }] : [], error: null }),
      };
      return keten;
    },
  }),
}));

const provider = vi.fn();

async function roepAan(kind: string, input: unknown, goalId: string | null = kind === 'plan' ? null : 'g-1'): Promise<Record<string, unknown>> {
  db.job = { id: 'j-1', user_id: db.eigenaar, goal_id: goalId, kind, status: db.status, input };
  let handler: ((v: Request) => Response | Promise<Response>) | undefined;
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (s: string) => (s === 'SUPABASE_URL' ? 'https://db.example' : s.startsWith('SENTRY') ? undefined : 'sleutel') },
    serve: (f: typeof handler) => void (handler = f),
  };
  vi.resetModules(); // `Deno.serve` loopt bij het laden; een test met twee aanroepen laadt hem dus twee keer.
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
  db.updates = [];
  db.antwoorden = [];
  Object.assign(db, { leesfout: false, eigenaar: 'u-1', status: 'queued', claimLukt: true });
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
});

const DOELJOB = { doel: ZIN, streefdatum: '2027-06-01', interview: { eerder_vastgelopen: 'stress' } };
const bewaard = (antwoord: string, wie = {}) => (db.antwoorden = [{ goal_id: 'g-1', user_id: 'u-1', antwoord, ...wie }]);

describe.each(['milestones', 'weekly_goals'])('een job over een bestaand doel (%s)', (kind) => {
  const geweigerd = async (input: unknown, melding: string, goalId?: null) => {
    const uit = await roepAan(kind, input, goalId === undefined ? 'g-1' : goalId);
    expect(provider).not.toHaveBeenCalled();
    expect(uit).toMatchObject({ ok: false });
    expect(db.updates).toEqual([expect.objectContaining({ status: 'failed', error: melding, input: {}, cost_cents: 0 })]);
  };

  it('zonder antwoord: niets naar de provider, ook niet met een toestemming in de job', async () => {
    await geweigerd(DOELJOB, ZONDER_TOESTEMMING);
    db.updates = [];
    await geweigerd({ ...DOELJOB, toestemming: MET_TOESTEMMING }, ZONDER_TOESTEMMING);
  });

  it('een antwoord op een ander doel of van een ander telt niet', async () => {
    bewaard('nee', { goal_id: 'g-2' });
    await geweigerd(DOELJOB, ZONDER_TOESTEMMING);
    db.updates = [];
    bewaard('nee', { user_id: 'u-2' });
    await geweigerd(DOELJOB, ZONDER_TOESTEMMING);
  });

  it('zonder doel, of met een onbekend antwoord: niets', async () => {
    bewaard('nee');
    await geweigerd(DOELJOB, ZONDER_TOESTEMMING, null);
    db.updates = [];
    bewaard('misschien');
    await geweigerd(DOELJOB, ZONDER_TOESTEMMING);
  });

  it('een mislukte lezing is geen nee', async () => {
    bewaard('nee');
    db.leesfout = true;
    await geweigerd(DOELJOB, ANTWOORD_ONLEESBAAR);
  });

  it('"ja": alleen de uitdrukkelijke toestemming telt, en niet een "nee" dat de client meestuurt', async () => {
    bewaard('ja');
    await geweigerd(DOELJOB, TOESTEMMING_NODIG);
    db.updates = [];
    await geweigerd({ ...DOELJOB, toestemming: 'niet_gevoelig' }, TOESTEMMING_NODIG);
  });

  it.each([
    ['nee', {}],
    ['liever_niet', {}],
    ['ja', { toestemming: MET_TOESTEMMING }],
  ])('"%s" met wat daarbij hoort: één aanroep, zonder het antwoord en zonder onbekende velden', async (antwoord, extra) => {
    bewaard(antwoord);
    await roepAan(kind, { ...DOELJOB, ...extra, smokkel: 'x-smokkel' });
    expect(prompts()).toHaveLength(1);
    expect(prompts()[0]).toContain(ZIN);
    expect(prompts()[0]).toContain('stress');
    for (const woord of ['toestemming', 'gevoelig', 'liever_niet', 'x-smokkel']) expect(prompts()[0]).not.toContain(woord);
    expect(db.updates.at(-1)).toMatchObject({ status: 'done' });
  });
});

describe('een soort die niet van de Doelcoach is (QS8-902)', () => {
  it.each(['todos', 'iets_nieuws'])('%s: niets naar de provider, en de job staat op failed zonder kosten', async (soort) => {
    const uit = await roepAan(soort, { tekst: ZIN, toestemming: 'gevoelig_met_toestemming' });
    expect(provider).not.toHaveBeenCalled();
    expect(uit).toMatchObject({ ok: false, reason: 'onbekende_soort' });
    expect(db.updates).toEqual([expect.objectContaining({ status: 'failed', cost_cents: 0 })]);
  });
});

it.each([
  ['van een ander', { eigenaar: 'u-2' }],
  ['die al loopt', { status: 'running' }],
  ['die een ander tabblad net claimde', { claimLukt: false }],
])('een job %s wordt niet nog eens verstuurd', async (_naam, stand) => {
  bewaard('nee');
  // Ook een antwoord van die ander: anders weigert de gezondheidsvraag hem al, en zegt nul aanroepen niets over de eigenaar.
  db.antwoorden.push({ goal_id: 'g-1', user_id: 'u-2', antwoord: 'nee' });
  Object.assign(db, stand);
  await roepAan('milestones', DOELJOB);
  expect(provider).not.toHaveBeenCalled();
});

it('een onbekende soort job gaat nergens heen', async () => {
  bewaard('nee');
  expect(await roepAan('nieuwe_soort', DOELJOB)).toMatchObject({ ok: false, reason: 'onbekende_soort' });
  expect(provider).not.toHaveBeenCalled();
});

describe('een mijlpaaltip', () => {
  // ⚠️ Ook met "nee" als bewaard antwoord: er is ook een AI-toestemming nodig, en die wordt nergens bewaard.
  beforeEach(() => void bewaard('nee'));
  it.each([
    ['de vorm die `vraag_ai_job()` doorlaat', { milestone_id: 'm-1' }],
    ['met een antwoord erbij', { milestone_id: 'm-1', toestemming: 'niet_gevoelig' }],
  ])('%s: niets naar de provider, en de job staat op failed zonder kosten', async (_naam, input) => {
    const uit = await roepAan('milestone_tip', input);
    expect(provider).not.toHaveBeenCalled();
    expect(uit).toMatchObject({ ok: false, reason: 'tip_staat_uit' });
    expect(db.updates).toEqual([expect.objectContaining({ status: 'failed', error: TIP_STAAT_UIT, cost_cents: 0 })]);
  });
});
