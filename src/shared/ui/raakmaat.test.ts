/**
 * De kleinste maat van een knop of veld (QS8-897, K55): 24 met een muis, 32 op een aanraakscherm, en 44 voor de drie
 * dagelijkse handelingen op aanraak.
 *
 * IJKING — met de hand (14-12-2026): `return RAAKMAAT_GROF` op native vervangen door `undefined` → 'native' rood;
 * de `grofteWijzer`-tak omdraaien → beide webtoetsen rood.
 * IJKING — met de hand (24-12-2026, QS8-1064): `RAAKMAAT_MUIS` in `raakminimum` vervangen door `RAAKMAAT_GROF` → alleen
 * 'web met een muis: 24' rood; `RAAKMAAT_DAGELIJKS` in `raakDagelijks` vervangen door `RAAKMAAT_GROF` → alleen
 * 'dagelijks op aanraak: 44' rood; `raakDagelijks` in `Field.tsx` aangeroepen → alleen 'staat op alleen drie plekken' (nu 'twee')
 * rood, met `Field.tsx` in de lijst.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { zonderCommentaar } from '../../../scripts/zonder-commentaar.mjs';
import { RAAKMAAT_DAGELIJKS, RAAKMAAT_GROF, RAAKMAAT_MUIS } from '../theme/tokens';

import { AANRAAK_MIN } from './afvinkcirkel-vorm';
import { heeftGrofteWijzer, isAanraak, raakDagelijks, raakminimum, sectieInspringing, vakBreedte } from './raakmaat';

describe('raakminimum', () => {
  it('is 32, zoals de tracker bij pointer: coarse, en 24 met een muis', () => {
    expect(RAAKMAAT_GROF).toBe(32);
    expect(RAAKMAAT_MUIS).toBe(24);
  });

  it('native is altijd een aanraakscherm: 32', () => {
    expect(raakminimum('ios', false)).toBe(32);
    expect(raakminimum('android', false)).toBe(32);
  });

  it('web met een aanraakscherm: 32', () => {
    expect(raakminimum('web', true)).toBe(32);
  });

  it('web met een muis: 24 (K55, de ondergrens voor de muis)', () => {
    expect(raakminimum('web', false)).toBe(24);
  });

  it('isAanraak volgt hetzelfde onderscheid', () => {
    expect(isAanraak('ios', false)).toBe(true);
    expect(isAanraak('web', true)).toBe(true);
    expect(isAanraak('web', false)).toBe(false);
  });
});

describe('raakDagelijks (K55)', () => {
  it('dagelijks op aanraak: 44, met een muis 24', () => {
    expect(RAAKMAAT_DAGELIJKS).toBe(44);
    expect(raakDagelijks('ios', false)).toBe(44);
    expect(raakDagelijks('web', true)).toBe(44);
    expect(raakDagelijks('web', false)).toBe(24);
  });

  it('de afvinkcirkel haalt dezelfde 44', () => {
    expect(AANRAAK_MIN).toBe(RAAKMAAT_DAGELIJKS);
  });

  // De tabbladen dragen sinds QS8-1062 (K01, besluit Quinten 24-12-2026) `RAAKMAAT_TAB`: 44, ook met een muis.
  it('staat op alleen twee plekken: het vinkje (Regel) en de afvinkcirkel', () => {
    const wortel = join(import.meta.dirname, '..', '..', '..');
    const bestanden = ['src', 'app']
      .flatMap((map) => readdirSync(join(wortel, map), { recursive: true, encoding: 'utf8' }).map((f) => join(map, f)))
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    const gebruikers = bestanden
      .filter((f) => /\b(raakDagelijks|RAAKMAAT_DAGELIJKS)\b/.test(zonderCommentaar(readFileSync(join(wortel, f), 'utf8'))))
      .map((f) => f.replace(/\\/g, '/'))
      .sort();
    expect(gebruikers).toEqual([
      'src/shared/theme/tokens.ts',
      'src/shared/ui/Regel.tsx',
      'src/shared/ui/afvinkcirkel-vorm.ts',
      'src/shared/ui/raakmaat.ts',
    ]);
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

describe('sectieInspringing (QS8-898)', () => {
  it('web met een muis: 19', () => expect(sectieInspringing('web', false)).toBe(19));
  it('web met een aanraakscherm: 36', () => expect(sectieInspringing('web', true)).toBe(36));
  it('native is aanraak: 36', () => {
    expect(sectieInspringing('ios', false)).toBe(36);
    expect(sectieInspringing('android', false)).toBe(36);
  });
});

describe('vakBreedte (QS8-898)', () => {
  it('de stip en het lege vak zijn altijd 13', () => {
    expect(vakBreedte('stip', 'ios', false)).toBe(13);
    expect(vakBreedte('leeg', 'web', true)).toBe(13);
  });
  it('het vinkje is 13 met een muis en 23 op aanraak', () => {
    expect(vakBreedte('vinkje', 'web', false)).toBe(13);
    expect(vakBreedte('vinkje', 'web', true)).toBe(23);
    expect(vakBreedte('vinkje', 'android', false)).toBe(23);
  });
});
