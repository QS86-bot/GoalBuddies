import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van de vraag "zo houden of intrekken" — QS8-982.
 *
 * ⚠️ **Tijdelijk.** Migratie 0369 (QS8-982) staat nog niet op productie, dus `doel_strafvraag` en `houd_straf`
 *    staan nog niet in de gegenereerde typen. Dat bestand werk je niet met de hand bij (QS8-569).
 *
 * ⚠️ **Vervolgstap na de uitrol:** `npm run types:db`, dan dit bestand weg en `strafvraagDb()` vervangen door
 *    `supabase()`, de ingang uit `BRUGGEN`, en de rij uit `ZONDER_TOETS` in `tests/beloftes/typecorrecties.test.ts`.
 */

type Publiek = Gecorrigeerd['public'];

export type StrafvraagDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Tables' | 'Functions'> & {
    readonly Tables: Publiek['Tables'] & {
      readonly doel_strafvraag: {
        Row: { commitment_id: string; user_id: string; gevraagd_op: string; gehouden_op: string | null };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    readonly Functions: Publiek['Functions'] & {
      readonly houd_straf: { Args: { p_commitment_id: string; p_bevestigd: boolean }; Returns: unknown };
    };
  };
};

/** Dezelfde client als `supabase()`, met de tabel en de functie van 0369 erbij. */
export function strafvraagDb(): SupabaseClient<StrafvraagDatabase> {
  return supabase() as unknown as SupabaseClient<StrafvraagDatabase>;
}
