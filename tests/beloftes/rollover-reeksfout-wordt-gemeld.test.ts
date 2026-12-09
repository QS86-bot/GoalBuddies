import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * De belofte: **een haperende `herbereken_reeks` verdwijnt niet stil** — QS8-867.
 *
 * ⚠️ **De naad, en daarom de échte handler.** Tot dit issue stond in
 *    `herberekenReeksEnRisico()` een kale `await db.rpc('herbereken_reeks', …)`: de fout
 *    kwam terug als waarde en niemand las hem. Een test op de RPC alleen blijft groen als
 *    de edge function de uitkomst weer weggooit (regel 18, vraag 3); deze niet.
 *
 *    Dat de volgende run het opnieuw probeert, is een eigenschap van de database (0349) en
 *    staat in `tests/rls/weekpas-venster-herkansing.test.ts`. Hier gaat het om de andere
 *    helft: dat iemand het ziet.
 *
 * ⚠️ **De nagemaakte client is een opname, geen gedrag.** Eén profiel, één afsluiting
 *    met twee geraakte doelen, en een `herbereken_reeks` die voor de doelen uit `HAPERT`
 *    een fout teruggeeft zoals supabase-js dat doet: als waarde, niet als worp.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 09-12-2026): de foutcontrole na
 *    `herbereken_reeks` uitgeschakeld → "meldt een haperende herberekening" en "telt
 *    elke hapering" rood; de andere twee groen.
 */

const DOEL_A = '00000000-0000-4000-8000-00000000000a';
const DOEL_B = '00000000-0000-4000-8000-00000000000b';
const PROFIEL = '00000000-0000-4000-8000-000000000001';

const opname = {
  rpcs: [] as { naam: string; args: Record<string, unknown> }[],
  alarmen: [] as { waar: string; extra: Record<string, unknown> }[],
};

/** De doelen waarvoor `herbereken_reeks` deze run een fout teruggeeft. */
let HAPERT = new Set<string>();

/**
 * Een `select` op `profiles` met `gte`/`lt` en `range`: één profiel. De rollover begint op
 * een willekeurige plek en leest in twee bereiken; het profiel valt in precies één ervan.
 */
function profielenQuery() {
  let filter: (id: string) => boolean = () => true;
  let van = 0;
  const q = {
    select: () => q,
    gte: (_k: string, w: string) => { filter = (id) => id >= w; return q; },
    lt: (_k: string, w: string) => { filter = (id) => id < w; return q; },
    order: () => q,
    range: (a: number) => { van = a; return q; },
    then: (klaar: (r: unknown) => void) => {
      const data = [{ id: PROFIEL, week_start_day: 1, tz: 'Europe/Amsterdam' }]
        .filter((p) => filter(p.id)).slice(van);
      return Promise.resolve({ data, error: null }).then(klaar);
    },
  };
  return q;
}

/** Elke andere tabel: een keten die "niets te doen" teruggeeft. */
function legeQuery() {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'in', 'lt', 'lte', 'gte', 'order', 'update', 'insert', 'range']) {
    q[m] = () => q;
  }
  q.maybeSingle = () => Promise.resolve({ data: null, error: null });
  q.then = (klaar: (r: unknown) => void) => Promise.resolve({ data: [], error: null }).then(klaar);
  return q;
}

function rpc(naam: string, args: Record<string, unknown> = {}) {
  opname.rpcs.push({ naam, args });
  if (naam === 'neem_uurjob_slot') return Promise.resolve({ data: true, error: null });
  if (naam === 'sluit_verstreken_weken_af') {
    return Promise.resolve({
      data: [{ gemist: 1, vrijgesteld: 0, gered: 0, geraakte_doelen: [DOEL_A, DOEL_B], mislukt: 0 }],
      error: null,
    });
  }
  if (naam === 'herbereken_reeks' && HAPERT.has(String(args.p_goal_id))) {
    return Promise.resolve({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } });
  }
  const lijst = naam.startsWith('verlopen_') || naam === 'maak_seizoensrecaps' || naam === 'weekplan_kandidaten';
  return Promise.resolve({ data: lijst ? [] : 0, error: null });
}

