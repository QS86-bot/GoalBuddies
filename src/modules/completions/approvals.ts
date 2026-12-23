import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import type { Database } from '../../lib/database.types';
import { reportError } from '../../lib/observability';
import { eigenKanaal, gedeeldAbonnement } from '../../lib/realtime';
import { supabase } from '../../lib/supabase';
import { t } from '../../shared/i18n';
import { schoneVrijeTekst } from '../../shared/tekst';

// ⚠️ Rechtstreeks uit `auth/avatar.ts` en niet via de barrel, met één reden op
//    één plek: `docs/decisions/2026-09-11-een-kiezer-is-geen-ui.md` §5.
import { metGetekendeAvatars } from '../auth/avatar';

import {
  metGetekendeBewijsfotos,
  uploadBewijsfoto,
  verwijderBewijsfoto,
} from './bewijsfoto';
import { invoerfout, type Resultaat, type RpcRij } from '../../shared/api';

import { IDS_PER_VERZOEK } from '../../shared/idlijst';
import { INTREKVENSTER_MINUTEN, oordeelSchema, type OordeelInvoer } from './approval-schemas';

export { INTREKVENSTER_MINUTEN };

// ⚠️ Opnieuw geëxporteerd zodat de aanroepers via `modules/<naam>/index.ts`
//    ongemoeid blijven. De definitie staat sinds 25-08-2026 in `shared/api`;
//    hij stond hiervoor zeven keer woordelijk in deze codebase.
export type { Resultaat };

/**
 * Peer-goedkeuring — EPIC 6.
 *
 * ⚠️ Domeinregel 3: dit is een autorisatiegrens, geen werkstroom. Alleen een lid
 *    van dezelfde buddy-groep mag een voltooiing goedkeuren, en nooit zichzelf.
 *    Dat staat in een CHECK op `completion_approvals` (`approver_id <>
 *    subject_id`), in de INSERT-policy én in een trigger die `subject_id` vult.
 *    Niets hier in dit bestand is de bescherming — dit is de knop.
 *
 * ⚠️ "Vertel me meer" is geen afwijzing. De PRD noemde het "request changes", en
 *    dat woord maakt van een vraag een oordeel. De meeste ongemakkelijke
 *    gevallen zijn geen fraude maar onduidelijkheid, dus de twee acties zijn
 *    gelijkwaardig — ook in de punten: allebei leveren ze de beoordelaar
 *    hetzelfde op (6.6), want anders is doorvragen duurder dan wegkijken.
 */


/** Een voltooiing die op jouw oordeel wacht, uit `openstaande_beoordelingen()`. */
export interface TeBeoordelen {
  readonly completion_id: string;
  readonly weekly_goal_id: string;
  readonly group_id: string;
  readonly owner_id: string;
  readonly owner_name: string;
  readonly owner_avatar: string | null;
  readonly goal_title: string;
  readonly weekly_title: string;
  readonly floor_text: string | null;
  readonly ceiling_text: string | null;
  readonly achieved_level: string;
  readonly note: string | null;
  /**
   * De **ondertekende** URL van het bewijs, of `null` — QS8-391.
   *
   * ⚠️ De RPC geeft hier een opslagpad terug; `fetchBeoordelingen()` vervangt dat
   *    door een ondertekende URL vóór de rij het scherm bereikt. Wat niet
   *    getekend kon worden, wordt `null`. Zie `metGetekendeBewijsfotos()`.
   */
  readonly attachment_url: string | null;
  /**
   * ⚠️ Sinds 0420 (QS8-969) **het begin van de week** (`cycle_start_date`) en niet meer het indienmoment: dat
   *    tijdstip leest de beoordelaar niet meer. De naam is die van de RPC-kolom; de volgorde en de cursor kloppen.
   */
  readonly submitted_at: string;
  /**
   * ⚠️ **Hoeveel bevestigingen deze week al heeft en er nodig zijn, in de groep
   *    waarlangs jij kijkt** — QS8-65. Zonder deze twee is een meerderheidsregel
   *    onzichtbaar: je bevestigt, de rij verdwijnt uit je lijst, en het weekdoel
   *    blijft `pending` zonder dat iemand vertelt dat dat klopt.
   *
   *    Ze komen uit `openstaande_beoordelingen()` en worden hier niet uitgerekend.
   *    De drempel is bevroren bij het indienen; alleen de database kent hem.
   */
  readonly approvals_done: number;
  readonly approvals_required: number;
}

