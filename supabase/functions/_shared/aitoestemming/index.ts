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

/**
 * De weigercodes in `ai_jobs.error` — QS8-1061, punt 8.
 *
 * ⚠️ **Een code en geen zin.** Hier stond tot QS8-1061 een Nederlandse zin, en de app toonde `ai_jobs.error` zoals
 *    hij was: ook in het Engels, en ook als het een technische foutmelding was. Nu schrijft `doelcoach` bij een
 *    bedoelde weigering een van deze codes, en vertaalt de app hem met `aiFoutmelding()` (`src/modules/ai`). Alles wat
 *    geen code is (een time-out, een storing) toont de app als één eigen zin, en de echte reden blijft in de kolom staan
 *    voor wie ernaar zoekt.
 */
export const ZONDER_TOESTEMMING = 'weigering.zonder_toestemming';

/** De uitdrukkelijke toestemming bij een gevoelig doel, voor één aanvraag. */
export const MET_TOESTEMMING = 'gevoelig_met_toestemming' satisfies AiToestemming;

/** Bij een bestaand doel met "ja" en zonder toestemming in de job. */
export const TOESTEMMING_NODIG = 'weigering.toestemming_nodig';

/** Het bewaarde antwoord was niet te lezen. Dan weten we niet of het mag, en dan gebeurt het niet. */
export const ANTWOORD_ONLEESBAAR = 'weigering.antwoord_onleesbaar';

/** De reden bij een soort die niet van `doelcoach` is, zoals `todos` (QS8-902): die heeft zijn eigen functie en wisregels. */
export const ONBEKENDE_SOORT = 'weigering.onbekende_soort';

/** Het dagbudget is op (QS8-1004). `doelcoach` schrijft hem; `vraag_ai_job()` weigert eerder al met `coach.daglimiet`. */
export const BUDGET_OP = 'weigering.budget_op';

/** Elke code die een scherm kan tegenkomen. Een tip (`TIP_*`) toont geen scherm, en staat er dus niet in. */
export const WEIGERCODES = [ZONDER_TOESTEMMING, TOESTEMMING_NODIG, ANTWOORD_ONLEESBAAR, ONBEKENDE_SOORT, BUDGET_OP] as const;

export type Weigercode = (typeof WEIGERCODES)[number];

/**
 * Mag er een mijlpaaltip bij de AI aangevraagd worden?
 *
 * ⚠️ **Aan sinds QS8-974 — besluit van Quinten, 23-12-2026 (reactie b59a8f4d):** *"Zet de vlag aan als onderdeel van dit issue."*
 *    De voorwaarde van dat besluit is dat de app (`laadTips()`) en `doelcoach` allebei het bewaarde antwoord in
 *    `doel_gevoeligheid` lezen. Dat doen ze via `tipBijAntwoord()` hieronder, de ene regel voor twee kanten.
 *
 * ⚠️ **Alleen bij "nee".** "Zeg ik liever niet" is hier geen tip (besluit van 22-12-2026), "ja" ook niet, en een doel zonder
 *    antwoord ook niet. Een tip vertrekt zonder tik, dus er is geen moment waarop iemand bij "ja" toestemming kan geven: een
 *    `toestemming` in de jobinvoer telt bij een tip daarom nooit.
 *
 * ⚠️ Deze vlag blijft de noodrem: op `false` vraagt de app niets aan en weigert `doelcoach` elke tip, ook van een oud tabblad.
 *    `tests/beloftes/tip-volgt-het-bewaarde-antwoord.test.ts` toetst de naad tussen die twee kanten.
 */
export const TIP_ZONDER_TIK: boolean = true;

/** De tip mag bij dit bewaarde antwoord. `null` is: nog niet beantwoord. */
export function tipBijAntwoord(antwoord: string | null): boolean {
  return TIP_ZONDER_TIK && antwoord === 'nee';
}

/** De reden bij een tip voor een doel zonder "nee". Geen scherm toont hem: een tip is stilzwijgend. */
export const TIP_ZONDER_NEE =
  'Een tip bij een mijlpaal komt alleen bij een doel dat niet over je gezondheid of een verslaving gaat. Er is niets naar de AI gestuurd.';

export const TIP_STAAT_UIT = 'De tip bij een mijlpaal staat uit. Er is niets naar de AI gestuurd.';

/** Draagt deze jobinvoer een geldig antwoord? */
export function magNaarDeAi(invoer: unknown): boolean {
  if (typeof invoer !== 'object' || invoer === null) return false;
  const antwoord = (invoer as { toestemming?: unknown }).toestemming;
  return AI_TOESTEMMINGEN.some((t) => t === antwoord);
}

/** Wat er over een bestaand doel bekend is: het bewaarde antwoord, `null` voor geen antwoord, of een mislukte lezing. */
export type BewaardAntwoord = { readonly gelezen: true; readonly antwoord: string | null } | { readonly gelezen: false };

/** De jobs over een bestaand doel na een tik: de Doelcoach en de weekdoelen. */
export function gaatOverBestaandDoel(kind: string): boolean {
  return kind === 'milestones' || kind === 'weekly_goals';
}

/** De jobs waarvoor `doelcoach` eerst `doel_gevoeligheid` leest: die over een bestaand doel, en de mijlpaaltip. */
export function leestHetAntwoord(kind: string): boolean {
  return gaatOverBestaandDoel(kind) || kind === 'milestone_tip';
}

export interface Weigering {
  /** Voor de app. */
  readonly reden: string;
  /** Voor `ai_jobs.error`: een code uit `WEIGERCODES`, of bij een tip een zin die geen scherm toont. */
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

/** Waarom een mijlpaaltip niet mag. Dicht tenzij: alleen een gelezen "nee", en de invoer telt niet mee. */
function tipWeigering(bewaard: BewaardAntwoord): Weigering | null {
  if (!TIP_ZONDER_TIK) return { reden: 'tip_staat_uit', melding: TIP_STAAT_UIT };
  if (!bewaard.gelezen) return { reden: 'antwoord_onleesbaar', melding: ANTWOORD_ONLEESBAAR };
  return tipBijAntwoord(bewaard.antwoord) ? null : { reden: 'tip_zonder_nee', melding: TIP_ZONDER_NEE };
}

/** Waarom deze job niet naar de provider mag, of `null` als hij mag. Een soort die hier niet staat, mag niet. */
export function weigering(kind: string, invoer: unknown, bewaard: BewaardAntwoord): Weigering | null {
  if (gaatOverBestaandDoel(kind)) return doelWeigering(invoer, bewaard);
  if (kind === 'plan') return magNaarDeAi(invoer) ? null : { reden: 'toestemming_ontbreekt', melding: ZONDER_TOESTEMMING };
  if (kind === 'milestone_tip') return tipWeigering(bewaard);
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
