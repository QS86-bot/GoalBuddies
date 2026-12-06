import { t } from '../../shared/i18n';

import { reportError } from '../../lib/observability';
import { now } from '../../shared/time';

import { achterafDb } from './weekpas-achteraf.tijdelijk';
import type { Resultaat } from './weekly';

/**
 * De weekpas achteraf inzetten — QS8-827 (scherm), migratie 0346 (QS8-756, database).
 *
 * ⚠️ **De database beslist alles wat ertoe doet.** Of er een venster is, of er een pas is, of er een weekbelofte op
 *    die week ligt: `zet_weekpas_achteraf_in()` toetst het opnieuw en faalt dicht met `{ok, reason}`. Het aanbod op
 *    Vandaag is de knop, niet de grens; een verlopen venster dat nog op het scherm staat krijgt `buiten_venster`.
 *
 * ⚠️ **Privé.** `weekpas_vensters` is alleen voor de eigenaar leesbaar en een open venster verraadt een gemiste week
 *    (domeinregel 7). Niets hieruit gaat naar een groepsscherm, en er is geen systeembericht (besluit ⚑6/7a).
 *
 * ⚠️ **Geen weekrekenwerk.** De 48 uur zijn een duur vanaf een gebeurtenis en staan als `venster_tot` in de database;
 *    hier wordt alleen `venster_tot` met de klok vergeleken (correctheidsregel 7 blijft bij `shared/time`).
 */

/** Het open achteraf-venster van één doel: welke week er nog beschermd kan worden, en tot wanneer. */
export interface WeekpasVenster {
  /** `cycle_start_date` van de gemiste week, zoals de database hem bewaart. */
  readonly cycleStart: string;
  /** `venster_tot` als tijdstempel (UTC), voor `toonMoment()`. */
  readonly tot: string;
}

/** Hoeveel doelen er hoogstens een open venster kunnen hebben: een gebruiker heeft er maar een handvol. */
const MAX_VENSTERS = 200;

/** De open vensters per doel-id. Bij meer dan één per doel wint het eerst verlopende. */
export type WeekpasVensters = ReadonlyMap<string, WeekpasVenster>;

/**
 * De open vensters van deze gebruiker, in één verzoek.
 *
 * ⚠️ **Faalt stil en geeft een lege Map.** Dit is een aanbod bovenop het weekpasblok; een storing hier hoort Vandaag
 *    niet mee te slepen. Vóór de uitrol van 0346 bestaat de tabel niet, en dan is "geen aanbod" precies goed.
 *    De fout gaat wel naar `reportError`.
 */
export async function fetchWeekpasVensters(userId: string): Promise<WeekpasVensters> {
  const { data, error } = await achterafDb()
    .from('weekpas_vensters')
    .select('goal_id, cycle_start_date, venster_tot')
    .eq('user_id', userId)
    .is('herberekend_op', null)
    .gt('venster_tot', now().toISOString())
    .order('venster_tot')
    .limit(MAX_VENSTERS);

  if (error) {
    reportError(error, 'weekpas.vensters', { sqlstate: error.code });
    return new Map();
  }

  const kaart = new Map<string, WeekpasVenster>();
  for (const rij of data ?? []) {
    if (!kaart.has(rij.goal_id)) {
      kaart.set(rij.goal_id, { cycleStart: rij.cycle_start_date, tot: rij.venster_tot });
    }
  }
  return kaart;
}

/**
 * De tekst bij elke weigerreden van `zet_weekpas_achteraf_in()`.
 *
 * ⚠️ **Een functie en geen constante** (QS8-115): `t()` leest de taal op het moment van aanroepen.
 *    `tests/beloftes/weekpas-achteraf-redenen.test.ts` legt de sleutels naast de redenen in de laatste definitie.
 *
 * ⚠️ Elke tekst is rustig en zonder schuld: wie hier komt, heeft net een week niet gehaald.
 */
export function weekpasAchterafMeldingen(): Readonly<Record<string, string>> {
  return {
    not_signed_in: t('weekpas.achteraf_niet_ingelogd'),
    not_owner: t('doel.niet_van_jou'),
    buiten_venster: t('weekpas.achteraf_buiten_venster'),
    weekbelofte_op_deze_week: t('weekpas.achteraf_weekbelofte'),
    keuring_loopt: t('weekpas.achteraf_keuring_loopt'),
    al_beschermd: t('weekpas.achteraf_week_al_gedekt'),
    niet_gemist: t('weekpas.achteraf_niet_gemist'),
    geen_weekpas: t('weekpas.achteraf_geen_weekpas'),
  };
}

/**
 * Zet een weekpas in op een gemiste week binnen het venster.
 *
 * ⚠️ Boekt geen punt: een weekpas beschermt de reeks, niet het punt (domeinregel 10). Vorm van `planAdempauze()`.
 */
export async function zetWeekpasAchterafIn(goalId: string, cycleStart: string): Promise<Resultaat<true>> {
  const { data, error } = await achterafDb().rpc('zet_weekpas_achteraf_in', {
    p_goal_id: goalId,
    p_cycle_start_date: cycleStart,
  });

  if (error) {
    reportError(error, 'weekpas.achteraf', { goal_id: goalId, sqlstate: error.code });
    return { ok: false, melding: t('weekpas.achteraf_mislukt') };
  }

  const uitkomst = (data ?? {}) as { ok?: boolean; reason?: string };
  if (uitkomst.ok !== true) {
    const reden = uitkomst.reason ?? '';
    return { ok: false, melding: weekpasAchterafMeldingen()[reden] ?? t('weekpas.achteraf_mislukt') };
  }

  return { ok: true, waarde: true };
}
