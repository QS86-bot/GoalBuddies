import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van het antwoord op de gevoeligheidsvraag — QS8-955.
 *
 * ⚠️ **Tijdelijk.** Migratie 0369 (QS8-955) staat nog niet op productie, dus de tabel `doel_gevoeligheid`
 *    ontbreekt daar: hij staat nog niet in de gegenereerde typen. Dat bestand werk je niet met de hand bij (CLAUDE.md, QS8-569); de brug staat hier,
 *    en `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen de naam wél kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol:** `npm run types:db`, dan dit bestand weg en `gevoeligDb()` vervangen door
 *    `supabase()` in `gevoeligheid.ts`, de ingang uit `BRUGGEN`, en de rij uit `ZONDER_TOETS` in
 *    `tests/beloftes/typecorrecties.test.ts`.
 */

type Publiek = Gecorrigeerd['public'];

export type GevoeligDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Tables'> & {
    readonly Tables: Publiek['Tables'] & {
      readonly doel_gevoeligheid: {
        Row: { goal_id: string; user_id: string; antwoord: string; gevoelig: boolean; aangemaakt_op: string };
        Insert: { goal_id: string; antwoord: string };
        Update: { goal_id?: string; antwoord?: string };
        Relationships: [];
      };
    };
  };
};

export type GevoeligDb = SupabaseClient<GevoeligDatabase>;

/** Dezelfde client als `supabase()`, met de tabel van 0369 erbij. */
export function gevoeligDb(): GevoeligDb {
  return supabase() as unknown as GevoeligDb;
}
