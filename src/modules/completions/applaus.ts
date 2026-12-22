import { reportError } from '../../lib/observability';
import { invoerfout, type Resultaat } from '../../shared/api';
import { t, type Sleutel } from '../../shared/i18n';

import {
  APPLAUS_PLAFOND,
  applausSchema,
  isApplausWeigergrond,
  type ApplausInvoer,
  type ApplausRij,
  type ApplausWeigergrond,
} from './applaus-schemas';
import { applausDb } from './applaus.tijdelijk';

/**
 * Applaus op een goedgekeurde voltooiing — QS8-932, migratie 0367.
 *
 * ⚠️ **Lezen en schrijven gaan allebei via een RPC.** `applaus_bij()` geeft gever en
 *    ontvanger hun rijen (de ontvanger zonder die van wie hij zelf blokkeerde) en verder
 *    niemand; dit bestand voegt daar niets aan toe en haalt er niets af. Een derde
 *    lid krijgt nul rijen terug, en dat is de belofte van rij 69 in 002 — niet een
 *    filter hier.
 */

/** Hoogstens zoveel voltooiingen per opvraag: gelijk aan een chatpagina. */
export const APPLAUS_PER_OPVRAAG = 50;

const MELDING_PER_GROND: Readonly<Record<ApplausWeigergrond, Sleutel>> = {
  already: 'applaus.fout_already',
  eigen_voltooiing: 'applaus.fout_eigen',
  not_found: 'applaus.fout_not_found',
  not_member: 'applaus.fout_not_member',
  not_signed_in: 'applaus.fout_algemeen',
  onbekende_soort: 'applaus.fout_algemeen',
  rate_limited: 'applaus.fout_rate_limited',
  team_off: 'applaus.fout_team_off',
};

/** De zin voor een weigering; een onbekende grond krijgt de algemene zin. */
export function applausMelding(reden: unknown): string {
  if (!isApplausWeigergrond(reden)) return t('applaus.fout_algemeen');
  return t(MELDING_PER_GROND[reden], { aantal: APPLAUS_PLAFOND });
}

/** Geeft één vaste reactie. `already` telt als gelukt: de knop staat dan gewoon aan. */
export async function geefApplaus(invoer: ApplausInvoer): Promise<Resultaat<true>> {
  const gevalideerd = applausSchema.safeParse(invoer);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('applaus.fout_algemeen')) };
  }

  const { data, error } = await applausDb().rpc('geef_applaus', {
    p_completion_id: gevalideerd.data.completionId,
    p_group_id: gevalideerd.data.groupId,
    p_soort: gevalideerd.data.soort,
  });

  if (error) {
    reportError(error, 'applaus.geef', { completion_id: gevalideerd.data.completionId });
    return { ok: false, melding: t('applaus.fout_algemeen') };
  }

  const uitkomst = (data ?? {}) as { ok?: boolean; reason?: string };
  if (uitkomst.ok === true || uitkomst.reason === 'already') return { ok: true, waarde: true };
  return { ok: false, melding: applausMelding(uitkomst.reason) };
}

/**
 * De applausrijen bij deze voltooiingen die ík mag lezen. Eén verzoek per
 * chatpagina, dus geen N+1 (regel 12).
 */
export async function fetchApplaus(
  completionIds: readonly string[],
): Promise<Resultaat<readonly ApplausRij[]>> {
  const ids = [...new Set(completionIds)].slice(0, APPLAUS_PER_OPVRAAG);
  if (ids.length === 0) return { ok: true, waarde: [] };
  // ⚠️ Via de RPC en niet via de tabel: de ontvanger ziet geen applaus van iemand die hij zelf
  //    blokkeerde, en dat filter kan alleen een definer-functie zetten (0367, H1 en N1).
  //    een blokkade bestaat, en dat filter kan alleen een definer-functie zetten (0367, H1).
  const { data, error } = await applausDb().rpc('applaus_bij', { p_completion_ids: ids });

  if (error) {
    reportError(error, 'applaus.lees', { aantal: ids.length });
    return { ok: false, melding: t('applaus.niet_beschikbaar') };
  }

  return { ok: true, waarde: (data ?? []) as readonly ApplausRij[] };
}
