import { BUDGET_OP, ONBEKENDE_SOORT, ANTWOORD_ONLEESBAAR, TOESTEMMING_NODIG, ZONDER_TOESTEMMING } from '../../shared/aitoestemming';
import { t, type Sleutel } from '../../shared/i18n';

/** Welke zin bij welke weigercode hoort. Een code die hier niet staat, is geen bedoelde weigering. */
const PER_CODE: Readonly<Record<string, Sleutel>> = {
  [ZONDER_TOESTEMMING]: 'aifout.zonder_toestemming',
  [TOESTEMMING_NODIG]: 'aifout.toestemming_nodig',
  [ANTWOORD_ONLEESBAAR]: 'aifout.antwoord_onleesbaar',
  [ONBEKENDE_SOORT]: 'aifout.onbekende_soort',
  [BUDGET_OP]: 'coach.daglimiet',
};

/**
 * Wat een scherm toont bij een mislukte AI-job — QS8-1061, punt 8.
 *
 * ⚠️ **`ai_jobs.error` gaat nooit zelf het scherm op.** Het is een code bij een bedoelde weigering, en anders de
 *    technische reden die `doelcoach` bij een time-out of storing wegschrijft, in het Nederlands en voor wie zoekt.
 *    Een code wordt vertaald; al het andere, ook `null`, wordt één eigen zin in de taal van de gebruiker.
 */
export function aiFoutmelding(error: string | null | undefined): string {
  const sleutel = error === null || error === undefined ? undefined : PER_CODE[error];
  return t(sleutel ?? 'aifout.vastgelopen');
}
