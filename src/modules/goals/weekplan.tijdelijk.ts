import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import { supabase } from '../../lib/supabase';

import type { Dagvelden } from './ritme-invoer';

/**
 * De typebrug van de dagen op een planstap — QS8-990.
 *
 * ⚠️ **Tijdelijk.** Migratie 0390 (QS8-990) staat nog niet op productie, dus `floor_days` en `ceiling_days` van
 *    `weekly_plan_steps` staan nog niet in de gegenereerde typen. Dat bestand werk je niet met de hand bij (CLAUDE.md,
 *    QS8-569); `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen de kolommen wél kennen.
 *
 * ⚠️ **Vervolgstap na de uitrol:** `npm run types:db`, dan dit bestand weg, `weekplanDb()` wordt `supabase()` en
 *    `Weekplanstap` wordt `Tables<'weekly_plan_steps'>` in `weekplan.ts`. Haal de ingang uit `BRUGGEN` en de rij uit
 *    `ZONDER_TOETS` in `tests/beloftes/typecorrecties.test.ts`.
 */

type Publiek = Gecorrigeerd['public'];
type Stappen = Publiek['Tables']['weekly_plan_steps'];
/** Een afbeelding en geen interface: `supabase-js` eist een rij met indexsignatuur, en geeft anders stil `never`. */
type Dagen = { -readonly [K in keyof Dagvelden]: Dagvelden[K] };

export type Weekplanstap = Stappen['Row'] & Dagen;

export type WeekplanDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Tables'> & {
    readonly Tables: Omit<Publiek['Tables'], 'weekly_plan_steps'> & {
      readonly weekly_plan_steps: {
        Row: Weekplanstap;
        Insert: Stappen['Insert'] & Partial<Dagen>;
        Update: Stappen['Update'] & Partial<Dagen>;
        Relationships: Stappen['Relationships'];
      };
    };
  };
};

export type WeekplanClient = SupabaseClient<WeekplanDatabase>;

/** Dezelfde client als `supabase()`, met de twee kolommen van 0390 erbij. */
export function weekplanDb(): WeekplanClient {
  return supabase() as unknown as WeekplanClient;
}
