import type { Sleutel } from '@/shared/i18n';
import { telTekens } from '@/shared/tekst';

/** De kortste zin waar de coach een plan van maakt. Zelfde grens als de knop altijd al had. */
export const PLAN_MIN_TEKENS = 3;

/**
 * Waarom "Maak mijn plan" nog niet kan, als de eerste stap die ontbreekt — QS8-1061, punt 9.
 *
 * ⚠️ In de volgorde van het scherm: de zin, de datum, de gezondheidsvraag. Eén reden tegelijk, de bovenste, en `null`
 *    als alles er is. Tellen in codepunten met `telTekens()`, zoals de database telt: `.length` telt een emoji dubbel en
 *    liet een zin van twee tekens door.
 */
export function eersteOntbrekendeStap(zin: string, datum: string, gevoelig: string): Sleutel | null {
  if (telTekens(zin.trim()) < PLAN_MIN_TEKENS) return 'plan.ontbreekt_zin';
  if (datum.trim() === '') return 'plan.ontbreekt_datum';
  if (gevoelig === '') return 'gevoelig.kies_eerst';
  return null;
}
