import { plekVanTik, type Plek } from '@/modules/todos';

/** Wat een druk op de foto meestuurt: `location*` op een telefoon, `offset*` in de browser. */
export interface Drukplek {
  readonly locationX?: number;
  readonly locationY?: number;
  readonly offsetX?: number;
  readonly offsetY?: number;
  /** Het aantal klikken; 0 als de druk van een toets of een schermlezer komt. */
  readonly detail?: number;
}

/** Het midden, voor wie niet kan aanwijzen: met het toetsenbord of een schermlezer. */
const MIDDEN: Plek = { x: 0.5, y: 0.5 };

/** De plek van een druk op de foto, of `null` zolang de foto geen maat heeft. */
export function plekVanDruk(
  druk: Drukplek,
  maat: { readonly breedte: number; readonly hoogte: number },
): Plek | null {
  const x = druk.locationX ?? druk.offsetX;
  const y = druk.locationY ?? druk.offsetY;
  if (druk.detail === 0 || x === undefined || y === undefined) return maat.breedte > 0 ? MIDDEN : null;
  return plekVanTik({ x, y }, maat);
}

/** De maat van de foto in het scherm: zo breed als het kan, en nooit hoger dan `hoogste`. */
export function fotomaat(
  ruimte: number,
  verhouding: number,
  hoogste: number,
): { readonly breedte: number; readonly hoogte: number } {
  const breedte = Math.min(ruimte, hoogste * verhouding);
  return { breedte, hoogte: breedte / verhouding };
}
