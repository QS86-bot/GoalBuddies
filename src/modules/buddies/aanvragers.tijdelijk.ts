import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import type { Json } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van `aanvragers_van_groep()` (0425) en `trek_lidmaatschapsaanvraag_in()` (0429) — QS8-1028.
 *
 * ⚠️ **Tijdelijk.** Migraties 0425 en 0429 staan nog niet op productie, dus de functies staan nog niet in de gegenereerde typen
 *    (`src/lib/database.types.ts`). Dat bestand werk je niet met de hand bij (CLAUDE.md, QS8-569);
 *    `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen de naam wél kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol van 0425:** `npm run types:db`, dan dit bestand weg, `aanvragersDb()` vervangen door
 *    `supabase()` in `ontdekken.ts`, de ingang uit `BRUGGEN` en de rij uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts`.
 *
 * ⚠️ De kolomlijst hieronder ís het besluit (optie A, 23-12-2026): `request_id` en `display_name`, verder niets.
 */

type Publiek = Gecorrigeerd['public'];

export type AanvragerRij = { readonly request_id: string; readonly display_name: string };

export type AanvragersDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Publiek['Functions'] & {
      readonly aanvragers_van_groep: {
        readonly Args: { p_group_id: string };
        readonly Returns: readonly AanvragerRij[];
      };
      /** Migratie 0429. */
      readonly trek_lidmaatschapsaanvraag_in: {
        readonly Args: { p_group_id: string };
        readonly Returns: Json;
      };
    };
  };
};

/** Dezelfde client als `supabase()`, met de RPC van 0425 erbij. */
export function aanvragersDb(): SupabaseClient<AanvragersDatabase> {
  return supabase() as unknown as SupabaseClient<AanvragersDatabase>;
}
