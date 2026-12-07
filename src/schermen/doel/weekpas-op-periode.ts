import { fetchWeekpasStanden, weekpasVerbruiktIn, type AdempauzePeriode } from '@/modules/goals';
import type { Resultaat } from '@/shared/api';
import { useAsyncMetTerugval } from '@/shared/ui';

/**
 * Wat er met een verbruikte weekpas gebeurt als je een adempauze over die week legt — QS8-848 en QS8-861.
 *
 * - `geen`: er ligt geen verbruikte pas op deze weken (of er is nog geen geldige periode). Er staat niets.
 * - `terug`: er ligt er een en `plan_adempauze()` geeft hem terug (0349).
 * - `niet_terug`: er ligt er een, maar de voorraad zit al vol. Dan geeft 0349 hem niet terug, en dat zegt het
 *   formulier vóórdat je drukt.
 *
 * ⚠️ **Een voorspelling, geen grendel.** De database beslist (`plan_adempauze()`, 0349); dit kiest alleen de zin.
 *    Het hangt aan dezelfde voorwaarde als de functie: `voorraad < maximum`. Kan de stand niet gelezen worden, dan
 *    staat er niets: een zin die misschien niet klopt, is erger dan geen zin.
 *
 * ⚠️ Leest alleen eigen rijen (RLS op `week_pass_events`, en `weekpas_standen()` alleen voor de eigenaar). De weken
 *    komen uit `periodeUitDatums()`, dus uit `shared/time` (correctheidsregel 7).
 */
export type WeekpasBijAdempauze = 'geen' | 'terug' | 'niet_terug';

export function useWeekpasVerbruikt(goalId: string, periode: Resultaat<AdempauzePeriode> | null): WeekpasBijAdempauze {
  const van = periode?.ok ? periode.waarde.start.startDate : null;
  const tot = periode?.ok ? periode.waarde.eind.startDate : null;

  const uitkomst = useAsyncMetTerugval<WeekpasBijAdempauze>(
    van !== null && tot !== null ? () => voorspel(goalId, van, tot) : null,
    'geen',
    [goalId, van, tot],
  );
  return van === null ? 'geen' : uitkomst;
}

async function voorspel(goalId: string, van: string, tot: string): Promise<WeekpasBijAdempauze> {
  if (!(await weekpasVerbruiktIn(goalId, van, tot))) return 'geen';

  const stand = (await fetchWeekpasStanden([goalId]).catch(() => null))?.get(goalId);
  if (stand === undefined) return 'geen';
  return stand.voorraad < stand.maximum ? 'terug' : 'niet_terug';
}
