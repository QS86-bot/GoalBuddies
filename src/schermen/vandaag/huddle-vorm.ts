import { isHuddledagOp } from '@/modules/buddies';

/**
 * Eén kaart per groep, hooguit dit aantal — besluit Quinten 24-12-2026 (K20, optie a). De kaart blijft de hele
 * huddledag staan, ook nadat de afsluiting is ingevuld.
 */
export const MAX_HUDDLEKAARTEN = 2;

/**
 * ⚠️ **Alleen wat de kaart nodig heeft** (domeinregel 7): geen leden en geen stand van de afsluiting, zodat de kaart
 *    niet kan zeggen wie nog niet geweest is.
 */
export interface Huddlegroep {
  readonly id: string;
  readonly naam: string;
  readonly huddle_day: number;
  readonly tz: string;
}

/** De groepen waarvoor `moment` de huddledag is, in de klok van de groep (domeinregel 1). */
export function huddledagKaarten(groepen: readonly Huddlegroep[], moment: Date): readonly Huddlegroep[] {
  return groepen.filter((g) => isHuddledagOp(g, moment)).slice(0, MAX_HUDDLEKAARTEN);
}
