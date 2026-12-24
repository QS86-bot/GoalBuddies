import type { Bewijseis, Vraag } from '@/modules/completions';
import type { AdempauzeRoutes, WeekpasVensters, Weekdoel } from '@/modules/goals';

/**
 * Vaste terugvallen voor `useAsyncMetTerugval` — QS8-219.
 *
 * ⚠️ **Constanten en geen literalen op de aanroepplek.** Een `[]` in de aanroep
 *    is elke render een nieuwe array; die hook houdt hem daarom buiten `deps`,
 *    en dan hoort de waarde ook echt constant te zijn. Zo staat het verband
 *    zichtbaar in plaats van als afspraak in een kop.
 */
export const GEEN_WEEKDOELEN: readonly Weekdoel[] = [];
export const GEEN_VRAGEN: readonly Vraag[] = [];
export const GEEN_DAGEN: readonly string[] = [];
export const STANDAARD_BEWIJSEIS: Bewijseis = 'note_required';
export const GEEN_VENSTERS: WeekpasVensters = new Map();
export const GEEN_ROUTES: AdempauzeRoutes = new Map();
/** De eerdere ingediende weken, met per week hoeveel bevestigingen er al zijn (QS8-1011) en wat er is ingediend (QS8-1016). */
export const GEEN_WACHTENDE: {
  readonly weken: readonly Weekdoel[];
  readonly standen: ReadonlyMap<string, { readonly gedaan: number; readonly nodig: number }>;
  readonly niveaus: ReadonlyMap<string, 'floor' | 'ceiling'>;
  /** De doelen waar nu niemand meer is die kan goedkeuren — QS8-1017. */
  readonly zonderBeoordelaar: ReadonlySet<string>;
  /** De weekdoelen die niet vanzelf goedgekeurd worden, omdat de drempel niet meer te halen is — QS8-1053. */
  readonly zonderTermijn: ReadonlySet<string>;
} = { weken: [], standen: new Map(), niveaus: new Map(), zonderBeoordelaar: new Set(), zonderTermijn: new Set() };
