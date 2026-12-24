import { inspringing, RAAKMAAT_DAGELIJKS, RAAKMAAT_GROF, RAAKMAAT_MUIS, regel, space, typeschaal } from '../theme/tokens';

/** Is dit een aanraakscherm? Native altijd, het web alleen bij `pointer: coarse`. */
export function isAanraak(platform: string, grofteWijzer: boolean): boolean {
  return platform !== 'web' || grofteWijzer;
}

/**
 * De kleinste maat van een knop of veld (QS8-897, K55).
 *
 * 32 op een aanraakscherm (`pointer: coarse`, `index.css:4818-4831` van de Status Tracker), 24 met een muis (QS8-1064,
 * K55: de ondergrens voor de muis; tot dan was er geen). Native is altijd een aanraakscherm. De afweging staat in
 * `docs/decisions/2026-12-14-de-vormtaal-van-de-status-tracker.md`.
 *
 * ⚠️ Dit bestand importeert geen `react-native`: het platform komt als argument binnen, zodat `raakmaat.test.ts`
 *    de gevallen los kan toetsen.
 */
export function raakminimum(platform: string, grofteWijzer: boolean): number {
  return isAanraak(platform, grofteWijzer) ? RAAKMAAT_GROF : RAAKMAAT_MUIS;
}

/**
 * De maat van een dagelijkse handeling (K55): 44 op een aanraakscherm, 24 met een muis. **Alleen** voor het vinkje in
 * een lijst en de afvinkcirkel; `raakmaat.test.ts` legt die aanroepers vast. De tabbladen hebben hun eigen besluit:
 * `RAAKMAAT_TAB` (K01, QS8-1062), 44 ook met een muis.
 */
export function raakDagelijks(platform: string, grofteWijzer: boolean): number {
  return isAanraak(platform, grofteWijzer) ? RAAKMAAT_DAGELIJKS : RAAKMAAT_MUIS;
}

/** Leest `pointer: coarse` in de browser. Buiten een browser (een test, de prerender) is het antwoord nee. */
export function heeftGrofteWijzer(): boolean {
  const venster = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
  if (typeof venster !== 'function') return false;
  return venster('(pointer: coarse)').matches;
}

/** Hoever een sectiekop inspringt (QS8-898): 36 op een aanraakscherm (native altijd), anders 19. */
export function sectieInspringing(platform: string, grofteWijzer: boolean): number {
  return isAanraak(platform, grofteWijzer) ? inspringing.grof : inspringing.fijn;
}

/** De breedte van het vak links van een lijstregel (QS8-898): het vinkvak groeit op aanraking, de stip niet. */
export function vakBreedte(soort: 'vinkje' | 'stip' | 'leeg', platform: string, grofteWijzer: boolean): number {
  if (soort !== 'vinkje') return regel.vak;
  return isAanraak(platform, grofteWijzer) ? regel.vakGrof : regel.vak;
}

/** De regelhoogte van de tekst in een invoerveld (`Field`): die van de maat `tekst` (QS8-1064, K50; was 18). */
export const VELD_REGELHOOGTE = typeschaal.tekst.lineHeight;

/**
 * De hoogte van een invoerveld van één regel: regelhoogte, padding en een rand van 1 boven en onder. 32 px. QS8-1042.
 *
 * ⚠️ Een symboolknop naast een veld (de microfoon) is precies zo hoog, en niet 30 zoals een losse symboolknop: hij
 *    staat in één lijn met het veld, en twee pixels verschil zie je aan de onderrand.
 */
export const VELD_EEN_REGEL = VELD_REGELHOOGTE + 2 * space.veld.paddingVertical + 2;
