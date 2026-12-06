import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchMijnKlassementen, KLASSEMENTEN_GROEPEN_PER_PAGINA } from './klassement';

const rpc = vi.fn();
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

/**
 * De aanroep van `mijn_klassementen()` — QS8-666 (A57b), 3c-ui. De RPC wordt vervangen door een fixture.
 *
 * ⚠️ **De cursor is de offset in groepen.** Een bladzijde met tien groepen op een totaal van twaalf heeft een volgende op offset tien; de laatste heeft er geen.
 *    Nul rijen is een lege bladzijde, geen fout.
 *
 * IJKING (met de hand): `offset + groepen < totaal` op `<=` zetten -> 'laatste bladzijde' valt om; de fout doorlaten zonder te gooien -> 'gooit bij een fout' valt om.
 */
const rij = (groep: string, user: string, tot = 12) => ({ group_id: groep, group_name: `G${groep}`, user_id: user, display_name: user, punten: 3, positie: 1, total_members: 4, total_groups: tot });

beforeEach(() => rpc.mockReset());

describe('fetchMijnKlassementen', () => {
  it('vraagt tien groepen per bladzijde op de offset van de cursor', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await fetchMijnKlassementen('20');
    expect(rpc).toHaveBeenCalledWith('mijn_klassementen', { p_limit: KLASSEMENTEN_GROEPEN_PER_PAGINA, p_offset: 20 });
  });

  it('geeft een volgende cursor zolang er groepen over zijn', async () => {
    const data = Array.from({ length: 10 }, (_, i) => rij(`g${i}`, 'u'));
    rpc.mockResolvedValue({ data, error: null });
    const pagina = await fetchMijnKlassementen(null);
    expect(pagina.rijen).toHaveLength(10);
    expect(pagina.volgende).toBe('10');
  });

  it('geeft geen volgende op de laatste bladzijde', async () => {
    rpc.mockResolvedValue({ data: [rij('a', 'u', 2), rij('b', 'u', 2)], error: null });
    expect((await fetchMijnKlassementen('0')).volgende).toBeNull();
  });

  it('nul rijen is een lege bladzijde en geen fout', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await fetchMijnKlassementen(null)).toEqual({ rijen: [], volgende: null });
  });

  it('gooit bij een fout, met de tekst voor de gebruiker', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'stuk' } });
    await expect(fetchMijnKlassementen(null)).rejects.toThrow('De klassementen konden niet geladen worden.');
  });

  it('laat een onbruikbare rij vallen zonder de rest mee te nemen', async () => {
    rpc.mockResolvedValue({ data: [{ ...rij('a', 'u'), punten: null }, rij('b', 'v')], error: null });
    expect((await fetchMijnKlassementen(null)).rijen.map((r) => r.userId)).toEqual(['v']);
  });
});
