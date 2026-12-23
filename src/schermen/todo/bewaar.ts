import { zetDetails, zetOmschrijving, zetTekst, type Taak } from '@/modules/todos';
import { t } from '@/shared/i18n';

import type { Extra } from './Velden';

type Uitkomst = { readonly ok: boolean; readonly melding?: string };

/**
 * Bewaart wat in de bewerkstand veranderd is, en alleen dat.
 *
 * ⚠️ Niet atomair: elk veld is een eigen verzoek. Na een mislukking stopt de rij;
 *    wat eerder lukte, blijft staan en de melding zegt dat. Het scherm leest
 *    daarna opnieuw, zodat er staat wat de groep ook leest.
 */
export async function bewaarTaak(userId: string, taak: Taak, tekst: string, extra: Extra): Promise<Uitkomst> {
  const nieuweTekst = tekst.trim() !== taak.body.trim();
  if (nieuweTekst) {
    const uit = await zetTekst(taak.id, tekst);
    if (!uit.ok) return uit;
  }
  const rest = await bewaarExtra(userId, taak, extra);
  return !rest.ok && (nieuweTekst || rest.deels) ? { ok: false, melding: t('lijst.half_bewaard') } : rest;
}

/** De omschrijving en de datum, voor een bestaande of net gemaakte taak. */
export async function bewaarExtra(
  userId: string,
  taak: Pick<Taak, 'id'> & Partial<Pick<Taak, 'omschrijving' | 'afhandeldatum' | 'omschrijving_gedeeld_met'>>,
  extra: Extra,
): Promise<Uitkomst & { readonly deels?: boolean }> {
  const nieuweOmschrijving = extra.omschrijving.trim() !== (taak.omschrijving ?? '').trim();
  if (nieuweOmschrijving) {
    const uit = await zetOmschrijving(userId, taak.id, extra.omschrijving, taak.omschrijving_gedeeld_met ?? null);
    if (!uit.ok) return uit;
  }
  if (extra.datum !== (taak.afhandeldatum ?? '')) {
    const uit = await zetDetails(userId, taak.id, extra.datum === '' ? null : extra.datum);
    if (!uit.ok) return { ...uit, deels: nieuweOmschrijving };
  }
  return { ok: true };
}

/** Melding als de taak wel gemaakt is maar de extra's niet. */
export function halfBewaard(): string {
  return t('lijst.taak_half');
}
