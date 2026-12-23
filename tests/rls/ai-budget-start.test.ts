import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

const DUUR = 8.8;

describe.skipIf(!rlsTestsConfigured)('METING QS8-1004', () => {
  let u: TestUser;
  beforeAll(async () => {
    u = await createTestUser('start-meting');
  }, 60_000);
  afterAll(removeTestUsers, 60_000);
  beforeEach(async () => {
    await adminDb().from('ai_jobs').delete().eq('user_id', u.id);
  });

  const klaarzetten = async (merk: string): Promise<string[]> => {
    const uit: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      const { data } = await u.db.rpc('vraag_ai_job', {
        p_kind: 'plan',
        p_goal_id: null as never,
        p_input: { zin: `${merk}-${i}` },
      });
      const a = data as { ok?: boolean; job_id?: string };
      if (a.ok === true && a.job_id !== undefined) uit.push(a.job_id);
    }
    return uit;
  };

  // De claim van de Doelcoach, letterlijk.
  const claim = async (id: string): Promise<boolean> => {
    const { data } = await adminDb()
      .from('ai_jobs')
      .update({ status: 'running' })
      .eq('id', id)
      .eq('status', 'queued')
      .select('id');
    return (data ?? []).length === 1;
  };

  it('tegelijk en na elkaar', async () => {
    for (const ronde of [1, 2, 3]) {
      await adminDb().from('ai_jobs').delete().eq('user_id', u.id);
      const ids = await klaarzetten(`t${ronde}`);
      const mocht = (await Promise.all(ids.map(claim))).filter(Boolean).length;
      console.log(`tegelijk ronde ${ronde}: klaar=${ids.length} gestart=${mocht} = ${(mocht * DUUR).toFixed(1)} cent`);
    }
    await adminDb().from('ai_jobs').delete().eq('user_id', u.id);
    const ids = await klaarzetten('na');
    let n = 0;
    for (const id of ids) {
      if (!(await claim(id))) continue;
      n += 1;
      await adminDb().from('ai_jobs').update({ status: 'done', cost_cents: DUUR }).eq('id', id);
    }
    const { data } = await u.db.rpc('ai_verbruik');
    console.log(`na elkaar: klaar=${ids.length} gestart=${n} meter=${JSON.stringify(data)}`);
    expect(true).toBe(true);
  }, 60_000);
});
