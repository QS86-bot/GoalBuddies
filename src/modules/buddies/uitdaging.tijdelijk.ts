import type { SupabaseClient } from '@supabase/supabase-js';

import type { Json } from '../../lib/database.types';
import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van de groepsuitdaging — QS8-935.
 *
 * ⚠️ **Tijdelijk.** Migratie 0397 staat nog niet op productie, dus de vier functies hieronder (0397 en 0398)
 *    staan nog niet in de gegenereerde typen (`src/lib/database.types.ts`). Dat bestand werk je niet met de hand bij (CLAUDE.md, QS8-569);
 *    `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen de namen wél kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol van 0397:** `npm run types:db`, dan dit bestand weg en `uitdagingDb()` vervangen door
 *    `supabase()` in `uitdaging.ts`, de ingangen uit `BRUGGEN`, en de rij uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts`.
 *
 * ⚠️ De ene `as unknown as` hieronder is de hele brug: een tikfout in een argument blijft een typefout.
 */

type Publiek = Gecorrigeerd['public'];

export type UitdagingDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Publiek['Functions'] & {
      readonly groepsuitdaging: { readonly Args: { p_group_id: string }; readonly Returns: Json };
      readonly start_groepsuitdaging: {
        readonly Args: {
          p_group_id: string;
          p_start: string;
          p_weken: number;
          p_regels?: string;
          p_bevestigd: boolean;
        };
        readonly Returns: Json;
      };
      readonly meld_uitdaging: {
        readonly Args: { p_group_id: string; p_uitdaging_id: string; p_reden: string; p_toelichting?: string };
        readonly Returns: Json;
      };
      readonly stop_groepsuitdaging: {
        readonly Args: { p_group_id: string; p_bevestigd: boolean };
        readonly Returns: Json;
      };
    };
  };
};

export type UitdagingDb = SupabaseClient<UitdagingDatabase>;

/** Dezelfde client als `supabase()`, met de functies van 0397 erbij. */
export function uitdagingDb(): UitdagingDb {
  return supabase() as unknown as UitdagingDb;
}
