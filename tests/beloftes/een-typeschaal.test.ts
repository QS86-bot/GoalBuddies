/**
 * De belofte van QS8-1064 (K49 en K50, besluit Quinten 24-12-2026): **één typeschaal en één lettertype.**
 *
 * 1. Een letterlijke `fontSize` in `app/` of `src/` staat op de schaal (34/26/20/17/15/13) of is de kapitaalstijl (12).
 *    Een berekende maat (`size * 0.4`) telt niet als letterlijk; die houdt zelf `TEKST_MINIMUM` aan.
 * 2. Er staat nergens een `fontWeight`: een gewicht is een familie, en komt uit `lettertype()`.
 * 3. Elk bestand dat `Text` of `TextInput` uit `react-native` haalt, zet het lettertype met `lettertype()`.
 *
 * En de belofte van QS8-921 (optie K, besluit Quinten 30-12-2026): **op de computer met een muis een kleinere schaal.**
 *
 * 4. De desktopschaal is precies K: tekst 15, knop 13, koppen 30/23/18, label 13 en kapitaal 12 gelijk; de schaal van het
 *    toestel blijft 34/26/20/17/15/13.
 * 5. Alleen een muis vanaf 900 breed krijgt hem; een aanraakscherm nooit, hoe breed ook, en nooit onder `TEKST_MINIMUM`.
 * 6. Geen component leest een maat die op de computer kleiner wordt rechtstreeks uit `typeschaal` of `knopmaat`: die
 *    komt uit `useTypeschaal()`. Anders blijft dat ene scherm op de computer 17, en geen andere test merkt het.
 * 7. Een letterlijke maat in `app/` of `src/` die op de computer kleiner hoort (34, 26, 20, 17, 15) staat in het
 *    register `VASTE_MATEN`, met een reden. Zo'n maat volgt de schaal niet.
 *
 * ⚠️ Zelfde vorm als `geen-eigen-afronding.test.ts`: een bronscan met het commentaar eruit via de gedeelde knip.
 *
 * IJKING — met de hand, per grendel (24-12-2026):
 *   1  `teken: { fontSize: 11 }` in `RisicoBadge.tsx` → 'houdt elke letterlijke maat op de schaal' rood, met RisicoBadge
 *   2  `fontWeight: '700'` terug in `Avatar.tsx` → 'zet nergens een fontWeight' rood, met Avatar
 *   3  `...lettertype('700')` uit `Deelkaart.tsx` → 'zet het lettertype in elk bestand met een RN-Text' rood, met Deelkaart
 *
 * IJKING QS8-921 — met de hand, per grendel (30-12-2026):
 *   4  `tekst: { fontSize: 16, … }` in `typeschaalDesktop` → 'is op de computer precies optie K' rood
 *   5  `breedte >= BREED_VANAF` zonder `!isAanraak(…)` in `typeschaal-vorm.ts` → 'krijgt een aanraakscherm nooit' rood
 *   6  `schaal.tekst` terug naar `typeschaal.tekst` in `Text.tsx` → 'leest de krimpende maten alleen via useTypeschaal' rood,
 *      met Text.tsx; en `knopmaatVoor(schaal).norm.fontSize` terug naar `knopmaat.norm.fontSize` in `Choice.tsx` idem
 *   7  `naam: { …, fontSize: 17 }` in `Speldfoto.tsx` → 'houdt een vaste maat die zou moeten krimpen in het register' rood
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { knopmaatVoor } from '../../src/shared/theme/knop';
import { kapitaal, TEKST_MINIMUM, typeschaal, typeschaalDesktop, typeschaalVoor, type Typeschaal } from '../../src/shared/theme/tokens';
import { typeschaalBij, typeschaalVorm } from '../../src/shared/ui/typeschaal-vorm';

const WORTEL = fileURLToPath(new URL('../..', import.meta.url));

const SCHAAL = new Set<number>([...Object.values(typeschaal).map((m) => m.fontSize), kapitaal.fontSize]);
const DESKTOP = new Set<number>([...Object.values(typeschaalDesktop).map((m) => m.fontSize), kapitaal.fontSize]);
/** De maten van het toestel die op de computer kleiner worden. */
const KRIMPT = new Set<number>([...SCHAAL].filter((m) => !DESKTOP.has(m)));

