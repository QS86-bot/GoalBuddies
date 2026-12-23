// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.
//
// Kopie van src/shared/aitoestemming, gemaakt door `npm run edge:sync`.
// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat
// verloren en, erger, laat de app en de jobs met verschillende regels werken.

/**
 * Mag de tekst van een doelplan naar de AI-provider? — QS8-965, besluit h16 (a) van Quinten.
 *
 * ⚠️ **De regel staat hier één keer en geldt aan twee kanten.** `/doel/plan` vraagt het antwoord en stuurt het met de
 *    job mee; `doelcoach` leest dit bestand via `npm run edge:sync` en weigert een plan-job zonder antwoord, vóór er
 *    iets naar de provider gaat. Een knop die uit staat is geen grendel: wie de RPC zelf aanroept, komt daar langs.
 *
 * ⚠️ **Er is geen waarde voor "gevoelig, zonder toestemming".** Dan hoort er geen job te zijn, en dan staat er ook geen
 *    zin in `ai_jobs`. Alles wat hier niet staat, is een nee: een ontbrekend antwoord, een typefout, een oude app.
 */
export const AI_TOESTEMMINGEN = ['niet_gevoelig', 'gevoelig_met_toestemming'] as const;

export type AiToestemming = (typeof AI_TOESTEMMINGEN)[number];

/** De melding die in `ai_jobs.error` komt en die het scherm toont. */
export const ZONDER_TOESTEMMING =
  'Geef eerst aan of dit doel over je gezondheid of een verslaving gaat. Er is niets naar de AI gestuurd.';

/**
 * Mag er een mijlpaaltip bij de AI aangevraagd worden?
 *
 * ⚠️ **Tijdelijk uit — besluit van Quinten, 22-12-2026 (QS8-965).** Zo'n aanvraag stuurt de titel en de mijlpaal van een doel
 *    naar Anthropic zonder tik en zonder antwoord op de gezondheidsvraag. Tips die er al zijn, blijven zichtbaar.
 *
 * ⚠️ **Eén vlag voor twee kanten.** Vandaag vraagt hem niet aan (`src/schermen/vandaag/tips.ts`), en `doelcoach` weigert de job:
 *    een oud tabblad of een eigen aanroep van `vraag_ai_job()` komt langs de app-kant.
 *
 * ⚠️ **Aanzetten mag alleen bij het antwoord "nee" (`doel_gevoeligheid`) én een AI-toestemming**, en die laatste wordt nergens
 *    bewaard. "Zeg ik liever niet" is hier geen tip. `tests/beloftes/tip-staat-uit-tot-qs8-955.test.ts` wordt rood bij omzetten.
 */
export const TIP_ZONDER_TIK: boolean = false;

/** De reden in `ai_jobs.error` bij een geweigerde tip. Geen scherm toont hem: een tip is stilzwijgend. */
export const TIP_STAAT_UIT = 'De tip bij een mijlpaal staat uit. Er is niets naar de AI gestuurd.';

const DOELCOACH_SOORTEN = new Set(['milestones', 'weekly_goals', 'plan', 'milestone_tip']);

/** Draagt deze jobinvoer een geldig antwoord? */
export function magNaarDeAi(invoer: unknown): boolean {
  if (typeof invoer !== 'object' || invoer === null) return false;
  const antwoord = (invoer as { toestemming?: unknown }).toestemming;
  return AI_TOESTEMMINGEN.some((t) => t === antwoord);
}

/** De reden bij een soort die niet van `doelcoach` is, zoals `todos` (QS8-902): die heeft zijn eigen functie en wisregels. */
export const ONBEKENDE_SOORT = 'Deze aanvraag hoort niet bij de Doelcoach. Er is niets naar de AI gestuurd.';

/**
 * Waarom deze job niet naar de provider mag, of `null` als hij mag. De reden gaat naar de app, de melding naar `ai_jobs.error`.
 *
 * ⚠️ **Een soort die hier niet staat, mag niet.** `doelcoach` geeft elke onbekende soort de mijlpaalprompt met de hele invoer;
 *    zo zou een todos-job langs de Doelcoach kunnen, met het antwoord op de gezondheidsvraag erbij.
 */
export function weigering(kind: string, invoer: unknown): { readonly reden: string; readonly melding: string } | null {
  if (kind === 'plan' && !magNaarDeAi(invoer)) return { reden: 'toestemming_ontbreekt', melding: ZONDER_TOESTEMMING };
  if (kind === 'milestone_tip' && !TIP_ZONDER_TIK) return { reden: 'tip_staat_uit', melding: TIP_STAAT_UIT };
  return DOELCOACH_SOORTEN.has(kind) ? null : { reden: 'onbekende_soort', melding: ONBEKENDE_SOORT };
}

/**
 * Wat er van een plan-job in de prompt mag: de zin en de datum, en verder niets.
 *
 * ⚠️ Zonder deze knip ging het antwoord op de gezondheidsvraag zelf mee naar de provider.
 */
export function planVoorDeAi(invoer: Record<string, unknown>): Record<string, unknown> {
  return { zin: invoer.zin, streefdatum: invoer.streefdatum };
}
