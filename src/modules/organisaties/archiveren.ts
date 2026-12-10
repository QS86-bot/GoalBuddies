import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import type { Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';

import { uuidSchema } from './schemas';
import { archiveerDb } from './archiveren.tijdelijk';

/**
 * Een organisatie archiveren, en het aandeel dat daarna los is — QS8-880.
 *
 * Besluiten van Quinten (10-12-2026, V1–V5 telkens A), uitgewerkt in
 * `docs/decisions/2026-12-10-een-organisatie-archiveren.md`. De RPC is `archiveer_organisatie()` (0352).
 *
 * ⚠️ **Er komt geen aantal terug.** Hoeveel teamdoelen of aanvragen er vervielen, zou de beheerder iets laten zien van
 *    teams waar hij geen lid van is (besluit 6). Het resultaat is dus alleen gelukt of een zin.
 *
 * ⚠️ **De client beslist niets.** Of je beheerder bent toetst de RPC; een lid dat een oude knop ziet, krijgt
 *    `niet_toegestaan` en dezelfde zin als bij elke andere organisatiehandeling.
 */

interface Uitkomst {
  readonly ok?: boolean;
  readonly reason?: string;
}

function uitkomstVan(data: unknown): Uitkomst {
  return typeof data === 'object' && data !== null ? (data as Uitkomst) : {};
}

/** Archiveert de organisatie. Altijd met bevestiging: de knop staat achter de bevestiging in het scherm. */
export async function archiveerOrganisatie(organisatieId: string): Promise<Resultaat<true>> {
  const terugval = t('organisatie.archiveren_mislukt');
  if (!uuidSchema.safeParse(organisatieId).success) return { ok: false, melding: terugval };

  const { data, error } = await archiveerDb().rpc('archiveer_organisatie', {
    p_organization_id: organisatieId,
    p_bevestigd: true,
  });
  if (error) {
    reportError(error, 'organisaties.archiveren', { organization_id: organisatieId });
    return { ok: false, melding: terugval };
  }
  const uitkomst = uitkomstVan(data);
  if (uitkomst.ok === true) return { ok: true, waarde: true };
  if (uitkomst.reason === 'niet_toegestaan') return { ok: false, melding: t('organisatie.niet_toegestaan') };
  return { ok: false, melding: terugval };
}

/**
 * Is dit doel een aandeel van een gearchiveerd teamdoel (V2)? Dan is het los: het hangt niet meer aan het team, en
 * de eigenaar kan het aan een eigen buddygroep koppelen.
 *
 * ⚠️ **Alleen de eigenaar leest de aandeelrij** (`team_goal_shares_select`, 0319). Het teamdoel zelf leest een lid
 *    via `mag_groep_lezen()`, die een gearchiveerd team doorlaat (0153). Een fout geeft `false`: dan staat er geen
 *    melding, en dat is de kant die niets belooft.
 */
export async function isLosAandeel(goalId: string): Promise<boolean> {
  if (!uuidSchema.safeParse(goalId).success) return false;
  const aandeel = await supabase().from('team_goal_shares').select('team_goal_id').eq('goal_id', goalId).limit(1);
  if (aandeel.error) {
    reportError(aandeel.error, 'organisaties.los_aandeel');
    return false;
  }
  const teamDoelId = aandeel.data[0]?.team_goal_id;
  if (teamDoelId === undefined) return false;
  const teamdoel = await supabase().from('team_goals').select('status').eq('id', teamDoelId).limit(1);
  if (teamdoel.error) {
    reportError(teamdoel.error, 'organisaties.los_aandeel');
    return false;
  }
  return teamdoel.data[0]?.status === 'archived';
}
