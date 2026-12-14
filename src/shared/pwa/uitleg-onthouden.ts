/**
 * Is de iPhone-uitleg al eens getoond? — QS8-915.
 *
 * ⚠️ **Per toestel en in lokale opslag, en dat is genoeg.** Het is geen gebruikersgegeven voor de server: het zegt
 *    iets over dit toestel (is hier al uitgelegd hoe het beginscherm werkt) en niet over de persoon. Een tweede
 *    toestel krijgt de uitleg dus ook één keer.
 *
 * ⚠️ **Onleesbare opslag telt als gezien.** Privénavigatie of geblokkeerde sitegegevens laten `getItem` werpen. De
 *    belofte is "één keer"; een uitleg die bij elke start terugkomt omdat de vlag nergens kan staan, is precies
 *    het zeuren dat de belofte uitsluit. De vaste plek in Instellingen blijft.
 */

export const UITLEG_GEZIEN_SLEUTEL = 'goalbuddies.beginscherm-uitleg-gezien';

export interface Opslag {
  getItem(sleutel: string): string | null;
  setItem(sleutel: string, waarde: string): void;
}

export function uitlegGezien(opslag: Opslag | null): boolean {
  if (opslag === null) return true;
  try {
    return opslag.getItem(UITLEG_GEZIEN_SLEUTEL) !== null;
  } catch {
    return true;
  }
}

export function onthoudUitlegGezien(opslag: Opslag | null): void {
  if (opslag === null) return;
  try {
    opslag.setItem(UITLEG_GEZIEN_SLEUTEL, '1');
  } catch {
    // Kan het niet worden bewaard, dan komt de uitleg een volgende keer terug; dat is de lesser evil (zie boven).
  }
}

/** De lokale opslag van deze browser, of `null` als hij ontbreekt of de toegang werpt. */
export function toestelopslag(): Opslag | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
