import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import type { Json } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van de weekpas achteraf — QS8-827.
 *
 * ⚠️ **Tijdelijk.** Migratie 0346 (QS8-756) staat nog niet op productie, dus `src/lib/database.types.ts` kent de tabel
 *    `weekpas_vensters` en de functie `zet_weekpas_achteraf_in` nog niet in de gegenereerde typen. Dat bestand werk je
 *    niet met de hand bij (CLAUDE.md, QS8-569); de brug staat hier, en `tests/beloftes/typebrug-register.ts` wordt rood
 *    zodra de typen de naam wél kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol van 0346:** `npm run types:db`, dan dit bestand weg en `achterafDb()` vervangen door
 *    `supabase()` in `weekpas-achteraf.ts`, en de ingang uit `BRUGGEN`, en de rij voor dit bestand uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts` (de client hieronder is op de correctielaag gebouwd, mét twee namen erbij).
 *
 * ⚠️ De ene `as unknown as` hieronder is de hele brug: de client is dezelfde, alleen het schema-type kent twee namen meer.
 *    Een `as never` of `any` op de aanroepen zelf is er niet, dus een tikfout in een kolom blijft een typefout.
 */

export type WeekpasVensterRij = {
  readonly goal_id: string;
  readonly cycle_start_date: string;
  readonly user_id: string;
  readonly venster_tot: string;
  readonly herberekend_op: string | null;
  readonly created_at: string;
};

type Publiek = Gecorrigeerd['public'];

export type AchterafDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Tables' | 'Functions'> & {
    readonly Tables: Publiek['Tables'] & {
      readonly weekpas_vensters: {
        readonly Row: WeekpasVensterRij;
        readonly Insert: Record<string, never>;
        readonly Update: Record<string, never>;
        readonly Relationships: [];
      };
    };
    readonly Functions: Publiek['Functions'] & {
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
