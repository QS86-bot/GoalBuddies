// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.
//
// Kopie van src/shared/aitoestemming, gemaakt door `npm run edge:sync`.
// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat
// verloren en, erger, laat de app en de jobs met verschillende regels werken.

/**
 * Mag de tekst van een doel naar de AI-provider? — QS8-965 en QS8-974, besluit h16 (a) van Quinten.
 *
 * Bij een doelplan bestaat het doel nog niet en komt het antwoord op de gezondheidsvraag met de job mee. Bij de Doelcoach en de
 * weekdoelen staat het in `doel_gevoeligheid`, en dan telt alleen wat dáár staat: de client kan het niet in de job zetten.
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

/** De uitdrukkelijke toestemming bij een gevoelig doel, voor één aanvraag. */
export const MET_TOESTEMMING = 'gevoelig_met_toestemming' satisfies AiToestemming;

/** Bij een bestaand doel met "ja" en zonder toestemming in de job. */
export const TOESTEMMING_NODIG =
  'Dit doel gaat over je gezondheid of een verslaving. De AI helpt alleen als jij dat goedvindt. Er is niets naar de AI gestuurd.';

/** Het bewaarde antwoord was niet te lezen. Dan weten we niet of het mag, en dan gebeurt het niet. */
export const ANTWOORD_ONLEESBAAR =
  'We konden niet nakijken of dit doel naar de AI mag. Er is niets naar de AI gestuurd. Probeer het later opnieuw.';

/** De reden bij een soort die niet van `doelcoach` is, zoals `todos` (QS8-902): die heeft zijn eigen functie en wisregels. */
export const ONBEKENDE_SOORT = 'Deze aanvraag hoort niet bij de Doelcoach. Er is niets naar de AI gestuurd.';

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

/** Wat er over een bestaand doel bekend is: het bewaarde antwoord, `null` voor geen antwoord, of een mislukte lezing. */
export type BewaardAntwoord = { readonly gelezen: true; readonly antwoord: string | null } | { readonly gelezen: false };

/** De jobs over een bestaand doel. Hiervoor leest `doelcoach` eerst `doel_gevoeligheid`. */
export function gaatOverBestaandDoel(kind: string): boolean {
  return kind === 'milestones' || kind === 'weekly_goals';
}

export interface Weigering {
  /** Voor de app. */
  readonly reden: string;
  /** Voor `ai_jobs.error`; het scherm toont hem. */
  readonly melding: string;
}

/**
 * Waarom een job over een bestaand doel niet naar de provider mag — QS8-974.
 *
 * ⚠️ **"Zeg ik liever niet" telt hier als nee** (besluit van Quinten, 22-12-2026): de gewone knop werkt. Bij de mijlpaaltip is dat
 *    anders; daar betekent het geen tip.
 *
 * ⚠️ **Dicht tenzij.** Een mislukte lezing, geen antwoord en een onbekende waarde zijn allemaal een weigering.
 */
function doelWeigering(invoer: unknown, bewaard: BewaardAntwoord): Weigering | null {
  if (!bewaard.gelezen) return { reden: 'antwoord_onleesbaar', melding: ANTWOORD_ONLEESBAAR };
  if (bewaard.antwoord === 'nee' || bewaard.antwoord === 'liever_niet') return null;
  if (bewaard.antwoord !== 'ja') return { reden: 'toestemming_ontbreekt', melding: ZONDER_TOESTEMMING };
  const toestemming = (invoer as { toestemming?: unknown } | null)?.toestemming;
  return toestemming === MET_TOESTEMMING ? null : { reden: 'toestemming_ontbreekt', melding: TOESTEMMING_NODIG };
}

/** Waarom deze job niet naar de provider mag, of `null` als hij mag. Een soort die hier niet staat, mag niet. */
export function weigering(kind: string, invoer: unknown, bewaard: BewaardAntwoord): Weigering | null {
  if (gaatOverBestaandDoel(kind)) return doelWeigering(invoer, bewaard);
  if (kind === 'plan') return magNaarDeAi(invoer) ? null : { reden: 'toestemming_ontbreekt', melding: ZONDER_TOESTEMMING };
  if (kind === 'milestone_tip') return TIP_ZONDER_TIK ? null : { reden: 'tip_staat_uit', melding: TIP_STAAT_UIT };
  return { reden: 'onbekende_soort', melding: ONBEKENDE_SOORT };
}

/**
 * Wat er van een plan-job in de prompt mag: de zin en de datum, en verder niets.
 *
 * ⚠️ Zonder deze knip ging het antwoord op de gezondheidsvraag zelf mee naar de provider.
 */
export function planVoorDeAi(invoer: Record<string, unknown>): Record<string, unknown> {
  return { zin: invoer.zin, streefdatum: invoer.streefdatum };
}

/** De velden die de Doelcoach en de weekdoelen aan de prompt meegeven. */
const DOELVELDEN = ['doel', 'streefdatum', 'mijlpaal', 'poging', 'interview'] as const;

/** Hetzelfde voor een job over een bestaand doel: alleen bekende velden, dus nooit de toestemming. */
export function doelVoorDeAi(invoer: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(DOELVELDEN.filter((veld) => veld in invoer).map((veld) => [veld, invoer[veld]]));
}
