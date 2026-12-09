import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van "Alle klassementen" met een cursor — QS8-869.
 *
 * ⚠️ **Tijdelijk.** Migratie 0349 staat nog niet op productie, dus `src/lib/database.types.ts` kent de nieuwe handtekening van
 *    `mijn_klassementen` (`p_na_at`, `p_na_id` en de kolom `cursor_at`) nog niet in de gegenereerde typen; het kent de oude met
 *    `p_offset`. Dat bestand werk je niet met de hand bij (CLAUDE.md, QS8-569); de brug staat hier, en
 *    `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen `cursor_at` wél kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol van 0349:** `npm run types:db`, dan dit bestand weg en `klassementenDb()` vervangen door
 *    `supabase()` in `klassement.ts`, de ingang uit `BRUGGEN`, en de rij voor dit bestand uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts`.
 *
 * ⚠️ De ene `as unknown as` hieronder is de hele brug: de client is dezelfde, alleen het schema-type kent de nieuwe handtekening.
 *    Een `as never` of `any` op de aanroep zelf is er niet, dus een tikfout in een argument of kolom blijft een typefout.
 */

type Publiek = Gecorrigeerd['public'];

export type KlassementenRpcRij = {
  readonly group_id: string;
  readonly group_name: string;
  readonly user_id: string;
  readonly display_name: string;
  readonly punten: number;
  readonly positie: number;
  readonly total_members: number;
  readonly total_groups: number;
  readonly cursor_at: string;
};

export type KlassementenDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Omit<Publiek['Functions'], 'mijn_klassementen'> & {
      readonly mijn_klassementen: {
        readonly Args: { p_limit?: number; p_na_at?: string; p_na_id?: string };
        readonly Returns: readonly KlassementenRpcRij[];
      };
    };
  };
};

export type KlassementenDb = SupabaseClient<KlassementenDatabase>;

/** Dezelfde client als `supabase()`, met de handtekening van 0349. */
export function klassementenDb(): KlassementenDb {
  return supabase() as unknown as KlassementenDb;
}