/**
 * Letterlijke maten die met reden de schaal niet volgen (QS8-921). Bestand → maat → reden.
 *
 * ⚠️ Smal bedoeld. Elke rij is een plek waar de computer de maat van het toestel houdt.
 */
const VASTE_MATEN: Readonly<Record<string, { readonly maat: number; readonly reden: string }>> = {
  'src/schermen/groepbeheer/Deelkaart.tsx': { maat: 20, reden: 'de deelkaart is een plaatje van vaste grootte dat gedeeld wordt; hij hoort er op elk scherm hetzelfde uit te zien' },
  'src/schermen/prestaties/Prestatiescherm.tsx': { maat: 26, reden: 'de emoji op een prestatiekaart is een beeld en geen tekst, en staat naast de vector' },
};

/** De bestanden die de schaal kiezen en dus `typeschaal` wél rechtstreeks lezen. */
const SCHAALBRON = new Set(['src/shared/theme/tokens.ts', 'src/shared/theme/knop.ts', 'src/shared/ui/typeschaal-vorm.ts', 'src/shared/ui/useTypeschaal.ts']);

/**
 * Een maat die op de computer kleiner wordt, rechtstreeks gelezen: `typeschaal.tekst`, `...typeschaal.kop`,
 * `typeschaal.knop.fontSize`, `knopmaat.norm.fontSize`. Een regelhoogte (`typeschaal.tekst.lineHeight`) en de maat
 * `label` zijn op beide schalen gelijk en tellen niet.
 */
export function krimpendeMatenRechtstreeks(bron: string): readonly string[] {
  const kaal = zonderCommentaar(bron);
  return [
    ...[...kaal.matchAll(/\btypeschaal\.(titel|kop|sectie|tekst|knop)\b(?!\.lineHeight)/g)].map((m) => m[0]),
    ...[...kaal.matchAll(/\bknopmaat\.(norm|link)\.fontSize\b/g)].map((m) => m[0]),
  ];
}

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

describe('de scanner van de krimpende maten', () => {
  it('vindt een rechtstreekse maat en laat een regelhoogte, label en de hook met rust', () => {
    expect(krimpendeMatenRechtstreeks('const s = { a: { ...typeschaal.tekst }, b: { fontSize: typeschaal.knop.fontSize } };')).toEqual(['typeschaal.tekst', 'typeschaal.knop']);
    expect(krimpendeMatenRechtstreeks('const s = { fontSize: knopmaat.norm.fontSize, p: knopmaat.norm.paddingVertical };')).toEqual(['knopmaat.norm.fontSize']);
    expect(krimpendeMatenRechtstreeks('const h = typeschaal.tekst.lineHeight; const l = typeschaal.label.fontSize; const t = schaal.tekst;')).toEqual([]);
    expect(krimpendeMatenRechtstreeks('// typeschaal.tekst\nconst s = {};')).toEqual([]);
  });
});

