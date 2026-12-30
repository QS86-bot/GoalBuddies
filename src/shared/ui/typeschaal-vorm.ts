import { typeschaalVoor, type Typeschaal, type Typeschaalvorm } from '../theme/tokens';

import { isAanraak } from './raakmaat';
import { BREED_VANAF } from './tabbladen';

/**
 * Welke typeschaal een scherm krijgt (QS8-921, optie K, besluit Quinten 30-12-2026).
 *
 * De desktopschaal (tekst 15, knop 13, koppen 30/23/18) alleen **met een muis én vanaf het desktopbreekpunt**, dezelfde
 * grens als de menukolom links (`BREED_VANAF`, 900). Een aanraakscherm houdt altijd de schaal van K50, hoe breed ook:
 * daar staat er nooit tekst kleiner dan 12, en een vinger heeft de grotere letter nodig. Native is altijd aanraking.
 *
 * ⚠️ Dit bestand importeert geen `react-native`: platform, wijzer en breedte komen als argument binnen, zodat
 *    `typeschaal-vorm.test.ts` elk geval los kan toetsen. `useTypeschaal()` leest ze in een component.
 */
export function typeschaalVorm(breedte: number, platform: string, grofteWijzer: boolean): Typeschaalvorm {
  return !isAanraak(platform, grofteWijzer) && breedte >= BREED_VANAF ? 'desktop' : 'toestel';
}

export function typeschaalBij(breedte: number, platform: string, grofteWijzer: boolean): Typeschaal {
  return typeschaalVoor(typeschaalVorm(breedte, platform, grofteWijzer));
}
