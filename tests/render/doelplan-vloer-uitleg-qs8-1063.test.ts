import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { en } from '@/shared/i18n/en';
import { nl } from '@/shared/i18n/nl';

/**
 * Vloer en plafond worden op `/doel/plan` uitgelegd, vóór de eerste weergave — QS8-1063, K69.
 */
describe('de uitleg van de vloer op /doel/plan', () => {
  it('staat in de bron boven de eerste vloerregel', () => {
    const bron = readFileSync('app/doel/plan.tsx', 'utf8');
    const uitleg = bron.indexOf("t('plan.vloer_uitleg')");
    expect(uitleg).toBeGreaterThan(-1);
    expect(uitleg).toBeLessThan(bron.indexOf("t('plan.vloer')"));
  });

  it('zegt wat de vloer is en moedigt hem aan (domeinregel 8)', () => {
    expect(nl['plan.vloer_uitleg']).toMatch(/slechtste week.*vloer halen telt/i);
    expect(en['plan.vloer_uitleg']).toMatch(/worst week.*minimum counts/i); // K67: vloer is "minimum" in het Engels
  });
});
