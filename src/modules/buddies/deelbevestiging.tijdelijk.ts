import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van de bevestiging per groep — QS8-977.
 *
 * ⚠️ **Tijdelijk.** Migratie 0368 (QS8-977) staat nog niet op productie, dus `doel_deelbevestiging` en
 *    `bevestig_delen` staan nog niet in de gegenereerde typen. Dat bestand werk je niet met de hand bij (QS8-569).
 *
 * ⚠️ **Vervolgstap na de uitrol:** `npm run types:db`, dan dit bestand weg en `deelbevestigingDb()` vervangen door
 *    `supabase()`, de ingang uit `BRUGGEN`, en de rij uit `ZONDER_TOETS` in `tests/beloftes/typecorrecties.test.ts`.
 */

type Publiek = Gecorrigeerd['public'];

export type DeelbevestigingDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Tables' | 'Functions'> & {
    readonly Tables: Publiek['Tables'] & {
      readonly doel_deelbevestiging: {
        Row: { goal_id: string; group_id: string; user_id: string; zichtbaarheid: string; bevestigd_op: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    readonly Functions: Publiek['Functions'] & {
      readonly bevestig_delen: {
        Args: { p_goal_id: string; p_group_id: string; p_zichtbaarheid: string; p_bevestigd: boolean };
        Returns: unknown;
      };
    };
  };
};

/** Dezelfde client als `supabase()`, met de tabel en de functie van 0368 erbij. */
export function deelbevestigingDb(): SupabaseClient<DeelbevestigingDatabase> {
  return supabase() as unknown as SupabaseClient<DeelbevestigingDatabase>;
}
