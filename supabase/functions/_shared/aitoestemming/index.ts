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

/** Draagt deze jobinvoer een geldig antwoord? */
export function magNaarDeAi(invoer: unknown): boolean {
  if (typeof invoer !== 'object' || invoer === null) return false;
  const antwoord = (invoer as { toestemming?: unknown }).toestemming;
  return AI_TOESTEMMINGEN.some((t) => t === antwoord);
}

/**
 * Wat er van een plan-job in de prompt mag: de zin en de datum, en verder niets.
 *
 * ⚠️ Zonder deze knip ging het antwoord op de gezondheidsvraag zelf mee naar de provider.
 */
export function planVoorDeAi(invoer: Record<string, unknown>): Record<string, unknown> {
  return { zin: invoer.zin, streefdatum: invoer.streefdatum };
}
