import type { Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';
import { reportError } from '../../lib/observability';

import type { Commitment } from './api';
import { isDoelstraf, isOpenstaand, isWeekbelofte } from './stand';
import { strafvraagDb } from './strafvraag.tijdelijk';

/**
 * "Zo houden of intrekken" bij een straf of weekbelofte die al liep toen het doel als gezondheids- of verslavingsdoel
 * werd aangemerkt — QS8-982, V5, migratie 0369.
 *
 * ⚠️ **Zonder reactie blijft de straf gelden.** Dit bestand leest en bewaart alleen de keuze; geen strafpad kijkt ernaar.
 */

/**
 * De lopende straf waar nog een keuze openstaat, of `null`. Werpt bij een leesfout.
 *
 * Een doelstraf en een lopende weekbelofte sluiten elkaar uit (0312), dus het is er hoogstens één.
 */
export async function fetchStrafvraag(commitments: readonly Commitment[]): Promise<Commitment | null> {
  const lopend = commitments.filter((c) => (isDoelstraf(c) || isWeekbelofte(c)) && isOpenstaand(c));
  if (lopend.length === 0) return null;

  const { data, error } = await strafvraagDb()
    .from('doel_strafvraag')
    .select('commitment_id')
    .in(
      'commitment_id',
      lopend.map((c) => c.id),
    )
    .is('gehouden_op', null)
    .limit(1);

  if (error) throw error;
  return lopend.find((c) => c.id === data[0]?.commitment_id) ?? null;
}

/** Legt "zo houden" vast. Is de straf intussen beslist, dan is er niets meer te kiezen en telt dat als klaar. */
export async function houdStraf(commitmentId: string): Promise<Resultaat<null>> {
  const { data, error } = await strafvraagDb().rpc('houd_straf', { p_commitment_id: commitmentId, p_bevestigd: true });

  // Zonder id: deze vraag bestaat alleen bij een gevoelig doel.
  if (error) reportError(error, 'commitments.houd_straf');
  const uit = data as { ok?: boolean; reason?: string } | null;
  if (uit?.ok === true || uit?.reason === 'al_beslist') return { ok: true, waarde: null };
  return { ok: false, melding: t('strafvraag.mislukt') };
}
