/**
 * De belofte van QS8-1064 (K49 en K50, besluit Quinten 24-12-2026): **één typeschaal en één lettertype.**
 *
 * 1. Een letterlijke `fontSize` in `app/` of `src/` staat op de schaal (34/26/20/17/15/13) of is de kapitaalstijl (12).
 *    Een berekende maat (`size * 0.4`) telt niet als letterlijk; die houdt zelf `TEKST_MINIMUM` aan.
 * 2. Er staat nergens een `fontWeight`: een gewicht is een familie, en komt uit `lettertype()`.
 * 3. Elk bestand dat `Text` of `TextInput` uit `react-native` haalt, zet het lettertype met `lettertype()`.
 *
 * ⚠️ Zelfde vorm als `geen-eigen-afronding.test.ts`: een bronscan met het commentaar eruit via de gedeelde knip.
 *
 * IJKING — met de hand, per grendel (24-12-2026):
 *   1  `teken: { fontSize: 11 }` in `RisicoBadge.tsx` → 'houdt elke letterlijke maat op de schaal' rood, met RisicoBadge
 *   2  `fontWeight: '700'` terug in `Avatar.tsx` → 'zet nergens een fontWeight' rood, met Avatar
 *   3  `...lettertype('700')` uit `Deelkaart.tsx` → 'zet het lettertype in elk bestand met een RN-Text' rood, met Deelkaart
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { kapitaal, TEKST_MINIMUM, typeschaal } from '../../src/shared/theme/tokens';

const WORTEL = fileURLToPath(new URL('../..', import.meta.url));

const SCHAAL = new Set<number>([...Object.values(typeschaal).map((m) => m.fontSize), kapitaal.fontSize]);

export function letterlijkeMaten(bron: string): readonly number[] {
  return [...zonderCommentaar(bron).matchAll(/\bfontSize\s*:\s*(\d+(?:\.\d+)?)\s*[,}\n]/g)].map((m) => Number(m[1]));
}

export function heeftGewicht(bron: string): boolean {
  return /\bfontWeight\s*:/.test(zonderCommentaar(bron));
}

export function haaltRnTekst(bron: string): boolean {
  return [...zonderCommentaar(bron).matchAll(/import\s*\{([^}]*)\}\s*from\s*'react-native'/g)].some((m) =>
    /(^|[\s,])(Text|TextInput)(\s+as\s+\w+)?\s*(,|$)/.test(m[1] ?? ''),
  );
}

function bronBestanden(map: string): string[] {
  return readdirSync(join(WORTEL, map), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name))
    .map((e) => relative(WORTEL, join(e.parentPath, e.name)).split('\\').join('/'));
}

describe('de scanners', () => {
  it('vinden een letterlijke maat en laten een berekende met rust', () => {
    expect(letterlijkeMaten('const s = { a: { fontSize: 11 }, b: { fontSize: 10.5, lineHeight: 14 } };')).toEqual([11, 10.5]);
    expect(letterlijkeMaten('const s = { fontSize: size * 0.4, x: { fontSize: typeschaal.knop.fontSize } };')).toEqual([]);
    expect(letterlijkeMaten('// fontSize: 9\nconst s = {};')).toEqual([]);
  });

  it('vinden een gewicht en een RN-Text, ook als alias of TextInput', () => {
    expect(heeftGewicht("const s = { fontWeight: '600' };")).toBe(true);
    expect(heeftGewicht('// fontWeight: 600\nconst s = {};')).toBe(false);
    expect(haaltRnTekst("import { StyleSheet, Text, View } from 'react-native';")).toBe(true);
    expect(haaltRnTekst("import { Text as RNText, type TextProps } from 'react-native';")).toBe(true);
    expect(haaltRnTekst("import { TextInput } from 'react-native';")).toBe(true);
    expect(haaltRnTekst("import { type TextStyle, View } from 'react-native';")).toBe(false);
  });
});

describe('heel app/ en src/', () => {
  const bestanden = [...bronBestanden('app'), ...bronBestanden('src')];
  const bron = (f: string) => readFileSync(join(WORTEL, f), 'utf8');

  it('houdt elke letterlijke maat op de schaal', () => {
    const treffers = bestanden.map((f) => [f, letterlijkeMaten(bron(f)).filter((m) => !SCHAAL.has(m))] as const).filter(([, m]) => m.length > 0);
    expect(treffers).toEqual([]);
  });

  it('heeft geen maat onder het minimum op de schaal zelf', () => {
    for (const m of SCHAAL) expect(m).toBeGreaterThanOrEqual(TEKST_MINIMUM);
    expect([...SCHAAL].sort((a, b) => a - b)).toEqual([12, 13, 15, 17, 20, 26, 34]);
  });

  it('zet nergens een fontWeight', () => {
    expect(bestanden.filter((f) => heeftGewicht(bron(f)))).toEqual([]);
  });

  it('zet het lettertype in elk bestand met een RN-Text', () => {
    const zonder = bestanden.filter((f) => haaltRnTekst(bron(f)) && !/\blettertype\(/.test(zonderCommentaar(bron(f))));
    expect(zonder).toEqual([]);
  });
});
