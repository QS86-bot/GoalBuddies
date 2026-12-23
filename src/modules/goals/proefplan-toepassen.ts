import type { Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';
import { localDateIn, now, type UserClock } from '../../shared/time';

import { maakDoel } from './api';
import { maakProefplan, type ProefplanInvoer, type ProefWeek } from './proefplan';
import type { Categorie } from './schemas';
import { maakWeekdoel } from './weekly';
import { maakWeekplan } from './weekplan';

/** De tekst van een week, dezelfde als op het proefscherm. */
export function plafondTekst(w: ProefWeek): string {
  return w.plafondDagen === 1 ? t('proefplan.dag_een') : t('proefplan.dagen', { aantal: w.plafondDagen });
}
export function vloerTekst(w: ProefWeek): string {
  return w.vloerDagen === 1 ? t('proefplan.dag_een') : t('proefplan.dagen', { aantal: w.vloerDagen });
}

export interface ToegepastProefplan {
  readonly goalId: string;
  /** Staan alle vier de weken er? */
  readonly volledig: boolean;
}

/**
 * Maakt van een meegenomen proefplan een gewoon doel — QS8-952: week 1 is het weekdoel van deze week, week 2 tot en
 * met 4 zijn stappen in het weekplan.
 *
 * ⚠️ Geen transactie, om dezelfde reden als `pasPlanToe()`: een doel zonder weekplan is een geldige toestand, en
 *    `volledig` zegt eerlijk wat er staat.
 */
export async function maakDoelVanProefplan(
  userId: string,
  invoer: ProefplanInvoer,
  keuze: { readonly categorie: Categorie; readonly datum: string },
  klok: UserClock,
): Promise<Resultaat<ToegepastProefplan>> {
  const doel = await maakDoel(
    userId,
    { title: invoer.doel, description: null, category: keuze.categorie, target_date: keuze.datum, identity_statement: null, available_hours_per_week: null },
    localDateIn(klok.tz, now()),
  );
  if (!doel.ok) return doel;

  const goalId = doel.waarde.id;
  const [eerste, ...rest] = maakProefplan(invoer).weken.map((w) => ({
    title: invoer.doel,
    floor_text: vloerTekst(w),
    ceiling_text: plafondTekst(w),
    // ⚠️ De dagen staan in de tekst; het doel krijgt geen ritme mee, dus de stap draagt geen eigen dagen (QS8-990, batch M).
    floor_days: null,
    ceiling_days: null,
  }));
  if (eerste === undefined) return { ok: true, waarde: { goalId, volledig: false } };

  const week1 = await maakWeekdoel(klok, { goal_id: goalId, milestone_id: null, ...eerste });
  const daarna = await maakWeekplan(goalId, null, rest, false);
  return { ok: true, waarde: { goalId, volledig: week1.ok && daarna.ok } };
}
