import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { type Pagina, type Resultaat, type RpcRij } from '../../shared/api';
import { t } from '../../shared/i18n';
import { schoneVrijeTekst } from '../../shared/tekst';

import { huddledagLabel, leesVoertaal, voertaalLabels, type Voertaal } from './schemas';
import { toonNaam } from '@/shared/naam';

/**
 * Groepen ontdekken en lidmaatschap aanvragen — QS8-231, migratie 0144.
 *
 * ⚠️ **Wat een buitenstaander te zien krijgt, staat in de handtekening van
 *    `ontdek_groepen()` en niet hier.** Die functie is SECURITY DEFINER met een
 *    expliciete kolomlijst; `groups_select` blijft onaangeraakt. Wat er niet in
 *    die `returns table` staat, bestaat voor een niet-lid niet — geen
 *    `invite_code`, geen leden, geen doelen, geen chat.
 *
 *    Deze module kan dat dus niet verbreden, en dat is precies de bedoeling. Een
 *    scherm dat de regel zelf zou moeten kennen, is een regel die met één
 *    verzoek aan PostgREST te omzeilen valt.
 *
 * ⚠️ **Een ontdekbare groep is altijd beschermd**, als CHECK in 0144. Een open
 *    groep (A41) deelt de gemiste weken van zijn leden; die openstellen voor
 *    vreemden zou domeinregel 7 via een omweg afschaffen.
 */

export interface OntdekteGroep {
  readonly groupId: string;
  readonly naam: string;
  readonly categorie: string;
  readonly omschrijving: string | null;
  readonly voertaal: Voertaal | null;
  readonly huddleDag: number;
  readonly leden: number;
}

/** ⚠️ Twintig, en de RPC kapt zelf af op vijftig — onwrikbare regel 10. */
export const GROEPEN_PER_PAGINA = 20;

type RpcGroep = RpcRij<{
  group_id: string;
  naam: string;
  categorie: string;
  omschrijving: string;
  voertaal: string;
  huddle_day: number;
  leden: number;
  totaal: number;
}>;

function naarGroep(rij: RpcGroep): OntdekteGroep | null {
  if (typeof rij.group_id !== 'string') return null;
  if (typeof rij.naam !== 'string') return null;
  if (typeof rij.categorie !== 'string') return null;

  return {
    groupId: rij.group_id,
    naam: rij.naam,
    categorie: rij.categorie,
    omschrijving: rij.omschrijving,
    // ⚠️ **Hier en niet op het scherm** (QS8-301). De RPC geeft `string` terug,
    // en `ontdek.tsx` maakte er met `as Voertaal` zelf maar iets van. Dat is
    // dezelfde grens die `leesZichtbaarheid()` in `api.ts` wél netjes trekt:
    // één keer narrowen waar de rij binnenkomt, en daarna klopt het type.
    voertaal: leesVoertaal(rij.voertaal),
    huddleDag: rij.huddle_day ?? 0,
    leden: rij.leden ?? 0,
  };
}

/**
 * Zoek ontdekbare groepen.
 *
 * @param categorie één van de twaalf gebieden, of `null` voor alle
 * @param taal de voertaal, of `null` voor alle
 */
/**
 * De velden die `OntdekGroepKaart` in `src/shared/ui` toont.
 *
 * ⚠️ Een eigen interface en geen import van `OntdekGroepKaartGegevens`: de datalaag
 *    importeert niets uit `shared/ui`, ook geen type (QS8-207). Lopen de twee
 *    uiteen, dan weigert `tsc` op de plek waar een scherm deze aan de kaart
 *    geeft.
 */
export interface OntdekGroepKaartVelden {
  readonly naam: string;
  readonly categorie: string;
  readonly categorieLabel: string;
  readonly omschrijving: string | null;
  readonly leden: number;
  readonly huddledag: string;
  readonly voertaal: string | null;
}

/**
 * Een vindbare groep als de velden die `OntdekGroepKaart` toont.
 *
 * ⚠️ Eén vertaling voor beide schermen die hem tonen (`app/groep/ontdek.tsx` en
 *    het buddyzoekblok in `app/doel/samen.tsx`, QS8-643). Het categorielabel
 *    komt van de aanroeper: dat staat in de module `goals`.
 */
export function groepsKaartVan(groep: OntdekteGroep, categorieLabel: string): OntdekGroepKaartVelden {
  return {
    naam: groep.naam,
    categorie: groep.categorie,
    categorieLabel,
    omschrijving: groep.omschrijving,
    leden: groep.leden,
    huddledag: huddledagLabel(groep.huddleDag),
    voertaal: groep.voertaal === null ? null : voertaalLabels()[groep.voertaal] ?? groep.voertaal,
  };
}

