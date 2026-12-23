import { describe, expect, it } from 'vitest';

import { contrastRatio, WCAG } from '../theme/contrast';
import { RAAKMAAT_GROF } from '../theme/tokens';
import { allePaletten } from '../theme/uiterlijken';

import { BAAN, KNOP, knopKleur, knopLinks, RAAKVLAK } from './schakelaar-vorm';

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
