import { inspringing, RAAKMAAT_GROF, regel } from '../theme/tokens';

/**
 * De kleinste maat van een knop of veld (QS8-897).
 *
 * Exact zoals de Status Tracker: **geen minimum met een muis**, en 32 op een aanraakscherm (`pointer: coarse`,
 * `index.css:4818-4831`). Native is altijd een aanraakscherm. Er is geen 44 meer; de afweging staat in
 * `docs/decisions/2026-12-14-de-vormtaal-van-de-status-tracker.md`.
 *
 * ⚠️ Dit bestand importeert geen `react-native`: het platform komt als argument binnen, zodat `raakmaat.test.ts`
 *    de drie gevallen los kan toetsen.
 */
export function raakminimum(platform: string, grofteWijzer: boolean): number | undefined {
  if (platform !== 'web') return RAAKMAAT_GROF;
  return grofteWijzer ? RAAKMAAT_GROF : undefined;
}

/** Leest `pointer: coarse` in de browser. Buiten een browser (een test, de prerender) is het antwoord nee. */
export function heeftGrofteWijzer(): boolean {
  const venster = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
  if (typeof venster !== 'function') return false;
  return venster('(pointer: coarse)').matches;
}

/** Hoever een sectiekop inspringt (QS8-898): 36 op een aanraakscherm (native altijd), anders 19. */
export function sectieInspringing(platform: string, grofteWijzer: boolean): number {
  return raakminimum(platform, grofteWijzer) === undefined ? inspringing.fijn : inspringing.grof;
}

/** De breedte van het vak links van een lijstregel (QS8-898): het vinkvak groeit op aanraking, de stip niet. */
export function vakBreedte(soort: 'vinkje' | 'stip' | 'leeg', platform: string, grofteWijzer: boolean): number {
  if (soort !== 'vinkje') return regel.vak;
  return raakminimum(platform, grofteWijzer) === undefined ? regel.vak : regel.vakGrof;
}
