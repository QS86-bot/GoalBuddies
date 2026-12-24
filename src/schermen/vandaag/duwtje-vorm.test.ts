import { describe, expect, it } from 'vitest';

import { nl } from '@/shared/i18n/nl';
import { en } from '@/shared/i18n/en';
import { dagenOverInCyclus, localDateIn, userCycle, type IsoDate } from '@/shared/time';

import { duwtjeZin } from './duwtje-vorm';

/**
 * Het duwtje — QS8-1062 (K26).
 *
 * IJKING — met de hand, 24-12-2026:
 *   A  `volgnummer` vast op 0 -> rood: 'wisselt op de lokale middernacht'.
 *   B  `{titel}` in `duwtje.een_ding` -> rood: 'kent geen doeltitel'.
 *   C  de `filter` op `heeftVloer` weg -> rood: 'noemt de vloer niet zonder vloer'.
 */
const sleutels = Object.keys(nl).filter((k) => k.startsWith('duwtje.'));

describe('het duwtje', () => {
  it('kent geen doeltitel, in geen van beide talen', () => {
    expect(sleutels.length).toBeGreaterThanOrEqual(5);
    for (const cat of [nl, en] as Record<string, string>[]) {
      for (const k of sleutels) expect(cat[k], k).not.toMatch(/\{(?!n\})/);
    }
  });

  it.each(['Europe/Amsterdam', 'Pacific/Auckland'])('wisselt op de lokale middernacht (%s)', (tz) => {
    const dagEen = tz === 'Europe/Amsterdam' ? '2026-12-01T22:59:00Z' : '2026-12-01T10:59:00Z';
    const dagTwee = tz === 'Europe/Amsterdam' ? '2026-12-01T23:01:00Z' : '2026-12-01T11:01:00Z';
    const voor = localDateIn(tz, new Date(dagEen));
    const na = localDateIn(tz, new Date(dagTwee));
    expect(na).not.toBe(voor);
    expect(duwtjeZin(voor, 3, true)).toBe(duwtjeZin(voor, 3, true));
    expect(duwtjeZin(na, 3, true)).not.toBe(duwtjeZin(voor, 3, true));
  });

  it('noemt de vloer niet zonder vloer', () => {
    for (let d = 1; d <= 14; d += 1) {
      const dag = `2026-12-${String(d).padStart(2, '0')}` as IsoDate;
      expect(duwtjeZin(dag, 3, false)).not.toBe(nl['duwtje.vloer_genoeg']);
    }
  });

  // Twee week-starts (domeinregel 1): donderdag 3 december 2026.
  it.each([
    [1, 4],
    [0, 3],
  ] as const)('telt de dagen van de eigen week (startdag %i: %i)', (weekStartDay, dagen) => {
    const cyclus = userCycle({ weekStartDay, tz: 'Europe/Amsterdam' } as never, new Date('2026-12-03T12:00:00Z'));
    expect(dagenOverInCyclus(cyclus, '2026-12-03' as IsoDate)).toBe(dagen);
  });
});
