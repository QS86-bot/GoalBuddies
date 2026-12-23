import { beforeEach, describe, expect, it, vi } from 'vitest';

import { startAlsHijWacht } from './jobs';

/**
 * Een wachtende job krijgt alsnog een start, en verder niets — QS8-1005.
 *
 * ⚠️ De spy zit op de Supabase-client, dus `fetchJob()` en `werkJobAf()` zijn echt.
 *    De serverkant staat in `tests/rls/ai-vastgelopen-job.test.ts`; dat elk wachtend
 *    scherm deze functie gebruikt, in `tests/beloftes/wachten-op-de-coach.test.ts`.
 */
const db = vi.hoisted(() => ({ rij: vi.fn(), invoke: vi.fn() }));

vi.mock('../../lib/supabase', () => ({
  supabase: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: db.rij }) }) }),
    functions: { invoke: db.invoke },
  }),
}));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

const stand = (status: string) => ({ data: { id: 'j-1', status, output: null, error: null }, error: null });

beforeEach(() => {
  db.rij.mockReset();
  db.invoke.mockReset().mockResolvedValue({ error: null });
});

describe('startAlsHijWacht', () => {
  it('start een nieuwe job zonder eerst te kijken', async () => {
    await startAlsHijWacht({ jobId: 'j-1', hergebruikt: false });
    expect(db.rij).not.toHaveBeenCalled();
    expect(db.invoke.mock.calls).toEqual([['doelcoach', { body: { job_id: 'j-1' } }]]);
  });

  it('start een hergebruikte job die nog op queued staat', async () => {
    db.rij.mockResolvedValue(stand('queued'));
    await startAlsHijWacht({ jobId: 'j-1', hergebruikt: true });
    expect(db.invoke.mock.calls).toEqual([['doelcoach', { body: { job_id: 'j-1' } }]]);
  });

  it.each(['running', 'done', 'failed'])('laat een hergebruikte job op %s met rust', async (status) => {
    db.rij.mockResolvedValue(stand(status));
    await startAlsHijWacht({ jobId: 'j-1', hergebruikt: true });
    expect(db.invoke).not.toHaveBeenCalled();
  });

  it('probeert het toch als de stand niet te lezen is', async () => {
    db.rij.mockResolvedValue({ data: null, error: { message: 'offline' } });
    await startAlsHijWacht({ jobId: 'j-1', hergebruikt: true });
    expect(db.invoke).toHaveBeenCalledTimes(1);
  });
});