describe('de desktopschaal (QS8-921, optie K)', () => {
  it('is op de computer precies optie K, en het toestel blijft K50', () => {
    const maten = (s: Typeschaal) => Object.fromEntries(Object.entries(s).map(([k, m]) => [k, m.fontSize]));
    expect(maten(typeschaalDesktop)).toEqual({ titel: 30, kop: 23, sectie: 18, tekst: 15, knop: 13, label: 13 });
    expect(maten(typeschaal)).toEqual({ titel: 34, kop: 26, sectie: 20, tekst: 17, knop: 15, label: 13 });
    expect(kapitaal.fontSize).toBe(12);
    expect(typeschaalDesktop.label).toEqual(typeschaal.label);
    expect(typeschaalVoor('toestel')).toBe(typeschaal);
    expect(typeschaalVoor('desktop')).toBe(typeschaalDesktop);
  });

  it('heeft een regelhoogte groter dan de maat, en een knop die even hoog blijft', () => {
    for (const m of Object.values(typeschaalDesktop)) expect(m.lineHeight).toBeGreaterThan(m.fontSize);
    expect(knopmaatVoor(typeschaalDesktop).norm).toMatchObject({ fontSize: 13, lineHeight: knopmaatVoor(typeschaal).norm.lineHeight });
    expect(knopmaatVoor(typeschaal).norm.fontSize).toBe(15);
  });

  it('krijgt een muis vanaf 900, en een aanraakscherm nooit, hoe breed ook', () => {
    expect(typeschaalVorm(1280, 'web', false)).toBe('desktop');
    expect(typeschaalVorm(900, 'web', false)).toBe('desktop');
    expect(typeschaalVorm(899, 'web', false)).toBe('toestel');
    expect(typeschaalVorm(390, 'web', false)).toBe('toestel');
    for (const breedte of [390, 899, 900, 1280, 2560]) {
      expect(typeschaalVorm(breedte, 'web', true)).toBe('toestel');
      expect(typeschaalVorm(breedte, 'ios', false)).toBe('toestel');
      expect(typeschaalVorm(breedte, 'android', false)).toBe('toestel');
    }
  });

  it('komt op een aanraakscherm nooit onder het minimum, en de computer ook niet', () => {
    for (const platform of ['web', 'ios', 'android']) {
      for (const grof of [true, false]) {
        for (const breedte of [320, 390, 900, 1280]) {
          const kleinste = Math.min(...Object.values(typeschaalBij(breedte, platform, grof)).map((m) => m.fontSize), kapitaal.fontSize);
          expect(kleinste).toBeGreaterThanOrEqual(TEKST_MINIMUM);
        }
      }
    }
  });
});

describe('heel app/ en src/', () => {
  const bestanden = [...bronBestanden('app'), ...bronBestanden('src')];
  const bron = (f: string) => readFileSync(join(WORTEL, f), 'utf8');

  it('houdt elke letterlijke maat op de schaal', () => {
    const toegestaan = (f: string, m: number) => SCHAAL.has(m) || (f === 'src/shared/theme/tokens.ts' && DESKTOP.has(m));
    const treffers = bestanden.map((f) => [f, letterlijkeMaten(bron(f)).filter((m) => !toegestaan(f, m))] as const).filter(([, m]) => m.length > 0);
    expect(treffers).toEqual([]);
  });

  it('heeft geen maat onder het minimum op de schaal zelf', () => {
    for (const m of SCHAAL) expect(m).toBeGreaterThanOrEqual(TEKST_MINIMUM);
    expect([...SCHAAL].sort((a, b) => a - b)).toEqual([12, 13, 15, 17, 20, 26, 34]);
  });

  it('leest de krimpende maten alleen via useTypeschaal', () => {
    const treffers = bestanden.filter((f) => !SCHAALBRON.has(f)).map((f) => [f, krimpendeMatenRechtstreeks(bron(f))] as const).filter(([, m]) => m.length > 0);
    expect(treffers).toEqual([]);
  });

  it('houdt een vaste maat die zou moeten krimpen in het register', () => {
    const treffers = bestanden
      .filter((f) => !SCHAALBRON.has(f))
      .flatMap((f) => letterlijkeMaten(bron(f)).filter((m) => KRIMPT.has(m) && VASTE_MATEN[f]?.maat !== m).map((m) => `${f}: ${m}`));
    expect(treffers).toEqual([]);
  });

  it('heeft geen register-rij die niets meer dekt', () => {
    for (const [f, { maat }] of Object.entries(VASTE_MATEN)) expect(letterlijkeMaten(bron(f)), f).toContain(maat);
  });

  it('zet nergens een fontWeight', () => {
    expect(bestanden.filter((f) => heeftGewicht(bron(f)))).toEqual([]);
  });

  it('zet het lettertype in elk bestand met een RN-Text', () => {
    const zonder = bestanden.filter((f) => haaltRnTekst(bron(f)) && !/\blettertype\(/.test(zonderCommentaar(bron(f))));
    expect(zonder).toEqual([]);
  });
});
