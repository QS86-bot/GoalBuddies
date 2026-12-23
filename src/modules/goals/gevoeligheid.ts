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

/** "Liever niet zeggen" telt overal als nee; de database leidt `gevoelig` daaruit af (0367). */
export const GEVOELIG_ANTWOORDEN = ['ja', 'nee', 'liever_niet'] as const;
export type GevoeligAntwoord = (typeof GEVOELIG_ANTWOORDEN)[number];

const antwoordSchema = z.object({ goal_id: z.uuid(), antwoord: z.enum(GEVOELIG_ANTWOORDEN) });

/** `null` betekent: nog niet beantwoord. Een leesfout werpt, en is dus nooit hetzelfde als "nee". */
export async function fetchGevoeligheid(goalId: string): Promise<GevoeligAntwoord | null> {
  const { data, error } = await gevoeligDb()
    .from('doel_gevoeligheid')
    .select('antwoord')
    .eq('goal_id', goalId)
    .maybeSingle();

  if (error) throw error;
  return data === null ? null : z.enum(GEVOELIG_ANTWOORDEN).parse(data.antwoord);
}

/**
 * De bewaarde antwoorden van een rij doelen, in één verzoek — QS8-974, voor de mijlpaaltip op Vandaag.
 *
 * ⚠️ Een doel zonder rij staat niet in de kaart: dat is "nog niet beantwoord", en dan vraagt niemand een tip aan.
 *    Een leesfout werpt, net als bij `fetchGevoeligheid()`, en is dus nooit hetzelfde als "nee".
 */
export async function fetchGevoeligheden(goalIds: readonly string[]): Promise<ReadonlyMap<string, GevoeligAntwoord>> {
  if (goalIds.length === 0) return new Map();
  const { data, error } = await gevoeligDb()
    .from('doel_gevoeligheid')
    .select('goal_id, antwoord')
    .in('goal_id', [...goalIds]);

  if (error) throw error;
  return new Map(data.map((rij) => [rij.goal_id, z.enum(GEVOELIG_ANTWOORDEN).parse(rij.antwoord)] as const));
}

export async function zetGevoeligheid(goalId: string, antwoord: GevoeligAntwoord): Promise<Resultaat<null>> {
  const invoer = antwoordSchema.safeParse({ goal_id: goalId, antwoord });
  if (!invoer.success) return { ok: false, melding: t('gevoelig.opslaan_mislukt') };

  const { error } = await gevoeligDb()
    .from('doel_gevoeligheid')
    .upsert({ goal_id: invoer.data.goal_id, antwoord: invoer.data.antwoord }, { onConflict: 'goal_id' });

  if (error) {
    reportError(error, 'goals.gevoeligheid');
    return { ok: false, melding: t('gevoelig.opslaan_mislukt') };
  }
  return { ok: true, waarde: null };
}
