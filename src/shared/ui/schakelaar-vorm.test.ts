import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { contrastRatio, WCAG } from '../theme/contrast';
import { kapitaal, RAAKMAAT_GROF, typeschaal, typeschaalDesktop } from '../theme/tokens';
import { allePaletten } from '../theme/uiterlijken';

import { BAAN, EERSTE_REGEL, eersteRegelHoogte, KNOP, knopKleur, knopLinks, RAAKVLAK, type EersteRegel } from './schakelaar-vorm';

describe('de schuifknop', () => {
  it('heeft een baan van 30 × 16 met een bolletje van 12', () => {
    expect([BAAN.breed, BAAN.hoog, KNOP]).toEqual([30, 16, 12]);
  });

  it('houdt het tikvlak van voorheen: 52 breed en 32 hoog', () => {
    expect(RAAKVLAK.breed).toBeGreaterThanOrEqual(52);
    expect(RAAKVLAK.hoog).toBeGreaterThanOrEqual(RAAKMAAT_GROF);
  });

  it('zet het bolletje aan rechts en uit links, binnen de baan', () => {
    const binnen = BAAN.breed - 2;
    expect(knopLinks(false)).toBeLessThan(knopLinks(true));
    for (const x of [knopLinks(false), knopLinks(true)]) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + KNOP).toBeLessThanOrEqual(binnen);
    }
    expect(knopLinks(false)).toBe(binnen - (knopLinks(true) + KNOP));
  });
});

describe.each(allePaletten())('%s', (_naam, p) => {
  it('het bolletje is aan minstens 5,28:1 op de baan', () => {
    expect(contrastRatio(knopKleur(true, p.colors), p.colors.green)).toBeGreaterThanOrEqual(5.28);
  });

  it('het bolletje is uit te zien op de baan (3:1)', () => {
    expect(contrastRatio(knopKleur(false, p.colors), p.colors.panelDark)).toBeGreaterThanOrEqual(WCAG.AA_LARGE);
  });
});

describe('de eerste regel naast een schakelaar (QS8-1030)', () => {
  // ⚠️ Bronlezend met opzet: `Text.tsx` trekt `react-native` mee, en de belofte is dat de maat hier gelijk loopt met
  //    de stijl daar. Sinds QS8-921 leest elk component zijn maat uit `useTypeschaal()` (`schaal.tekst`); de toets zoekt
  //    welke maat het component leest, en legt die op beide schalen naast `eersteRegelHoogte()`.
  //    IJking 24-12-2026: `body` in `Text.tsx` op `typeschaal.knop` gezet -> deze test rood op body.
  //    IJking 30-12-2026: in `Body` `schaal.tekst` op `schaal.knop` gezet -> rood op body, op beide schalen.
  const bron = readFileSync(resolve(import.meta.dirname, 'Text.tsx'), 'utf8');
  const component: Readonly<Record<EersteRegel, string>> = { sectiekop: 'Sectiekop', body: 'Body', caption: 'Caption' };
  function maatIn(naam: string): string | undefined {
    const begin = bron.indexOf(`export function ${naam}(`);
    const lijf = bron.slice(begin, bron.indexOf('\nexport function', begin + 1));
    if (begin < 0) return undefined;
    if (/styles\.(sectiekop|eyebrow|veldlabel)\b/.test(lijf) && !/schaal\.\w+/.test(lijf)) return 'kapitaal';
    return /\bschaal\.(\w+)\b/.exec(lijf)?.[1];
  }
  it.each(Object.keys(EERSTE_REGEL) as EersteRegel[])('%s loopt gelijk met Text.tsx, op het toestel en op de computer', (stijl) => {
    const sleutel = maatIn(component[stijl]);
    for (const schaal of [typeschaal, typeschaalDesktop]) {
      const verwacht = sleutel === 'kapitaal' ? kapitaal.lineHeight : schaal[sleutel as keyof typeof typeschaal]?.lineHeight;
      expect(eersteRegelHoogte(stijl, schaal), `${stijl} leest ${sleutel}`).toBe(verwacht);
    }
    expect(EERSTE_REGEL[stijl]).toBe(eersteRegelHoogte(stijl));
  });
});
