import type { Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';
import { reportError } from '../../lib/observability';

import { deelbevestigingDb } from './deelbevestiging.tijdelijk';
import { isTeamgroep, type DoelGroep } from './deling';
import { leesZichtbaarheid, type Zichtbaarheid } from './schemas';

/**
 * Een gezondheids- of verslavingsdoel delen vraagt een bevestiging per groep — QS8-977, migratie 0368.
 *
 * ⚠️ De database is de grens: een trigger op `goal_group_links` weigert elke koppeling zonder bevestiging. Wat hier
 *    staat bepaalt alleen welke vraag het scherm stelt.
 */

/** Wat er bekend is over één doel. `antwoord` is `null` zolang de eigenaar de vraag niet beantwoord heeft. */
export interface Deelstand {
  readonly antwoord: 'ja' | 'nee' | 'liever_niet' | null;
  /** Groep naar de zichtbaarheid waarbij de eigenaar bevestigde. */
  readonly bevestigd: ReadonlyMap<string, Zichtbaarheid>;
}

/** Welke weg een nog niet gekoppelde groep vraagt. */
export type Deelweg = 'direct' | 'beantwoorden' | 'bevestigen' | 'teamgroep';

export function deelweg(stand: Deelstand, groep: DoelGroep): Deelweg {
  if (stand.antwoord === null) return 'beantwoorden';
  if (stand.antwoord !== 'ja') return 'direct';
  return isTeamgroep(groep) ? 'teamgroep' : 'bevestigen';
}

/**
 * Of een bestaande koppeling nog een vraag openlaat.
 *
 * ⚠️ Bevestigd bij "beschermd" dekt geen open groep: die ziet ook de gemiste weken (besluit Quinten, 22-12-2026).
 *    Andersom wel, want een beschermde groep ziet minder.
 */
export function koppelvraag(stand: Deelstand, groep: DoelGroep): 'geen' | 'bevestigen' | 'teamgroep' {
  if (stand.antwoord !== 'ja') return 'geen';
  if (isTeamgroep(groep)) return 'teamgroep';
  const bij = stand.bevestigd.get(groep.group_id);
  if (bij === undefined) return 'bevestigen';
  return bij === 'beschermd' && groep.zichtbaarheid === 'open' ? 'bevestigen' : 'geen';
}

/** Werpt bij een leesfout: "niet bevestigd" is iets anders dan "niet te lezen". */
export async function fetchDeelbevestigingen(goalId: string): Promise<ReadonlyMap<string, Zichtbaarheid>> {
  const { data, error } = await deelbevestigingDb()
    .from('doel_deelbevestiging')
    .select('group_id, zichtbaarheid')
    .eq('goal_id', goalId)
    .limit(50);

  if (error) throw error;
  return new Map(data.map((rij) => [rij.group_id, leesZichtbaarheid(rij.zichtbaarheid)]));
}

/**
 * De weigeringen van 0368 als tekst, of `null` als het geen van die weigeringen is.
 *
 * ⚠️ Een verwachte weigering gaat niet naar Sentry: de combinatie van een doel-id en deze reden is zelf een
 *    gezondheidsgegeven.
 */
export function weigeringstekst(reden: string | null | undefined): string | null {
  switch (reden) {
    case 'gevoelig_niet_beantwoord':
    case 'niet_beantwoord':
      return t('gevoelig.eerst_beantwoorden');
    case 'gevoelig_niet_bevestigd':
    case 'not_confirmed':
      return t('gevoelig.eerst_bevestigen');
    case 'gevoelig_teamgroep':
    case 'teamgroep':
      return t('gevoelig.teamgroep');
    case 'zichtbaarheid_gewijzigd':
      return t('gevoelig.groep_gewijzigd');
    case 'niet_nodig':
      return t('gevoelig.niet_nodig');
    default:
      return null;
  }
}

/**
 * Bevestigen en koppelen in één handeling; op een bestaande koppeling legt dit alleen de bevestiging vast.
 *
 * ⚠️ `groep.zichtbaarheid` is wat de gebruiker op het scherm las. Is de groep intussen omgezet, dan weigert de
 *    database, want dan was het ja op een andere tekst.
 */
export async function bevestigDelen(goalId: string, groep: DoelGroep): Promise<Resultaat<true>> {
  const { data, error } = await deelbevestigingDb().rpc('bevestig_delen', {
    p_goal_id: goalId,
    p_group_id: groep.group_id,
    p_zichtbaarheid: groep.zichtbaarheid,
    p_bevestigd: true,
  });

  if (error) {
    // Zonder doel-id: deze functie bestaat alleen voor gevoelige doelen.
    reportError(error, 'groups.bevestig_delen');
    return { ok: false, melding: t('groep.koppelen_mislukt') };
  }

  const uit = data as { ok?: boolean; reason?: string } | null;
  if (uit?.ok === true) return { ok: true, waarde: true };
  return { ok: false, melding: weigeringstekst(uit?.reason) ?? t('groep.koppelen_mislukt') };
}
