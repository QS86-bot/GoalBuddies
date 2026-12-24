import { describe, expect, it } from 'vitest';

import { AI_TOESTEMMINGEN, doelVoorDeAi, magNaarDeAi, MET_TOESTEMMING, planVoorDeAi, weigering } from './index';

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

describe('weigering (QS8-974)', () => {
  const bewaard = (antwoord: string | null) => ({ gelezen: true, antwoord }) as const;

  it.each(['milestones', 'weekly_goals'])('%s: het bewaarde antwoord beslist', (kind) => {
    expect(weigering(kind, {}, bewaard('nee'))).toBeNull();
    expect(weigering(kind, {}, bewaard('liever_niet'))).toBeNull();
    expect(weigering(kind, { toestemming: MET_TOESTEMMING }, bewaard('ja'))).toBeNull();
    expect(weigering(kind, {}, bewaard('ja'))?.reden).toBe('toestemming_ontbreekt');
    expect(weigering(kind, null, bewaard('ja'))?.reden).toBe('toestemming_ontbreekt');
    expect(weigering(kind, { toestemming: MET_TOESTEMMING }, bewaard(null))?.reden).toBe('toestemming_ontbreekt');
    expect(weigering(kind, { toestemming: MET_TOESTEMMING }, { gelezen: false })?.reden).toBe('antwoord_onleesbaar');
  });

  it('de tip alleen bij een gelezen "nee", en een toestemming in de invoer telt bij een tip niet (QS8-974)', () => {
    expect(weigering('milestone_tip', {}, bewaard('nee'))).toBeNull();
    for (const antwoord of ['ja', 'liever_niet', null, 'misschien']) {
      expect(weigering('milestone_tip', { toestemming: MET_TOESTEMMING }, bewaard(antwoord))?.reden).toBe('tip_zonder_nee');
    }
    expect(weigering('milestone_tip', {}, { gelezen: false })?.reden).toBe('antwoord_onleesbaar');
  });

  it('een onbekende soort mag niet, ook niet bij "nee"', () => {
    expect(weigering('iets_nieuws', {}, bewaard('nee'))?.reden).toBe('onbekende_soort');
  });

  it('alleen bekende velden gaan mee, en een ontbrekend veld komt er niet bij', () => {
    expect(doelVoorDeAi({ doel: 'd', interview: null, toestemming: MET_TOESTEMMING, extra: 1 })).toEqual({ doel: 'd', interview: null });
  });
});
