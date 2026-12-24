import { describe, expect, it } from 'vitest';

import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';

/**
 * De uitleg bij Account verwijderen noemt alles wat blijft staan — QS8-845.
 *
 * ⚠️ **De belofte zit in de catalogus en niet in het scherm** (regel 18, vraag 4). De zin
 *    is een opsomming van wat er na een wisverzoek overblijft. Sinds 0344 (QS8-830) blijft
 *    daar ook een kostenrij van de Doelcoach bij, zonder persoon, doel of tekst. Een
 *    opsomming die één post mist, belooft meer wissen dan er gebeurt.
 *
 * ⚠️ Wat hier vastligt is de **inhoud** van de belofte, niet de woorden:
 *    - de kostenrij wordt genoemd (de naam van de Doelcoach in die taal);
 *    - wat er gewist wordt, staat erbij ("zonder jou, je doel of je tekst");
 *    - de oude posten blijven staan (goedkeuringen en berichten);
 *    - er staat nergens "anoniem" of "alleen het bedrag": tijdstip, model en tokens
 *      blijven ook staan, dus die woorden beloven te veel (zie het beslisdocument van
 *      QS8-830, §8).
 *
 * IJKING — met de hand, 06-12-2026:
 *   V1 de kostenzin uit nl weggehaald                  -> rood: 'nl noemt de kostenrij …'
 *   V2 de kostenzin uit en weggehaald                  -> rood: 'en noemt de kostenrij …'
 *   V3 "zonder jou, je doel of je tekst" -> "zonder je naam" -> rood: 'nl noemt de kostenrij …'
 *   V4 "anonieme regel" in nl gezet                    -> rood: 'belooft niet te veel'
 */

const sleutel = 'profiel.verwijder_uitleg' as const;

describe('profiel.verwijder_uitleg noemt de kostenrij die na verwijderen blijft', () => {
  it('nl noemt de kostenrij van de Doelcoach en wat eruit gewist is', () => {
    const zin = nl[sleutel];
    expect(zin).toContain('Doelcoach');
    expect(zin).toMatch(/zonder jou, je doel of je tekst/);
  });

  it('en noemt de kostenrij van de Goal Coach en wat eruit gewist is', () => {
    const zin = en[sleutel];
    expect(zin).toContain('Goal Coach');
    expect(zin).toMatch(/without you, your goal or your text/);
  });

  it('de oude posten blijven genoemd: bevestigingen en berichten', () => {
    expect(nl[sleutel]).toMatch(/bevestigingen/);
    expect(nl[sleutel]).toMatch(/berichten/);
    expect(en[sleutel]).toMatch(/confirmations/);
    expect(en[sleutel]).toMatch(/messages/);
  });

  // QS8-987: ook tekst van een ander verdwijnt. Dat hoort hier te staan, vóór de knop.
  // IJKING 23-12-2026: elk van de drie zinsdelen uit nl of en gehaald -> deze test rood.
  it('noemt dat weekafsluitingen verdwijnen, met de reacties aan beide kanten', () => {
    expect(nl[sleutel]).toMatch(/weekafsluitingen[^.]*verdwijnen/);
    expect(nl[sleutel]).toMatch(/reacties onder jouw weekafsluitingen gaan weg/);
    expect(nl[sleutel]).toMatch(/reacties die jij onder die van anderen schreef/);
    expect(en[sleutel]).toMatch(/weekly wrap-ups[^.]*disappear/);
    expect(en[sleutel]).toMatch(/replies to your weekly wrap-ups go too/);
    expect(en[sleutel]).toMatch(/replies you wrote on other people/);
  });

  it('belooft niet te veel: geen "anoniem" en geen "alleen het bedrag"', () => {
    for (const zin of [nl[sleutel], en[sleutel]]) {
      expect(zin).not.toMatch(/anoniem|anonymous|alleen het bedrag|only the (amount|cost)/i);
    }
  });
});