/**
 * Waar de volgende pagina begint — 0125.
 *
 * ⚠️ **Een waarde en geen plek, en dat is het hele punt.** De rij waar deze
 *    cursor naar wijst mag verdwijnen; `(submitted_at, id) >` blijft dan een
 *    geldige vergelijking. Een `offset` verwijst naar een plek in een lijst die
 *    onder je handen korter wordt, en op dit scherm maak je hem zelf korter door
 *    goed te keuren.
 */
export interface Cursor {
  readonly at: string;
  readonly id: string;
}

export interface Wachtrij {
  readonly rijen: readonly TeBeoordelen[];
  readonly totaal: number;
  readonly meer: boolean;
  /**
   * De cursor waarmee je de vólgende pagina opvraagt, of `null` als er niets
   * meer achter zit.
   */
  readonly cursor: Cursor | null;
}

/**
 * ⚠️ Afgeleid van het gegenereerde type, met nullability erbij. Kolommen van een
 *    set-returning functie komen nooit als nullable uit de generator, terwijl de
 *    left joins en de nullable kolommen ze wel degelijk leeg kunnen laten.
 *    Hernoemt iemand een kolom in SQL, dan breekt de build hier.
 */
type RpcWachtrijRij = Database['public']['Functions']['openstaande_beoordelingen']['Returns'][number];
type WachtrijRij = RpcRij<RpcWachtrijRij>;

function naarTeBeoordelen(rij: WachtrijRij): TeBeoordelen | null {
  if (
    typeof rij.completion_id !== 'string' ||
    typeof rij.weekly_goal_id !== 'string' ||
    typeof rij.group_id !== 'string' ||
    typeof rij.owner_id !== 'string'
  ) {
    reportError(new Error('Onvolledige rij uit openstaande_beoordelingen'), 'approvals.parse');
    return null;
  }

  return {
    completion_id: rij.completion_id,
    weekly_goal_id: rij.weekly_goal_id,
    group_id: rij.group_id,
    owner_id: rij.owner_id,
    owner_name: rij.owner_name ?? t('beoordeling.een_buddy'),
    owner_avatar: rij.owner_avatar,
    goal_title: rij.goal_title ?? '',
    weekly_title: rij.weekly_title ?? '',
    floor_text: rij.floor_text,
    ceiling_text: rij.ceiling_text,
    achieved_level: rij.achieved_level ?? 'ceiling',
    note: rij.note,
    attachment_url: rij.attachment_url ?? null,
    submitted_at: rij.submitted_at ?? '',
    // ⚠️ Terugval op 0 en 1 — dat is de stand van vóór QS8-65 en de enige die
    //    niets belooft: "0 van de 1" leest als "nog niemand", en dat klopt altijd.
    approvals_done: rij.approvals_done ?? 0,
    approvals_required: rij.approvals_required ?? 1,
  };
}

export const PER_PAGINA = 20;

/**
 * Wat er op jouw oordeel wacht — QS8-62.
 *
 * ⚠️ Eén aanroep voor de hele lijst, met de indiener, het weekdoel én het bewijs
 *    erin. Dat is een acceptatiecriterium: "melding bevat het weekdoel én het
 *    bewijs, zodat beoordelen direct kan". Een lijst met alleen namen zou per
 *    regel een tweede verzoek kosten, en dan is beoordelen twee tikken en een
 *    wachttijd.
 */
