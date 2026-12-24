/**
 * Eén lijnset, één pictogram per betekenis, en een cirkel alleen om een actie — QS8-1064, K53.
 *
 * IJKING — met de hand (24-12-2026), elke mutatie apart en daarna teruggezet; telkens viel alleen de genoemde toets om:
 *   1  `'account-outline': Users` in `lijnset.ts` (twee namen op één pictogram)   -> 'geeft elke naam een eigen pictogram'
 *   2a een import van `@expo/vector-icons/MaterialCommunityIcons` in `Kopbalk.tsx` -> 'is het enige stelsel'
 *   2b een import uit `lucide-react-native/icons/x` in `Kopbalk.tsx`               -> 'is het enige stelsel'
 *   3  `import { Check } from 'lucide-react-native'` in `Kopbalk.tsx`              -> 'haalt nooit de hoofdingang'
 *   4  `stand` terug op `chart-line` in `kaartsymbolen.ts`                          -> 'hebben elk een eigen pictogram'
 *   5  `backgroundColor: kleur.vlak` terug in `Symboolrondje.tsx`                   -> 'staan zonder cirkel'
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../../scripts/zonder-commentaar.mjs';

import { KAARTSYMBOLEN } from './kaartsymbolen';

const WORTEL = join(import.meta.dirname, '..', '..', '..');
const bronnen = ['src', 'app']
  .flatMap((map) => readdirSync(join(WORTEL, map), { recursive: true, encoding: 'utf8' }).map((f) => join(map, f).replace(/\\/g, '/')))
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => ({ f, bron: zonderCommentaar(readFileSync(join(WORTEL, f), 'utf8')) }));

/**
 * De tabel als tekst: `lijnset.ts` haalt Lucide, en dat trekt `react-native` en `react-native-svg` mee, die in node niet
 * laden. Een naam is een regel `'naam': Component,`; het component staat in een `import Component from '…/icons/x'`.
 */
const LIJNSETBRON = readFileSync(join(WORTEL, 'src/shared/ui/lijnset.ts'), 'utf8');
const BESTAND = new Map([...LIJNSETBRON.matchAll(/^import (\w+) from 'lucide-react-native\/icons\/([a-z0-9-]+)';$/gm)].map((m) => [m[1]!, m[2]!]));
const LIJNSET = Object.fromEntries([...LIJNSETBRON.matchAll(/^ {2}'([a-z0-9-]+)': (\w+),$/gm)].map((m) => [m[1]!, BESTAND.get(m[2]!)]));

describe('de lijnset', () => {
  it('leest de tabel: elke naam wijst naar een geïmporteerd pictogram', () => {
    expect(Object.keys(LIJNSET).length).toBeGreaterThan(90);
    expect(Object.entries(LIJNSET).filter(([, bestand]) => bestand === undefined)).toEqual([]);
  });

  it('geeft elke naam een eigen pictogram: twee namen op één pictogram zijn twee betekenissen die er gelijk uitzien', () => {
    const perPictogram = new Map<string | undefined, string[]>();
    for (const [naam, bestand] of Object.entries(LIJNSET)) perPictogram.set(bestand, [...(perPictogram.get(bestand) ?? []), naam]);
    expect([...perPictogram.values()].filter((namen) => namen.length > 1)).toEqual([]);
  });

  it('kent elk kaartsymbool', () => {
    expect(Object.values(KAARTSYMBOLEN).filter(({ glyph }) => !(glyph in LIJNSET))).toEqual([]);
  });

  it('is het enige stelsel: geen MaterialCommunityIcons meer, en alleen lijnset.ts haalt een pictogram uit Lucide', () => {
    expect(bronnen.filter(({ bron }) => /@expo\/vector-icons/.test(bron)).map(({ f }) => f)).toEqual([]);
    const lucide = bronnen.filter(({ bron }) => /from 'lucide-react-native\/icons\//.test(bron)).map(({ f }) => f);
    expect(lucide).toEqual(['src/shared/ui/lijnset.ts']);
  });

  it('haalt nooit de hoofdingang van Lucide als waarde: Metro neemt dan de hele set mee', () => {
    const hoofdingang = bronnen.filter(({ bron }) => /^import (?!type )[^\n]*from 'lucide-react-native';/m.test(bron));
    expect(hoofdingang.map(({ f }) => f)).toEqual([]);
  });
});

describe('de kaartsymbolen', () => {
  it('hebben elk een eigen pictogram, behalve gedeeldMet: dat is de groep waar het doel in staat', () => {
    const perGlyph = new Map<string, string[]>();
    for (const [naam, { glyph }] of Object.entries(KAARTSYMBOLEN)) perGlyph.set(glyph, [...(perGlyph.get(glyph) ?? []), naam]);
    const dubbel = [...perGlyph.values()].filter((namen) => namen.length > 1).map((namen) => namen.sort());
    expect(dubbel).toEqual([['gedeeldMet', 'groep']]);
  });

  it('staan zonder cirkel: alleen een actie krijgt een cirkel', () => {
    const rondje = bronnen.find(({ f }) => f === 'src/shared/ui/Symboolrondje.tsx')!.bron;
    expect(rondje).not.toMatch(/backgroundColor/);
  });
});
