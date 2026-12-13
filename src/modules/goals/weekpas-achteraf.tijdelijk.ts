import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van de route naar een adempauze achteraf — QS8-874.
 *
 * ⚠️ **Tijdelijk.** Migratie 0357 (QS8-874) staat nog niet op productie, dus `src/lib/database.types.ts` kent de functie
 *    `open_adempauzeroutes` nog niet in de gegenereerde typen. Dat bestand werk je niet met de hand bij (CLAUDE.md,
 *    QS8-569); de brug staat hier, en `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen de naam wél kennen.
 *    De brug van de weekpas achteraf (QS8-827) zelf is sinds 10-12-2026 weg; dit bestand draagt alleen nog deze ene naam.
 *
 * ⚠️ **Vervolgstap na de uitrol van 0357:** `npm run types:db`, dan dit bestand weg en `achterafDb()` vervangen door
 *    `supabase()` in `weekpas-achteraf.ts`, en de ingang uit `BRUGGEN`, en de rij voor dit bestand uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts` (de client hieronder is op de correctielaag gebouwd, mét één functie erbij).
 *
 * ⚠️ De ene `as unknown as` hieronder is de hele brug: de client is dezelfde, alleen het schema-type kent één functie meer.
 *    Een `as never` of `any` op de aanroep zelf is er niet, dus een tikfout in een kolom blijft een typefout.
 */

type Publiek = Gecorrigeerd['public'];

/** Een rij van `open_adempauzeroutes()` (QS8-874, migratie 0357). */
export type OpenAdempauzerouteRij = {
  readonly goal_id: string;
  readonly cycle_start_date: string;
  readonly pas_terug: boolean;
};

export type AchterafDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Publiek['Functions'] & {
      readonly open_adempauzeroutes: {
        readonly Args: Record<string, never>;
        readonly Returns: readonly OpenAdempauzerouteRij[];
      };
    };
  };
};

export type AchterafDb = SupabaseClient<AchterafDatabase>;

/** Dezelfde client als `supabase()`, met de functie van 0357 erbij. */
export function achterafDb(): AchterafDb {
  return supabase() as unknown as AchterafDb;
}