export async function fetchBeoordelingen(
  opties: { readonly na?: Cursor | null } = {},
): Promise<Wachtrij> {
  const na = opties.na ?? null;

  // ⚠️ **Beide cursorwaarden of geen van beide, en dat staat hier als vórm.**
  //    De functie behandelt een half ingevulde cursor als "geen cursor" (0125),
  //    maar dat is de tweede grendel. Deze is de eerste: er is geen tak waarin
  //    er één van de twee meegaat, dus de fout is hier niet te máken.
  //
  //    Zonder cursor gaan de parameters er helemaal áf in plaats van als `null`
  //    mee. Dat is dezelfde uitkomst — de functie heeft `default null` — en het
  //    is de vorm die het gegenereerde type toestaat, dus een hernoemde
  //    parameter breekt hier de build.
  const argumenten =
    na === null
      ? { p_limit: PER_PAGINA }
      : { p_limit: PER_PAGINA, p_na_at: na.at, p_na_id: na.id };

  const { data, error } = await supabase().rpc('openstaande_beoordelingen', argumenten);

  if (error) {
    reportError(error, 'approvals.queue');
    throw new Error(t('beoordeling.laden_mislukt'));
  }

  const ruw = (data ?? []) as readonly WachtrijRij[];
  // ⚠️ Twee ondertekenronden voor de héle pagina, nooit één per rij. Twintig
  //    openstaande beoordelingen is precies de schaal waarop een N+1 pijn doet
  //    (schaalbaarheidsregel 12). Twee buckets, dus twee ronden — dat is er één
  //    per bucket en niet één per foto.
  const metAvatars = await metGetekendeAvatars(
    ruw.map(naarTeBeoordelen).filter((r): r is TeBeoordelen => r !== null),
    'owner_avatar',
  );
  const rijen = await metGetekendeBewijsfotos(metAvatars, 'attachment_url');
  const overgeslagen = ruw.length - rijen.length;
  const totaal = Math.max(0, (ruw[0]?.total_open ?? rijen.length) - overgeslagen);

  return { rijen, totaal, meer: ruw.length === PER_PAGINA, cursor: volgendeCursor(ruw) };
}

/**
 * De cursor voor de volgende pagina, uit de laatste rij die de server stuurde.
 *
 * ⚠️ **Uit `ruw` en niet uit `rijen`, en dat verschil is een vastloper.** Een rij
 *    die `naarTeBeoordelen()` niet kan lezen valt uit `rijen` weg. Zou de cursor
 *    daaruit komen, dan is de laatste bruikbare rij de grens, komt de onleesbare
 *    rij bij de volgende pagina weer mee, valt daar weer weg — en blijf je "meer
 *    laden" indrukken op dezelfde pagina. Uit `ruw` schuift hij er definitief
 *    langs, precies één keer gemeld door `reportError`.
 *
 * ⚠️ **En daarom kijkt hij naar de láátste rij en niet naar de laatste
 *    bruíkbare.** De eerste versie hiervan zocht terug tot een rij die allebei de
 *    waarden had, en dat is exact de lus hierboven met een extra stap ertussen —
 *    de eigen test ving hem meteen. Twee van de vier eisen van
 *    `naarTeBeoordelen()` gaan bovendien niet over deze twee kolommen, dus een
 *    rij die om een ándere reden afvalt levert nog steeds een geldige cursor.
 *
 * ⚠️ **Kan de laatste rij zélf geen cursor leveren, dan is er geen cursor.** Het
 *    bladeren stopt dan, en dat is de goede kant om op te leunen: `completion_id`
 *    is een primaire sleutel en `submitted_at` (sinds 0420 de weekstart) is nooit leeg, dus dit kán
 *    alleen als de functie iets anders gaat teruggeven dan haar handtekening
 *    zegt. Doorgaan zou betekenen dat je gokt waar je bent.
 *
 * ⚠️ **`meer` is voortaan "er kwam een volle pagina terug" en geen rekensom.**
 *    Het was `offset + opgehaald < totaal`, en juist die klopt niet zodra er
 *    tussendoor iets verdwijnt: het totaal daalt, de teller niet. Een volle
 *    pagina kost hoogstens één leeg verzoek aan het eind en kan niet liegen.
 */
function volgendeCursor(ruw: readonly WachtrijRij[]): Cursor | null {
  const laatste = ruw[ruw.length - 1];
  if (typeof laatste?.submitted_at !== 'string' || typeof laatste.completion_id !== 'string') {
    return null;
  }
  return { at: laatste.submitted_at, id: laatste.completion_id };
}

/**
 * Beoordeelt een voltooiing — QS8-63 en QS8-64.
 *
 * ⚠️ `subject_id` wordt hier meegestuurd omdat de kolom NOT NULL is, maar de
 *    trigger `fill_approval_subject` overschrijft hem met de echte eigenaar.
 *    Dat is met opzet: de CHECK die zelfgoedkeuring verbiedt kan geen subquery
 *    doen, dus de eigenaar moet op de rij zelf staan — en dan mag de client hem
 *    niet kiezen.
 *
 * ⚠️ Er wordt hier niets aan punten of status gedaan. Dat doet de trigger
 *    `award_points_on_approval` in dezelfde transactie: weekdoel op `approved`,
 *    punten voor de eigenaar, reviewpunt voor de beoordelaar, reeks herberekend.
 *    Zou de app die stappen los zetten, dan laat een halve run punten zonder
 *    goedkeuring achter — of erger, andersom.
 */