vi.mock('jsr:@supabase/supabase-js@2', () => ({
  createClient: () => ({
    from: (tabel: string) => (tabel === 'profiles' ? profielenQuery() : legeQuery()),
    rpc,
    storage: { from: () => ({ remove: () => Promise.resolve({ data: [], error: null }) }) },
  }),
}));

vi.mock('../../supabase/functions/_shared/melden.ts', () => ({
  meld: async (_fout: unknown, waar: string, extra: Record<string, unknown> = {}) => {
    opname.alarmen.push({ waar, extra });
    return 'verstuurd';
  },
}));

type Afhandelaar = (verzoek: Request) => Response | Promise<Response>;

/** Een service_role-JWT; de handtekening controleert het platform, niet de functie. */
function serviceRoleToken(): string {
  const deel = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${deel({ alg: 'HS256' })}.${deel({ role: 'service_role' })}.x`;
}

async function draai(): Promise<Record<string, unknown>> {
  let gevangen: Afhandelaar | undefined;
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (k: string) => (k === 'SUPABASE_URL' ? 'https://proef.supabase.co' : undefined) },
    serve: (a: Afhandelaar) => {
      gevangen = a;
      return { finished: Promise.resolve(), shutdown: () => Promise.resolve() };
    },
  };
  const naam = 'rollover';
  await import(`../../supabase/functions/${naam}/index.ts`);
  if (gevangen === undefined) throw new Error('rollover gaf geen handler aan Deno.serve');
  const antwoord = await gevangen(new Request('https://proef.supabase.co/functions/v1/rollover', {
    method: 'POST',
    headers: { Authorization: `Bearer ${serviceRoleToken()}` },
  }));
  expect(antwoord.status).toBe(200);
  return (await antwoord.json()) as Record<string, unknown>;
}

const reeksAlarmen = () => opname.alarmen.filter((a) => a.waar === 'rollover.reeks');
const aanroepen = (naam: string) => opname.rpcs.filter((r) => r.naam === naam).map((r) => r.args.p_goal_id);

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-17T04:00:00Z'));
  HAPERT = new Set();
  opname.rpcs = [];
  opname.alarmen = [];
});

afterEach(() => {
  vi.useRealTimers();
  delete (globalThis as { Deno?: unknown }).Deno;
});

describe('de rollover op de naad met herbereken_reeks (QS8-867)', () => {
  it('meldt een haperende herberekening met een vaste code', async () => {
    HAPERT = new Set([DOEL_A]);
    await draai();

    expect(reeksAlarmen()).toEqual([
      { waar: 'rollover.reeks', extra: { code: 'rollover_reeks_fout', count: 1 } },
    ]);
  });

  it('telt elke hapering, in één melding per profiel', async () => {
    HAPERT = new Set([DOEL_A, DOEL_B]);
    await draai();

    expect(reeksAlarmen()).toEqual([
      { waar: 'rollover.reeks', extra: { code: 'rollover_reeks_fout', count: 2 } },
    ]);
  });

  it('meldt niets als elke herberekening slaagt', async () => {
    await draai();

    expect(aanroepen('herbereken_reeks')).toEqual([DOEL_A, DOEL_B]);
    expect(reeksAlarmen()).toEqual([]);
  });

  it('rekent het risico ook na een haperende reeks door, en houdt geen doel-id in de melding', async () => {
    HAPERT = new Set([DOEL_A]);
    await draai();

    expect(aanroepen('herbereken_risico')).toEqual([DOEL_A, DOEL_B]);
    expect(JSON.stringify(opname.alarmen)).not.toContain(DOEL_A);
  });
});
