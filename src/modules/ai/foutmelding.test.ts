import { afterEach, describe, expect, it } from 'vitest';

import { WEIGERCODES } from '../../shared/aitoestemming';
import { en } from '../../shared/i18n/en';
import { nl } from '../../shared/i18n/nl';
import { zetTaal } from '../../shared/i18n';

import { aiFoutmelding } from './foutmelding';

/**
 * `ai_jobs.error` gaat nooit zelf het scherm op — QS8-1061, punt 8.
 *
 * ⚠️ De vormen die hij met rust moet laten tellen even zwaar: een technische reden van `doelcoach` (Nederlands, voor wie
 *    zoekt), de oude Nederlandse weigerzin van vóór QS8-1061, `null` en een lege string. Die worden allemaal de eigen zin.
 */
afterEach(() => {
  zetTaal('nl');
});

describe('aiFoutmelding', () => {
  it.each(WEIGERCODES.map((c) => [c]))('vertaalt de weigercode %s, in elke taal anders', (code) => {
    zetTaal('nl');
    const nlZin = aiFoutmelding(code);
    zetTaal('en');
    const enZin = aiFoutmelding(code);
    expect(nlZin).not.toBe(code);
    expect(Object.values(nl)).toContain(nlZin);
    expect(Object.values(en)).toContain(enZin);
    expect(enZin).not.toBe(nlZin);
    expect(nlZin).not.toBe(nl['aifout.vastgelopen']);
  });

  it.each([
    ['een technische reden', 'Anthropic gaf 529 terug na 20 s'],
    ['een oude Nederlandse weigerzin', 'Geef eerst aan of dit doel over je gezondheid of een verslaving gaat. Er is niets naar de AI gestuurd.'],
    ['een lege string', ''],
    ['null', null],
    ['undefined', undefined],
  ])('maakt van %s de eigen zin, in de taal van de gebruiker', (_wat, fout) => {
    zetTaal('en');
    expect(aiFoutmelding(fout)).toBe(en['aifout.vastgelopen']);
    zetTaal('nl');
    expect(aiFoutmelding(fout)).toBe(nl['aifout.vastgelopen']);
  });
});