export async function beoordeel(
  completionId: string,
  groupId: string,
  approverId: string,
  invoer: OordeelInvoer,
): Promise<Resultaat<string>> {
  const gevalideerd = oordeelSchema.safeParse(invoer);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('voltooiing.invoer')) };
  }

  const opmerking = gevalideerd.data.comment?.trim() ?? '';

  if (gevalideerd.data.status === 'more_info' && opmerking.length === 0) {
    return {
      ok: false,
      melding: t('beoordeling.vraag_nodig'),
    };
  }

  // ⚠️ De id komt terug omdat het scherm hem nodig heeft om de goedkeuring
  //    binnen een kwartier te kunnen intrekken (Q-TODO A19). Dat de RETURNING-rij
  //    er doorheen komt, hangt aan `completion_approvals_select`: Postgres past
  //    de SELECT-policy óók toe op de rij die een INSERT teruggeeft.
  const { data, error } = await supabase()
    .from('completion_approvals')
    .insert({
      completion_id: completionId,
      approver_id: approverId,
      // De trigger zet de echte eigenaar; deze waarde haalt de NOT NULL.
      subject_id: approverId,
      group_id: groupId,
      status: gevalideerd.data.status,
      comment: opmerking === '' ? null : opmerking,
    })
    .select('id')
    .single();

  if (error) {
    reportError(error, 'approvals.create', { completion_id: completionId });

    // ⚠️ De unieke index op (voltooiing, beoordelaar) is de gebruikelijke
    //    afloop als iemand twee keer op de knop drukt of het scherm oud is. Dat
    //    is geen storing en verdient geen storingsmelding.
    if (error.code === '23505') {
      return { ok: false, melding: t('beoordeling.al_beoordeeld') };
    }

    // ⚠️ Geen gok tussen twee heel verschillende situaties in één zin. De vorige
    //    versie zei "of je bent geen lid meer van deze groep", en dat kreeg je
    //    ook te zien als je sessie net nog aan het laden was — een
    //    beschuldiging voor iets dat vanzelf overgaat.
    return {
      ok: false,
      melding: t('beoordeling.mislukt'),
    };
  }

  return { ok: true, waarde: data.id };
}

/**
 * ⚠️ **Een functie en geen constante** — QS8-115. Een `const` met `t()` erin
 *    wordt één keer bij het importeren opgebouwd, en dat is vóórdat het profiel
 *    geladen is; de taal staat dan vast op de apparaattaal. Zelfde val als bij
 *    `BEVESTIGING` in `shared/ui` en `verwijderMelding()` in `auth`.
 */
function opnieuwMelding(reden: string | undefined): string {
  const tabel: Readonly<Record<string, string>> = {
    bad_level: t('opnieuw.geen_niveau'),
    not_owner: t('opnieuw.niet_van_jou'),
    already_approved: t('opnieuw.al_goedgekeurd'),
    nothing_to_replace: t('opnieuw.niets_ingediend'),
    note_required: t('opnieuw.notitie_vereist'),
    // ⚠️ Sinds 0231 geeft de functie deze twee apart terug. Tot dan vertaalde hij
    //    élke check_violation naar `note_required`, en dat was waar zolang er één
    //    eis bestond; met twee is het een verkeerde diagnose — de gebruiker gaat
    //    dan een notitie schrijven terwijl er een foto ontbreekt.
    attachment_required: t('opnieuw.bewijs_vereist'),
    geweigerd: t('opnieuw.mislukt_kort'),
  };

  return tabel[reden ?? ''] ?? t('opnieuw.mislukt_kort');
}

/**
 * Dient een week opnieuw in na "vertel me meer" — QS8-63, en het losse eindje
 * van QS8-46.
 *
 * ⚠️ Loopt via een RPC omdat `completions` geen UPDATE-policy heeft: de
 *    geschiedenis is append-only (domeinregel 6), dus corrigeren is een nieuwe
 *    rij plus `superseded_by` op de oude — en dat kan de client niet zelf. De
 *    twee stappen horen bovendien in één transactie, anders houdt een halve run
 *    een weekdoel zonder actieve voltooiing over.
 */
