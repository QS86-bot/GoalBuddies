/**
 * Het AI-dagbudget geldt ook op het moment dat een job start — QS8-1004, 0402.
 *
 * ⚠️ **De belofte is een bedrag en geen aantal**: wat er gestart is kost hoogstens
 *    het budget plus één dure job. `vraag_ai_job()` toetst de aanvraag, de Doelcoach
 *    start; dit bestand toetst de naad ertussen.
 *
 * ⚠️ `claim()` is letterlijk de update van `weigerOfClaim()` in
 *    `supabase/functions/doelcoach/index.ts`, als `service_role` en door PostgREST:
 *    elk verzoek is zijn eigen transactie, en alleen dan is er iets te racen.
 *    Dat de Doelcoach bij een geweigerde claim niets naar de provider stuurt, staat in
 *    `tests/beloftes/doelcoach-budget.test.ts`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { now } from '../../src/shared/time';
import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

const SETUP_TIMEOUT = 60_000;
const TEST_TIMEOUT = 30_000;

/** `ai_job_reservering_cent()`; `tests/beloftes/doelcoach-reservering.test.ts` legt het getal vast. */
const DUUR = 8.8;

/** Zoveel dure jobs passen er: na vier is 35,2 van de 30 cent gereserveerd. */
const PAST_TEGELIJK = 4;

interface Claim {
  readonly gestart: boolean;
  readonly reden: string | null;
}

