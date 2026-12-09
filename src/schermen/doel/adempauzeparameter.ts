import { isGeldigeIsoDatum, localDateIn, userCycleOn, type UserClock } from '@/shared/time';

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
 * ⚠️ Alleen een bestaande kalenderdatum in een week die **al gesloten** is telt. Een lijst, een lege waarde, een
 *    ongeldige datum, of een datum in de lopende of een latere week opent het formulier niet: dan is het scherm zoals
 *    zonder parameter, en dat is het veilige geval. Die laatste grens is de security-review van QS8-849: anders kan
 *    een link van een ander het formulier vooraf invullen op precies de week waar deze reparatie voor bestaat.
 */
export const ADEMPAUZE_PARAM = 'adempauze';

/** Het doelscherm met het adempauzeformulier open op `week` (de `cycleStart` van het venster). */
export function doelMetAdempauze(goalId: string, week: string): string {
  return `/doel/${encodeURIComponent(goalId)}?${ADEMPAUZE_PARAM}=${encodeURIComponent(week)}`;
}

/**
 * De week uit de route, of `null` als er geen bruikbare week in staat: geen geldige datum, nog geen klok, of een week
 * die niet vóór de lopende cyclus van de gebruiker ligt. De weekgrens komt uit `shared/time` (correctheidsregel 7).
 */
export function adempauzeWeekUit(
  waarde: string | readonly string[] | undefined,
  klok: UserClock | null,
  nu: Date,
): string | null {
  if (typeof waarde !== 'string' || !isGeldigeIsoDatum(waarde) || klok === null) return null;

  const gevraagd = userCycleOn(klok, waarde);
  const lopend = userCycleOn(klok, localDateIn(klok.tz, nu));
  if (gevraagd === null || lopend === null || gevraagd.startDate >= lopend.startDate) return null;

  // ⚠️ **Alleen een week die een cyclusstart is onder de week-start van nu** (naadreview 08-12-2026). Wie na de gemiste
  //    week zijn week-startdag wijzigde, heeft een venster op het oude raster; afgerond naar het nieuwe raster dekt de
  //    pauze de gemiste week niet, `plan_adempauze()` zegt `ok` met `hersteld: 0`, en de pauze is dan al begonnen en
  //    niet meer te annuleren. Dan liever geen ingevuld formulier: het scherm is zoals zonder parameter.
  if (gevraagd.startDate !== waarde.trim()) return null;

  return waarde.trim();
}