export async function dienOpnieuwIn(
  weeklyGoalId: string,
  achievedLevel: 'floor' | 'ceiling',
  note: string | null,
  /**
   * Het **pad** van een al geüploade bewijsfoto, niet de foto zelf — QS8-391.
   *
   * ⚠️ De aanroeper uploadt eerst (`uploadBewijsfoto()`) en geeft het pad hier
   *    mee, om dezelfde reden als in `rondAf()`: `attachment_url` is alleen bij
   *    INSERT te zetten. Zonder deze parameter kon een gebruiker onder de eis
   *    `note_and_attachment` na "vertel me meer" nooit meer opnieuw indienen —
   *    de trigger weigerde elke poging en er was niets om bewijs mee te sturen.
   */
  attachmentPad?: string | null,
): Promise<Resultaat<string>> {
  // ⚠️⚠️ **De tweede schrijfroute naar `completions.note`, en die liep langs
  //    geen enkel schema** — gevonden in de security-review op QS8-506.
  //    `rondAf()` gaat langs `afrondSchema`; dit pad niet, en het schreef
  //    dezelfde kolom met alleen een `.trim()`.
  //
  //    📏 Gemeten: een notitie met een `U+200B` erin komt hier ongestreken
  //    binnen, `dien_opnieuw_in()` doet `nullif(btrim(...),'')` en `btrim`
  //    haalt dat teken niet weg, `completions_note_geen_nul_pixels` weigert met
  //    `23514`, en de exception-handler van die RPC matcht die melding op geen
  //    van zijn twee patronen — dus de gebruiker krijgt `opnieuw.mislukt` en
  //    kan zijn week nóóit meer opnieuw indienen met diezelfde geplakte tekst.
  //
  // ⚠️ Dit is regel 18 vraag 5 in zuivere vorm: elk schakeltje was af — de CHECK
  //    klopte, `afrondSchema` klopte, de RPC klopte — en de keten liep op één
  //    van de twee paden dood. Geen enkele bestaande toets raakte het.
  const schoon = schoneVrijeTekst(note ?? '');
  const pad = attachmentPad?.trim() ?? '';

  const { data, error } = await supabase().rpc('dien_opnieuw_in', {
    p_weekly_goal_id: weeklyGoalId,
    p_achieved_level: achievedLevel,
    ...(schoon === '' ? {} : { p_note: schoon }),
    ...(pad === '' ? {} : { p_attachment_url: pad }),
  });

  if (error) {
    reportError(error, 'approvals.resubmit', { weekly_goal_id: weeklyGoalId });
    return { ok: false, melding: t('opnieuw.mislukt') };
  }

  const uitkomst = (data ?? {}) as { ok?: boolean; reason?: string; completion_id?: string };

  if (uitkomst.ok !== true || typeof uitkomst.completion_id !== 'string') {
    return {
      ok: false,
      melding: opnieuwMelding(uitkomst.reason),
    };
  }

  return { ok: true, waarde: uitkomst.completion_id };
}

/** Zie `opnieuwMelding()`: een functie, om dezelfde reden. */
function intrekMelding(reden: string | undefined): string {
  const tabel: Readonly<Record<string, string>> = {
    not_found: t('intrekken.bestaat_niet'),
    not_yours: t('intrekken.niet_van_jou'),
    window_closed: t('intrekken.te_laat'),
    already_withdrawn: t('intrekken.al_gedaan'),
  };

  return tabel[reden ?? ''] ?? t('intrekken.mislukt_kort');
}

/**
 * Trekt je eigen goedkeuring in — Q-TODO A19.
 *
 * ⚠️ Append-only (domeinregel 6): de goedkeuring blijft staan en er komt een
 *    correctie-record naast. De punten worden tegengeboekt met
 *    `reason = 'correction'`, niet weggehaald — die reden bestond al, dus het
 *    puntenmodel uit domeinregel 10 verandert niet.
 *
 * ⚠️ Vijftien minuten, hetzelfde venster als het bewerken van een chatbericht.
 *    Gekozen boven een bevestigingsstap vooraf: het beoordeelscherm heeft met
 *    opzet twee gelijkwaardige knoppen zonder tussenstap (6.1), en een
 *    bevestiging kost die vlotheid bij élke goedkeuring in plaats van bij de
 *    zeldzame verkeerde.
 *
 * ⚠️ Er gaat geen systeembericht uit. Een intrekking zegt "de week van X is toch
 *    niet bevestigd" en dat is een tegenslagsignaal over iemand anders
 *    (domeinregel 7). De aankondiging van de goedkeuring wordt in plaats daarvan
 *    weggehaald.
 *
 * Geeft terug of de week écht terugging naar `pending`. Keurde een tweede buddy
 * dezelfde week ook goed, dan blijft hij goedgekeurd en is `waarde` `false`.
 */
