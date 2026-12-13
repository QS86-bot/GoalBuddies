import { describe, expect, it } from 'vitest';

import { afrondweergave } from './afrondweergave';

/**
 * De toestanden van de afrondkaart — QS8-878, dezelfde als de afdrukken in `docs/afdrukken/qs8-878/`.
 *
 * ⚠️ De naad met de database staat in `tests/rls/teamafronding.test.ts`; hier staat alleen welke kaart bij welke
 *    stand hoort, ook voor de standen die de server vandaag niet geeft.
 */
describe('afrondweergave', () => {
  it('een lopend teamdoel zonder aanvraag: aanvragen, of uitleg zolang de teambalk op nul staat', () => {
    expect(afrondweergave('active', 3, 'geen')).toBe('aanvragen');
    expect(afrondweergave('active', 0, 'geen')).toBe('geenstap');
  });

  it('een eigen aanvraag wacht, die van een teamgenoot vraagt goedkeuring', () => {
    expect(afrondweergave('active', 3, 'eigen')).toBe('wachten');
    expect(afrondweergave('active', 3, 'ander')).toBe('goedkeuren');
  });

  it('een openstaande aanvraag wint van een balk op nul: de kaart verzwijgt geen aanvraag', () => {
    expect(afrondweergave('active', 0, 'ander')).toBe('goedkeuren');
    expect(afrondweergave('active', 0, 'eigen')).toBe('wachten');
  });

  it('afgerond is afgerond, wat de stand ook zegt; een gearchiveerd of onbekend teamdoel krijgt geen kaart', () => {
    expect(afrondweergave('completed', 5, 'ander')).toBe('afgerond');
    expect(afrondweergave('archived', 5, 'geen')).toBe('geen');
    expect(afrondweergave('iets anders', 5, 'ander')).toBe('geen');
  });

  it('wie buiten staat (bijvoorbeeld in een gearchiveerde teamgroep) krijgt geen knop die de server weigert', () => {
    expect(afrondweergave('active', 5, 'buiten')).toBe('geen');
    expect(afrondweergave('active', 0, 'buiten')).toBe('geen');
    expect(afrondweergave('completed', 5, 'buiten')).toBe('afgerond');
  });
});
