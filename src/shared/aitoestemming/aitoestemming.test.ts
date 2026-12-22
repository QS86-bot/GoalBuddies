import { describe, expect, it } from 'vitest';

import { AI_TOESTEMMINGEN, magNaarDeAi, planVoorDeAi } from './index';

describe('magNaarDeAi (QS8-965)', () => {
  it.each(AI_TOESTEMMINGEN)('%s mag', (toestemming) => {
    expect(magNaarDeAi({ zin: 'x', toestemming })).toBe(true);
  });

  it.each([
    ['geen antwoord', { zin: 'x' }],
    ['leeg', { toestemming: '' }],
    ['null', { toestemming: null }],
    ['true', { toestemming: true }],
    ['ja zonder toestemming', { toestemming: 'gevoelig' }],
    ['een lijst met een geldig antwoord', { toestemming: ['niet_gevoelig'] }],
    ['geen object', 'niet_gevoelig'],
    ['niets', null],
  ])('%s mag niet', (_naam, invoer) => {
    expect(magNaarDeAi(invoer)).toBe(false);
  });

  it('het antwoord zelf en onbekende velden gaan niet mee in de prompt', () => {
    expect(planVoorDeAi({ zin: 'z', streefdatum: 'd', toestemming: 'gevoelig_met_toestemming', extra: 1 })).toEqual({
      zin: 'z',
      streefdatum: 'd',
    });
  });
});
