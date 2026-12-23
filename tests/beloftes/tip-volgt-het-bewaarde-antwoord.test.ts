import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TIP_ZONDER_TIK } from '../../src/shared/aitoestemming';

/**
 * De automatische mijlpaaltip volgt het bewaarde antwoord op de gezondheidsvraag — QS8-974, besluit van Quinten van 23-12-2026
 * (reactie b59a8f4d): *"De tip mag pas aan als laadTips() en doelcoach het bewaarde antwoord in doel_gevoeligheid lezen."*
 *
 * ⚠️⚠️ **Dit is de naad, en niet twee onderdelen naast elkaar.** `laadTips()` draait echt; zijn aanvraag legt een job neer, en
 *    `startAlsHijWacht()` voert de échte `doelcoach`-handler uit op die job. De spy op `fetch` naar `api.anthropic.com` is de belofte:
 *    gaat er een verzoek naar Anthropic of niet. Beide kanten lezen hun antwoord uit dezelfde nagemaakte `doel_gevoeligheid`.
 *
 * ⚠️ Het tweede blok slaat de app over (een oud tabblad, of een eigen aanroep van `vraag_ai_job()`): dan moet de server alleen al
 *    hetzelfde zeggen.
 *
 * ⚠️ Niet gemeten: de gedeployde functie. Die loopt achter tot iemand haar deployt (DEPLOY, de Edge-stap).
 */
const db = vi.hoisted(() => ({
  /** De rijen van `doel_gevoeligheid`, gedeeld door de app en de server. */
  antwoorden: [] as { goal_id: string; user_id: string; antwoord: string }[],
  leesfout: false,
  job: null as Record<string, unknown> | null,
  updates: [] as Record<string, unknown>[],
  tips: [] as Record<string, unknown>[],
  aanvragen: 0,
  /** Loopt zodra de server de mijlpaaltekst leest: wat de gebruiker in dat venster opslaat (QS8-1054). */
  bijDeMijlpaal: null as (() => void) | null,
}));

/** Twee mijlpalen van dezelfde eigenaar, op twee doelen, en één van een ander. De filters op `id` en `goal_id` tellen mee. */
const MIJLPALEN = vi.hoisted(() => [
  { id: 'm-1', goal_id: 'g-1', title: 'Een maand', description: null, target_date: null,
    goals: { title: 'Stoppen met drinken', category: 'self_care', owner_id: 'u-1' } },
  { id: 'm-2', goal_id: 'g-2', title: 'Een week', description: null, target_date: null,
    goals: { title: 'Een ander doel', category: 'self_care', owner_id: 'u-1' } },
  { id: 'm-3', goal_id: 'g-1', title: 'Van een ander', description: null, target_date: null,
    goals: { title: 'Stoppen met drinken', category: 'self_care', owner_id: 'u-2' } },
]);

/** De server: de systeemclient van `doelcoach`. De filters tellen mee, zodat een vergeten `user_id` hier niet groen blijft. */
vi.mock('../edge/supabase-js-stub', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u-1' } } }) },
    from: (tabel: string) => {
      const filters: Record<string, unknown> = {};
      const keten = {
        select: () => keten,
        eq: (kolom: string, waarde: unknown) => ((filters[kolom] = waarde), keten),
        // ⚠️ De filters horen bij de update: een weigering op een lopende job moet `running` noemen (QS8-1054).
        update: (rij: Record<string, unknown>) => (db.updates.push(rij), (rij.waar = filters), keten),
        upsert: async (rij: Record<string, unknown>) => (db.tips.push(rij), { error: null }),
        maybeSingle: async () => {
          if (tabel === 'doel_gevoeligheid') {
            if (db.leesfout) return { data: null, error: { message: 'kapot' } };
            const rij = db.antwoorden.find((r) => Object.entries(filters).every(([k, v]) => r[k as 'goal_id'] === v));
            return { data: rij ?? null, error: null };
          }
          if (tabel === 'milestones') {
            db.bijDeMijlpaal?.();
            const rij = MIJLPALEN.find((r) => Object.entries(filters).every(([k, v]) => r[k as 'id'] === v));
            return { data: rij ?? null, error: null };
          }
          return { data: tabel === 'ai_jobs' ? db.job : { locale: 'nl' }, error: null };
        },
        then: (klaar: (u: unknown) => unknown) => klaar({ data: [{ id: 'j-1' }], error: null }),
      };
      return keten;
    },
  }),
}));

