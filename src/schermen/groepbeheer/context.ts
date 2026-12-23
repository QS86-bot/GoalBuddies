import { useState } from 'react';

import type { Groep } from '@/modules/buddies';

/**
 * De melding en de fout van het beheerscherm — QS8-917 (uit `app/groep/beheer/[id].tsx`).
 *
 * ⚠️ Eén plek voor de twee en niet per kaart: elke handeling begint met `wis()` en eindigt met precies één van `meld()` of
 *    `faal()`, zodat er onderaan het scherm nooit een succes en een fout van twee verschillende handelingen naast
 *    elkaar staan. Zo deed het scherm het toen alles nog in één functie stond.
 */
export interface Meldingen {
  readonly melding: string | null;
  readonly fout: string | null;
  readonly wis: () => void;
  readonly meld: (tekst: string) => void;
  readonly faal: (tekst: string) => void;
}

export function useMeldingen(): Meldingen {
  const [melding, setMelding] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  return {
    melding,
    fout,
    wis: () => {
      setMelding(null);
      setFout(null);
    },
    meld: setMelding,
    faal: setFout,
  };
}

/** Wat elke kaart van het beheerscherm krijgt: de groep, een manier om hem lokaal bij te werken, en de meldingen. */
export interface BeheerContext {
  readonly groep: Groep;
  /** Een deel van de groep lokaal bijwerken: de database heeft het al, dit scherm hoeft er geen ronde voor te doen. */
  readonly bijwerken: (deel: Partial<Groep>) => void;
  /** De hele groep vervangen door het antwoord van de server. */
  readonly vervang: (groep: Groep) => void;
  readonly meldingen: Meldingen;
}
