import { describe, expect, it } from 'vitest';

import { kaartscheiding } from './kaart';
import { allePaletten, schaduwVoor } from './uiterlijken';

/**
 * K52 (QS8-1064): in donker een rand, in licht een schaduw, nooit allebei.
 *
 * IJKING, met de hand, 24-12-2026: `kaartscheiding` in licht ook `randKleur: border` laten geven → 'licht' rood op de
 * transparante rand, en de donkere paletten groen.
 */
describe.each(allePaletten())('%s', (naam, { colors }) => {
  const dark = naam.includes('donker');
  const k = kaartscheiding({ dark, colors, shadow: schaduwVoor(dark ? 'donker' : 'licht') });

  it('scheidt de kaart met precies één middel', () => {
    if (dark) {
      expect(k).toEqual({ randKleur: colors.border, schaduw: null });
    } else {
      expect(k.randKleur).toBe('transparent');
      expect(k.schaduw).toBe(schaduwVoor('licht'));
    }
  });
});
