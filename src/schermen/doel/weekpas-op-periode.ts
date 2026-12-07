import { weekpasVerbruiktIn, type AdempauzePeriode } from '@/modules/goals';
import type { Resultaat } from '@/shared/api';
import { useAsyncMetTerugval } from '@/shared/ui';

/**
 * Ligt er een verbruikte weekpas op de weken van deze adempauze? — QS8-848, optie A deel 1.
 *
 * ⚠️ **Een waarschuwing, geen grendel.** Een adempauze op zo'n week geeft de pas niet terug; het formulier zegt dat
 *    vóórdat je drukt ("De weekpas voor die week komt niet terug."). Zonder geldige periode is er niets te vragen en
 *    is het antwoord `false`.
 *
 * ⚠️ Leest alleen eigen rijen (RLS op `week_pass_events`). De weken komen uit `periodeUitDatums()`, dus uit
 *    `shared/time` (correctheidsregel 7); hier wordt niets uitgerekend.
 */
export function useWeekpasVerbruikt(goalId: string, periode: Resultaat<AdempauzePeriode> | null): boolean {
  const van = periode?.ok ? periode.waarde.start.startDate : null;
  const tot = periode?.ok ? periode.waarde.eind.startDate : null;

  const verbruikt = useAsyncMetTerugval(
    van !== null && tot !== null ? () => weekpasVerbruiktIn(goalId, van, tot) : null,
    false,
    [goalId, van, tot],
  );
  return van !== null && verbruikt;
}
