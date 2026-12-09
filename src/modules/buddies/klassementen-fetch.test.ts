import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchMijnKlassementen, KLASSEMENTEN_GROEPEN_PER_PAGINA } from './klassement';

const rpc = vi.fn();
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

/**
 * De aanroep van `mijn_klassementen()` — QS8-666 (A57b), 3c-ui; sinds QS8-869 (0349) met een cursor op een waarde. De RPC is een fixture.
 *
 * ⚠️ **De cursor is de groep en de eigen `joined_at` van de laatste kaart, letterlijk zoals PostgREST hem gaf.** Een volle bladzijde
 *    heeft een volgende, een niet-volle niet. Nul rijen is een lege bladzijde, geen fout. Dat er op de database niets overgeslagen
 *    wordt, toetst `tests/rls/mijn-klassementen-cursor.test.ts`.
 *
 * IJKING (met de hand, 09-12-2026): de cursor uit de eerste rij in plaats van de laatste nemen -> 'de cursor komt van de laatste groep'
 * valt om; `>=` op `>` zetten -> 'een volle bladzijde' valt om; tellen ná de parser -> 'een onbruikbare rij' valt om; de cursor niet
 * doorgeven -> 'stuurt de cursor letterlijk door' valt om.
 */
const MOMENT = (i: number) => `2026-12-01T10:00:00.${String(i).padStart(6, '0')}+00:00`;
const gid = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const rij = (i: number, user: string, tot = 12) => ({
  group_id: gid(i),
  group_name: `G${i}`,
  user_id: user,
  display_name: user,
  punten: 3,
  positie: 1,
  total_members: 4,
  total_groups: tot,
  cursor_at: MOMENT(i),
});

beforeEach(() => rpc.mockReset());

describe('fetchMijnKlassementen', () => {
  it('de eerste bladzijde vraagt tien groepen zonder cursor', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await fetchMijnKlassementen(null);
    expect(rpc).toHaveBeenCalledWith('mijn_klassementen', { p_limit: KLASSEMENTEN_GROEPEN_PER_PAGINA });
  });

  it('stuurt de cursor letterlijk door, tot op de microseconde', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await fetchMijnKlassementen(`${gid(7)}|${MOMENT(7)}`);
    expect(rpc).toHaveBeenCalledWith('mijn_klassementen', { p_limit: KLASSEMENTEN_GROEPEN_PER_PAGINA, p_na_at: MOMENT(7), p_na_id: gid(7) });
  });

  it('een onleesbare cursor (zoals een oude offset) begint vooraan', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await fetchMijnKlassementen('20');
    expect(rpc).toHaveBeenCalledWith('mijn_klassementen', { p_limit: KLASSEMENTEN_GROEPEN_PER_PAGINA });
  });

  it('een volle bladzijde heeft een volgende, en de cursor komt van de laatste groep', async () => {
    const data = Array.from({ length: 10 }, (_, i) => [rij(i, 'u'), rij(i, 'v')]).flat();
    rpc.mockResolvedValue({ data, error: null });
    const pagina = await fetchMijnKlassementen(null);
    expect(pagina.rijen).toHaveLength(20);
    expect(pagina.volgende).toBe(`${gid(9)}|${MOMENT(9)}`);
  });

  it('een niet-volle bladzijde heeft geen volgende, ook al zegt het totaal dat er meer zijn', async () => {
    rpc.mockResolvedValue({ data: [rij(0, 'u', 12), rij(1, 'u', 12)], error: null });
    expect((await fetchMijnKlassementen(null)).volgende).toBeNull();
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
    rpc.mockResolvedValue({ data: [{ ...rij(0, 'u'), punten: null }, rij(1, 'v')], error: null });
    expect((await fetchMijnKlassementen(null)).rijen.map((r) => r.userId)).toEqual(['v']);
  });

  it('een onbruikbare rij laat de bladzijde niet kleiner lijken: tien groepen blijft een volle bladzijde', async () => {
    const data = Array.from({ length: 10 }, (_, i) => rij(i, 'u'));
    rpc.mockResolvedValue({ data: [...data.slice(0, 9), { ...rij(9, 'u'), cursor_at: null }], error: null });
    // De laatste groep valt weg; de cursor staat dan op groep 8, en groep 9 komt op de volgende bladzijde terug.
    expect((await fetchMijnKlassementen(null)).volgende).toBe(`${gid(8)}|${MOMENT(8)}`);
  });
});
