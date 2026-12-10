import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import type { Json } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van `archiveer_organisatie()` en `mijn_aandeel_is_los()` — QS8-880.
 *
 * ⚠️ **Tijdelijk.** Migratie 0352 staat nog niet op productie, dus de twee functies staan nog niet in de gegenereerde typen
 *    (`src/lib/database.types.ts`). Dat bestand werk je niet met de hand bij (CLAUDE.md, QS8-569); de brug staat hier,
 *    en `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen de naam wél kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol van 0352:** `npm run types:db`, dan dit bestand weg en `archiveerDb()` vervangen door
 *    `supabase()` in `archiveren.ts`, de ingang uit `BRUGGEN`, en de rij voor dit bestand uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts`.
 *
 * ⚠️ De ene `as unknown as` hieronder is de hele brug: de client is dezelfde, alleen het schema-type kent twee functies
 *    meer. Een `as never` of `any` op de aanroep zelf is er niet.
 */

type Publiek = Gecorrigeerd['public'];

export type ArchiveerDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Publiek['Functions'] & {
      readonly archiveer_organisatie: {
        readonly Args: { p_organization_id: string; p_bevestigd?: boolean };
        readonly Returns: Json;
      };
      readonly mijn_aandeel_is_los: {
        readonly Args: { p_goal_id: string };
        readonly Returns: boolean;
      };
    };
  };
};

export type ArchiveerDb = SupabaseClient<ArchiveerDatabase>;

/** Dezelfde client als `supabase()`, met de twee RPC's van 0352 erbij. */
export function archiveerDb(): ArchiveerDb {
  return supabase() as unknown as ArchiveerDb;
}
