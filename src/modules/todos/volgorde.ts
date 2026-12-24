import type { Taak } from './api';

/**
 * De volgorde van De Lijst in de client — QS8-907.
 *
 * ⚠️ **Spiegelt `leesTaken()` in `taakvelden.ts` sleutel voor sleutel**, want de
 *    server pagineert en de client bepaalt met deze volgorde wat de buurtaak is.
 *    Loopt een van de twee weg, dan verzet de verplaatsknop de verkeerde taak;
 *    de naadtest in `tests/rls/taakdetails.test.ts` legt ze naast elkaar.
 *
 *    1. `done_at` oplopend, open (`null`) eerst;
 *    2. `afhandeldatum` oplopend, zonder datum achteraan;
 *    3. `order_index`;
 *    4. `created_at`.
 */

type Sorteerbaar = Pick<Taak, 'done_at' | 'afhandeldatum' | 'order_index' | 'created_at'>;

export function taakVolgorde(a: Sorteerbaar, b: Sorteerbaar): number {
  return (
    vergelijkLeegbaar(a.done_at, b.done_at, 'eerst') ||
    vergelijkLeegbaar(a.afhandeldatum, b.afhandeldatum, 'laatst') ||
    a.order_index - b.order_index ||
    vergelijkTekst(a.created_at, b.created_at)
  );
}

/** Alleen open taken zonder datum zijn met de hand te verschuiven. */
export function verschuifbaar(taak: Pick<Taak, 'done_at' | 'afhandeldatum'>): boolean {
  return taak.done_at === null && taak.afhandeldatum === null;
}

function vergelijkLeegbaar(a: string | null, b: string | null, leeg: 'eerst' | 'laatst'): number {
  if (a === null || b === null) {
    if (a === b) return 0;
    const aVoor = (a === null) === (leeg === 'eerst');
    return aVoor ? -1 : 1;
  }
  return vergelijkTekst(a, b);
}

/**
 * ⚠️ Een codepuntvergelijking en geen `localeCompare`: die laat leestekens wegen
 *    en zet `…:00+00:00` en `…:00.5+00:00` dan verkeerd om. De database geeft
 *    tijden en datums in één vaste schrijfwijze terug, dus tekstvolgorde is
 *    tijdvolgorde, ook op de microseconde.
 */
function vergelijkTekst(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