describe.skipIf(!rlsTestsConfigured)('het dagbudget bij de start van een AI-job', () => {
  let alice: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    [alice, bob] = await Promise.all([createTestUser('start-alice'), createTestUser('start-bob')]);
  }, SETUP_TIMEOUT);

  afterAll(removeTestUsers, SETUP_TIMEOUT);

  beforeEach(async () => {
    await adminDb().from('ai_jobs').delete().in('user_id', [alice.id, bob.id]);
  }, TEST_TIMEOUT);

  /** Vraagt `aantal` jobs aan zoals de app dat doet, en geeft de toegelaten ids. */
  async function klaarzetten(u: TestUser, aantal: number, merk: string): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < aantal; i += 1) {
      const { data } = await u.db.rpc('vraag_ai_job', {
        p_kind: 'plan',
        p_goal_id: null,
        p_input: { zin: `${merk}-${i}` },
      });
      const a = data as { ok?: boolean; job_id?: string };
      if (a.ok === true && a.job_id !== undefined) ids.push(a.job_id);
    }
    return ids;
  }

  async function claim(id: string): Promise<Claim> {
    const { data, error } = await adminDb()
      .from('ai_jobs')
      .update({ status: 'running' })
      .eq('id', id)
      .eq('status', 'queued')
      .select('id');
    return { gestart: (data ?? []).length === 1, reden: error?.message ?? null };
  }

  async function rondAf(id: string, kosten: number): Promise<void> {
    const { error } = await adminDb()
      .from('ai_jobs')
      .update({ status: 'done', cost_cents: kosten })
      .eq('id', id);
    expect(error).toBeNull();
  }

  /** Start en rondt elke job af voor de volgende begint. */
  async function naElkaar(ids: string[], kosten: number): Promise<number> {
    let gestart = 0;
    for (const id of ids) {
      if (!(await claim(id)).gestart) continue;
      gestart += 1;
      await rondAf(id, kosten);
    }
    return gestart;
  }

  /**
   * ⚠️ Drie rondes, want een race is een kans. 📏 Zonder het slot kwamen er per
   *    ronde vijf tot zeven door in plaats van vier.
   */
  it(
    'tien klaargezette jobs tegelijk starten: er komen er precies vier door',
    async () => {
      for (const ronde of [1, 2, 3]) {
        await adminDb().from('ai_jobs').delete().eq('user_id', alice.id);
        const ids = await klaarzetten(alice, 10, `race-${ronde}`);
        expect(ids).toHaveLength(10);

        const uit = await Promise.all(ids.map(claim));

        expect(uit.filter((c) => c.gestart), `ronde ${ronde}`).toHaveLength(PAST_TEGELIJK);
        for (const c of uit.filter((x) => !x.gestart)) expect(c.reden).toBe('ai_budget_op');
      }
    },
    TEST_TIMEOUT,
  );

  it(
    'na elkaar starten: dure jobs kosten samen hoogstens het budget plus één',
    async () => {
      const ids = await klaarzetten(alice, 10, 'na-elkaar');
      const { data } = await alice.db.rpc('ai_verbruik');
      const budget = Number((data as { budget_cent: number | string }).budget_cent);

      const gestart = await naElkaar(ids, DUUR);

      expect(gestart).toBe(PAST_TEGELIJK);
      expect(gestart * DUUR).toBeLessThanOrEqual(budget + DUUR);
    },
    TEST_TIMEOUT,
  );

  /** ⚠️ De andere kant: wie de app gewoon gebruikt, mag hier niets van merken. */
  it(
    'tien gewone jobs na elkaar passen nog steeds in een dag',
    async () => {
      expect(await naElkaar(await klaarzetten(alice, 10, 'gewoon'), 2.5)).toBe(10);
    },
    TEST_TIMEOUT,
  );

  it(
    'een job die klaar is geeft zijn reservering terug',
    async () => {
      const ids = await klaarzetten(alice, 6, 'terug');
      for (const id of ids.slice(0, PAST_TEGELIJK)) expect((await claim(id)).gestart).toBe(true);
      expect((await claim(ids[4]!)).reden).toBe('ai_budget_op');

      await rondAf(ids[0]!, 2.5);

      expect((await claim(ids[4]!)).gestart).toBe(true);
    },
    TEST_TIMEOUT,
  );

  it(
    'het budget van een ander telt niet mee',
    async () => {
      const vanAlice = await klaarzetten(alice, 5, 'alice');
      const [vanBob] = await klaarzetten(bob, 1, 'bob');
      await Promise.all(vanAlice.map(claim));

      expect((await claim(vanBob!)).gestart).toBe(true);
    },
    TEST_TIMEOUT,
  );

  it(
    'wat gisteren gedraaid is telt niet meer mee',
    async () => {
      const eergisteren = new Date(now().getTime() - 25 * 3_600_000).toISOString();
      const { error } = await adminDb().from('ai_jobs').insert(
        Array.from({ length: PAST_TEGELIJK }, (_, i) => ({
          user_id: alice.id, kind: 'plan', input: { zin: i }, input_hash: `oud-${i}`,
          status: 'done', cost_cents: DUUR, created_at: eergisteren,
        })),
      );
      expect(error).toBeNull();
      const [id] = await klaarzetten(alice, 1, 'vandaag');

      expect((await claim(id!)).gestart).toBe(true);
    },
    TEST_TIMEOUT,
  );

  /** Alleen de stap naar `running` is bewaakt: afronden en weigeren moeten altijd kunnen. */
  it(
    'met een vol budget is een job nog wel af te ronden',
    async () => {
      const ids = await klaarzetten(alice, 6, 'afronden');
      await Promise.all(ids.map(claim));
      const { data } = await adminDb().from('ai_jobs').select('id, status').eq('user_id', alice.id);

      for (const rij of data ?? []) {
        const { error } = await adminDb().from('ai_jobs').update({ status: 'failed' }).eq('id', rij.id);
        expect(error, rij.status).toBeNull();
      }
    },
    TEST_TIMEOUT,
  );

  it(
    'een job zonder persoon start niet',
    async () => {
      const [id] = await klaarzetten(alice, 1, 'wees');
      const los = await adminDb().from('ai_jobs').update({ user_id: null }).eq('id', id!);
      expect(los.error).toBeNull();

      // Batch M: een job zonder persoon draagt sinds 0344 nooit een vraag (CHECK ai_jobs_zonder_persoon_zonder_tekst), dus
      //    de poort van 0401 (QS8-971, `ai_vraag_is_leeg`) weigert hem eerst: triggers gaan op naam. De weigering is de
      //    belofte; de reden `ai_job_zonder_persoon` van 0402 is in dit schema niet meer te bereiken.
      expect(await claim(id!)).toEqual({ gestart: false, reden: 'ai_vraag_is_leeg' });
      await adminDb().from('ai_jobs').delete().eq('id', id!);
    },
    TEST_TIMEOUT,
  );
});
