import { describe, expect, it } from 'vitest';

import { onthoudUitlegGezien, uitlegGezien, UITLEG_GEZIEN_SLEUTEL, type Opslag } from './uitleg-onthouden';

function geheugen(): Opslag & { inhoud: Map<string, string> } {
  const inhoud = new Map<string, string>();
  return {
    inhoud,
    getItem: (k) => inhoud.get(k) ?? null,
    setItem: (k, v) => void inhoud.set(k, v),
  };
}

describe('de eenmalige iPhone-uitleg', () => {
  it('is nieuw op een toestel zonder vlag en komt dan één keer', () => {
    const opslag = geheugen();
    expect(uitlegGezien(opslag)).toBe(false);
  });

  it('komt na wegklikken niet meer terug, ook niet bij een volgende start', () => {
    const opslag = geheugen();
    onthoudUitlegGezien(opslag);
    expect(opslag.inhoud.get(UITLEG_GEZIEN_SLEUTEL)).toBe('1');
    expect(uitlegGezien(opslag)).toBe(true);
    expect(uitlegGezien(opslag)).toBe(true);
  });

  it('is per toestel: een andere opslag begint opnieuw', () => {
    const een = geheugen();
    onthoudUitlegGezien(een);
    expect(uitlegGezien(geheugen())).toBe(false);
  });

  it('onleesbare of ontbrekende opslag telt als gezien, zodat de uitleg niet blijft terugkomen', () => {
    const kapot: Opslag = {
      getItem: () => {
        throw new Error('geblokkeerd');
      },
      setItem: () => {
        throw new Error('geblokkeerd');
      },
    };
    expect(uitlegGezien(kapot)).toBe(true);
    expect(uitlegGezien(null)).toBe(true);
    expect(() => onthoudUitlegGezien(kapot)).not.toThrow();
    expect(() => onthoudUitlegGezien(null)).not.toThrow();
  });
});
