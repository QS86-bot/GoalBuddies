import { addDays, daysBetween, isGeldigeIsoDatum, localDateIn, type IsoDate } from '../../shared/time';

import { aftellingVan } from './periods';

/**
 * Wat de uitdagingsbanner laat zien — QS8-935. Puur: geen client, geen renderer.
 *
 * ⚠️ **De grens zit in de database** (`groepsuitdaging()`, 0367): een niet-lid, een archief, een teamgroep en een
 *    automatische groep krijgen daar al een leeg antwoord. Wat hier gebeurt is kiezen wélke van de vormen er staat.
 *
 * ⚠️ **Er is geen vorm voor "niet gehaald".** Een uitslag zonder getal is `weken: null` en leest als "afgerond"
 *    (domeinregel 7).
 */
export interface Uitdaging {
  readonly id: string;
  readonly starts_on: string;
  readonly ends_on: string;
  readonly regels: string | null;
  readonly schrijver: string | null;
  /** Heb jij de afspraak geschreven? Dan is er niets te melden. */
  readonly van_mij: boolean;
}
export interface AfgelopenUitdaging {
  readonly starts_on: string;
  readonly ends_on: string;
  readonly stand: 'wordt_geteld' | 'afgerond';
  /** Groepstotaal van goedgekeurde weekdoelen. `null` zolang er geteld wordt, en bij nul. */
  readonly weken: number | null;
}
export interface Uitdagingstand {
  readonly actief: Uitdaging | null;
  readonly laatste: AfgelopenUitdaging | null;
}

/** Zoveel dagen na het einde wachten goedkeuringen nog mee; daarna legt de database de uitslag vast (0367). */
export const TELDAGEN = 14;
/** Zolang blijft een uitslag boven de groep staan. */
export const UITSLAG_ZICHTBAAR_DAGEN = 28;

export type Bannervorm =
  | { readonly soort: 'gepland'; readonly dagen: number; readonly uitdaging: Uitdaging }
  | {
      readonly soort: 'loopt';
      readonly dagen: number;
      readonly week: number;
      readonly weken: number;
      readonly uitdaging: Uitdaging;
    }
  | { readonly soort: 'geteld'; readonly uitslagOp: IsoDate }
  | { readonly soort: 'afgerond'; readonly van: string; readonly tot: string; readonly weken: number | null };

/**
 * `null` betekent: geen banner.
 *
 * ⚠️ Een lopende of geplande uitdaging gaat vóór een uitslag: er staat nooit een oud getal onder een nieuwe aftelling.
 */
export function bannervorm(
  groep: { readonly huddle_day: number; readonly tz: string },
  stand: Uitdagingstand,
  moment: Date,
): Bannervorm | null {
  if (stand.actief !== null) {
    const telling = aftellingVan(groep, stand.actief, moment);
    if (telling === null) return null;
    if (telling.fase === 'gepland') return { soort: 'gepland', dagen: telling.dagen, uitdaging: stand.actief };
    if (telling.fase === 'loopt') {
      const { dagen, week, weken } = telling;
      return { soort: 'loopt', dagen, week, weken, uitdaging: stand.actief };
    }
    // Het toestel staat al op morgen en de lezing is van gisteren: de laatste dag is voorbij.
    return { soort: 'geteld', uitslagOp: uitslagdag(stand.actief.ends_on as IsoDate) };
  }

  const { laatste } = stand;
  if (laatste === null || !isGeldigeIsoDatum(laatste.ends_on)) return null;
  const einde = laatste.ends_on as IsoDate;
  if (laatste.stand === 'wordt_geteld') return { soort: 'geteld', uitslagOp: uitslagdag(einde) };

  if (aftellingVan(groep, laatste, moment) === null) return null;
  if (daysBetween(uitslagdag(einde), localDateIn(groep.tz, moment)) >= UITSLAG_ZICHTBAAR_DAGEN) return null;
  return { soort: 'afgerond', van: laatste.starts_on, tot: laatste.ends_on, weken: laatste.weken };
}

/**
 * Welke uitdaging dit lid kan melden — QS8-948. `null` betekent: geen meldknop. Er moet een afspraak zijn met een
 * schrijver die je niet zelf bent; `meld_uitdaging()` (0368) weigert die gevallen nog eens.
 */
export function meldbareUitdaging(vorm: Bannervorm): string | null {
  if (vorm.soort !== 'loopt' && vorm.soort !== 'gepland') return null;
  const { id, regels, schrijver, van_mij } = vorm.uitdaging;
  return regels === null || schrijver === null || van_mij ? null : id;
}

function uitslagdag(einde: IsoDate): IsoDate {
  return addDays(einde, TELDAGEN + 1);
}
