/** Wanneer het deelblok verschijnt — QS8-962. Geen enkele import, zodat een unittest hem kan laden. */

/** De velden van een groep die bepalen of er gedeeld kán worden. `ooit_vindbaar` ontbreekt bij een server van vóór 0367. */
export interface Deelgroep {
  readonly status: string;
  readonly automatisch: boolean;
  readonly organization_id: string | null;
  readonly ontdekbaar?: boolean | null;
  readonly ooit_vindbaar?: boolean | null;
}

/**
 * Kan in deze groep gedeeld worden? Een weergavehint, geen grens: `groep_deelleden()` (0370) beslist. Dezelfde
 * toets als `mijn_weekdelingen()` (0423): niet gearchiveerd, geen organisatie, niet automatisch, nooit vindbaar. Bij
 * twijfel nee, want anders belooft het blok iets wat daar nooit komt.
 */
export function kanDelenIn(groep: Deelgroep): boolean {
  return groep.status !== 'archived'
    && groep.organization_id === null
    && !groep.automatisch
    && groep.ontdekbaar !== true
    && groep.ooit_vindbaar === false;
}
