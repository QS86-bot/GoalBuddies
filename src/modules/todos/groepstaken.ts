import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { t } from '../../shared/i18n';

import { leesGroepstaken, leesOmschrijvingDeelbaar, type GroepstaakRuw } from './groepstaken-lezen';
import type { TaakveldenDb } from './taakvelden';
import { toonNaam } from '@/shared/i18n/naam';

/** Een to-do die iemand met deze groep deelt — QS8-1013. */
export interface Groepstaak {
  readonly id: string;
  readonly userId: string;
  /** `null` als het profiel niet leesbaar is; het scherm toont dan een neutrale naam. */
  readonly naam: string | null;
  readonly tekst: string;
  /** Alleen of hij klaar is. Het moment gaat met opzet niet naar het scherm. */
  readonly klaar: boolean;
  /** `null` als de eigenaar hem niet met deze groep deelt. */
  readonly omschrijving: string | null;
}

export const GROEPSTAKEN_PER_PAGINA = 20;

/**
 * ⚠️ De omschrijving telt alleen als de groep hem leest. De eigenaar leest zijn eigen omschrijving altijd, dus zonder
 *    deze toetsen zag hij hem hier staan terwijl de groep hem niet ziet.
 */
export function naarGroepstaak(rij: GroepstaakRuw, groupId: string, deelbaar: boolean): Groepstaak {
  const omschrijving = rij.todo_omschrijvingen;
  return {
    id: rij.id,
    userId: rij.user_id,
    // ⚠️ QS8-1074: een leesbaar profiel zonder naam is "Nog geen naam", geen oud-lid.
    naam: rij.profiles === null ? null : toonNaam(rij.profiles.display_name),
    tekst: rij.body,
    klaar: rij.done_at !== null,
    omschrijving: deelbaar && omschrijving?.gedeeld_met === groupId ? omschrijving.tekst : null,
  };
}

/** Een bladzijde gedeelde to-do's. Er wordt één rij extra gevraagd om te weten of er nog een bladzijde is. */
export async function fetchGroepstaken(
  groupId: string,
  na: string | null = null,
  aantal: number = GROEPSTAKEN_PER_PAGINA,
): Promise<{ readonly rijen: readonly Groepstaak[]; readonly volgende: string | null }> {
  const db = supabase() as unknown as TaakveldenDb;
  const van = na === null ? 0 : Number(na);
  const [taken, groep] = await Promise.all([
    leesGroepstaken(db, groupId, { van, tot: van + aantal }),
    leesOmschrijvingDeelbaar(db, groupId),
  ]);
  const fout = taken.error ?? groep.fout;
  if (fout) {
    reportError(fout, 'todos.groep', { group_id: groupId });
    throw new Error(t('groepstaken.laden_mislukt'));
  }
  const ruw = taken.data ?? [];
  return {
    rijen: ruw.slice(0, aantal).map((rij) => naarGroepstaak(rij, groupId, groep.deelbaar)),
    volgende: ruw.length > aantal ? String(van + aantal) : null,
  };
}
