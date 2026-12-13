import { t } from '../../shared/i18n';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';

import { achterafDb } from './weekpas-achteraf.tijdelijk';

/**
 * De weekpas achteraf inzetten — QS8-827 (scherm), migratie 0346 (QS8-756, database).
 *
 * ⚠️ **De database beslist alles wat ertoe doet.** Of er een venster is, of er een pas is, of er een weekbelofte op
 *    die week ligt: `zet_weekpas_achteraf_in()` toetst het opnieuw en faalt dicht met `{ok, reason}`. Het aanbod op
 *    Vandaag is de knop, niet de grens; een verlopen venster dat nog op het scherm staat krijgt `buiten_venster`.
 *
 * ⚠️ **Privé.** `open_weekpasvensters()` geeft alleen eigen vensters en een open venster verraadt een gemiste week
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

/** De open vensters per doel-id. Bij meer dan één per doel wint het eerst verlopende. */
export type WeekpasVensters = ReadonlyMap<string, WeekpasVenster>;

/** De RPC achter het aanbod; vóór 0346 bestaat hij niet. ⚠️ De aanroep zelf schrijft de naam letterlijk: `keten:controle` zoekt `.rpc('…')` en ziet een constante niet. */
const VENSTERFUNCTIE = 'open_weekpasvensters';

/**
 * Is dit de fout "deze functie bestaat (nog) niet" voor `open_weekpasvensters`? — QS8-853.
 *
 * ⚠️ **Alleen `PGRST202` én de functienaam in de melding**, dezelfde smalle vorm als `slotUit()` in
 *    `src/shared/aanroeper/index.ts` (QS8-842, M2). Vóór de uitrol van 0346 gaf elke Vandaag-load anders een
 *    Sentry-event, en op de gratis tier verdringt die ruis echte fouten. Elke andere fout (een hapering, `42501`)
 *    blijft gemeld: die betekent dat de functie er is en faalt.
 */
export function rpcOntbreekt(fout: { readonly code?: string; readonly message?: string }): boolean {
  return fout.code === 'PGRST202' && (fout.message ?? '').includes(VENSTERFUNCTIE);
}

/**
 * De open vensters van deze gebruiker, in één verzoek via `open_weekpasvensters()`.
 *
 * ⚠️ De database beslist welke vensters er zijn: alleen eigen vensters waar de inzet nu zou lukken (niet na een
 *    adempauze, niet bij een weekbelofte of keuring, niet als al beschermd, niet zonder voorraad), en de functie
 *    begrenst zelf. Hier valt er niets meer te filteren, alleen te ordenen.
 *
 * ⚠️ **Faalt stil en geeft een lege Map.** Dit is een aanbod bovenop het weekpasblok; een storing hier hoort Vandaag
 *    niet mee te slepen. Vóór de uitrol van 0346 bestaat de tabel niet, en dan is "geen aanbod" precies goed.
 *    Elke andere fout gaat naar `reportError`; de ontbrekende functie niet (QS8-853, zie `rpcOntbreekt()`).
 */
export async function fetchWeekpasVensters(): Promise<WeekpasVensters> {
  const { data, error } = await supabase().rpc('open_weekpasvensters');

  if (error) {
    if (!rpcOntbreekt(error)) reportError(error, 'weekpas.vensters', { sqlstate: error.code });
    return new Map();
  }

  const kaart = new Map<string, WeekpasVenster>();
  for (const rij of [...(data ?? [])].sort((a, b) => a.venster_tot.localeCompare(b.venster_tot))) {
    if (!kaart.has(rij.goal_id)) {
      kaart.set(rij.goal_id, { cycleStart: rij.cycle_start_date, tot: rij.venster_tot });
    }
  }
  return kaart;
}

/** Een gemiste week die nog als adempauze achteraf kan (QS8-874). */
export interface AdempauzeRoute {
  /** `cycle_start_date` van de laatst gesloten week. */
  readonly cycleStart: string;
  /**
   * Geeft de adempauze een weekpas terug? Alleen als er op die week een is verbruikt, hij nog niet terug is, en de
   * voorraad niet al vol is: dezelfde toetsen als `plan_adempauze()` (0356). Een volle voorraad zegt hier `false`.
   */
  readonly pasTerug: boolean;
}

