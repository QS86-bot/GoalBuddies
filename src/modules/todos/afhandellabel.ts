import { dagenTot, isGeldigeIsoDatum, type IsoDate, type TimeZone } from '../../shared/time';

import type { Taak } from './api';

/**
 * Welk datumlabel hoort bij een to-do — QS8-907.
 *
 * ⚠️ Deze functie rekent zelf geen datum uit; `dagenTot()` in `shared/time` doet
 *    dat (correctheidsregel 7). De teksten staan in de catalogus en het scherm
 *    kiest ze op `soort`.
 *
 * ⚠️ De uitkomst is alleen voor de eigenaar: de groep leest de afhandeldatum
 *    nooit (domeinregel 7, besluit V1).
 */

/** Vanaf hoeveel dagen vooraf een open taak een waarschuwing krijgt. */
export const WAARSCHUWING_DAGEN = 3;

export type Afhandellabel =
  | { readonly soort: 'klaar'; readonly moment: string }
  | { readonly soort: 'te_laat' }
  | { readonly soort: 'vandaag' | 'morgen'; readonly waarschuwing: true }
  | { readonly soort: 'over'; readonly dagen: number; readonly waarschuwing: boolean };

export function afhandellabel(
  taak: Pick<Taak, 'done_at' | 'afhandeldatum'>,
  tz: TimeZone | null | undefined,
  at?: Date,
): Afhandellabel | null {
  if (taak.done_at !== null) return { soort: 'klaar', moment: taak.done_at };

  const datum = taak.afhandeldatum;
  if (!tz || datum === null || !isGeldigeIsoDatum(datum)) return null;

  const dagen = dagenTot(datum as IsoDate, tz, at);
  if (dagen < 0) return { soort: 'te_laat' };
  if (dagen === 0) return { soort: 'vandaag', waarschuwing: true };
  if (dagen === 1) return { soort: 'morgen', waarschuwing: true };
  return { soort: 'over', dagen, waarschuwing: dagen <= WAARSCHUWING_DAGEN };
}