export async function fetchOntdekteGroepen(
  categorie: string | null,
  taal: string | null,
  opties: { readonly pagina?: number } = {},
): Promise<Pagina<OntdekteGroep>> {
  const pagina = opties.pagina ?? 0;
  const van = pagina * GROEPEN_PER_PAGINA;

  const { data, error } = await supabase().rpc('ontdek_groepen', {
    p_categorie: categorie,
    p_taal: taal,
    p_limit: GROEPEN_PER_PAGINA,
    p_offset: van,
  });

  if (error) {
    reportError(error, 'groups.discover');
    throw new Error(t('ontdek.laden_mislukt'));
  }

  const ruw = (data ?? []) as readonly RpcGroep[];
  const rijen = ruw.map(naarGroep).filter((g): g is OntdekteGroep => g !== null);

  const overgeslagen = ruw.length - rijen.length;
  const totaal = Math.max(0, (ruw[0]?.totaal ?? rijen.length) - overgeslagen);

  return { rijen, totaal, meer: van + rijen.length < totaal };
}

/** De reden die de RPC teruggeeft, als zin voor de gebruiker. */
function meldingBijReden(reden: string | undefined): string {
  if (reden === 'rate_limited') return t('ontdek.te_veel_aanvragen');
  if (reden === 'already_member') return t('ontdek.al_lid');
  if (reden === 'not_open') return t('ontdek.niet_open');
  if (reden === 'not_admin') return t('ontdek.geen_beheerder');
  if (reden === 'not_confirmed') return t('ontdek.niet_bevestigd');
  if (reden === 'not_protected') return t('ontdek.niet_beschermd');
  if (reden === 'no_category') return t('ontdek.geen_categorie');
  if (reden === 'goedkeuring_uit') return t('ontdek.goedkeuring_uit');
  if (reden === 'already_decided') return t('ontdek.al_beslist');
  if (reden === 'unchanged') return t('ontdek.ongewijzigd');
  if (reden === 'not_pending') return t('ontdek.niet_meer_open');
  // QS8-1074 (0439): wie aanvraagt zonder naam, en een aanvrager die zijn naam sindsdien kwijt is.
  if (reden === 'naam_ontbreekt') return t('naam.eerst_kiezen');
  if (reden === 'aanvrager_zonder_naam') return t('ontdek.aanvrager_zonder_naam');
  return t('ontdek.mislukt');
}

/**
 * Je eigen openstaande aanvraag bij deze groep intrekken — QS8-1028 (besluit Quinten 23-12-2026, migratie 0429).
 *
 * ⚠️ Daarna geeft `aanvragers_van_groep()` je naam niet meer aan de beheerder: die leest alleen `pending`.
 */
export async function trekAanvraagIn(groupId: string): Promise<Resultaat<true>> {
  const { data, error } = await supabase().rpc('trek_lidmaatschapsaanvraag_in', { p_group_id: groupId });

  if (error) {
    reportError(error, 'groups.join_request.withdraw', { group_id: groupId });
    return { ok: false, melding: t('ontdek.mislukt') };
  }

  const uit = data as unknown as { ok?: boolean; reason?: string };
  if (uit.ok !== true) return { ok: false, melding: meldingBijReden(uit.reason) };
  return { ok: true, waarde: true };
}

/**
 * De groepen waar jij nu een openstaande aanvraag hebt — QS8-1028.
 *
 * ⚠️ **Zonder dit kon je alleen intrekken in de sessie waarin je aanvroeg.** `ontdek_groepen()` zegt niet of jij er al
 *    aanklopte, en de vlag op het scherm leefde alleen in het geheugen.
 * ⚠️ **`user_id` expliciet.** `group_join_requests_select` laat een beheerder ook de aanvragen bij zijn groep lezen;
 *    zonder deze filter telt een beheerder die zelf zoekt de aanvragen van anderen als de zijne.
 */
export async function fetchMijnOpenAanvragen(): Promise<readonly string[]> {
  const db = supabase();
  const { data: sessie } = await db.auth.getSession();
  const mij = sessie.session?.user.id;
  if (mij === undefined) return [];
  const { data, error } = await db
    .from('group_join_requests')
    .select('group_id')
    .eq('user_id', mij)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) {
    reportError(error, 'groups.join_request.mine');
    return [];
  }
  return (data ?? []).map((rij) => rij.group_id);
}

