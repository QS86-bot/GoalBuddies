import { t } from '../../shared/i18n';

import type { AiToestemming, MET_TOESTEMMING } from '../../shared/aitoestemming';
import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';

/**
 * De Doelcoach vanaf de clientkant — QS8-38, QS8-42.
 *
 * ⚠️ **Nooit synchroon in de request** (CLAUDE.md correctheidsregel 8). Een
 *    AI-call duurt hier ongeveer twintig seconden — gemeten, niet geschat — en
 *    dat past in geen enkel verzoek dat een gebruiker afwacht. Het pad is
 *    daarom: `vraag_ai_job()` zet een rij klaar, de Edge Function werkt hem af,
 *    en dit scherm kijkt tot hij klaar is.
 *
 * ⚠️ **De API-sleutel staat nooit aan deze kant.** `doelcoach` leest hem uit de
 *    Supabase-secrets; de client stuurt alleen een job-id mee, met zijn eigen
 *    JWT. De functie controleert daarna zelf of die job van deze gebruiker is.
 *
 * ⚠️ Elke AI-call kost geld (onwrikbare regel 6). De poort telt, dedupliceert en
 *    cachet: tien jobs per dag, dezelfde vraag binnen een dag wordt hergebruikt,
 *    en een vraag die al draait levert dezelfde job op in plaats van een tweede.
 *    Dat zit allemaal in `vraag_ai_job()` en niet hier — een limiet in de client
 *    is een suggestie.
 */

// ⚠️ De statuslijst woont in een bestand dat de client niet importeert, zodat
//    een test hem kan lezen zonder React Native mee te trekken. Zie
//    `job-schemas.ts`.
import type { JobStatus } from './job-schemas';

export interface JobVerwijzing {
  readonly jobId: string;
  /** Bestond deze job al? Dan is hij klaar, bezig, of hij wacht nog: zie `startAlsHijWacht()`. */
  readonly hergebruikt: boolean;
}

export type Uitkomst<T> = { ok: true; waarde: T } | { ok: false; melding: string };

/**
 * Zet een aanvraag klaar. Geeft de job terug, niet het antwoord.
 *
 * ⚠️ De invoer wordt gehasht en gebruikt als cachesleutel. Twee keer dezelfde
 *    vraag binnen een dag kost dus één AI-call — maar dat betekent ook dat
 *    "opnieuw genereren" met identieke invoer hetzelfde antwoord teruggeeft.
 *    Voor QS8-40 hoort daar iets in de invoer te variëren.
 */
/**
 * Vraagt de coach om één tip bij een mijlpaal — QS8-137.
 *
 * ⚠️ **Eén keer per mijlpaal en niet één keer per week.** Dat is een harde
 *    randvoorwaarde van het issue (onwrikbare regel 6: bij 100k gebruikers is
 *    "per gebruiker per week" 100k calls per week). Het slot zit niet hier maar
 *    in de database: `milestone_tips` heeft `milestone_id` als primaire sleutel
 *    en de Edge Function schrijft met `on conflict do nothing`. Deze functie
 *    hoort alleen aangeroepen te worden als er nog geen tip is.
 */
export async function vraagMijlpaalTip(
  goalId: string,
  milestoneId: string,
): Promise<Uitkomst<JobVerwijzing>> {
  // ⚠️ **Precies één sleutel, en dat is geen zuinigheid.** `vraag_ai_job()`
  //    weigert sinds migratie 0103 elke andere invoer voor dit soort job: zou de
  //    client de doeltitel en de mijlpaaltekst meesturen, dan stuurt hij
  //    feitelijk de prompt, en dan is het dagquotum een formaliteit. De Edge
  //    Function haalt die teksten zelf op.
  return vraagJob('milestone_tip', goalId, { milestone_id: milestoneId });
}

/**
 * De toestemming bij een aanvraag over een bestaand doel — QS8-974. `null` betekent: het bewaarde antwoord vraagt er geen.
 *
 * ⚠️ Verplicht en zonder standaard, zodat elke aanroeper erover moet nadenken. Met `null` bij een gevoelig doel weigert de Edge
 *    Function; die leest het antwoord zelf.
 */
export type DoelToestemming = typeof MET_TOESTEMMING | null;

/** ⚠️ Zonder toestemming geen veld: zo houdt een gewoon doel dezelfde cachesleutel. */
function metToestemming(invoer: Record<string, unknown>, toestemming: DoelToestemming): Record<string, unknown> {
  return toestemming === null ? invoer : { ...invoer, toestemming };
}

export async function vraagWeekdoelen(
  goalId: string,
  invoer: Record<string, unknown>,
  toestemming: DoelToestemming,
): Promise<Uitkomst<JobVerwijzing>> {
  return vraagJob('weekly_goals', goalId, metToestemming(invoer, toestemming));
}

/**
 * Vraagt de coach om mijlpalen voor een heel doel — QS8-38.
 */
