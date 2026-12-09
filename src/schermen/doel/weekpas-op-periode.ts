import { fetchWeekpasStanden, type AdempauzePeriode } from '@/modules/goals';
import type { Resultaat } from '@/shared/api';
import { useAsyncMetTerugval } from '@/shared/ui';

import { voorspelTeruggave, type WeekpasBijAdempauze } from './weekpas-voorspelling';

/**
 * Wat er met een verbruikte weekpas gebeurt als je een adempauze over die week legt — QS8-848 en QS8-861.
 *
 * - `geen`: er ligt geen verbruikte pas op deze weken (of er is nog geen geldige periode). Er staat niets.
 * - `terug`: er ligt er een en `plan_adempauze()` geeft hem terug (0349).
 * - `niet_terug`: er ligt er een, maar de voorraad zit al vol. Dan geeft 0349 hem niet terug, en dat zegt het
 *   formulier vóórdat je drukt.
 *
 * ⚠️ **Eén lezing, en de database levert alle drie de feiten** (naadreview 08-12-2026, code-critic punt 2):
 *    `weekpas_standen()` geeft de voorraad, het maximum en `laatst_verbruikt`, en die laatste slaat sinds 0349 een
 *    teruggegeven pas al over. Een aparte lezing van `week_pass_events` deed dat niet, en zei dan "krijg je terug"
 *    over een pas die al terug was.
 *
 * ⚠️ **"De weekpas", enkelvoud, en `laatst_verbruikt` volstaat.** Een adempauze achteraf begint niet vóór de laatst
 *    gesloten week (`te_ver_terug`, 0330), en een pas ligt alleen op een gesloten, gemiste week. Ligt er een pas in de
 *    periode, dan is het dus de laatst verbruikte.
 *
 * ⚠️ **Een voorspelling, geen grendel.** De database beslist (`plan_adempauze()`, 0349); dit kiest alleen de zin, met
 *    dezelfde voorwaarde (`voorraad < maximum`). `tests/rls/weekpas-teruggave.test.ts` legt die voorwaarde naast de
 *    echte `teruggegeven`, zodat een wijziging in de SQL daar rood wordt. Kan de stand niet gelezen worden, dan staat
 *    er niets: een zin die misschien niet klopt, is erger dan geen zin.
 *
 * ⚠️ **Gekoppeld aan de periode** (code-critic punt 7): `useAsyncMetTerugval` houdt de vorige waarde vast tot de
 *    nieuwe lezing binnen is. Een antwoord over een andere periode telt niet; tot het nieuwe er is, staat er niets.
 */
export type { WeekpasBijAdempauze };

interface Voorspelling {
  readonly sleutel: string;
  readonly uitkomst: WeekpasBijAdempauze;
}

export function useWeekpasVerbruikt(goalId: string, periode: Resultaat<AdempauzePeriode> | null): WeekpasBijAdempauze {
  const van = periode?.ok ? periode.waarde.start.startDate : null;
  const tot = periode?.ok ? periode.waarde.eind.startDate : null;
  const sleutel = `${goalId}|${van ?? ''}|${tot ?? ''}`;

  const voorspelling = useAsyncMetTerugval<Voorspelling | null>(
    van !== null && tot !== null ? () => voorspel(goalId, van, tot, sleutel) : null,
    null,
    [sleutel],
  );
  return van !== null && voorspelling?.sleutel === sleutel ? voorspelling.uitkomst : 'geen';
}

async function voorspel(goalId: string, van: string, tot: string, sleutel: string): Promise<Voorspelling> {
  const stand = (await fetchWeekpasStanden([goalId]).catch(() => null))?.get(goalId);
  return { sleutel, uitkomst: voorspelTeruggave(stand, van, tot) };
}
