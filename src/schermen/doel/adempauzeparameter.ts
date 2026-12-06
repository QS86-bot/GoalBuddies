import { isGeldigeIsoDatum } from '@/shared/time';

/**
 * De routeparameter waarmee het weekpasaanbod op Vandaag het adempauzeformulier van een doel opent — QS8-849.
 *
 * ⚠️ **De week gaat mee in de route, en niet als "vandaag" in een leeg formulier.** Zonder deze parameter landde
 *    "Adempauze achteraf instellen" op een leeg formulier met de datum van vandaag als voorbeeld. Wie die overnam, zette
 *    de pauze op de lopende week in plaats van op de gemiste: een pauze die al begonnen is en die `annuleer_adempauze()`
 *    daarom weigert (`al_begonnen`, 0048). De gemiste week bleef gemist en de lopende week telde niet meer mee.
 *
 * ⚠️ **De parameter vult het formulier in; hij plant niets.** Een adempauze wordt nooit stilzwijgend gezet
 *    (domeinregel 5): de gebruiker ziet de week in de afronding en drukt zelf op inplannen. De database toetst de week
 *    daarna net zo streng als een ingetypte (`plan_adempauze`, 0048 en 0330).
 *
 * ⚠️ Alleen een bestaande kalenderdatum telt (`isGeldigeIsoDatum`). Een lijst, een lege waarde of iets anders opent het
 *    formulier niet: dan is het scherm zoals zonder parameter, en dat is het veilige geval.
 */
export const ADEMPAUZE_PARAM = 'adempauze';

/** Het doelscherm met het adempauzeformulier open op `week` (de `cycleStart` van het venster). */
export function doelMetAdempauze(goalId: string, week: string): string {
  return `/doel/${encodeURIComponent(goalId)}?${ADEMPAUZE_PARAM}=${encodeURIComponent(week)}`;
}

/** De week uit de route, of `null` als er geen bruikbare week in staat. */
export function adempauzeWeekUit(waarde: string | readonly string[] | undefined): string | null {
  if (typeof waarde !== 'string' || !isGeldigeIsoDatum(waarde)) return null;
  return waarde.trim();
}
