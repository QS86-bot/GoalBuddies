import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { type Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';
import { schoneVrijeTekst } from '../../shared/tekst';

import { meldingBijReden } from './veiligheid';
import { type Meldreden } from './veiligheid-schemas';

/**
 * Meld de zin terug bij een bevestiging van je eigen week — QS8-1073, migratie 0452.
 *
 * ⚠️ **De client noemt alleen de goedkeuring.** Schrijver, groep en tekst leest de database uit de rij, en alleen uit
 *    een rij over je eigen week. `onderwerp` is de schrijver, zodat het scherm daarna "Ook blokkeren?" kan vragen
 *    (besluit Quinten 30-12-2026, V3); de eigenaar kon die id al lezen in `completion_approvals` (0100).
 *
 * ⚠️ `uitkomst()` toetst het antwoord: de typen zeggen `Json`, en dat is geen vorm.
 */
export async function meldZinTerug(
  approvalId: string,
  reden: Meldreden,
  toelichting: string,
): Promise<Resultaat<{ readonly onderwerp: string | null }>> {
  const schoon = schoneVrijeTekst(toelichting);
  const { data, error } = await supabase().rpc('meld_zin_terug', {
    p_approval_id: approvalId,
    p_reden: reden,
    ...(schoon === '' ? {} : { p_toelichting: schoon }),
  });

  if (error) {
    reportError(error, 'safety.report_zin');
    return { ok: false, melding: t('melden.mislukt') };
  }
  return uitkomst(data);
}

/** Het antwoord van `meld_zin_terug()`, zonder aan te nemen dat de vorm klopt. */
export function uitkomst(data: unknown): Resultaat<{ readonly onderwerp: string | null }> {
  const uit = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
  if (uit.ok !== true) {
    return { ok: false, melding: meldingBijReden(typeof uit.reason === 'string' ? uit.reason : undefined) };
  }
  return { ok: true, waarde: { onderwerp: typeof uit.onderwerp === 'string' ? uit.onderwerp : null } };
}
