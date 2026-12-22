// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.
//
// Kopie van src/shared/time, gemaakt door `npm run edge:sync`.
// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat
// verloren en, erger, laat de app en de jobs met verschillende regels werken.

import { userCycle, userCycleOn } from './cycle.ts';
import type { Gebruikerscyclus, IsoDate, UserClock } from './types.ts';
import { addDays, localDateIn, lokaalUur } from './zoned.ts';

/**
 * De nachtuilmarge — QS8-930, sluit QS8-253 af.
 *
 * Tot 08:00 in je eigen tijdzone telt gisteren nog. Open je de app in dat venster
 * en heb je gisteren niets afgevinkt, dan vraagt Vandaag of je gisteren nog iets
 * gedaan hebt.
 *
 * ⚠️ **Dit is een vraag en geen nieuwe servergrens.** De trigger
 *    `afvinking_binnen_de_cyclus()` (0140) toetst alleen of een datum binnen de
 *    zeven dagen van het weekdoel valt; gisteren afvinken kon al. Wat deze functie
 *    toevoegt is wanneer de app het vrágen mag. Uitleg in
 *    `docs/decisions/2026-12-21-de-nachtuilvraag.md`.
 *
 * ⚠️ **Het venster is de wandklok** (`lokaalUur < 8`), niet acht uur na middernacht.
 *    Op een nacht met een zomertijdwissel duurt het daardoor zeven of negen echte
 *    uren. Dat is wat "tot 08:00" voor een mens betekent.
 *
 * ⚠️⚠️ **De vraag rust op de coulanceperiode.** Valt gisteren in de vorige week, dan
 *    is dat weekdoel alleen nog open zolang de rollover het niet gesloten heeft,
 *    en de rollover wacht `GRACE_HOURS` (12) na de weekwissel. Zakt `GRACE_HOURS`
 *    onder `NACHTUIL_TOT_UUR + 1`, dan vraagt de app naar een week die al dicht is.
 *    `nachtuil.test.ts` legt dat vast.
 */
export const NACHTUIL_TOT_UUR = 8;

export interface Nachtuilvenster {
  /** De kalenderdatum van gisteren, in de tijdzone van de gebruiker. */
  readonly gisteren: IsoDate;
  /** De persoonlijke cyclus waar gisteren in valt. */
  readonly cyclusVanGisteren: Gebruikerscyclus;
  /** Valt gisteren in de vorige cyclus? Dan is het net na het weekeinde. */
  readonly vorigeCyclus: boolean;
}

/**
 * Zit de gebruiker op `at` in de nachtuilmarge, en zo ja: welke dag is gisteren?
 *
 * @returns `null` vanaf 08:00 lokaal; anders gisteren en zijn cyclus.
 */
export function nachtuilVenster(clock: UserClock, at: Date): Nachtuilvenster | null {
  if (lokaalUur(clock.tz, at) >= NACHTUIL_TOT_UUR) return null;

  // Kalenderrekenwerk op de lokale datum, en dus vast bij een zomertijdwissel.
  const gisteren = addDays(localDateIn(clock.tz, at), -1);
  const cyclusVanGisteren = userCycleOn(clock, gisteren);
  if (cyclusVanGisteren === null) return null;

  return {
    gisteren,
    cyclusVanGisteren,
    vorigeCyclus: cyclusVanGisteren.startDate !== userCycle(clock, at).startDate,
  };
}
