/**
 * De melding na het verwijderen van je account — QS8-1076.
 *
 * ⚠️ **Een vlag in het geheugen en niet in de opslag.** De melding hoort bij precies één overgang: van "Definitief
 *    verwijderen" naar het welkomstscherm, in dezelfde app-sessie. Wie daarna herlaadt of de app later opent, is een
 *    nieuwe bezoeker en hoort niet opnieuw dat er een account weg is; op een gedeeld apparaat zou de volgende persoon
 *    dat anders lezen.
 *
 * ⚠️ **De vlag staat vóór het uitloggen.** Uitloggen zet de sessie op `null`, en de routewacht stuurt dan in
 *    dezelfde render naar `/welkom`. Een vlag die pas daarna gezet wordt, is er te laat voor het eerste beeld.
 */
let verwijderd = false;

export function markeerAccountVerwijderd(): void {
  verwijderd = true;
}

/** Leest de vlag en zet hem terug: de melding verschijnt één keer. */
export function neemAfscheid(): boolean {
  const was = verwijderd;
  verwijderd = false;
  return was;
}
