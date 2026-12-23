import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import type { NiveauVanLid } from '../../shared/standen';

/**
 * XP en niveau van wie dat met de groep deelt — QS8-957, migratie 0370.
 *
 * ⚠️ **Wie niet in de uitkomst staat, heeft niet per se geen XP.** Een lid zonder ja ontbreekt, en een lid onder de eerste
 *    drempel ook; welke het is, is niet te zien. Zeg over een ontbrekend lid dus niets.
 *
 * ⚠️ Los van `modules/xp`: die leest je eigen stand, met drempels. Hier staat alleen wat een ander mag zien.
 *
 * TODO(types): de RPC komt pas na de uitrol van 0370 in `database.types.ts`; tot dan controleert Zod het antwoord.
 */
const rijSchema = z.object({
  user_id: z.string(),
  totaal: z.number().int().min(0),
  niveau: z.number().int().min(1).max(10),
});

export type NiveauPerLid = ReadonlyMap<string, NiveauVanLid>;

/** Meer dan een groep leden kan hebben; dezelfde bovengrens als in 0370. */
const HOOGSTENS = 50;

/**
 * Het niveau per lid dat dit deelt. Bij een storing een lege kaart: het niveau is bijzaak op dit scherm, en een lege kaart
 * beweert over niemand iets.
 */
export async function fetchGroepXp(groupId: string): Promise<NiveauPerLid> {
  const { data, error } = await (supabase() as unknown as SupabaseClient).rpc('groep_xp', {
    p_group_id: groupId,
    p_limit: HOOGSTENS,
  });
  const rijen = z.array(rijSchema).safeParse(data ?? []);
  if (error || !rijen.success) {
    reportError(error ?? new Error('groep_xp gaf een onverwachte vorm'), 'groups.xp', { group_id: groupId });
    return new Map();
  }
  return new Map(rijen.data.map((r) => [r.user_id, { niveau: r.niveau, totaal: r.totaal }]));
}