export async function trekGoedkeuringIn(approvalId: string): Promise<Resultaat<boolean>> {
  const { data, error } = await supabase().rpc('trek_goedkeuring_in', {
    p_approval_id: approvalId,
  });

  if (error) {
    reportError(error, 'approvals.withdraw', { approval_id: approvalId });
    return { ok: false, melding: t('intrekken.mislukt') };
  }

  const uitkomst = (data ?? {}) as { ok?: boolean; reason?: string; reverted?: boolean };

  if (uitkomst.ok !== true) {
    return { ok: false, melding: intrekMelding(uitkomst.reason) };
  }

  return { ok: true, waarde: uitkomst.reverted ?? false };
}

export interface Vraag {
  readonly id: string;
  readonly comment: string;
  readonly created_at: string;
}

/**
 * De vragen die buddy's bij dit weekdoel gesteld hebben — QS8-63.
 *
 * ⚠️ Zonder dit is "vertel me meer" een dood spoor: de beoordelaar stelt een
 *    vraag die de indiener nergens ziet. Dat is erger dan geen knop, want de
 *    beoordelaar denkt dat hij iets gedaan heeft.
 *
 * ⚠️ Alleen de vragen, niet de goedkeuringen. Wie wél goedkeurde is voor de
 *    indiener niet interessant op dit scherm, en het staat al in De Ketting.
 */
export async function fetchVragen(weeklyGoalId: string): Promise<readonly Vraag[]> {
  const voltooiing = await supabase()
    .from('completions')
    .select('id')
    .eq('weekly_goal_id', weeklyGoalId)
    .is('superseded_by', null)
    .maybeSingle();

  if (voltooiing.error || voltooiing.data === null) return [];

  const { data, error } = await supabase()
    .from('completion_approvals')
    .select('id, comment, created_at')
    .eq('completion_id', voltooiing.data.id)
    .eq('status', 'more_info')
    .order('created_at', { ascending: true })
    .limit(10);

  if (error) {
    reportError(error, 'approvals.questions', { weekly_goal_id: weeklyGoalId });
    return [];
  }

  return (data ?? [])
    .filter((rij): rij is typeof rij & { comment: string } => typeof rij.comment === 'string')
    .map((rij) => ({ id: rij.id, comment: rij.comment, created_at: rij.created_at }));
}

/**
 * Je buddy-bijdrage: hoeveel weken van anderen je beoordeeld hebt — QS8-67.
 *
 * ⚠️ Apart van je doelvoortgang, en dat is een acceptatiecriterium. Het zijn
 *    punten in hetzelfde grootboek maar zonder `goal_id`, zodat ze niet
 *    meetellen in de reeks of het totaal van een doel waar ze niets mee te
 *    maken hebben.
 *
 * ⚠️ Alleen voor jezelf leesbaar. `points_ledger` heeft `user_id = auth.uid()`
 *    als enige SELECT-regel; deze functie kan dus niet per ongeluk het cijfer
 *    van een ander opleveren (domeinregel 10).
 */
export async function fetchBuddyBijdrage(userId: string): Promise<number> {
  const { count, error } = await supabase()
    .from('points_ledger')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('reason', 'review_given');

  // ⚠️ Gooien en geen 0 teruggeven. Nul is hier een échte uitkomst — "je hebt
  //    nog niets beoordeeld" — en die van een netwerkfout niet te onderscheiden
  //    maken, betekent dat de app tegen iemand liegt die veertig weken heeft
  //    beoordeeld. Precies het soort demotivatie waar deze teller tegen is.
  if (error) {
    reportError(error, 'approvals.contribution');
    throw new Error(t('beoordeling.bijdrage_laden'));
  }

  return count ?? 0;
}

