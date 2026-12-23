import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van het meegenomen proefplan — QS8-952.
 *
 * ⚠️ **Tijdelijk.** 0396 is niet uitgerold.
 *    Haar functies staan nog niet in de gegenereerde typen. Dat bestand werk je niet met de hand bij (CLAUDE.md, QS8-569). `tests/beloftes/typebrug-register.ts` wordt
 *    rood zodra de typen `bewaar_proefplan` kennen; dan `npm run types:db`, dit bestand weg, en `supabase()` in
 *    `proefplan-mee.ts`.
 */
type Publiek = Gecorrigeerd['public'];

export type ProefplanDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Publiek['Functions'] & {
      readonly bewaar_proefplan: {
        Args: { p_doel: string; p_dagen: number; p_drukte: string; p_ervaring: string };
        Returns: unknown;
      };
      readonly mijn_proefplan: { Args: { p_sleutel?: string }; Returns: unknown };
      readonly wis_proefplan: { Args: { p_sleutel: string }; Returns: undefined };
      readonly wis_mijn_proefplan: { Args: Record<string, never>; Returns: undefined };
    };
  };
};

export function proefplanDb(): SupabaseClient<ProefplanDatabase> {
  return supabase() as unknown as SupabaseClient<ProefplanDatabase>;
}
