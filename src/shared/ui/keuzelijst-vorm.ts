/**
 * Wanneer een keuze een keuzelijst wordt, en wat het dichte veld zegt: QS8-1018.
 *
 * Het bestand importeert geen `react-native`, zodat het zonder renderer te toetsen is.
 */

/** Zoveel keuzes passen als knoppen naast elkaar; "meer dan 3 keuzes" is een dropdown (besluit Quinten, 23-12-2026). */
export const MAX_KNOPPEN = 3;

export function wordtKeuzelijst(aantal: number, altijdKnoppen: boolean): boolean {
  return !altijdKnoppen && aantal > MAX_KNOPPEN;
}

/** De hoogte van één regel in de open lijst. */
export const REGELHOOGTE = 42;

/** Acht regels passen (zeven dagen plus "Geen vloer"); bij een langere lijst laat de halve regel zien dat er meer is. */
export const LIJSTHOOGTE = REGELHOOGTE * 8.5;

export interface Keuzeoptie<T> {
  readonly waarde: T;
  readonly label: string;
}

export interface Keuzelijstgroep<T> {
  readonly sleutel: string;
  /** Het kopje boven de groep; weg bij een lijst zonder groepen. */
  readonly label?: string;
  readonly opties: readonly Keuzeoptie<T>[];
}

/** De gekozen optie, of `undefined`. ⚠️ Nooit terugvallen op de eerste: de app kiest niet zelf. */
export function gekozenOptie<T>(groepen: readonly Keuzelijstgroep<T>[], waarde: T): Keuzeoptie<T> | undefined {
  return groepen.flatMap((groep) => groep.opties).find((optie) => optie.waarde === waarde);
}
