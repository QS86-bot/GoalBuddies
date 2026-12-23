import { describe, expect, it } from 'vitest';

import { composite, contrastRatio, WCAG } from './contrast';
import { RONDJE_DEKKING, rondjekleuren, SYMBOOLTONEN } from './symbooltoon';
import { allePaletten } from './uiterlijken';

/**
 * De belofte van QS8-996: het symbool is op zijn eigen rondje te zien, op elk vlak van elk palet (3:1).
 *
 * IJKING, met de hand, 22-12-2026: `merk` op `c.accent` zetten → 'palet B (licht)' rood met 2,84 (`panelDark`).
 */
function op(vlak: string, ondergrond: string): string {
  const { r, g, b } = composite(vlak, ondergrond);
  return `rgba(${r},${g},${b},1)`;
}

const paletten = allePaletten();

it('meet alle veertien paletten', () => {
  expect(paletten).toHaveLength(14);
});

describe.each(paletten)('palet %s', (naam, { colors }) => {
  it.each(SYMBOOLTONEN)('toont het symbool in %s met minstens 3:1', (toon) => {
    const { symbool, vlak } = rondjekleuren(toon, colors, !naam.includes('licht'));
    for (const grond of [colors.bg, colors.panel, colors.panelDark]) {
      expect(contrastRatio(symbool, op(vlak, grond)), `${toon} op ${grond}`).toBeGreaterThanOrEqual(WCAG.AA_LARGE);
    }
  });

  it('gebruikt nergens het rood van een deadline', () => {
    for (const toon of SYMBOOLTONEN) expect(rondjekleuren(toon, colors, !naam.includes('licht')).symbool).not.toBe(colors.red);
  });
});

it('legt 16% van de toon op de ondergrond', () => {
  expect(RONDJE_DEKKING).toBe(0.16);
});
