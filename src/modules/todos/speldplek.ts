import type { Plek } from './fotovelden';

/**
 * Van een tik naar een plek op de foto en terug — QS8-901.
 *
 * ⚠️ De plek is een fractie en geen pixel. Dezelfde foto is op een telefoon 350 breed en op een laptop 900, en de speld
 *    hoort op allebei op hetzelfde punt van de foto te staan.
 */

/** Zoveel cijfers bewaart `numeric(6, 5)` in 0386; afgerond is wat je verstuurt gelijk aan wat je terugleest. */
const CIJFERS = 5;

/** `null` als de foto nog geen maat heeft: dan is er niets om op te prikken. */
export function plekVanTik(
  tik: { readonly x: number; readonly y: number },
  maat: { readonly breedte: number; readonly hoogte: number },
): Plek | null {
  if (!(maat.breedte > 0) || !(maat.hoogte > 0)) return null;
  if (!Number.isFinite(tik.x) || !Number.isFinite(tik.y)) return null;
  return { x: fractie(tik.x / maat.breedte), y: fractie(tik.y / maat.hoogte) };
}

function fractie(waarde: number): number {
  return Number(Math.min(1, Math.max(0, waarde)).toFixed(CIJFERS));
}

/** De plek in pixels bij deze maat. */
export function tikVanPlek(
  plek: Plek,
  maat: { readonly breedte: number; readonly hoogte: number },
): { readonly x: number; readonly y: number } {
  return { x: plek.x * maat.breedte, y: plek.y * maat.hoogte };
}