/** De routes per doel-id. Hoogstens één per doel: alleen de laatst gesloten week kan nog (0330). */
export type AdempauzeRoutes = ReadonlyMap<string, AdempauzeRoute>;

/**
 * De gemiste weken die Vandaag nog als adempauze achteraf mag aanbieden — QS8-874, `open_adempauzeroutes()` (0357).
 *
 * ⚠️ **De database beslist welke routes er zijn**, ook buiten het weekpasvenster en zonder voorraad: alleen eigen doelen,
 *    alleen de laatst gesloten week, geen overlap met een pauze, geen weekbelofte, en alleen zolang de reeks nog niet
 *    gevallen is (een verbruikte pas of een open venster). De keuze staat in de kop van 0357.
 *
 * ⚠️ **Faalt stil en geeft een lege Map**, net als `fetchWeekpasVensters()`: een route is een aanbod, geen voorwaarde
 *    om Vandaag te zien. Vóór de uitrol van 0357 bestaat de functie niet, en dan is "geen route" precies goed.
 *
 * ⚠️ **Privé.** Een route verraadt een gemiste week (domeinregel 7); niets hieruit hoort op een groepsscherm.
 */
export async function fetchAdempauzeRoutes(): Promise<AdempauzeRoutes> {
  const { data, error } = await achterafDb().rpc('open_adempauzeroutes');

  if (error) {
    reportError(error, 'adempauze.routes', { sqlstate: error.code });
    return new Map();
  }

  const kaart = new Map<string, AdempauzeRoute>();
  for (const rij of data ?? []) {
    kaart.set(rij.goal_id, { cycleStart: rij.cycle_start_date, pasTerug: rij.pas_terug });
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

/** Weigerredenen waarna een tweede poging niets verandert: het aanbod is dan weg, geen foutmelding. */
const DEFINITIEF = new Set([
  'not_owner',
  'buiten_venster',
  'weekbelofte_op_deze_week',
  'keuring_loopt',
  'al_beschermd',
  'niet_gemist',
  'geen_weekpas',
]);

/** `definitief`: opnieuw proberen helpt niet; het aanbod verdwijnt en de tekst staat er neutraal. */
export type AchterafUitkomst =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly melding: string;
      readonly definitief: boolean;
      /** Zegt de melding dat een adempauze achteraf nog kan? Dan hoort de knop erbij (naadreview 08-12-2026). */
      readonly adempauzeKan: boolean;
    };

/**
 * Zet een weekpas in op een gemiste week binnen het venster.
 *
 * ⚠️ Boekt geen punt: een weekpas beschermt de reeks, niet het punt (domeinregel 10). Vorm van `planAdempauze()`.
 *    Alleen een netwerk- of serverfout en `not_signed_in` zijn tijdelijk; elke andere reden is een oordeel van de
 *    database over die week.
 */
export async function zetWeekpasAchterafIn(goalId: string, cycleStart: string): Promise<AchterafUitkomst> {
  const { data, error } = await supabase().rpc('zet_weekpas_achteraf_in', {
    p_goal_id: goalId,
    p_cycle_start_date: cycleStart,
  });

  if (error) {
    reportError(error, 'weekpas.achteraf', { goal_id: goalId, sqlstate: error.code });
    return { ok: false, melding: t('weekpas.achteraf_mislukt'), definitief: false, adempauzeKan: false };
  }

  const uitkomst = (data ?? {}) as { ok?: boolean; reason?: string };
  if (uitkomst.ok === true) return { ok: true };

  const reden = uitkomst.reason ?? '';
  return {
    ok: false,
    melding: weekpasAchterafMeldingen()[reden] ?? t('weekpas.achteraf_mislukt'),
    definitief: DEFINITIEF.has(reden),
    // ⚠️ Alleen `geen_weekpas` zegt "Een adempauze achteraf kan nog wel." Een melding die dat belooft zonder knop
    //    stuurde de gebruiker naar Doelen om zelf een datum te typen.
    adempauzeKan: reden === 'geen_weekpas',
  };
}
