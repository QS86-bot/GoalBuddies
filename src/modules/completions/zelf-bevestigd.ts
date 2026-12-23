import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { brokken } from '../../shared/idlijst';

/**
 * Welke voltooiing telde meteen omdat de groep geen goedkeuring vraagt — QS8-926 (B66), migratie 0387.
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
  const gevonden = new Set<string>();

  // ⚠️ In brokken en achter elkaar, zelfde vorm en reden als `fetchRisicos()`: een `.in()` zonder bovengrens valt
  //    voorbij ~400 id's om op de 16 KB-klif en komt terug als een lege lijst zonder foutcode (`src/shared/idlijst`).
  for (const brok of brokken(weekdoelIds)) {
    const { data, error } = await supabase()
      .from('completions')
      // ⚠️ Geen `*`: sinds 0419 (QS8-954) weigert de database dat, want `note` en `attachment_url` staan niet in de
      //    kolomgrant. Getypeerd als alleen `weekly_goal_id`, omdat `zelf_bevestigd` nog niet in de typen staat.
      .select('weekly_goal_id,zelf_bevestigd' as 'weekly_goal_id')
      .in('weekly_goal_id', [...brok])
      .is('superseded_by', null);

    if (error) {
      reportError(error, 'completions.zelf_bevestigd');
      return gevonden;
    }

    for (const rij of data ?? []) if (isZelfBevestigd(rij)) gevonden.add(rij.weekly_goal_id);
  }

  return gevonden;
}
