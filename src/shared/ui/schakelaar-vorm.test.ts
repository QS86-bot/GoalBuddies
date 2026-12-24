import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { contrastRatio, WCAG } from '../theme/contrast';
import { kapitaal, RAAKMAAT_GROF, typeschaal } from '../theme/tokens';
import { allePaletten } from '../theme/uiterlijken';

import { BAAN, EERSTE_REGEL, KNOP, knopKleur, knopLinks, RAAKVLAK } from './schakelaar-vorm';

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
  //    de stijl daar. Sinds QS8-1064 leest `Text.tsx` de typeschaal: de toets zoekt welke maat elke stijl spreidt.
  //    IJking 24-12-2026: `body` in `Text.tsx` op `typeschaal.knop` gezet -> deze test rood op body.
  const bron = readFileSync(resolve(import.meta.dirname, 'Text.tsx'), 'utf8');
  const maten: Readonly<Record<string, number>> = { ...Object.fromEntries(Object.entries(typeschaal).map(([k, v]) => [`typeschaal.${k}`, v.lineHeight])), kapitaal: kapitaal.lineHeight };
  it.each(Object.entries(EERSTE_REGEL))('%s is %i hoog, zoals in Text.tsx', (stijl, hoogte) => {
    const m = new RegExp(`\\n\\s*${stijl}: \\{ \\.\\.\\.(typeschaal\\.\\w+|kapitaal)\\b`).exec(bron);
    expect(maten[m?.[1] ?? '']).toBe(hoogte);
  });
});
