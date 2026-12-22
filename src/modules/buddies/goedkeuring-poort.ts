/**
 * De poortfuncties van de schakelaar "goedkeuring door een buddy" — QS8-926 (B66), weergavehints en geen grenzen:
 * `zet_groepsgoedkeuring()` beslist. Geen enkele import, zodat een RLS-toets ze kan laden.
 */

/** De velden van een groep die bepalen of goedkeuring uit kan staan. */
export interface GoedkeuringGroep {
  readonly status: string;
  readonly automatisch: boolean;
  readonly ontdekbaar: boolean;
  readonly organization_id: string | null;
}

/**
 * Wat de beheerder met de schakelaar kan.
 *
 * - `verborgen`: geen beheerder of een gearchiveerde groep: er valt niets te zien of te kiezen.
 * - `team`, `automatisch`, `vindbaar`: de groep vraagt altijd goedkeuring (CHECK's van 0367); de schakelaar staat er
 *   uitgeschakeld met de reden, zodat een beheerder niet raadt waarom hij ontbreekt.
 * - `schakelbaar`: de schakelaar werkt.
 *
 * ⚠️ Dezelfde toetsen als de RPC, in zijn volgorde (teamgroep, automatisch, gearchiveerd, vindbaar). Een weergavehint:
 *    dit voorkomt een knop die gegarandeerd faalt, het beslist niets.
 */
export type GoedkeuringPoort = 'verborgen' | 'team' | 'automatisch' | 'vindbaar' | 'schakelbaar';

export function goedkeuringPoort(groep: GoedkeuringGroep, beheerder: boolean): GoedkeuringPoort {
  if (!beheerder) return 'verborgen';
  if (groep.status === 'archived') return 'verborgen';
  if (typeof groep.organization_id === 'string') return 'team';
  if (groep.automatisch) return 'automatisch';
  if (groep.ontdekbaar) return 'vindbaar';
  return 'schakelbaar';
}

/**
 * Vraagt deze groep goedkeuring van een buddy?
 *
 * ⚠️ `groups.goedkeuring_verplicht` staat nog niet in de gegenereerde typen (zie `goedkeuring.tijdelijk.ts`), dus de
 *    rij komt ongetypeerd binnen. **Onbekend is verplicht**: een oudere server of een rij zonder de kolom hoort nooit
 *    "uit" te suggereren, want dat is de kant waarop een week zonder buddy telt.
 */
export function leesGoedkeuringVerplicht(groep: object): boolean {
  return (groep as { goedkeuring_verplicht?: unknown }).goedkeuring_verplicht !== false;
}
