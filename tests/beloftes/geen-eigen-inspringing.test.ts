/**
 * De belofte van QS8-898: **een scherm kiest geen eigen inspringing.** De tekst in een lijst staat op één x (het
 * vak links, 8 ertussen) en een sectiekop springt 19 in (36 op aanraak); die maten staan in `regel` en
 * `inspringing` in `src/shared/theme/tokens.ts` en worden alleen toegepast door `Regel.tsx` en `Sectie.tsx`.
 *
 * ⚠️ **Strenger dan `geen-eigen-afronding.test.ts`, met opzet:** ook een token-waarde telt. `marginLeft: afstand.s`
 *    in een scherm is evengoed een eigen mening over waar de tekst begint.
 *
 * ⚠️ **Dit is de grep; de echte grendel is de render-naad** in `tests/render/lijst-en-meldingen-zijn-regels.test.ts`.
 *    Een grep bewaakt waar code staat, de render-naad wat de gebruiker ziet.
 *
 * IJKING — met de hand, 14-12-2026:
 *   B  `ijking: { paddingLeft: 21 }` in `app/meldingen.tsx` → 'kent geen eigen inspringing buiten het register' rood,
 *      met `app/meldingen.tsx` als treffer
 *   E  de rij van `Taakbalk.tsx` uit het register → dezelfde toets rood; de waarde in het register veranderen →
 *      'heeft elke geregistreerde plek ook echt' rood
 *   H  een tweede `<Card hoofd>` in `app/doel/[id].tsx` → 'ten hoogste één hoofdpaneel per scherm' rood
 *   F  `<Subheading>{t('weekplan.kop')}</Subheading>` terug in `Weekplanblok.tsx` → 'geen sectiekop als Subheading' rood
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { inspringing, regel } from '../../src/shared/theme/tokens';

const WORTEL = fileURLToPath(new URL('../..', import.meta.url));

/** De twee componenten die de inspringing toepassen. */
const TOEPASSERS = ['src/shared/ui/Regel.tsx', 'src/shared/ui/Sectie.tsx'];

/** De bewuste uitzonderingen, mét reden en met de letterlijke waarde. */
const TOEGESTAAN: Readonly<Record<string, readonly string[]>> = {
  // Het menu. QS8-899 heeft het omgebouwd (de inspringing van een menuregel en de stip erachter); QS8-898 raakt
  // `Taakbalk.tsx` niet aan. Wordt een `Regel` of verdwijnt uit het register zodra het menu zijn eigen
  // inspringing uit de tokens haalt.
  'src/shared/ui/Taakbalk.tsx': ['paddingLeft: afstand.m', 'marginLeft: afstand.s'],
  // Een accentstreep links van een melding: dat is een rand met ruimte, geen inspringing van tekst in een lijst.
  'src/shared/ui/Weekpas.tsx': ['paddingLeft: 10'],
  'src/shared/ui/WeekpasAchteraf.tsx': ['paddingLeft: 10'],
};

/** Vindt een linkerruimte op een element; commentaar is er al uit. */
export function eigenInspringingen(bron: string): readonly string[] {
  return [...zonderCommentaar(bron).matchAll(/\b((?:padding|margin)(?:Left|Start))\s*:\s*([^,}\n]+)/g)].map(
    (m) => `${m[1]}: ${(m[2] ?? '').trim()}`,
  );
}

