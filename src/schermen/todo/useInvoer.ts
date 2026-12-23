import { useState } from 'react';

import { maakTaak } from '@/modules/todos';

import { bewaarExtra, halfBewaard } from './bewaar';
import { LEEG } from './Velden';

const DICHT = { omschrijving: false, datum: false };

/**
 * De staat van de invoerkaart, en het toevoegen.
 *
 * ⚠️ De taak en zijn omschrijving en datum zijn losse verzoeken. Staat de taak al, dan gaat het formulier leeg en
 *    zegt de melding dat de rest niet bewaard is: nog eens op toevoegen drukken zou een tweede taak maken.
 */
export function useInvoer(userId: string | null, onKlaar: () => void, onFout: (melding: string | null) => void) {
  const [tekst, setTekst] = useState('');
  const [extra, setExtra] = useState(LEEG);
  const [open, setOpen] = useState(DICHT);
  const [bezig, setBezig] = useState(false);

  const voegToe = async () => {
    if (userId === null || bezig) return;
    setBezig(true);
    const uitkomst = await maakTaak(userId, { body: tekst });
    const rest = uitkomst.ok ? await bewaarExtra(userId, { id: uitkomst.waarde.id }, extra) : null;
    setBezig(false);

    if (!uitkomst.ok) {
      onFout(uitkomst.melding);
      return;
    }
    setTekst('');
    setExtra(LEEG);
    setOpen(DICHT);
    onFout(rest?.ok === false ? halfBewaard() : null);
    onKlaar();
  };

  const toon = (veld: 'omschrijving' | 'datum') => setOpen((o) => ({ ...o, [veld]: true }));
  return { tekst, setTekst, extra, setExtra, open, toon, bezig, voegToe };
}
