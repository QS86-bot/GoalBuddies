import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * De query achter het bijschrift van de weekkaart — QS8-1016.
 *
 * ⚠️ Een vervangen voltooiing blijft staan (domeinregel 6) en kan een ander niveau dragen dan de geldende.
 *
 * IJKING — met de hand, 23-12-2026: `.is('superseded_by', null)` weg -> rood: het eerste geval.
 */
const db = vi.hoisted(() => ({
  rijen: [] as { weekly_goal_id: string; achieved_level: string; superseded_by: string | null }[],
  fout: null as { message: string } | null,
}));

vi.mock('../../lib/observability', () => ({ reportError: () => undefined }));
vi.mock('../../lib/supabase', () => ({
  supabase: () => ({
    from: () => {
      let rijen = db.rijen;
      const vraag = {
        select: () => vraag,
        in: (_kolom: string, ids: string[]) => ((rijen = rijen.filter((r) => ids.includes(r.weekly_goal_id))), vraag),
        is: () => ((rijen = rijen.filter((r) => r.superseded_by === null)), vraag),
        limit: (n: number) => Promise.resolve({ data: db.fout ? null : rijen.slice(0, n), error: db.fout }),
      };
      return vraag;
    },
  }),
}));

const { fetchIngediendeNiveaus } = await import('./approvals');

beforeEach(() => {
  db.fout = null;
  db.rijen = [
    { weekly_goal_id: 'w1', achieved_level: 'floor', superseded_by: 'c2' },
    { weekly_goal_id: 'w1', achieved_level: 'ceiling', superseded_by: null },
    { weekly_goal_id: 'w2', achieved_level: 'floor', superseded_by: null },
  ];
});

describe('fetchIngediendeNiveaus', () => {
  it('geeft per week het niveau van de geldende voltooiing', async () => {
    expect([...(await fetchIngediendeNiveaus(['w1', 'w2']))]).toEqual([
      ['w1', 'ceiling'],
      ['w2', 'floor'],
    ]);
  });

  it('geeft niets terug bij een fout, en werpt niet', async () => {
    db.fout = { message: 'stuk' };
    expect((await fetchIngediendeNiveaus(['w1'])).size).toBe(0);
  });
});
