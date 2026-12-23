import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import type { Json } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van `geef_applaus()` en `applaus_bij()` — QS8-932.
 *
 * ⚠️ **Tijdelijk.** Migratie 0367 staat nog niet op productie, dus de twee RPC's staan nog niet in de gegenereerde typen
 *    (`src/lib/database.types.ts`). Dat bestand werk je niet met de hand bij (CLAUDE.md, QS8-569); de brug staat hier,
 *    en `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen de naam wél kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol van 0367:** `npm run types:db`, dan dit bestand weg en `applausDb()` vervangen door
 *    `supabase()` in `applaus.ts`, de ingangen uit `BRUGGEN`, en de rij voor dit bestand uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts`.
 *
 * ⚠️ De ene `as unknown as` hieronder is de hele brug: de client is dezelfde, alleen het schema-type kent twee
 *    functies meer. Een `as never` of `any` op de aanroep zelf is er niet.
 */

type Publiek = Gecorrigeerd['public'];

export type ApplausDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Publiek['Functions'] & {
      readonly geef_applaus: {
        readonly Args: { p_completion_id: string; p_group_id: string; p_soort: string };
        readonly Returns: Json;
      };
      readonly applaus_bij: {
        readonly Args: { p_completion_ids: string[] };
        readonly Returns: { completion_id: string; giver_id: string; receiver_id: string; soort: string }[];
      };
    };
  };
};

export type ApplausDb = SupabaseClient<ApplausDatabase>;

/** Dezelfde client als `supabase()`, met de twee RPC's van 0367 erbij. */
export function applausDb(): ApplausDb {
  return supabase() as unknown as ApplausDb;
}
