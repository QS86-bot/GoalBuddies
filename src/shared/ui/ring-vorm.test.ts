import { describe, expect, it } from 'vitest';

import { contrastRatio, WCAG } from '../theme/contrast';
import { allePaletten } from '../theme/uiterlijken';

import { RING, RING_STRAAL, ringVulling } from './ring-vorm';

describe('de ring', () => {
  it('is 48 px en de streep past erbinnen', () => {
    expect(RING.maat).toBe(48);
    expect(RING_STRAAL * 2 + RING.dikte).toBeLessThanOrEqual(RING.maat);
  });

  it('heeft bij 0% geen vulling', () => {
    expect(ringVulling(0)).toBeNull();
  });

  it('vult het deel van de omtrek dat bij het percentage hoort', () => {
    const [streep, omtrek] = ringVulling(25)!.split(' ').map(Number);
    expect(streep! / omtrek!).toBeCloseTo(0.25);
    const [vol, rond] = ringVulling(100)!.split(' ').map(Number);
    expect(vol).toBeCloseTo(rond!);
  });
});

describe.each(allePaletten())('%s', (_naam, p) => {
  it('de vulling van de ring is te zien op het paneel en op de schermgrond (3:1)', () => {
    for (const grond of [p.colors.panel, p.colors.bg]) {
      expect(contrastRatio(p.roles.progress, grond)).toBeGreaterThanOrEqual(WCAG.AA_LARGE);
    }
  });
});
