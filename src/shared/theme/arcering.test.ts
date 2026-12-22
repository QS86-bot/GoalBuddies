import { describe, expect, it } from 'vitest';

import { arceerlijnen } from '../ui/arcering-vorm';

import { contrastRatio, WCAG } from './contrast';
import { arcering } from './tokens';
import { allePaletten } from './uiterlijken';

/**
 * De arcering van een beschermde week — QS8-936. De belofte is dat de tegel in elk uiterlijk, donker en licht,
 * zichtbaar is als LIJN (3:1, WCAG 1.4.11) en niet als vulling.
 */
describe.each(allePaletten())('palet %s', (_naam, u) => {
  it('haalt 3:1 voor de rol beschermd tegen panel en tegen de schermgrond', () => {
    expect(contrastRatio(u.roles.beschermd, u.colors.panel)).toBeGreaterThanOrEqual(WCAG.AA_LARGE);
    expect(contrastRatio(u.roles.beschermd, u.colors.bg)).toBeGreaterThanOrEqual(WCAG.AA_LARGE);
  });
});

describe('arcering', () => {
  it('legt de geometrie vast in het token', () => {
    expect(arcering).toEqual({ hoek: 45, lijndikte: 1.5, tussenruimte: 5 });
  });

  it('vult een vierkant van 20 met lijnen die binnen het vierkant blijven', () => {
    const lijnen = arceerlijnen(20, arcering.tussenruimte);
    expect(lijnen.length).toBeGreaterThan(3);
    for (const l of lijnen) {
      for (const w of [l.x1, l.y1, l.x2, l.y2]) {
        expect(w).toBeGreaterThanOrEqual(0);
        expect(w).toBeLessThanOrEqual(20);
      }
    }
  });
});