/** De app: het doel, zijn volgende mijlpaal zonder tip, en het bewaarde antwoord zoals de eigenaar het via RLS leest. */
vi.mock('@/modules/goals', () => ({
  fetchVolgendeMijlpalen: async () => new Map([['g-1', { id: 'm-1' }]]),
  fetchMijlpaalTips: async () => new Map(),
  fetchGevoeligheden: async (ids: readonly string[]) => {
    if (db.leesfout) throw new Error('kapot');
    return new Map(db.antwoorden.filter((r) => ids.includes(r.goal_id) && r.user_id === 'u-1').map((r) => [r.goal_id, r.antwoord]));
  },
}));

/** De aanvraag legt de job neer zoals `vraag_ai_job()` dat doet, en `startAlsHijWacht()` roept de échte handler aan. */
vi.mock('@/modules/ai', () => ({
  vraagMijlpaalTip: async (goalId: string, milestoneId: string) => {
    db.aanvragen += 1;
    db.job = { id: 'j-1', user_id: 'u-1', goal_id: goalId, kind: 'milestone_tip', status: 'queued', input: { milestone_id: milestoneId } };
    return { ok: true, waarde: { jobId: 'j-1', hergebruikt: false } };
  },
  startAlsHijWacht: async () => void (await roepDoelcoach()),
}));

vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const provider = vi.fn();
const naarAnthropic = () => provider.mock.calls.filter(([url]) => String(url).includes('api.anthropic.com')).length;

async function roepDoelcoach(): Promise<Record<string, unknown>> {
  let handler: ((v: Request) => Response | Promise<Response>) | undefined;
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (s: string) => (s === 'SUPABASE_URL' ? 'https://db.example' : s.startsWith('SENTRY') ? undefined : 'sleutel') },
    serve: (f: typeof handler) => void (handler = f),
  };
  vi.resetModules(); // `Deno.serve` loopt bij het laden.
  const naam = 'doelcoach';
  await import(`../../supabase/functions/${naam}/index.ts`);
  const antwoord = await handler!(
    new Request('https://x.example', { method: 'POST', headers: { Authorization: 'Bearer x' }, body: '{"job_id":"j-1"}' }),
  );
  return (await antwoord.json()) as Record<string, unknown>;
}

async function laadTipsEcht(): Promise<void> {
  const { laadTips } = await import('../../src/schermen/vandaag/tips');
  await laadTips(['g-1'], { current: new Set() });
}

const bewaar = (antwoord: string, wie: Partial<{ goal_id: string; user_id: string }> = {}) =>
  void db.antwoorden.push({ goal_id: 'g-1', user_id: 'u-1', antwoord, ...wie });

beforeEach(() => {
  Object.assign(db, { antwoorden: [], leesfout: false, job: null, updates: [], tips: [], aanvragen: 0, bijDeMijlpaal: null });
  provider.mockReset().mockImplementation(async () =>
    new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"tip":"Begin klein."}' }], usage: {} })),
  );
  vi.stubGlobal('fetch', provider);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as unknown as { Deno?: unknown }).Deno;
});

it('de vlag staat aan (besluit b59a8f4d)', () => {
  expect(TIP_ZONDER_TIK).toBe(true);
});

/** Elk bewaard antwoord, met wat er dan naar Anthropic gaat. Eén tabel voor de app en de server. */
const GEVALLEN: readonly [string, () => void, number][] = [
  ['nee', () => bewaar('nee'), 1],
  ['ja', () => bewaar('ja'), 0],
  ['zeg ik liever niet', () => bewaar('liever_niet'), 0],
  ['nog niet beantwoord', () => undefined, 0],
  ['een onbekende waarde', () => bewaar('misschien'), 0],
  ['een "nee" van een ander', () => bewaar('nee', { user_id: 'u-2' }), 0],
  ['een "nee" op een ander doel', () => bewaar('nee', { goal_id: 'g-2' }), 0],
  ['een mislukte lezing', () => (bewaar('nee'), (db.leesfout = true)), 0],
];

