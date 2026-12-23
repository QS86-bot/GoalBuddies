import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { now } from '../../src/shared/time';
import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

/**
 * Een AI-job die is blijven hangen, blokkeert dezelfde vraag hoogstens een uur
 * (QS8-1005, migratie 0400, besluit Quinten 23-12-2026).
 *
 * ⚠️ De naad: aanvragen als gebruiker langs `vraag_ai_job()`, en claimen met de
 *    update van `weigerOfClaim()` in `doelcoach/index.ts`, als `service_role`. Wat
 *    de poort teruggeeft moet ook echt te starten zijn.
 *
 * ⚠️ De grens hoort gelijk te zijn aan die van de trigger uit QS8-979.
 */
const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 30_000;
const MINUUT = 60_000;

interface Antwoord {
  readonly ok: boolean;
  readonly reason: string;
  readonly job_id: string;
  readonly hergebruikt: boolean;
}

describe.skipIf(!rlsTestsConfigured)('een vastgelopen AI-job', () => {
  let alice: TestUser;

  beforeAll(async () => {
    alice = await createTestUser('vastgelopen-alice');
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  beforeEach(async () => {
    const { error } = await adminDb().from('ai_jobs').delete().eq('user_id', alice.id);
    expect(error).toBeNull();
  }, TEST_TIMEOUT);

  const vraag = async (zin = 'Een marathon lopen'): Promise<Antwoord> => {
    const { data, error } = await alice.db.rpc('vraag_ai_job', {
      p_kind: 'plan',
      p_goal_id: null as never,
      p_input: { zin },
    });
    expect(error).toBeNull();
    return data as unknown as Antwoord;
  };

  const zet = async (id: string, status: string, minuten: number): Promise<void> => {
    const { error } = await adminDb()
      .from('ai_jobs')
      .update({ status, created_at: new Date(now().getTime() - minuten * MINUUT).toISOString() })
      .eq('id', id);
    expect(error).toBeNull();
  };

  const claim = async (id: string): Promise<number> => {
    const { data } = await adminDb()
      .from('ai_jobs').update({ status: 'running' }).eq('id', id).eq('status', 'queued').select('id');
    return data?.length ?? 0;
  };

  it('geeft binnen het uur dezelfde wachtende job terug, en die is te starten', async () => {
    const eerste = await vraag();
    await zet(eerste.job_id, 'queued', 55);

    const tweede = await vraag();
    expect(tweede).toMatchObject({ reason: 'bezig', hergebruikt: true, job_id: eerste.job_id });
    expect(await claim(tweede.job_id)).toBe(1);
  }, TEST_TIMEOUT);

  it('geeft een lopende job binnen het uur terug en betaalt dus niet dubbel', async () => {
    const eerste = await vraag();
    await zet(eerste.job_id, 'running', 55);
    expect(await vraag()).toMatchObject({ reason: 'bezig', job_id: eerste.job_id });
  }, TEST_TIMEOUT);

  it.each(['queued', 'running'])('geeft na een uur op %s een nieuwe job die wel start', async (status) => {
    const eerste = await vraag();
    await zet(eerste.job_id, status, 65);

    const tweede = await vraag();
    expect(tweede).toMatchObject({ reason: 'queued', hergebruikt: false });
    expect(tweede.job_id).not.toBe(eerste.job_id);
    expect(await claim(tweede.job_id)).toBe(1);

    // De nieuwe neemt de plek van de oude over: nog eens vragen maakt er geen derde.
    expect(await vraag()).toMatchObject({ reason: 'bezig', job_id: tweede.job_id });
  }, TEST_TIMEOUT);

  // Anders is laten vastlopen een gratis poging.
  it('telt vastgelopen jobs gewoon mee in het dagbudget', async () => {
    for (let i = 0; i < 10; i += 1) {
      const job = await vraag(`zin ${i}`);
      expect(job.reason).toBe('queued');
      await zet(job.job_id, 'queued', 65);
    }
    expect((await vraag('zin 0')).reason).toBe('quota_reached');
  }, TEST_TIMEOUT);

  it('laat een antwoord dat klaar is wel de hele dag terugkomen', async () => {
    const eerste = await vraag();
    await zet(eerste.job_id, 'done', 23 * 60);
    expect(await vraag()).toMatchObject({ reason: 'cache', job_id: eerste.job_id });
  }, TEST_TIMEOUT);
});
