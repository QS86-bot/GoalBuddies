import { describe, expect, it } from 'vitest';

import { kiesPromotie, PROMOTIEVOORRANG } from './promotie-vorm';

/**
 * Hooguit één promotiekaart op Vandaag — QS8-1062 (K03).
 *
 * IJKING — met de hand, 24-12-2026: `.find` in `kiesPromotie()` vervangen door `.findLast` -> rood: de voorrang.
 */
const combinaties = Array.from({ length: 8 }, (_, i) => ({
  proefplan: (i & 4) !== 0,
  vragenlijst: (i & 2) !== 0,
  beginscherm: (i & 1) !== 0,
}));

describe('kiesPromotie', () => {
  it.each(combinaties)('%o geeft ten hoogste één kaart, en alleen een beschikbare', (c) => {
    const keuze = kiesPromotie(c);
    if (keuze === null) expect(Object.values(c).some(Boolean)).toBe(false);
    else expect(c[keuze]).toBe(true);
  });

  it('volgt de voorrang proefplan, vragenlijst, beginscherm', () => {
    expect(PROMOTIEVOORRANG).toEqual(['proefplan', 'vragenlijst', 'beginscherm']);
    expect(kiesPromotie({ proefplan: true, vragenlijst: true, beginscherm: true })).toBe('proefplan');
    expect(kiesPromotie({ proefplan: false, vragenlijst: true, beginscherm: true })).toBe('vragenlijst');
  });
});
