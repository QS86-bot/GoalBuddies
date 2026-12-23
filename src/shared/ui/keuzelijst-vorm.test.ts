import { describe, expect, it } from 'vitest';

import { gekozenOptie, wordtKeuzelijst } from './keuzelijst-vorm';

describe('keuzelijst-vorm (QS8-1018)', () => {
  it('meer dan drie keuzes is een lijst; een uitzondering blijft knoppen', () => {
    expect([1, 2, 3, 4, 7, 24].map((n) => wordtKeuzelijst(n, false))).toStrictEqual([false, false, false, true, true, true]);
    expect(wordtKeuzelijst(4, true)).toBe(false);
  });

  it('een onbekende of lege waarde is geen keuze, en nooit de eerste', () => {
    const groepen = [
      { sleutel: 'x', opties: [{ waarde: 'a', label: 'A' }] },
      { sleutel: 'y', opties: [{ waarde: 'b', label: 'B' }] },
    ];
    expect(gekozenOptie(groepen, 'b')?.label).toBe('B');
    expect(gekozenOptie(groepen, '')).toBeUndefined();
  });
});
