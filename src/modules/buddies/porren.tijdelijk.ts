import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database as Gecorrigeerd } from '../../lib/database.types.correcties';
import { supabase } from '../../lib/supabase';

/**
 * De typebrug van de por-RPC's — QS8-928.
 *
 * ⚠️ **Tijdelijk.** De migratie van QS8-928 staat nog niet op productie, dus de por-functies
 *    staan niet in `src/lib/database.types.ts`. Dat bestand werk je niet met de hand bij (CLAUDE.md, QS8-569). `tests/beloftes/typebrug-register.ts`
 *    wordt rood zodra de typen ze wél kennen; dan gaat dit bestand weg.
 */

type Publiek = Gecorrigeerd['public'];

export type PorAntwoord = 'ok' | 'al_gepord' | 'dagmax' | 'nu_niet' | 'not_signed_in';

export type PorbaarRij = { readonly user_id: string; readonly al_gepord: boolean };

export type MijnPorRij = {
  readonly id: string;
  readonly gever_id: string;
  readonly display_name: string;
  readonly avatar_url: string | null;
};

export type PorrenDatabase = Omit<Gecorrigeerd, 'public'> & {
  readonly public: Omit<Publiek, 'Functions'> & {
    readonly Functions: Publiek['Functions'] & {
      readonly por: { readonly Args: { p_group_id: string; p_ontvanger: string }; readonly Returns: PorAntwoord };
      readonly porbare_leden: { readonly Args: { p_group_id: string }; readonly Returns: readonly PorbaarRij[] };
      readonly mijn_porren: { readonly Args: Record<string, never>; readonly Returns: readonly MijnPorRij[] };
      readonly porren_uit: { readonly Args: Record<string, never>; readonly Returns: boolean };
      readonly zet_porren_uit: { readonly Args: { p_uit: boolean }; readonly Returns: boolean };
      /** QS8-976. */
      readonly porpush_aan: { readonly Args: Record<string, never>; readonly Returns: boolean };
      readonly porren_gezien: { readonly Args: { p_ids: string[] }; readonly Returns: undefined };
    };
  };
};

/** Dezelfde client als `supabase()`, met de por-functies erbij. */
export function porrenDb(): SupabaseClient<PorrenDatabase> {
  return supabase() as unknown as SupabaseClient<PorrenDatabase>;
}