export async function vraagLidmaatschapAan(
  groupId: string,
  bericht: string,
): Promise<Resultaat<true>> {
  // ⚠️ **Hier en niet in een schema, want dit veld heeft er geen** — QS8-506.
  //    `group_join_requests_bericht_geen_nul_pixels` (0283) weigert een teken dat
  //    als nul pixels rendert, en zonder deze regel is dat een `aanvraag mislukt`
  //    op tekst waar niets aan te zien is. 0269 schrijft de drieslag uit: de
  //    database weigert, de client strijkt stilletjes, en die tweede hoort in
  //    dezelfde wijziging te zitten als de eerste.
  //
  // ⚠️ **Strijken vóór de leegtoets en niet erna.** Een bericht van louter
  //    onzichtbare tekens is ná het strijken leeg, en dat hoort `null` te worden
  //    in plaats van een lege string die de database als inhoud aanneemt.
  //    `schoneVrijeTekst()` doet die volgorde; zie zijn kop voor waarom hij er is.
  const schoon = schoneVrijeTekst(bericht);

  const { data, error } = await supabase().rpc('vraag_lidmaatschap_aan', {
    p_group_id: groupId,
    p_bericht: schoon === '' ? null : schoon,
  });

  if (error) {
    reportError(error, 'groups.join_request', { group_id: groupId });
    return { ok: false, melding: t('ontdek.mislukt') };
  }

  const uit = data as unknown as { ok?: boolean; reason?: string };
  if (uit.ok !== true) return { ok: false, melding: meldingBijReden(uit.reason) };

  return { ok: true, waarde: true };
}

/**
 * Hoeveel groepen je vandaag nog mag aanschrijven.
 *
 * ⚠️ **Getoond en niet alleen afgevangen.** De dagrem bestaat tegen spam
 *    (beveiligingsregel 5), maar iemand die hem raakt heeft niets fout gedaan —
 *    hij zoekt. Een teller die vooraf zegt hoeveel er over zijn, is eerlijker
 *    dan een weigering achteraf op de knop die hij net indrukte.
 *
 * ⚠️ Bij een storing `null` en geen nul: "je mag niets meer" is een bewering, en
 *    die doen we niet op grond van een mislukte aanroep. Het scherm laat de
 *    teller dan weg en de database blijft de rem.
 */
export async function fetchVerzoekenOver(): Promise<number | null> {
  const { data, error } = await supabase().rpc('lidmaatschapsverzoeken_over');

  if (error) {
    reportError(error, 'groups.join_requests_left');
    return null;
  }

  return typeof data === 'number' ? data : null;
}

/**
 * Hoe een eerder lidmaatschap van deze aanvrager eindigde.
 *
 * ⚠️ `eerder_lid` is de terugval: er staat een inactieve lidmaatschapsrij, maar
 *    geen gebeurtenis die zegt hoe het eindigde. Dan is "eerder lid geweest" het
 *    enige dat waar is, en dat is wat de beheerder dan leest.
 */
export type Verledensoort = 'verwijderd' | 'vertrokken' | 'eerder_lid';

export interface Verleden {
  readonly soort: Verledensoort;
  readonly op: string | null;
}

export interface Lidmaatschapsverzoek {
  readonly id: string;
  readonly userId: string;
  readonly naam: string;
  readonly bericht: string | null;
  readonly aangevraagdOp: string;
  /**
   * Was deze aanvrager eerder lid, en hoe eindigde dat — QS8-332.
   *
   * ⚠️ `null` betekent "nooit lid geweest", en niet "onbekend". Alleen een
   *    beheerder krijgt hier iets anders dan `null`; `verzoekers_eerder_lid()`
   *    geeft een ander nul rijen.
   */
  readonly eerder: Verleden | null;
}

/**
 * De openstaande aanvragen van een groep.
 *
 * ⚠️ **De naam komt uit `aanvragers_van_groep()` (QS8-1028, migratie 0425).**
 *    Een aanvrager deelt nog geen groep met de beheerder, dus `profiles_select`
 *    geeft zijn naam niet; een embed op `profiles` leverde "Iemand" op. Besluit
 *    Quinten 23-12-2026 (optie A): een actieve beheerder ziet de weergavenaam
 *    zolang de aanvraag openstaat, en de aanvrager leest dat vooraf
 *    (`ontdek.bericht_hint`). De functie geeft alleen `request_id` en
 *    `display_name`; de tabel `profiles` blijft dicht.
 *
 * ⚠️ Twee verzoeken voor de hele lijst en geen lus over aanvragers
 *    (onwrikbare regel 12). Getoetst met de echte PostgREST in
 *    `tests/rls/verzoeken-laden-via-postgrest.test.ts` en
 *    `tests/rls/naam-van-een-aanvrager.test.ts`.
 */
