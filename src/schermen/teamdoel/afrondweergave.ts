import type { Afrondstand } from '@/modules/organisaties';

/**
 * Welke afrondkaart het teamdoelscherm toont — QS8-878.
 *
 * Een pure functie, zodat elke toestand van de afdrukken (`docs/afdrukken/qs8-878/`) los te toetsen is.
 *
 * - `afgerond`: het teamdoel is af. Er staat niemand bij en geen punt (V16 = A).
 * - `geen`: een gearchiveerd teamdoel, een status die het scherm niet kent, of een stand `buiten` (geen actief lid van
 *   een levende teamgroep). Geen kaart is veiliger dan een knop die de server toch weigert.
 * - `geenstap`: de teambalk staat op nul. De RPC zou `nog_geen_stap` antwoorden (besluit M2 van 18-11-2026).
 * - `aanvragen`, `wachten` (je eigen aanvraag), `goedkeuren` (die van een teamgenoot).
 *
 * ⚠️ **De volgorde is de belofte.** Staat er een aanvraag, dan wint die van een balk op nul: de RPC toetst de stap
 *    ook bij het goedkeuren, maar de kaart moet tonen wat er openstaat en niet verzwijgen dat er een aanvraag is.
 */
export type Afrondweergave = 'afgerond' | 'geen' | 'geenstap' | 'aanvragen' | 'wachten' | 'goedkeuren';

export function afrondweergave(status: string, balk: number, stand: Afrondstand): Afrondweergave {
  if (status === 'completed') return 'afgerond';
  if (status !== 'active' || stand === 'buiten') return 'geen';
  if (stand === 'eigen') return 'wachten';
  if (stand === 'ander') return 'goedkeuren';
  return balk > 0 ? 'aanvragen' : 'geenstap';
}