/**
 * Meldt wanneer er iets nieuws te beoordelen valt — QS8-62.
 *
 * ⚠️ Realtime en geen polling: het acceptatiecriterium is twee seconden. De
 *    server past RLS toe op deze gebeurtenissen, dus je krijgt alleen rijen
 *    binnen die `completions_select` ook zou doorlaten — de policy blijft de
 *    bescherming, niet dit abonnement.
 *
 * ⚠️ Ook op `weekly_goals`, want een verzoek verdwijnt pas als de status op
 *    `approved` gaat. Zonder dat signaal blijft een al goedgekeurde week in de
 *    lijst staan tot iemand het scherm ververst.
 *
 * ⚠️ Vandaag, Groep en Beoordelen luisteren alle drie, en ze kunnen tegelijk
 *    gemount zijn. Ze delen daarom één kanaal (QS8-940, zie `src/lib/realtime.ts`).
 *
 * Geeft een opzegfunctie terug. Die moet aangeroepen worden bij het opruimen van
 * het scherm; een abonnement dat blijft hangen, telt door op een gratis tier.
 */
export const volgBeoordelingen = gedeeldAbonnement((meld, dicht) => {
  const kanaal = eigenKanaal('beoordelingen')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'completions' }, () => meld())
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'weekly_goals' }, () => meld())
    .subscribe((stand) => {
      if (stand === 'CLOSED') dicht();
    });

  return () => {
    void supabase().removeChannel(kanaal);
  };
});

/**
 * Hoeveel bevestigingen elke eigen week nog nodig heeft — QS8-174.
 *
 * ⚠️ **Eén verzoek voor de hele cyclus en niet één per week.** Het dashboard toont
 *    alle weekdoelen van de cyclus; per week los ophalen is de N+1 uit
 *    onwrikbare regel 12, en dat is precies waarom deze rij zo lang op de
 *    dossierlijst stond.
 *
 * ⚠️ **Een lege lijst gaat de deur niet uit.** Zonder deze tak stuurt elk scherm
 *    zonder weekdoelen bij elke render een RPC met een lege array — een verzoek
 *    waarvan het antwoord op voorhand bekend is.
 *
 * ⚠️ **Werpt niet bij een fout.** Dit is een bijschrift onder een weekdoel; valt
 *    het weg, dan staat er wat er vóór dit issue stond ("wacht op je buddy") en
 *    verder niets. Een lijstscherm laten omvallen voor een bijschrift is de
 *    verkeerde ruil — zelfde afweging als bij `fetchGetuigenissen()`.
 *
 * ⚠️ De telling zelf staat in de database en wordt hier **niet** nagebouwd.
 *    `bevestigingsstand()` (migratie 0180) is de enige plek waar bevestigingen
 *    geteld worden; een tweede teller is een tweede opvatting van wanneer een
 *    week rond is.
 */
export async function fetchBevestigingsstanden(
  weekdoelIds: readonly string[],
): Promise<ReadonlyMap<string, { gedaan: number; nodig: number }>> {
  if (weekdoelIds.length === 0) return new Map();

  const { data, error } = await supabase().rpc('mijn_bevestigingsstanden', {
    p_weekly_goal_ids: [...weekdoelIds],
  });

  if (error) {
    reportError(error, 'approvals.standen');
    return new Map();
  }

  return new Map(
    (data ?? []).map((rij) => [rij.weekly_goal_id, { gedaan: rij.gedaan, nodig: rij.nodig }]),
  );
}

/**
 * Welke van deze eigen open weken niet vanzelf goedgekeurd worden — QS8-1053, voor tekst A op Vandaag.
 *
 * ⚠️ **De database beslist, hier wordt niets nagebouwd.** `mijn_weken_zonder_termijn()` (0431) toetst de stempel in het
 *    venster van de week én dat de bevroren drempel nu nergens te halen is (`drempel_haalbaar()`, 0428). De stempel
 *    zelf is voor geen client leesbaar (0236); dit geeft alleen ids terug.
 *
 * ⚠️ Werpt niet, zoals `fetchBevestigingsstanden()`: dit is een bijschrift onder een week. Valt het weg, dan staat er
 *    wat er vóór dit issue stond.
 */
const zonderTermijnSchema = z.array(z.object({ weekly_goal_id: z.string().uuid() }));

