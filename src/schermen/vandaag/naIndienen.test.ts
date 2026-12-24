import { describe, expect, it } from 'vitest';

import { gezieneKaarten, naIndienenKaart, onthoudKaartGezien, type NaIndienenFeiten } from './naIndienen';

const basis: NaIndienenFeiten = {
  heeftIngediend: true,
  zonderBuddy: false,
  meldingenUit: true,
  eersteWeek: true,
  gezien: new Set(),
};

function nepOpslag() {
  const rij = new Map<string, string>();
  return {
    getItem: (s: string) => rij.get(s) ?? null,
    setItem: (s: string, w: string) => void rij.set(s, w),
  };
}

describe('naIndienenKaart — QS8-1065', () => {
  it('toont niets vóór de eerste ingediende week', () => {
    expect(naIndienenKaart({ ...basis, heeftIngediend: false, zonderBuddy: true })).toBeNull();
  });

  it('laat geen_buddy voorgaan op meldingen', () => {
    expect(naIndienenKaart({ ...basis, zonderBuddy: true })).toBe('geen_buddy');
  });

  it('wacht zolang niet bekend is of er een buddy is', () => {
    expect(naIndienenKaart({ ...basis, zonderBuddy: null })).toBeNull();
  });

  it('vraagt om meldingen alleen als ze uit staan', () => {
    expect(naIndienenKaart(basis)).toBe('meldingen');
    expect(naIndienenKaart({ ...basis, meldingenUit: false })).toBe('eerste_week');
    expect(naIndienenKaart({ ...basis, meldingenUit: false, eersteWeek: false })).toBeNull();
  });

  it('toont elke kaart maar één keer', () => {
    const feiten = { ...basis, zonderBuddy: true };
    expect(naIndienenKaart({ ...feiten, gezien: new Set(['geen_buddy']) })).toBe('meldingen');
    expect(naIndienenKaart({ ...feiten, gezien: new Set(['geen_buddy', 'meldingen', 'eerste_week']) })).toBeNull();
  });
});

describe('gezien per toestel', () => {
  it('onthoudt per soort', () => {
    const opslag = nepOpslag();
    onthoudKaartGezien(opslag, 'meldingen');
    expect([...gezieneKaarten(opslag)]).toEqual(['meldingen']);
  });

  it('telt ontbrekende of werpende opslag als gezien', () => {
    const stuk = {
      getItem: () => {
        throw new Error('geblokkeerd');
      },
      setItem: () => {
        throw new Error('geblokkeerd');
      },
    };
    expect(gezieneKaarten(null).size).toBe(3);
    expect(gezieneKaarten(stuk).size).toBe(3);
    expect(() => onthoudKaartGezien(stuk, 'meldingen')).not.toThrow();
  });
});
