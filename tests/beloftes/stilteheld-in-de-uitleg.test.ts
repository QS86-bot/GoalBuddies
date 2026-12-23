import { describe, expect, it } from 'vitest';

import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';

/**
 * QS8-1045, vervolg op QS8-989 (migratie 0430): een open groep ziet de held na drie stille dagen alleen nog van een
 * lid dat ja zei. De uitleg die iemand leest vóór hij een groep openzet, en vóór hij ja of nee zegt, hoort dat te
 * zeggen — in beide talen. Besluit Quinten 23-12-2026 (tekstkeuze A); tekstversie 1 van de toestemming blijft.
 *
 * ⚠️ Getoetst op de sleutel en de catalogus, niet op een schermbestand: zo verhuist de belofte mee als de zin
 *    ergens anders getoond wordt. Dat de sleutels op het scherm staan, toetst `tests/render/groepstoestemming.test.ts`.
 *
 * IJKING — met de hand, 23-12-2026: elke zin één voor één teruggezet op de tekst van vóór QS8-1045 (acht mutaties,
 * vier sleutels in twee talen). Elke keer viel precies de toets van die sleutel in die taal om; bij `vraag_uitleg`
 * ook "de vraag zegt niet meer dat nee niets verandert". Geen enkele mutatie bleef groen.
 */

const STILTE = { nl: /drie stille dagen/i, en: /three quiet days/i } as const;
const ALLEEN_BIJ_WIE_DEELT = { nl: /alleen bij wie dat deelt/i, en: /only for those who share it/i } as const;

describe.each([
  ['nl', nl, STILTE.nl, ALLEEN_BIJ_WIE_DEELT.nl],
  ['en', en, STILTE.en, ALLEEN_BIJ_WIE_DEELT.en],
] as const)('de uitleg noemt de stilteheld (%s)', (_taal, catalogus, stilte, alleenBijWieDeelt) => {
  it.each(['zichtbaarheid.open_uitleg', 'bevestiging.groep_openzetten.uitleg'] as const)(
    '%s belooft de stilteheld alleen bij wie dat deelt',
    (sleutel) => {
      expect(catalogus[sleutel]).toMatch(stilte);
      expect(catalogus[sleutel]).toMatch(alleenBijWieDeelt);
    },
  );

  it.each(['toestemming.afleiden', 'toestemming.vraag_uitleg'] as const)(
    '%s zegt dat in een open groep de stilteheld verdwijnt bij nee',
    (sleutel) => {
      expect(catalogus[sleutel]).toMatch(stilte);
      expect(catalogus[sleutel]).toMatch(/open (groep|group)/i);
    },
  );

  it('de vraag zegt niet meer dat nee niets verandert', () => {
    expect(catalogus['toestemming.vraag_uitleg']).not.toMatch(/verandert er niets|nothing changes/i);
  });
});