/** Een `<Subheading>` die een kop uit de catalogus draagt (`…kop` of `…_kop`). */
export function koppenAlsSubheading(bron: string): readonly string[] {
  return [...zonderCommentaar(bron).matchAll(/<Subheading[^>]*>\s*\{\s*t\(\s*'[^']*(?:\.kop|_kop)'/g)].map((m) => m[0]);
}

/** Het aantal `<Card hoofd>` in een bron. */
export function aantalHoofdpanelen(bron: string): number {
  return [...zonderCommentaar(bron).matchAll(/<Card\b[^>]*\bhoofd\b/g)].length;
}

function bronBestanden(map: string): string[] {
  return readdirSync(join(WORTEL, map), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name))
    .map((e) => relative(WORTEL, join(e.parentPath, e.name)).split('\\').join('/'));
}

/** Schermen waar de kop-vervanging af is; groeit per vervolgissue (ratel). */
const KOPSCHERMEN = ['app/doel/[id].tsx', 'app/meldingen.tsx', 'src/shared/ui/Weekplanblok.tsx'];

describe('eigenInspringingen', () => {
  it('vindt een getal, een token en een ternary', () => {
    expect(eigenInspringingen('const s = { paddingLeft: 21 };')).toHaveLength(1);
    expect(eigenInspringingen('const s = { marginStart: afstand.s };')).toHaveLength(1);
    expect(eigenInspringingen('const s = { paddingLeft: x ? 4 : 0 };')).toHaveLength(1);
  });

  it('laat paddingHorizontal, een rand en commentaar met rust', () => {
    expect(eigenInspringingen('const s = { paddingHorizontal: 13, borderLeftWidth: 3 };')).toEqual([]);
    expect(eigenInspringingen('// paddingLeft: 21\nconst s = { gap: 8 };')).toEqual([]);
  });
});

describe('koppenAlsSubheading en aantalHoofdpanelen', () => {
  it('treffen een catalogus-kop, en laten een titel of naam met rust', () => {
    expect(koppenAlsSubheading("<Subheading>{t('weekplan.kop')}</Subheading>")).toHaveLength(1);
    expect(koppenAlsSubheading("<Subheading>{t('deling.koppel_kop')}</Subheading>")).toHaveLength(1);
    expect(koppenAlsSubheading('<Subheading>{d.title}</Subheading>')).toEqual([]);
    expect(koppenAlsSubheading('<Subheading>{groep.name}</Subheading>')).toEqual([]);
  });

  it('tellen hoofdpanelen, en een gewone Card niet', () => {
    expect(aantalHoofdpanelen('<Card hoofd><Card nested>')).toBe(1);
    expect(aantalHoofdpanelen('<Card><Card hoofd>')).toBe(1);
    expect(aantalHoofdpanelen('<Card>')).toBe(0);
  });
});

describe('heel app/ en src/ buiten het thema', () => {
  const bestanden = [...bronBestanden('app'), ...bronBestanden('src')].filter(
    (f) => !f.startsWith('src/shared/theme/') && !TOEPASSERS.includes(f),
  );

  it('kent geen eigen inspringing buiten het register', () => {
    const treffers = bestanden
      .map(
        (f) =>
          [f, eigenInspringingen(readFileSync(join(WORTEL, f), 'utf8')).filter((k) => !(TOEGESTAAN[f] ?? []).includes(k))] as const,
      )
      .filter(([, k]) => k.length > 0);
    expect(treffers).toEqual([]);
  });

  it('heeft elke geregistreerde plek ook echt, en precies die waarde', () => {
    for (const [f, waarden] of Object.entries(TOEGESTAAN)) {
      expect(eigenInspringingen(readFileSync(join(WORTEL, f), 'utf8')), f).toEqual(waarden);
    }
  });

  it('heeft ten hoogste één hoofdpaneel per scherm', () => {
    const teVeel = bestanden
      .filter((f) => f.startsWith('app/'))
      .filter((f) => aantalHoofdpanelen(readFileSync(join(WORTEL, f), 'utf8')) > 1);
    expect(teVeel).toEqual([]);
  });

  it('heeft het hoofdpaneel op het doeldetail', () => {
    expect(aantalHoofdpanelen(readFileSync(join(WORTEL, 'app/doel/[id].tsx'), 'utf8'))).toBe(1);
  });
});

describe('geen sectiekop als Subheading', () => {
  it.each(KOPSCHERMEN)('%s', (f) => {
    expect(koppenAlsSubheading(readFileSync(join(WORTEL, f), 'utf8'))).toEqual([]);
  });
});

describe('de maten zelf', () => {
  it('zijn die van de Status Tracker: vak 13, 8 ertussen, kop 19 en 36', () => {
    expect(regel.vak).toBe(13);
    expect(regel.gap).toBe(8);
    expect(inspringing).toEqual({ fijn: 19, grof: 36 });
  });
});
