import { beforeEach, describe, expect, it, vi } from 'vitest';

/** De grens van de beschermingsquery — QS8-936: eigen rijen, pagineert, kapt af, fout zonder rauwe tekst. */
const range = vi.fn();
const eq = vi.fn();
const gte = vi.fn();
const lte = vi.fn();
const reportError = vi.fn();

vi.mock('../../lib/supabase', () => {
  const keten: Record<string, unknown> = {};
  keten.select = () => keten;
  keten.eq = (...a: unknown[]) => (eq(...a), keten);
  keten.gte = (...a: unknown[]) => (gte(...a), keten);
  keten.lte = (...a: unknown[]) => (lte(...a), keten);
  keten.order = () => keten;
  keten.range = (...a: unknown[]) => range(...a);
  return { supabase: () => ({ from: () => keten }) };
});
vi.mock('../../lib/observability', () => ({ reportError: (...a: unknown[]) => reportError(...a) }));
vi.mock('../../shared/i18n', () => ({ t: (s: string) => s }));

const { fetchEigenBeschermdeWeken, BESCHERMING_PAGINA, BESCHERMING_MAX_PAGINAS } = await import('./beschermde-weken');

const volle = () => Array.from({ length: BESCHERMING_PAGINA }, () => ({ cycle_start_date: '2026-01-05' }));

beforeEach(() => {
  for (const m of [range, eq, gte, lte, reportError]) m.mockReset();
});

describe('fetchEigenBeschermdeWeken', () => {
  it('filtert beide bronnen op de eigenaar, de passen op spent, en zet de datumgrenzen', async () => {
    range.mockResolvedValue({ data: [], error: null });
    await fetchEigenBeschermdeWeken('u1', '2026-10-19', '2026-11-16');
    expect(eq.mock.calls.filter((c) => c[0] === 'user_id')).toEqual([['user_id', 'u1'], ['user_id', 'u1']]);
    expect(eq).toHaveBeenCalledWith('event', 'spent');
    expect(lte).toHaveBeenCalledWith('starts_cycle', '2026-11-16');
    expect(lte).toHaveBeenCalledWith('cycle_start_date', '2026-11-16');
    expect(gte).toHaveBeenCalledWith('ends_cycle', '2026-10-19');
    expect(gte).toHaveBeenCalledWith('cycle_start_date', '2026-10-19');
  });

  it('zet zonder begin geen ondergrens', async () => {
    range.mockResolvedValue({ data: [], error: null });
    await fetchEigenBeschermdeWeken('u1', null, '2026-11-16');
    expect(gte).not.toHaveBeenCalled();
  });

  it('stopt op een korte pagina en meldt niet afgekapt', async () => {
    range.mockResolvedValue({ data: volle().slice(0, 3), error: null });
    const uit = await fetchEigenBeschermdeWeken('u1', null, '2026-11-16');
    expect(uit.afgekapt).toBe(false);
    expect(uit.passen).toHaveLength(3);
  });

  it('kapt af na de maximale pagina en zegt dat', async () => {
    range.mockResolvedValue({ data: volle(), error: null });
    const uit = await fetchEigenBeschermdeWeken('u1', null, '2026-11-16');
    expect(uit.afgekapt).toBe(true);
    expect(range).toHaveBeenCalledTimes(BESCHERMING_MAX_PAGINAS * 2);
  });

  it('gooit een gewone melding, nooit de rauwe fout, en meldt hem', async () => {
    range.mockResolvedValue({ data: null, error: { message: 'duplicate key value 4f2a' } });
    await expect(fetchEigenBeschermdeWeken('u1', null, '2026-11-16')).rejects.toThrow('statistiek.laden_mislukt');
    expect(reportError).toHaveBeenCalled();
  });
});