describe('Vandaag → doelcoach, samen', () => {
  it.each(GEVALLEN)('%s', async (_naam, zet, verwacht) => {
    zet();
    await laadTipsEcht();
    expect(naarAnthropic()).toBe(verwacht);
    expect(db.aanvragen).toBe(verwacht); // de app vraagt niet eens aan; er komt geen job en geen plek uit het dagquotum
    if (verwacht === 1) expect(db.tips).toEqual([expect.objectContaining({ milestone_id: 'm-1', body: 'Begin klein.' })]);
  });
});

describe('doelcoach alleen, zonder de app (een oud tabblad, een eigen aanroep)', () => {
  it.each(GEVALLEN)('%s', async (_naam, zet, verwacht) => {
    zet();
    db.job = { id: 'j-1', user_id: 'u-1', goal_id: 'g-1', kind: 'milestone_tip', status: 'queued', input: { milestone_id: 'm-1' } };
    const uit = await roepDoelcoach();
    expect(naarAnthropic()).toBe(verwacht);
    if (verwacht === 0) {
      expect(uit).toMatchObject({ ok: false });
      expect(db.updates).toEqual([expect.objectContaining({ status: 'failed', cost_cents: 0 })]);
    }
  });

  it.each([
    ['een mijlpaal van een ander doel dan de job', 'm-2'],
    ['een mijlpaal op een doel van een ander', 'm-3'],
  ])('%s: nul, ook met een bewaard "nee" op het doel van de job', async (_naam, mijlpaal) => {
    bewaar('nee');
    bewaar('nee', { goal_id: 'g-2' });
    db.job = { id: 'j-1', user_id: 'u-1', goal_id: 'g-1', kind: 'milestone_tip', status: 'queued', input: { milestone_id: mijlpaal } };
    await roepDoelcoach();
    expect(naarAnthropic()).toBe(0);
  });

  it('een toestemming in de jobinvoer telt bij een tip niet: "ja" blijft nul', async () => {
    bewaar('ja');
    db.job = {
      id: 'j-1', user_id: 'u-1', goal_id: 'g-1', kind: 'milestone_tip', status: 'queued',
      input: { milestone_id: 'm-1', toestemming: 'gevoelig_met_toestemming' },
    };
    expect(await roepDoelcoach()).toMatchObject({ ok: false, reason: 'tip_zonder_nee' });
    expect(naarAnthropic()).toBe(0);
  });
});

/**
 * Het venster tussen de eerste lezing en de mijlpaaltekst — QS8-1054 (M1 uit de review van #1078). De gebruiker slaat een nieuwe
 * mijlpaaltekst op terwijl de job loopt, en de migratie van QS8-1049 wist dan het "nee". De nagemaakte database doet hier hetzelfde op het moment dat
 * `doelcoach` de mijlpaal leest: de eerste lezing zag nog "nee".
 */
describe('het antwoord verandert terwijl de tip-job loopt', () => {
  const job = () =>
    (db.job = { id: 'j-1', user_id: 'u-1', goal_id: 'g-1', kind: 'milestone_tip', status: 'queued', input: { milestone_id: 'm-1' } });

  it.each([
    ['het "nee" vervalt (QS8-1049)', () => (db.antwoorden = [])],
    ['het wordt een "ja"', () => (db.antwoorden = [{ goal_id: 'g-1', user_id: 'u-1', antwoord: 'ja' }])],
    ['de tweede lezing mislukt', () => (db.leesfout = true)],
  ])('%s: nul naar Anthropic, en de lopende job gaat op failed', async (_naam, verander) => {
    bewaar('nee');
    job();
    db.bijDeMijlpaal = verander;
    expect(await roepDoelcoach()).toMatchObject({ ok: false });
    expect(naarAnthropic()).toBe(0);
    expect(db.tips).toEqual([]);
    // ⚠️ Met de filters erbij: `queued` raakt op een lopende job nul rijen, en dan blijft hij een uur `running` (0400).
    expect(db.updates).toContainEqual(
      expect.objectContaining({ status: 'failed', cost_cents: 0, waar: { id: 'j-1', status: 'running' } }),
    );
  });

  it('blijft het "nee" staan, dan gaat de tip gewoon', async () => {
    bewaar('nee');
    job();
    db.bijDeMijlpaal = () => undefined;
    expect(await roepDoelcoach()).toMatchObject({ ok: true });
    expect(naarAnthropic()).toBe(1);
  });
});
