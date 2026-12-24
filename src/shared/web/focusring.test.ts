import { describe, expect, it } from 'vitest';

import { contrastRatio, WCAG } from '../theme/contrast';
import { allePaletten } from '../theme/uiterlijken';

import { FOCUSRING, focusringCss } from './focusring';

/**
 * K58 (QS8-1064): 2px in het accent, op 2px afstand, bij `:focus-visible`.
 *
 * IJKING, met de hand, 24-12-2026: `:focus-visible` vervangen door `:focus` → de eerste toets rood.
 */
it('tekent een buitenring van 2px op 2px afstand, alleen bij focus-visible', () => {
  expect(FOCUSRING).toEqual({ breedte: 2, afstand: 2 });
  expect(focusringCss('#e8b648')).toBe(':focus-visible{outline:2px solid #e8b648 !important;outline-offset:2px !important;}');
});

/** De ring staat op de ondergrond van het scherm, het paneel en (in C) op beide tinten van het achtergrondverloop. */
describe.each(allePaletten())('%s', (naam, { colors, verloop }) => {
  it('heeft een accent dat 3:1 haalt op elke ondergrond', () => {
    for (const grond of [colors.bg, colors.panel, colors.panelDark, ...(verloop?.achtergrond ?? [])]) {
      expect(contrastRatio(colors.accent, grond), `${naam}: ${colors.accent} op ${grond}`).toBeGreaterThanOrEqual(WCAG.AA_LARGE);
    }
  });
});