export async function fetchWekenZonderTermijn(weekdoelIds: readonly string[]): Promise<ReadonlySet<string>> {
  if (weekdoelIds.length === 0) return new Set();
  // De grens staat hier en niet bij de aanroeper: de RPC weigert meer dan IDS_PER_VERZOEK.
  const ids = weekdoelIds.slice(0, IDS_PER_VERZOEK);

  // ⚠️ Typebrug: 0431 staat nog niet op productie, dus de functie staat nog niet in `database.types.ts`, en dat bestand
  //    werk je niet met de hand bij (QS8-569). Na de uitrol `npm run types:db`, deze cast weg en de ingang uit
  //    `tests/beloftes/typebrug-register.ts`. Tot dan toetst `zonderTermijnSchema` de rijen.
  const { data, error } = await (supabase() as unknown as SupabaseClient).rpc('mijn_weken_zonder_termijn', {
    p_weekly_goal_ids: [...ids],
  });
  if (error) {
    reportError(error, 'approvals.zonderTermijn');
    return new Set();
  }
  const rijen = zonderTermijnSchema.safeParse(data ?? []);
  if (!rijen.success) {
    reportError(rijen.error, 'approvals.zonderTermijn.parse');
    return new Set();
  }
  return new Set(rijen.data.map((rij) => rij.weekly_goal_id));
}

/**
 * Wat er per week is ingediend, vloer of plafond — QS8-1016.
 *
 * ⚠️ `superseded_by` overslaan: wie opnieuw indient, laat de oude rij staan (domeinregel 6), en die kan een ander
 *    niveau dragen.
 *
 * ⚠️ Werpt niet, zoals `fetchBevestigingsstanden()`: dit is een bijschrift onder een weekdoel.
 */
export async function fetchIngediendeNiveaus(
  weekdoelIds: readonly string[],
): Promise<ReadonlyMap<string, 'floor' | 'ceiling'>> {
  if (weekdoelIds.length === 0) return new Map();
  // De grens staat hier en niet bij de aanroeper: een te lange lijst komt als een lege terug (QS8-368).
  const ids = weekdoelIds.slice(0, IDS_PER_VERZOEK);

  const { data, error } = await supabase()
    .from('completions')
    .select('weekly_goal_id, achieved_level')
    .in('weekly_goal_id', ids)
    .is('superseded_by', null)
    // Eén geldende voltooiing per week; de grens is er voor onwrikbare regel 10.
    .limit(ids.length);

  if (error) {
    reportError(error, 'completions.levels');
    return new Map();
  }

  const niveaus = new Map<string, 'floor' | 'ceiling'>();
  for (const rij of data ?? []) {
    if (rij.achieved_level === 'floor' || rij.achieved_level === 'ceiling') {
      niveaus.set(rij.weekly_goal_id, rij.achieved_level);
    }
  }
  return niveaus;
}

/**
 * Opnieuw indienen mét bewijs — QS8-391.
 *
 * ⚠️ **Waarom dit naast `dienOpnieuwIn()` staat en er niet in.** Die functie is
 *    een dunne schil om een RPC, en een RPC neemt geen bytes aan. Het uploaden
 *    hoort dus ervóór, en dat is precies het stuk dat kan mislukken nadat het
 *    bestand al in de bucket staat.
 *
 * ⚠️ **De compenserende opruiming is de hele reden dat deze functie bestaat.**
 *    Landt de rij niet, dan moet het object weg — anders groeit de bucket met
 *    bestanden waar geen voltooiing naar wijst, en die tellen wél mee voor het
 *    dagplafond van 0228. Zelfde vorm en zelfde reden als in `rondAf()`.
 *
 * ⚠️ Zonder deze route kon een gebruiker onder de eis `note_and_attachment` na
 *    "vertel me meer" nooit meer opnieuw indienen: `dien_opnieuw_in()` gaf
 *    `attachment_url` niet mee, dus `enforce_evidence_policy()` weigerde elke
 *    poging en er was niets om bewijs mee te sturen. Dat gat stond er vanaf het
 *    moment dat de eis terugkwam, en het is er nooit geweest omdat 0231 en deze
 *    functie in dezelfde branch landen.
 */
export async function opnieuwMetBewijs(
  weeklyGoalId: string,
  userId: string,
  achievedLevel: 'floor' | 'ceiling',
  note: string | null,
  foto: { readonly data: ArrayBuffer | Uint8Array; readonly mime: string } | null,
): Promise<Resultaat<string>> {
  if (foto === null) return dienOpnieuwIn(weeklyGoalId, achievedLevel, note);

  const gezet = await uploadBewijsfoto(weeklyGoalId, userId, foto);
  if (!gezet.ok) return gezet;

  const uitkomst = await dienOpnieuwIn(weeklyGoalId, achievedLevel, note, gezet.waarde);
  if (!uitkomst.ok) await verwijderBewijsfoto(gezet.waarde);

  return uitkomst;
}
