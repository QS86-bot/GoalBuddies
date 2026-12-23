import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import type { Json } from '../../lib/database.types';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van `zet_groepsgoedkeuring()` — QS8-926.
 *
 * ⚠️ **Tijdelijk.** Migratie 0387 staat nog niet op productie, dus de functie staat nog niet in de gegenereerde typen
 *    (`src/lib/database.types.ts`), en de kolommen `groups.goedkeuring_verplicht`, `weekly_goals.goedkeuring_vereist`,
 *    `completions.zelf_bevestigd` en `points_ledger.zelf_bevestigd` ook niet. Dat bestand werk je niet met de hand bij
 *    (CLAUDE.md, QS8-569) en hergenereren vanaf een lokale stack zou ook elke andere migratie meenemen die nog niet op
 *    productie staat; de brug staat hier, en `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen de naam wél
 *    kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol van 0387:** `npm run types:db`, dan dit bestand weg en `goedkeuringDb()` vervangen door
 *    `supabase()` in `goedkeuring-zet.ts`, de ingang uit `BRUGGEN`, en de rij voor dit bestand uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts`. De fixture in `src/modules/buddies/deling.test.ts` krijgt dan
 *    `goedkeuring_verplicht: true` erbij (de typecheck zegt het).
 *
 * ⚠️ Dezelfde types-hergeneratie ruimt ook de ongetypeerde leesplekken op: `leesGoedkeuringVerplicht()` in
 *    `goedkeuring-poort.ts` en `isZelfBevestigd()`/`fetchZelfBevestigd()` in `completions/zelf-bevestigd.ts`; allebei staan
 *    in `BRUGGEN` en worden rood zodra de kolom in de typen staat.
 *
 * ⚠️ De ene `as unknown as` hieronder is de hele brug: de client is dezelfde, alleen het schema-type kent één functie meer.
 *    Een `as never` of `any` op de aanroep zelf is er niet.
 */

type Publiek = Gecorrigeerd['public'];

export type GoedkeuringDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Publiek['Functions'] & {
      readonly zet_groepsgoedkeuring: {
        readonly Args: { p_group_id: string; p_aan: boolean; p_bevestigd?: boolean };
        readonly Returns: Json;
      };
    };
  };
};

export type GoedkeuringDb = SupabaseClient<GoedkeuringDatabase>;

/** Dezelfde client als `supabase()`, met de RPC van 0387 erbij. */
export function goedkeuringDb(): GoedkeuringDb {
  return supabase() as unknown as GoedkeuringDb;
}