export async function vraagMijlpalen(
  goalId: string,
  invoer: Record<string, unknown>,
  toestemming: DoelToestemming,
): Promise<Uitkomst<JobVerwijzing>> {
  return vraagJob('milestones', goalId, metToestemming(invoer, toestemming));
}

/**
 * Vraagt de coach om een compleet plan uit één zin — QS8-201.
 *
 * ⚠️ **`null` als doel, en dat is het hele punt van deze soort.** Bij de andere
 *    drie bestaat het doel al en is de vraag "help me hiermee verder". Hier
 *    bestaat het nog niet: dit is de vraag waaruit het doel ontstaat. De poort
 *    slaat zijn eigendomscontrole over bij een NULL (`if p_goal_id is not null
 *    and not exists ...`), en `ai_jobs_select` staat op `user_id`, dus de
 *    aanvrager kan zijn eigen job gewoon ophalen. Allebei nagemeten vóór 0136.
 *
 * ⚠️ **Eén call en niet drie.** Titel, categorie, identiteitszin, mijlpalen én
 *    het eerste weekdoel komen uit hetzelfde antwoord. Drie losse jobs zouden
 *    drie plekken uit het dagquotum van tien kosten, drie wachttijden, en drie
 *    kansen dat er één faalt.
 *
 * ⚠️ Dezelfde zin met dezelfde datum binnen een dag geeft hetzelfde plan terug
 *    uit de cache (`hergebruikt: true`). Dat is goedkoop en snel, maar het
 *    betekent dat "genereer opnieuw" met identieke invoer geen nieuw plan
 *    oplevert — zie de kop van migratie 0136.
 *
 * ⚠️ **`toestemming` is verplicht en heeft geen standaard** (QS8-965). Eerst de vraag of het doel over gezondheid of
 *    een verslaving gaat, dan pas deze aanroep. De Edge Function weigert een plan-job zonder dit veld.
 */
export async function vraagPlan(
  zin: string,
  streefdatum: string,
  toestemming: AiToestemming,
): Promise<Uitkomst<JobVerwijzing>> {
  return vraagJob('plan', null, { zin, streefdatum, toestemming });
}

/**
 * De gedeelde helft van `vraagMijlpalen()` en `vraagWeekdoelen()`.
 *
 * ⚠️ **`kind` is geen parameter van de publieke rand, en dat is met opzet.** Zou
 *    een aanroeper het kind mogen kiezen, dan is het iets dat een scherm bepaalt
 *    in plaats van iets dat bij de vraag hoort — en dan is er ook geen plek meer
 *    om per soort een andere melding te geven. Twee smalle functies naar buiten,
 *    één brede naar binnen.
 */
async function vraagJob(
  kind: 'milestones' | 'weekly_goals' | 'milestone_tip' | 'plan',
  goalId: string | null,
  invoer: Record<string, unknown>,
): Promise<Uitkomst<JobVerwijzing>> {
  const { data, error } = await supabase().rpc('vraag_ai_job', {
    p_kind: kind,
    // ⚠️ **Hier stond een cast, en die is sinds QS8-569 de laag eronder.**
    //    `vraag_ai_job(p_kind text, p_goal_id uuid, p_input jsonb)` accepteert
    //    NULL en gaat er expliciet mee om (`if p_goal_id is not null and not
    //    exists ...`); dat is wat `plan` sinds 0136 gebruikt, want daar bestaat
    //    het doel nog niet. Supabase' typegenerator kan aan een RPC-argument
    //    niet zien of het nullable is en schrijft overal `string`.
    //
    //    ⚠️ De reden die hier stond — *niet oplossen door `database.types.ts`
    //    met de hand bij te werken, want de volgende `npm run types:db` gooit
    //    het weg* — staat er nog steeds, alleen niet meer als cast per
    //    aanroepplek. `src/lib/database.types.correcties.ts` zegt het één keer,
    //    met de meting erbij, en `tests/beloftes/typecorrecties.test.ts` wordt
    //    rood zodra de correctie overbodig wordt. 📏 Dat er iets anders nodig
    //    was dan een comment, is gemeten: deze regel stond er sinds 0136 en er
    //    kwamen in `database.types.ts` tóch veertien handgeschreven correcties bij.
    p_goal_id: goalId,
    p_input: invoer as never,
  });

  if (error) {
    reportError(error, 'ai.vraag', { goal_id: goalId, kind });
    return { ok: false, melding: t('coach.starten_mislukt') };
  }

  const uit = (data ?? {}) as {
    ok?: boolean;
    job_id?: string;
    hergebruikt?: boolean;
    reason?: string;
  };

  if (uit.ok !== true || uit.job_id === undefined) {
    return { ok: false, melding: aanvraagMelding(uit.reason) };
  }

  return { ok: true, waarde: { jobId: uit.job_id, hergebruikt: uit.hergebruikt === true } };
}

