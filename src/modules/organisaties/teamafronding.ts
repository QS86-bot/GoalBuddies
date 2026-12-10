import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import type { Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';

import { uuidSchema } from './schemas';
import { afrondDb } from './teamafronding.tijdelijk';

/**
 * Een teamdoel afronden: aanvragen, en een teamgenoot keurt goed — QS8-878.
 *
 * De RPC's zijn die van 0326 (QS8-662); de leesfunctie is `teamdoel_afrondstand()` (0349). Besloten door Quinten op
 * 09-12-2026 na de afdrukken (`docs/afdrukken/qs8-878/`): V15 tot en met V18, telkens A.
 *
 * ⚠️ **Er is hier geen persoon.** De stand zegt óf er een aanvraag is en óf het de jouwe is, nooit van wie (rij 46 en
 *    rij 66 in `docs/decisions/002-domeinregel7-oppervlakken.md`). Een type dat een naam of id van de vrager droeg,
 *    zou die belofte op de client breken terwijl de server haar houdt.
 *
 * ⚠️ **Geen punten.** De teambonus staat alleen in `points_ledger` van de eigenaar (domeinregel 10), en dit scherm
 *    zegt er na het afronden niets over (V16 = A). Een `Resultaat` met een bedrag erin is daarom geen optie.
 *
 * ⚠️ **Domeinregel 3 dwingt de server af**, in de RPC, een CHECK en een trigger (0326). Dat de knop bij je eigen
 *    aanvraag ontbreekt is gemak en geen grendel: een scherm dat achterloopt krijgt `eigen_afronding` terug.
 */

/**
 * `geen`: niets aangevraagd. `eigen`: jij vroeg het aan. `ander`: een teamgenoot vroeg het aan. `buiten`: de server gaf
 * geen rij, dus jij kunt hier niets aanvragen of goedkeuren.
 *
 * ⚠️ **`buiten` is geen `geen`** (securityreview QS8-878, Laag 1). Het teamdoel lees je via `mag_groep_lezen()`, die
 *    een gearchiveerde groep doorlaat; de stand en de RPC's lopen via `is_group_member()`, die dat niet doet. Een lid
 *    van een gearchiveerde teamgroep ziet het teamdoel dus wel, en kreeg eerst een knop "Afronding aanvragen" die de
 *    server met `niet_toegestaan` weigerde. Nul rijen is daarom: geen kaart.
 */
export type Afrondstand = 'geen' | 'eigen' | 'ander' | 'buiten';

/**
 * De afrondstand van één teamdoel.
 *
 * ⚠️ Nul rijen is `buiten`: de server geeft die aan wie geen actief lid van een levende teamgroep is, en voor een
 *    teamdoel dat niet bestaat.
 */
export async function laadAfrondstand(teamGoalId: string): Promise<Afrondstand> {
  if (!uuidSchema.safeParse(teamGoalId).success) return 'buiten';
  const { data, error } = await afrondDb().rpc('teamdoel_afrondstand', { p_team_goal_id: teamGoalId });
  if (error) {
    reportError(error, 'teamafronding.stand', { team_goal_id: teamGoalId });
    throw new Error(t('teamdoel.laden_mislukt'));
  }
  return afrondstandUit(data);
}

/** De rijen van `teamdoel_afrondstand()` als stand. Los van de aanroep, zodat de vertaling te toetsen is. */
export function afrondstandUit(rijen: readonly { gevraagd: boolean; door_mij: boolean }[] | null): Afrondstand {
  const rij = rijen?.length === 1 ? rijen[0] : undefined;
  if (rij === undefined) return 'buiten';
  if (!rij.gevraagd) return 'geen';
  return rij.door_mij ? 'eigen' : 'ander';
}

/**
 * De redenen van `vraag_teamdoel_afronding()` en `keur_teamdoel_goed()` (0326), in gewone taal.
 *
 * ⚠️ Een functie en geen constante: de taal ligt bij het importeren nog niet vast.
 */
function meldingen(): Readonly<Record<string, string>> {
  return {
    niet_toegestaan: t('teamdoel.niet_toegestaan'),
    niet_actief: t('teamdoel.afronden_niet_actief'),
    al_gevraagd: t('teamdoel.afronden_al_gevraagd'),
    nog_geen_stap: t('teamdoel.afronden_geen_stap'),
    niet_gevraagd: t('teamdoel.afronden_niet_gevraagd'),
    eigen_afronding: t('teamdoel.afronden_eigen'),
    niet_eigen_aanvraag: t('teamdoel.intrekken_niet_eigen'),
  };
}

/** Wat een RPC van 0326 terugzei, als `Resultaat`. Los van de aanroep, zodat elke reden te toetsen is. */
export function afrondUitkomst(data: unknown, terugval: string): Resultaat<true> {
  const uitkomst = typeof data === 'object' && data !== null ? (data as { ok?: unknown; reason?: unknown }) : {};
  if (uitkomst.ok === true) return { ok: true, waarde: true };
  const reden = typeof uitkomst.reason === 'string' ? uitkomst.reason : '';
  return { ok: false, melding: meldingen()[reden] ?? terugval };
}

/** De afronding aanvragen. Elk actief lid van de teamgroep mag, zodra de teambalk boven nul staat. */
export async function vraagTeamafronding(teamGoalId: string): Promise<Resultaat<true>> {
  const terugval = t('teamdoel.afronden_mislukt');
  if (!uuidSchema.safeParse(teamGoalId).success) return { ok: false, melding: terugval };
  const { data, error } = await supabase().rpc('vraag_teamdoel_afronding', { p_team_goal_id: teamGoalId });
  if (error) {
    reportError(error, 'teamafronding.vragen', { team_goal_id: teamGoalId });
    return { ok: false, melding: terugval };
  }
  return afrondUitkomst(data, terugval);
}

/**
 * Je eigen afrondaanvraag intrekken (0350, QS8-884). Alleen de aanvrager; er gaat geen bericht naar de groep, en daarna
 * is het teamdoel weer zonder aanvraag. Afwijzen door een teamgenoot bestaat niet (besluit Quinten 09-12-2026).
 */
export async function trekTeamafrondingIn(teamGoalId: string): Promise<Resultaat<true>> {
  const terugval = t('teamdoel.intrekken_mislukt');
  if (!uuidSchema.safeParse(teamGoalId).success) return { ok: false, melding: terugval };
  const { data, error } = await afrondDb().rpc('trek_teamdoel_afronding_in', { p_team_goal_id: teamGoalId });
  if (error) {
    reportError(error, 'teamafronding.intrekken', { team_goal_id: teamGoalId });
    return { ok: false, melding: terugval };
  }
  return afrondUitkomst(data, terugval);
}

/** De afronding goedkeuren. Nooit je eigen aanvraag; daarna is het teamdoel definitief afgerond. */
export async function keurTeamafrondingGoed(teamGoalId: string): Promise<Resultaat<true>> {
  const terugval = t('teamdoel.goedkeuren_mislukt');
  if (!uuidSchema.safeParse(teamGoalId).success) return { ok: false, melding: terugval };
  const { data, error } = await supabase().rpc('keur_teamdoel_goed', { p_team_goal_id: teamGoalId });
  if (error) {
    reportError(error, 'teamafronding.goedkeuren', { team_goal_id: teamGoalId });
    return { ok: false, melding: terugval };
  }
  return afrondUitkomst(data, terugval);
}