export async function fetchOpenstaandeVerzoeken(
  groupId: string,
): Promise<readonly Lidmaatschapsverzoek[]> {
  const { data, error } = await supabase()
    .from('group_join_requests')
    .select('id, user_id, bericht, created_at')
    .eq('group_id', groupId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(50);

  if (error) {
    reportError(error, 'groups.join_requests', { group_id: groupId });
    throw new Error(t('ontdek.verzoeken_mislukt'));
  }

  const [verleden, namen] = await Promise.all([verledenVanVerzoekers(groupId), namenVanAanvragers(groupId)]);

  return (data ?? []).map((rij) => {
    return {
      id: rij.id,
      userId: rij.user_id,
      naam: namen.get(rij.id) ?? t('ontdek.onbekend_lid'),
      bericht: rij.bericht,
      aangevraagdOp: rij.created_at,
      eerder: verleden.get(rij.user_id) ?? null,
    };
  });
}

/** De naam van elke open aanvrager, via `aanvragers_van_groep()` (0425, QS8-1028). Eén verzoek voor de lijst. */
async function namenVanAanvragers(groupId: string): Promise<ReadonlyMap<string, string>> {
  const { data, error } = await supabase().rpc('aanvragers_van_groep', { p_group_id: groupId });

  // ⚠️ Zelfde afweging als bij het verleden hieronder: zonder naam kan de
  //    beheerder nog steeds beslissen op het bericht, met een leeg scherm niet.
  if (error) {
    reportError(error, 'groups.join_requests.namen', { group_id: groupId });
    return new Map();
  }

  return new Map((data ?? []).map((rij) => [rij.request_id, toonNaam(rij.display_name)]));
}

/**
 * Wie van de aanvragers eerder lid was — één verzoek voor de hele lijst.
 *
 * ⚠️ **Eén aanroep en geen lus over de aanvragers** (onwrikbare regel 12). De
 *    lijst haalt er hooguit vijftig op; een RPC per rij zou de klassieke N+1 in
 *    een groepsoverzicht zijn.
 *
 * ⚠️ **Een mislukking hier mag de lijst niet omgooien.** De beslislijst is de
 *    hoofdzaak en dit is de context erbij: valt de RPC om, dan meldt hij dat en
 *    krijgt de beheerder de verzoeken zónder verleden, in plaats van een leeg
 *    scherm. Wat hij dan mist is een waarschuwing, niet zijn werk.
 */
async function verledenVanVerzoekers(groupId: string): Promise<ReadonlyMap<string, Verleden>> {
  const { data, error } = await supabase().rpc('verzoekers_eerder_lid', { p_group_id: groupId });

  if (error) {
    reportError(error, 'groups.join_requests.verleden', { group_id: groupId });
    return new Map();
  }

  return new Map(
    (data ?? []).map((rij) => [rij.user_id, { soort: rij.soort as Verledensoort, op: rij.op }]),
  );
}

export async function beslisVerzoek(
  requestId: string,
  naar: 'accepted' | 'declined',
): Promise<Resultaat<true>> {
  const { data, error } = await supabase().rpc('beslis_lidmaatschapsverzoek', {
    p_request_id: requestId,
    p_naar: naar,
  });

  if (error) {
    reportError(error, 'groups.decide_request');
    return { ok: false, melding: t('ontdek.mislukt') };
  }

  const uit = data as unknown as { ok?: boolean; reason?: string };
  if (uit.ok !== true) return { ok: false, melding: meldingBijReden(uit.reason) };

  return { ok: true, waarde: true };
}

/**
 * Zet de groep vindbaar, of juist niet.
 *
 * ⚠️ `bevestigd` is geen formaliteit maar de kern: niemand mag er achteraf
 *    achter komen dat zijn groep vindbaar is geworden voor onbekenden. De RPC
 *    weigert zonder, en de groep krijgt er een systeembericht van.
 */
export async function zetOntdekbaar(
  groupId: string,
  naar: boolean,
  bevestigd: boolean,
): Promise<Resultaat<{ ontdekbaar: boolean; klassement: boolean | null }>> {
  const { data, error } = await supabase().rpc('zet_groepsontdekbaarheid', {
    p_group_id: groupId,
    p_naar: naar,
    p_bevestigd: bevestigd,
  });

  if (error) {
    reportError(error, 'groups.set_discoverable', { group_id: groupId });
    return { ok: false, melding: t('ontdek.mislukt') };
  }

  const uit = data as unknown as {
    ok?: boolean;
    reason?: string;
    ontdekbaar?: boolean;
    klassement?: boolean;
  };
  if (uit.ok !== true) return { ok: false, melding: meldingBijReden(uit.reason) };

  // ⚠️ Sinds 0336 zet vindbaar maken ook het klassement uit en geeft de RPC zijn stand terug (`klassement`).
  //    `null` betekent "niet gemeld": het scherm laat zijn eigen stand dan staan en verzint er geen.
  return { ok: true, waarde: { ontdekbaar: uit.ontdekbaar ?? naar, klassement: uit.klassement ?? null } };
}
