import { z } from 'zod';

import type { Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';
import { reportError } from '../../lib/observability';

import { gevoeligDb } from './gevoeligheid.tijdelijk';

/**
 * Gaat dit doel over je gezondheid of een verslaving — QS8-955.
 *
 * ⚠️ Het antwoord is zelf een gezondheidsgegeven (AVG art. 9). Het staat in een eigen tabel die alleen de eigenaar
 *    leest, en het gaat nooit mee in een foutmelding.
 */

const antwoordSchema = z.object({ goal_id: z.uuid(), gevoelig: z.boolean() });

/** `null` betekent: nog niet beantwoord. Een leesfout werpt, en is dus nooit hetzelfde als "nee". */
export async function fetchGevoeligheid(goalId: string): Promise<boolean | null> {
  const { data, error } = await gevoeligDb()
    .from('doel_gevoeligheid')
    .select('gevoelig')
    .eq('goal_id', goalId)
    .maybeSingle();

  if (error) throw error;
  return data?.gevoelig ?? null;
}

export async function zetGevoeligheid(goalId: string, gevoelig: boolean): Promise<Resultaat<null>> {
  const invoer = antwoordSchema.safeParse({ goal_id: goalId, gevoelig });
  if (!invoer.success) return { ok: false, melding: t('gevoelig.opslaan_mislukt') };

  const { error } = await gevoeligDb()
    .from('doel_gevoeligheid')
    .upsert({ goal_id: invoer.data.goal_id, gevoelig: invoer.data.gevoelig }, { onConflict: 'goal_id' });

  if (error) {
    reportError(error, 'goals.gevoeligheid');
    return { ok: false, melding: t('gevoelig.opslaan_mislukt') };
  }
  return { ok: true, waarde: null };
}
