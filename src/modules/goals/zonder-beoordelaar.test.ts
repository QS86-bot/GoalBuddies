import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('../../lib/observability', () => ({ reportError: () => undefined }));

const { doelenZonderBeoordelaar } = await import('./weekly');

/**
 * Wie er nog kan goedkeuren, zonder database — QS8-1017.
 *
 * ⚠️ De spiegel van `heeft_nog_beoordelaar()` (0147). Of de twee in de echte database hetzelfde zeggen, toetst
 *    `tests/rls/wachtende-weken.test.ts`; dit legt de vormen vast die de RLS-baan niet elk apart aanbiedt.
 */
const lid = (user_id: string, status = 'active') => ({ user_id, status });
const koppeling = (goal_id: string, status: string, leden: { user_id: string; status: string }[]) => ({
  goal_id,
  groups: { status, group_members: leden },
});

describe('doelenZonderBeoordelaar', () => {
  it('een actief ander lid in een actieve groep is een beoordelaar', () => {
    expect(doelenZonderBeoordelaar(['g'], [koppeling('g', 'active', [lid('ik'), lid('b')])], 'ik')).toEqual(new Set());
  });

  it('alleen jezelf, een inactief lid, of een gearchiveerde groep: niemand', () => {
    const k = [
      koppeling('a', 'active', [lid('ik')]),
      koppeling('b', 'active', [lid('ik'), lid('x', 'inactive')]),
      koppeling('c', 'archived', [lid('ik'), lid('x')]),
    ];
    expect(doelenZonderBeoordelaar(['a', 'b', 'c'], k, 'ik')).toEqual(new Set(['a', 'b', 'c']));
  });

  it('een slapende groep met een buddy kan nog keuren (0432, QS8-1050, besluit A)', () => {
    const k = [koppeling('d', 'sleeping', [lid('ik'), lid('x')]), koppeling('e', 'sleeping', [lid('ik')])];
    expect(doelenZonderBeoordelaar(['d', 'e'], k, 'ik')).toEqual(new Set(['e']));
  });

  it('één groep met een buddy volstaat, ook naast een lege', () => {
    const k = [koppeling('g', 'archived', [lid('x')]), koppeling('g', 'active', [lid('y')])];
    expect(doelenZonderBeoordelaar(['g'], k, 'ik')).toEqual(new Set());
  });

  it('een doel zonder koppeling, of met een groep die je niet mag lezen, heeft niemand', () => {
    expect(doelenZonderBeoordelaar(['g', 'h'], [{ goal_id: 'h', groups: null }], 'ik')).toEqual(new Set(['g', 'h']));
  });
});
