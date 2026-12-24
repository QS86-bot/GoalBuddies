import { describe, expect, it } from 'vitest';

import { composite, contrastRatio, WCAG } from './contrast';
import { RONDJE_DEKKING, rondjekleuren, SYMBOOLTONEN } from './symbooltoon';
import { kleurafstand, MIN_AFSTAND } from './kleurafstand';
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

describe.each(paletten)('palet %s', (_naam, { colors }) => {
  it.each(SYMBOOLTONEN)('toont het symbool in %s met minstens 3:1', (toon) => {
    const { symbool, vlak } = rondjekleuren(toon, colors);
    for (const grond of [colors.bg, colors.panel, colors.panelDark]) {
      expect(contrastRatio(symbool, op(vlak, grond)), `${toon} op ${grond}`).toBeGreaterThanOrEqual(WCAG.AA_LARGE);
    }
  });

  it('gebruikt nergens het rood van een deadline', () => {
    for (const toon of SYMBOOLTONEN) expect(rondjekleuren(toon, colors).symbool).not.toBe(colors.red);
  });
});

it('legt 16% van de toon op de ondergrond', () => {
  expect(RONDJE_DEKKING).toBe(0.16);
});

/**
 * K61 (QS8-1064): de toon "blauw" volgt het uiterlijk. Hij komt uit `colors.info` en ligt in elk palet op afstand van
 * het merk, van groen, oranje en rood, en van grijs, zodat hij als eigen toon leest en niet als een van hen.
 *
 * IJKING, met de hand, 24-12-2026: `info` van A donker terug op `#60a5fa` (de vaste waarde van vóór K61, nu het
 * accent van A) → 'A (donker)' rood met 0,0 tot `knop`.
 */
describe.each(paletten)('de toon blauw in %s', (naam, { colors }) => {
  it('komt uit colors.info', () => {
    expect(rondjekleuren('blauw', colors).symbool).toBe(colors.info);
  });

  it('ligt op afstand van het merk, de statuskleuren en grijs', () => {
    for (const ander of [colors.knop, colors.accent, colors.green, colors.orange, colors.red, colors.grey]) {
      expect(kleurafstand(colors.info, ander), `${naam}: info ${colors.info} tegen ${ander}`).toBeGreaterThanOrEqual(MIN_AFSTAND);
    }
  });
});
