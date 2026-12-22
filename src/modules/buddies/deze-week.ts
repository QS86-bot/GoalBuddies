import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import type { Groepsperiode } from '../../shared/time';
import type { DezeWeek } from '../../shared/standen';

/**
 * Wie is deze week al bezig — QS8-927, migratie 0368.
 *
 * ⚠️ **Wie niet in de uitkomst staat, is onbekend en niet "nog niet".** De RPC laat een lid zonder ja, met een vers ja of
 *    zonder doel in deze groep weg, en zegt niet welke van de drie het is. Lees een ontbrekend lid dus met
 *    `?? null`, nooit met een standaard.
 *
 * TODO(types): de RPC komt pas na de uitrol van 0368 in `database.types.ts`; tot dan controleert Zod het antwoord.
 */
const rijSchema = z.object({ user_id: z.string(), bezig: z.boolean() });

export type DezeWeekPerLid = ReadonlyMap<string, DezeWeek>;

/**
 * De stand per lid dat dit deelt, voor de lopende groepsweek. `null` bij een fout: dan weten we van niemand iets, en
 * dat is iets anders dan een groep waarin niemand deelt.
 */
export async function fetchDezeWeek(groupId: string, periode: Groepsperiode): Promise<DezeWeekPerLid | null> {
  const { data, error } = await (supabase() as unknown as SupabaseClient).rpc('groep_deze_week', {
    p_group_id: groupId,
    p_period_start: periode.startDate,
  });
  const rijen = z.array(rijSchema).safeParse(data ?? []);
  if (error || !rijen.success) {
    // Staat de app live vóór 0368, dan bestaat de RPC nog niet (PGRST202). Dan is er niets te tonen en ook geen storing.
    // Wel gemeld: na de uitrol betekent deze code dat de functie weg is of anders heet.
    reportError(error ?? new Error('groep_deze_week gaf een onverwachte vorm'), 'groups.this_week', { group_id: groupId });
    return error?.code === 'PGRST202' ? new Map() : null;
  }
  return new Map(rijen.data.map((r) => [r.user_id, r.bezig ? 'bezig' : 'nog_niet']));
}
