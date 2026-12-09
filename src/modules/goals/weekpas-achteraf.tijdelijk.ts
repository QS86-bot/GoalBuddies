import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import type { Json } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van de weekpas achteraf — QS8-827.
 *
 * ⚠️ **Tijdelijk.** Migratie 0346 (QS8-756) staat nog niet op productie, dus `src/lib/database.types.ts` kent de functies
 *    `open_weekpasvensters` en `zet_weekpas_achteraf_in` nog niet in de gegenereerde typen. Sinds QS8-874 draagt de brug
 *    ook `open_adempauzeroutes` (0351), om dezelfde reden. Dat bestand werk je
 *    niet met de hand bij (CLAUDE.md, QS8-569); de brug staat hier, en `tests/beloftes/typebrug-register.ts` wordt rood
 *    zodra de typen de naam wél kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol van 0346:** `npm run types:db`, dan dit bestand weg en `achterafDb()` vervangen door
 *    `supabase()` in `weekpas-achteraf.ts`, en de ingang uit `BRUGGEN`, en de rij voor dit bestand uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts` (de client hieronder is op de correctielaag gebouwd, mét twee functies erbij).
 *
 * ⚠️ De ene `as unknown as` hieronder is de hele brug: de client is dezelfde, alleen het schema-type kent twee functies meer.
 *    Een `as never` of `any` op de aanroepen zelf is er niet, dus een tikfout in een kolom blijft een typefout.
 */

export type OpenWeekpasvensterRij = {
  readonly goal_id: string;
  readonly cycle_start_date: string;
  readonly venster_tot: string;
};

type Publiek = Gecorrigeerd['public'];

/** Een rij van `open_adempauzeroutes()` (QS8-874, migratie 0351). */
export type OpenAdempauzerouteRij = {
  readonly goal_id: string;
  readonly cycle_start_date: string;
  readonly pas_verbruikt: boolean;
};

export type AchterafDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Publiek['Functions'] & {
      readonly open_weekpasvensters: {
        readonly Args: Record<string, never>;
        readonly Returns: readonly OpenWeekpasvensterRij[];
      };
      readonly open_adempauzeroutes: {
        readonly Args: Record<string, never>;
        readonly Returns: readonly OpenAdempauzerouteRij[];
      };
      readonly zet_weekpas_achteraf_in: {
        readonly Args: { p_goal_id: string; p_cycle_start_date: string };
        readonly Returns: Json;
      };
    };
  };
};

export type AchterafDb = SupabaseClient<AchterafDatabase>;

/** Dezelfde client als `supabase()`, met het schema van 0346 erbij. */
export function achterafDb(): AchterafDb {
  return supabase() as unknown as AchterafDb;
}
