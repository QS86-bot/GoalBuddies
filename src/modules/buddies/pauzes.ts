import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import type { Pauze } from '../../shared/standen';

/**
 * Wie heeft er een adempauze of net een weekpas — QS8-958, migratie 0369.
 *
 * ⚠️ **Wie niet in de uitkomst staat, heeft niet per se geen pauze.** Een lid zonder ja ontbreekt ook, en dat is niet te zien.
 *    Zeg over een ontbrekend lid dus niets.
 *
 * ⚠️ Er gaat geen datum mee: de database kent de klok van elk lid en toont alleen wat nu geldt.
 *
 * TODO(types): de RPC komt pas na de uitrol van 0369 in `database.types.ts`; tot dan controleert Zod het antwoord.
 */
const rijSchema = z.object({ user_id: z.string(), soort: z.enum(['adempauze', 'weekpas']) });

export type PauzePerLid = ReadonlyMap<string, Pauze>;

/** De pauze per lid dat dit deelt. `null` bij een storing: dan weten we het van niemand. */
export async function fetchPauzes(groupId: string): Promise<PauzePerLid | null> {
  const { data, error } = await (supabase() as unknown as SupabaseClient).rpc('groep_pauzes', { p_group_id: groupId });
  const rijen = z.array(rijSchema).safeParse(data ?? []);
  if (error || !rijen.success) {
    // Zelfde uitzondering als `fetchDezeWeek()`: vóór de uitrol bestaat de RPC nog niet, en dat is geen storing.
    reportError(error ?? new Error('groep_pauzes gaf een onverwachte vorm'), 'groups.breaks', { group_id: groupId });
    return error?.code === 'PGRST202' ? new Map() : null;
  }
  return new Map(rijen.data.map((r) => [r.user_id, r.soort]));
}
