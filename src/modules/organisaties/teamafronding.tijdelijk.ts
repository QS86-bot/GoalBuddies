import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import type { Json } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van de afrondstand van een teamdoel — QS8-878.
 *
 * ⚠️ **Tijdelijk.** Migratie 0349 (QS8-878), 0350 (QS8-884) en 0352 (QS8-883) staan nog niet op productie, dus de
 *    functies `teamdoel_afrondstand`, `trek_teamdoel_afronding_in` en `teamdoelen_wachtend` staan nog niet in de gegenereerde typen
 *    (`src/lib/database.types.ts`). Dat bestand werk je niet met de hand bij
 *    (CLAUDE.md, QS8-569); de brug staat hier, en `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen de
 *    naam wél kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol van 0349, 0350 en 0352:** `npm run types:db`, dan dit bestand weg en `afrondDb()` vervangen door
 *    `supabase()` in `teamafronding.ts`, de ingang uit `BRUGGEN`, en de rij voor dit bestand uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts`.
 *
 * ⚠️ **De kolommen zijn hier niet-null, en dat is gemeten en geen wens:** 0349 zet `coalesce(…, false)` om beide
 *    kolommen. De generator schrijft een `RETURNS TABLE`-kolom als `boolean` zonder `null`; klopt dat na de uitrol
 *    niet, dan hoort de correctie in `database.types.correcties.ts`.
 *
 * ⚠️ De ene `as unknown as` hieronder is de hele brug: de client is dezelfde, alleen het schema-type kent één functie
 *    meer. Een `as never` of `any` op de aanroep zelf is er niet.
 */

export type AfrondstandRij = {
  readonly gevraagd: boolean;
  readonly door_mij: boolean;
};

type Publiek = Gecorrigeerd['public'];

export type AfrondDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Publiek['Functions'] & {
      readonly teamdoel_afrondstand: {
        readonly Args: { p_team_goal_id: string };
        readonly Returns: readonly AfrondstandRij[];
      };
      readonly trek_teamdoel_afronding_in: {
        readonly Args: { p_team_goal_id: string };
        readonly Returns: Json;
      };
      readonly teamdoelen_wachtend: {
        readonly Args: { p_team_goal_ids: string[] };
        readonly Returns: readonly string[];
      };
    };
  };
};

export type AfrondDb = SupabaseClient<AfrondDatabase>;

/** Dezelfde client als `supabase()`, met de functies van 0349, 0350 en 0352 erbij. */
export function afrondDb(): AfrondDb {
  return supabase() as unknown as AfrondDb;
}
