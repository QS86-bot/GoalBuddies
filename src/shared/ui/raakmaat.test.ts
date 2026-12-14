/**
 * De kleinste maat van een knop of veld (QS8-897): geen minimum met een muis, 32 op een aanraakscherm.
 *
 * IJKING — met de hand (14-12-2026): `return RAAKMAAT_GROF` op native vervangen door `undefined` → 'native' rood;
 * de `grofteWijzer`-tak omdraaien → beide webtoetsen rood.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RAAKMAAT_GROF } from '../theme/tokens';

import { heeftGrofteWijzer, raakminimum } from './raakmaat';

describe('raakminimum', () => {
  it('is 32, zoals de tracker bij pointer: coarse', () => {
    expect(RAAKMAAT_GROF).toBe(32);
  });

  it('native is altijd een aanraakscherm: 32', () => {
    expect(raakminimum('ios', false)).toBe(32);
    expect(raakminimum('android', false)).toBe(32);
  });

  it('web met een aanraakscherm: 32', () => {
    expect(raakminimum('web', true)).toBe(32);
  });

  it('web met een muis: geen minimum, en dus ook geen 44 meer', () => {
    expect(raakminimum('web', false)).toBeUndefined();
  });
});

describe('heeftGrofteWijzer', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is nee buiten een browser', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(heeftGrofteWijzer()).toBe(false);
  });

  it('leest pointer: coarse', () => {
    const vraag = vi.fn((q: string) => ({ matches: q === '(pointer: coarse)' }));
    vi.stubGlobal('matchMedia', vraag);
    expect(heeftGrofteWijzer()).toBe(true);
    expect(vraag).toHaveBeenCalledWith('(pointer: coarse)');
  });
});
