import { zetDetails, zetOmschrijving, zetTekst, type Taak } from '@/modules/todos';
import { t } from '@/shared/i18n';

import type { Extra } from './Velden';

type Uitkomst = { readonly ok: boolean; readonly melding?: string };

/**
 * Bewaart wat in de bewerkstand veranderd is, en alleen dat.
 *
 * ⚠️ Niet atomair: elk veld is een eigen verzoek. Na een mislukking stopt de rij
 *    en zegt de melding wat er niet bewaard is; wat eerder lukte, blijft staan.
 */
export async function bewaarTaak(userId: string, taak: Taak, tekst: string, extra: Extra): Promise<Uitkomst> {
  if (tekst.trim() !== taak.body.trim()) {
    const uit = await zetTekst(taak.id, tekst);
    if (!uit.ok) return uit;
  }
  return bewaarExtra(userId, taak, extra);
}

/** De omschrijving en de datum, voor een bestaande of net gemaakte taak. */
export async function bewaarExtra(
  userId: string,
  taak: Pick<Taak, 'id'> & Partial<Pick<Taak, 'omschrijving' | 'afhandeldatum'>>,
  extra: Extra,
): Promise<Uitkomst> {
  if (extra.omschrijving.trim() !== (taak.omschrijving ?? '').trim()) {
    const uit = await zetOmschrijving(userId, taak.id, extra.omschrijving);
    if (!uit.ok) return uit;
  }
  if (extra.datum !== (taak.afhandeldatum ?? '')) {
    const uit = await zetDetails(userId, taak.id, extra.datum === '' ? null : extra.datum);
    if (!uit.ok) return uit;
  }
  return { ok: true };
}

/** Melding als de taak wel gemaakt is maar de extra's niet. */
export function halfBewaard(): string {
  return t('lijst.taak_half');
}
