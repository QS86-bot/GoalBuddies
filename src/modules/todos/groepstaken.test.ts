import { beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../shared/i18n';

import { fetchGroepstaken, naarGroepstaak } from './groepstaken';
import type { GroepstaakRuw } from './groepstaken-lezen';

/**
 * De datalaag van de gedeelde to-do's — QS8-1013. Wat er onder RLS terugkomt staat in `tests/rls/groepstaken.test.ts`.
 *
 * IJKING — met de hand, 23-12-2026:
 *   A  de toets op `gedeeld_met` weg uit `naarGroepstaak()` -> 'alleen een omschrijving die …'
 *   B  `deelbaar &&` weg -> 'in een groep die geen omschrijving mag lezen …'
 *   C  `ruw.slice(0, aantal)` weg -> 'vraagt één rij extra …'
 *   D  de fout van de tweede vraag negeren -> 'een mislukte vraag naar de groep …'
 */
const lees = vi.hoisted(() => ({ taken: vi.fn(), deelbaar: vi.fn() }));
vi.mock('../../lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('./groepstaken-lezen', () => ({ leesGroepstaken: lees.taken, leesOmschrijvingDeelbaar: lees.deelbaar }));

function rij(id: string, gedeeldMet: string | null = null): GroepstaakRuw {
  return {
    id,
    user_id: 'anna',
    body: `taak ${id}`,
    done_at: null,
    profiles: { display_name: 'Anna' },
    todo_omschrijvingen: { tekst: 'geheim', gedeeld_met: gedeeldMet },
  };
}

beforeEach(() => {
  lees.taken.mockReset().mockResolvedValue({ data: [], error: null });
  lees.deelbaar.mockReset().mockResolvedValue({ deelbaar: true, fout: null });
});

describe('naarGroepstaak', () => {
  it('alleen een omschrijving die met deze groep gedeeld is, gaat mee', () => {
    expect(naarGroepstaak(rij('1', 'g'), 'g', true).omschrijving).toBe('geheim');
    expect(naarGroepstaak(rij('1', null), 'g', true).omschrijving).toBeNull();
    expect(naarGroepstaak(rij('1', 'ander'), 'g', true).omschrijving).toBeNull();
  });

  it('in een groep die geen omschrijving mag lezen ziet de eigenaar zijn eigen omschrijving ook niet', () => {
    expect(naarGroepstaak(rij('1', 'g'), 'g', false).omschrijving).toBeNull();
  });

  it('geeft of iets klaar is, en niet wanneer', () => {
    const uit = naarGroepstaak({ ...rij('1'), done_at: '2026-12-01T10:00:00Z' }, 'g', true);
    expect(uit.klaar).toBe(true);
    expect(JSON.stringify(uit)).not.toContain('2026-12-01');
  });
});

describe('fetchGroepstaken', () => {
  it('vraagt één rij extra, geeft die niet terug en wijst de volgende bladzijde aan', async () => {
    lees.taken.mockResolvedValueOnce({ data: [rij('1'), rij('2'), rij('3')], error: null });
    const eerste = await fetchGroepstaken('g', null, 2);
    expect(lees.taken).toHaveBeenLastCalledWith(expect.anything(), 'g', { van: 0, tot: 2 });
    expect(eerste.rijen.map((r) => r.id)).toEqual(['1', '2']);

    lees.taken.mockResolvedValueOnce({ data: [rij('3')], error: null });
    const tweede = await fetchGroepstaken('g', eerste.volgende, 2);
    expect(lees.taken).toHaveBeenLastCalledWith(expect.anything(), 'g', { van: 2, tot: 4 });
    expect(tweede.volgende).toBeNull();
  });

  it('een mislukte vraag naar de taken of naar de groep is een fout en geen lege lijst', async () => {
    lees.taken.mockResolvedValueOnce({ data: null, error: { message: 'stuk' } });
    await expect(fetchGroepstaken('g')).rejects.toThrow(t('groepstaken.laden_mislukt'));
    lees.deelbaar.mockResolvedValueOnce({ deelbaar: false, fout: { message: 'stuk' } });
    await expect(fetchGroepstaken('g')).rejects.toThrow(t('groepstaken.laden_mislukt'));
  });
});
