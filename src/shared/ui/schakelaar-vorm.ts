/**
 * De maten en bolletjeskleur van de schuifknop (QS8-1001), los van de tekening zodat een test ze kan toetsen.
 *
 * ⚠️ Zonder `react-native`, zoals `weekbalk-vorm.ts`.
 */
import { RAAKMAAT_GROF } from '../theme/tokens';

export const BAAN = { breed: 30, hoog: 16 } as const;
export const KNOP = 12;
const RAND = 1;

/**
 * Het tikvlak. ⚠️ Niet de baan: de knop was 52 breed en 32 hoog op aanraking, en dat blijft. `hitSlop` doet op web
 * niets (react-native-web kent hem niet), dus het vlak is de `Pressable` zelf.
 */
export const RAAKVLAK = { breed: 52, hoog: RAAKMAAT_GROF } as const;

/** Waar het bolletje staat, binnen de rand van de baan. De plek zegt de stand, niet alleen de kleur. */
export function knopLinks(aan: boolean): number {
  return aan ? BAAN.breed - KNOP - RAND - 2 : RAND;
}

/** Aan: de paneelkleur op groen (minstens 5,28:1, op elk palet getoetst). Uit: grijs op de donkere paneelkleur. */
export function knopKleur(aan: boolean, c: { readonly panel: string; readonly grey: string }): string {
  return aan ? c.panel : c.grey;
}

/**
 * De regelhoogte van de eerste regel naast een schakelaar (QS8-1030), per letterstijl uit `Text.tsx`.
 *
 * ⚠️ **Een kopie, en die staat onder test.** `schakelaar-vorm.test.ts` leest de regelhoogtes uit `Text.tsx` en wordt
 *    rood zodra ze uiteenlopen. Zonder die toets zakt de schakelaar stil van de eerste regel af.
 */
export const EERSTE_REGEL = { sectiekop: 16, body: 22, caption: 18 } as const;
export type EersteRegel = keyof typeof EERSTE_REGEL;
