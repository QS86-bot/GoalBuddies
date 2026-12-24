import { describe, expect, it } from 'vitest';

import { eersteOntbrekendeStap } from './plan-ontbreekt';

/** Waarom "Maak mijn plan" nog uit staat: de bovenste stap die ontbreekt — QS8-1061, punt 9. */
describe('eersteOntbrekendeStap', () => {
  it('noemt de stappen in de volgorde van het scherm', () => {
    expect(eersteOntbrekendeStap('', '', '')).toBe('plan.ontbreekt_zin');
    expect(eersteOntbrekendeStap('Een marathon', '', '')).toBe('plan.ontbreekt_datum');
    expect(eersteOntbrekendeStap('Een marathon', '2027-06-01', '')).toBe('gevoelig.kies_eerst');
    expect(eersteOntbrekendeStap('Een marathon', '2027-06-01', 'nee')).toBeNull();
  });

  it('telt de zin zonder spaties eromheen, en in codepunten', () => {
    expect(eersteOntbrekendeStap('  ab  ', '2027-06-01', 'nee')).toBe('plan.ontbreekt_zin');
    expect(eersteOntbrekendeStap('abc', '2027-06-01', 'nee')).toBeNull();
    // Twee emoji zijn vier UTF-16-eenheden en twee codepunten: nog te kort.
    expect(eersteOntbrekendeStap('😀😀', '2027-06-01', 'nee')).toBe('plan.ontbreekt_zin');
  });
});