function aanvraagMelding(reden: string | undefined): string {
  switch (reden) {
    case 'quota_reached':
      // ⚠️ **Deze zin noemt sinds 0182 geen getal meer, en dat is de reparatie
      //    en niet een verschraling.** Hij gaf het dagplafond door dat de database
      //    meestuurde — tien — zodat de tekst niet de tweede plek werd waar dat
      //    getal stond. Maar de poort weegt nu dollarcent: wie grote prompts
      //    stuurt loopt bij drie jobs tegen dezelfde muur als een ander bij tien.
      //    Elk getal in deze zin zou dus voor de één kloppen en voor de ander
      //    liegen, en een terugvalwaarde (`?? 10`) zou dezelfde leugen zijn met
      //    een nettere oorzaak. Geen getal is hier het enige dat altijd waar is,
      //    én het houdt de oorspronkelijke reden overeind: het plafond staat
      //    nergens in de app. Wie de cijfers wil, leest `ai_verbruik()`.
      //    Zie QS8-296.
      //
      // ⚠️ Stond tot 25-08-2026 als kale zin in dit bestand, vijf regels naast de
      //    `t()`-aanroepen eronder — en `tekst:controle` zag hem niet, want een
      //    `return` van een zin viel buiten élke heuristiek. Zie QS8-115.
      return t('coach.daglimiet');
    case 'not_your_goal':
      return t('coach.niet_jouw_doel');
    // ⚠️ Een eigen melding en niet de generieke, want dit is het enige geval dat
    //    de gebruiker zélf kan oplossen: hij heeft te veel tekst meegestuurd.
    //    Het getal noemen we niet — de grens staat in `ai_invoer_max()` en dat is
    //    de enige plek waar hij hoort te staan (zie 0120).
    case 'invoer_te_groot':
      return t('coach.invoer_te_groot');
    case 'not_signed_in':
      return t('coach.niet_ingelogd');
    default:
      return t('coach.starten_mislukt');
  }
}

/**
 * Roept de Edge Function aan die de job afwerkt.
 *
 * ⚠️ Geeft geen antwoord terug — alleen of het afwerken gestart en geslaagd is.
 *    Het resultaat lees je uit de job zelf, want de functie schrijft het daar
 *    weg. Zo is een onderbroken verbinding niet hetzelfde als een verloren
 *    antwoord: de job staat er nog.
 *
 * @uitkomst-optioneel De aanroeper mag deze uitkomst laten vallen: hij gaat
 *    daarna met `kijk()` de job zelf bevragen, en die onderscheidt `done` van
 *    `failed` en meldt het aan de gebruiker. Mislukt de aanroep hier, dan blijft
 *    de job staan en loopt `kijk()` af op `coach.te_lang` — er verdwijnt dus
 *    niets stil. Dit is de enige vrijstelling in dit project; de grendel in
 *    `tests/beloftes/uitkomst-niet-weggooien.test.ts` somt ze op en wordt rood
 *    zodra er een tweede bij komt.
 */
export async function werkJobAf(jobId: string): Promise<Uitkomst<true>> {
  const { error } = await supabase().functions.invoke('doelcoach', {
    body: { job_id: jobId },
  });

  if (error) {
    reportError(error, 'ai.afwerken', { job_id: jobId });
    return { ok: false, melding: t('coach.afronden_mislukt') };
  }

  return { ok: true, waarde: true };
}

export interface Job {
  readonly id: string;
  readonly status: JobStatus;
  readonly output: unknown;
  readonly error: string | null;
}

/** Leest de stand van één job. */
export async function fetchJob(jobId: string): Promise<Job | null> {
  const { data, error } = await supabase()
    .from('ai_jobs')
    .select('id, status, output, error')
    .eq('id', jobId)
    .maybeSingle();

  if (error) {
    reportError(error, 'ai.job', { job_id: jobId });
    return null;
  }

  return data === null
    ? null
    : { id: data.id, status: data.status as JobStatus, output: data.output, error: data.error };
}

/**
 * Zet een aangevraagde job aan het werk, ook als hij nog stond te wachten — QS8-1005.
 *
 * ⚠️ `hergebruikt` betekent niet "al klaar". Viel de verbinding weg tussen aanvragen
 *    en starten, dan staat de job nog op `queued` en geeft dezelfde vraag hem terug.
 *    Starten we hem dan niet, dan wacht de gebruiker op iets dat nooit begint.
 *
 * ⚠️ Twee keer starten kost niet twee keer geld: de Doelcoach claimt een job één keer.
 *    Is de stand niet te lezen, dan proberen we het daarom gewoon. Een job die loopt
 *    of klaar is, laten we met rust, want die wijst de Doelcoach af met een 409.
 *
 * ⚠️ Na een uur geeft `vraag_ai_job()` een vastgelopen job niet meer terug (0400).
 */
export async function startAlsHijWacht(aanvraag: JobVerwijzing): Promise<void> {
  if (aanvraag.hergebruikt) {
    const job = await fetchJob(aanvraag.jobId);
    if (job !== null && job.status !== 'queued') return;
  }
  await werkJobAf(aanvraag.jobId);
}
