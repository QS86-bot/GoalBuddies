/**
 * De voorspelling achter de zin in het adempauzeformulier — QS8-861. Een kale functie zonder imports, zodat
 * `tests/rls/weekpas-teruggave.test.ts` haar kan voeden met wat de echte `weekpas_standen()` teruggeeft en haar naast
 * de echte `teruggegeven` van `plan_adempauze()` kan leggen. Verandert de regel in 0349, dan wordt die test rood en niet
 * pas de gebruiker die een verkeerde belofte leest (naadreview 08-12-2026, code-critic punt 1).
 *
 * - `geen`: er ligt geen verbruikte pas in `[van, tot]`.
 * - `terug`: er ligt er een en er is ruimte (`voorraad < maximum`, de voorwaarde in `plan_adempauze()`).
 * - `niet_terug`: er ligt er een, maar de voorraad zit vol.
 *
 * ⚠️ `laatstVerbruikt` volstaat: een adempauze achteraf begint niet vóór de laatst gesloten week (`te_ver_terug`,
 *    0330), en een pas ligt alleen op een gesloten, gemiste week. Ligt er een in de periode, dan is het de laatste.
 *    Sinds 0349 slaat `weekpas_standen()` een teruggegeven pas al over.
 */
export type WeekpasBijAdempauze = 'geen' | 'terug' | 'niet_terug';

export interface StandVoorVoorspelling {
  readonly voorraad: number;
  readonly maximum: number;
  readonly laatstVerbruikt: string | null;
}

export function voorspelTeruggave(
  stand: StandVoorVoorspelling | undefined,
  van: string,
  tot: string,
): WeekpasBijAdempauze {
  const laatst = stand?.laatstVerbruikt ?? null;
  if (stand === undefined || laatst === null || laatst < van || laatst > tot) return 'geen';
  return stand.voorraad < stand.maximum ? 'terug' : 'niet_terug';
}
