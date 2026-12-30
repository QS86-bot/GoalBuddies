/**
 * De bevestiging bij blokkeren zegt dat je vindbaar blijft — QS8-1094, besluit Quinten 30-12-2026.
 *
 * Sinds 0450 (QS8-1084) verbergt een blokkade alleen wie jíj blokkeerde. Wie je blokkeert, vindt jou dus nog zolang
 * je vindbaar aan hebt. Wie blokkeert om te verdwijnen, moet dat vóór de knop lezen, en weten welke schakelaar
 * hem wél laat verdwijnen.
 *
 * ⚠️ **De toets leest de sleutel en de catalogus, niet het scherm** (regel 18 vraag 4). En hij eist dat de zin de
 *    schakelaar noemt met het woord dat in Instellingen staat (`vindbaar.label`). Hernoemt iemand die schakelaar,
 *    dan wordt dit rood in plaats van dat de bevestiging naar een knop wijst die niet bestaat.
 */
import { describe, expect, it } from 'vitest';

import { en } from './en';
import { nl } from './nl';

describe('de bevestiging bij blokkeren noemt vindbaar (QS8-1094)', () => {
  it('Nederlands: de zin van het besluit, letterlijk', () => {
    expect(nl['bevestiging.persoon_blokkeren.uitleg']).toContain(
      'Wie je blokkeert, kan je nog vinden zolang je vindbaar aan hebt. Zet vindbaar uit als je dat niet wilt.',
    );
  });

  it('Engels: de vertaling', () => {
    expect(en['bevestiging.persoon_blokkeren.uitleg']).toContain(
      "The person you block can still find you as long as you're findable. Turn findable off if you don't want that.",
    );
  });

  it('de zin noemt de schakelaar met het woord uit Instellingen, in beide talen', () => {
    expect(nl['bevestiging.persoon_blokkeren.uitleg'].toLowerCase()).toContain(nl['vindbaar.label'].toLowerCase());
    expect(en['bevestiging.persoon_blokkeren.uitleg'].toLowerCase()).toContain(en['vindbaar.label'].toLowerCase());
  });

  it('de bevestiging belooft nog steeds geen onzichtbaarheid', () => {
    for (const tekst of [nl['bevestiging.persoon_blokkeren.uitleg'], en['bevestiging.persoon_blokkeren.uitleg']]) {
      expect(tekst).not.toMatch(/niet meer vinden|kan je niet vinden|can no longer find|can't find you/i);
    }
  });
});
