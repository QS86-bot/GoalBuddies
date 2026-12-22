import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';

/**
 * Welke voltooiing telde meteen omdat de groep geen goedkeuring vraagt — QS8-926 (B66), migratie 0367.
 *
 * ⚠️ `completions.zelf_bevestigd` staat nog niet in de gegenereerde typen (zie `buddies/goedkeuring.tijdelijk.ts`), dus
 *    de rij wordt ongetypeerd gelezen en niets wordt met de hand in `database.types.ts` gezet. **Onbekend is niet
 *    zelf bevestigd:** de kolom ontbreekt of is niet `true`, dan toont het scherm het bestaande "wacht op bevestiging".
 *
 * ⚠️ De waarde komt uit de database en wordt hier nooit afgeleid: de trigger op `completions` zet hem (en overschrijft
 *    wat een client meestuurt), en het scherm toont wat die trigger besloot.
 */
export function isZelfBevestigd(voltooiing: object): boolean {
  return (voltooiing as { zelf_bevestigd?: unknown }).zelf_bevestigd === true;
}

/**
 * De weekdoelen uit `weekdoelIds` waarvan de actieve voltooiing zelf bevestigd is.
 *
 * ⚠️ Eén verzoek voor alle weekdoelen van het scherm en niet één per kaart (regel 12). Werpt niet bij een fout, om
 *    dezelfde reden als `fetchBevestigingsstanden()`: dit is een bijschrift, en een lege verzameling laat het
 *    bestaande label staan.
 */
export async function fetchZelfBevestigd(weekdoelIds: readonly string[]): Promise<ReadonlySet<string>> {
  if (weekdoelIds.length === 0) return new Set();

  const { data, error } = await supabase()
    .from('completions')
    .select('*')
    .in('weekly_goal_id', [...weekdoelIds])
    .is('superseded_by', null);

  if (error) {
    reportError(error, 'completions.zelf_bevestigd');
    return new Set();
  }

  return new Set((data ?? []).filter(isZelfBevestigd).map((rij) => rij.weekly_goal_id));
}
