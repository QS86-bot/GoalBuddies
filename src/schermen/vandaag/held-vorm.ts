import type { Verschijning } from '@/modules/helden';
import { localDateOf, type IsoDate } from '@/shared/time';

/**
 * Waar de held staat — QS8-1062 (K23): bovenaan op de dag dat hij verschijnt, daarna in de zone Meer.
 *
 * ⚠️ De dag is die van de gebruiker en komt uit `shared/time` (correctheidsregel 7). Zonder verschijning, datum of
 *    tijdzone staat hij nergens.
 */
export function heldPlek(
  verschijning: Verschijning | null,
  vandaag: IsoDate | null,
  tz: string | null,
): 'boven' | 'meer' | null {
  if (verschijning === null || vandaag === null || tz === null) return null;
  return localDateOf(verschijning.wanneer, tz as never) === vandaag ? 'boven' : 'meer';
}
