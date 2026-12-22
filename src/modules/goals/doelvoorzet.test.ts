import { describe, expect, it } from 'vitest';

import type { IsoDate } from '../../shared/time';

import { leesDoelvoorzet, naarNieuwDoel } from './doelvoorzet';

const VANDAAG = '2026-12-22' as IsoDate;

/** Zoals de router het doet: het adres in, de losse parameters uit. */
function parameters(adres: string): Record<string, string> {
  return Object.fromEntries(new URL(adres, 'https://voorbeeld.test').searchParams);
}

describe('de voorzet van /doel/plan komt heel aan bij /doel/nieuw (QS8-946)', () => {
  it.each([
    ['gewone zin', 'Een halve marathon lopen'],
    ['tekens met een betekenis in een adres', 'Fit & sterk + 100% gezond? #1 = ja'],
    ['samengestelde emoji', 'Met het gezin 👨‍👩‍👧‍👦 wandelen'],
    ['langer dan een titel mag zijn', 'a'.repeat(250)],
  ])('%s', (_naam, titel) => {
    const heen = naarNieuwDoel({ titel, datum: '2027-04-15' });
    expect(leesDoelvoorzet(parameters(heen), VANDAAG)).toEqual({ titel, datum: '2027-04-15' });
  });

  it('een regelovergang wordt een spatie, zodat twee woorden twee woorden blijven', () => {
    const heen = naarNieuwDoel({ titel: 'een marathon\r\nlopen', datum: '' });
    expect(leesDoelvoorzet(parameters(heen), VANDAAG).titel).toBe('een marathon lopen');
  });
});

describe('wat niet klopt wordt een leeg veld', () => {
  it('zonder parameters is alles leeg', () => {
    expect(leesDoelvoorzet({}, VANDAAG)).toEqual({ titel: '', datum: '' });
  });

  it.each([
    ['geen datum', 'morgen'],
    ['een dag die niet bestaat', '2027-02-30'],
    ['gisteren', '2026-12-21'],
    ['vandaag', '2026-12-22'],
    ['herhaald', ['2027-04-15', '2027-04-16']],
  ])('datum: %s, en de titel blijft staan', (_naam, datum) => {
    expect(leesDoelvoorzet({ titel: 'Hardlopen', datum }, VANDAAG)).toEqual({
      titel: 'Hardlopen',
      datum: '',
    });
  });

  it('morgen mag wel: de grens is die van de kalender', () => {
    expect(leesDoelvoorzet({ datum: '2026-12-23' }, VANDAAG).datum).toBe('2026-12-23');
  });

  it('een herhaalde titel valt af, en de datum blijft staan', () => {
    expect(leesDoelvoorzet({ titel: ['a', 'b'], datum: '2027-04-15' }, VANDAAG)).toEqual({
      titel: '',
      datum: '2027-04-15',
    });
  });

  it('zonder profiel is er nog geen vandaag, en dus geen datum', () => {
    expect(leesDoelvoorzet({ titel: 'Hardlopen', datum: '2027-04-15' }, null)).toEqual({
      titel: 'Hardlopen',
      datum: '',
    });
  });
});
