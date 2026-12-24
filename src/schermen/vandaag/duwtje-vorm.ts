import { t, tAantal } from '@/shared/i18n';
import { daysBetween, type IsoDate } from '@/shared/time';

/**
 * Het duwtje: een wisselende, vriendelijke zin op Vandaag — QS8-1062 (K26).
 *
 * ⚠️ **Geen zin kent een doeltitel** en geen zin noemt een achterstand of iets gemists. `n` is het aantal dagen dat
 *    nog in je week zit, vandaag meegeteld.
 * ⚠️ De keuze hangt alleen van de lokale datum af: dezelfde dag geeft dezelfde zin, de volgende dag een andere.
 */
interface Zin {
  /** Gaat over je vloer; alleen als een open weekdoel er een heeft. */
  readonly vloer?: true;
  readonly tekst: (n: number) => string;
}

const ZINNEN: readonly Zin[] = [
  { vloer: true, tekst: () => t('duwtje.vloer_genoeg') },
  { tekst: (n) => tAantal('duwtje.dagen_over', n, { n }) },
  { tekst: () => t('duwtje.klein_beginnen') },
  { tekst: () => t('duwtje.tien_minuten') },
  { tekst: () => t('duwtje.een_ding') },
];

export function duwtjeZin(vandaag: IsoDate, dagenOver: number, heeftVloer: boolean): string {
  const zinnen = ZINNEN.filter((z) => heeftVloer || z.vloer === undefined);
  // Een vaste nuldag: alleen de afstand tussen twee dagen telt.
  const volgnummer = Math.abs(daysBetween('2026-01-01' as IsoDate, vandaag));
  return (zinnen[volgnummer % zinnen.length] as Zin).tekst(dagenOver);
}
