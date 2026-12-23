import { metDekking } from './knop';
import { pictogramkleurenDonker, pictogramkleurenLicht } from './pictogramkleuren';
import type { Palette } from './tokens';

/**
 * De tonen van het symboolrondje — QS8-996, besluit Quinten 22-12-2026 (QS8-995, vraag 1).
 *
 * ⚠️ **Geen nieuwe kleurwaarde.** Vier tonen komen uit het palet van het uiterlijk; `blauw` is `blauwRand` van de
 *    pictogrammen (QS8-730), want geen enkel palet heeft een blauw. Die is vast per modus en niet per uiterlijk.
 *
 * ⚠️ **`merk` is `knop` en niet `accent`.** `accent` haalt op zijn eigen tint in B (licht) 2,84 op `panelDark`;
 *    `knop` is per palet de accenttint die wel genoeg contrast heeft.
 *
 * ⚠️ **`oranje` alleen als er iets op jou wacht**, zoals overal in de app, en **rood bestaat hier niet**: rood is
 *    alleen deadline-risico. Een rondje is versiering en mag nooit zeggen dat er iets misging.
 */
export const SYMBOOLTONEN = ['merk', 'groen', 'blauw', 'grijs', 'oranje'] as const;
export type Symbooltoon = (typeof SYMBOOLTONEN)[number];

/** Hoeveel van de toon er op de ondergrond ligt: dezelfde 16% als InfluCoach (V132). */
export const RONDJE_DEKKING = 0.16;

export interface Rondjekleuren {
  readonly symbool: string;
  readonly vlak: string;
}

export function rondjekleuren(toon: Symbooltoon, kleuren: Palette, donker: boolean): Rondjekleuren {
  const symbool = symboolkleur(toon, kleuren, donker);
  return { symbool, vlak: metDekking(symbool, RONDJE_DEKKING) };
}

function symboolkleur(toon: Symbooltoon, c: Palette, donker: boolean): string {
  switch (toon) {
    case 'merk':
      return c.knop;
    case 'groen':
      return c.green;
    case 'blauw':
      return (donker ? pictogramkleurenDonker : pictogramkleurenLicht).blauwRand;
    case 'grijs':
      return c.grey;
    case 'oranje':
      return c.orange;
  }
}
