import { t } from '../../shared/i18n';

// ⚠️ Rechtstreeks uit `auth/avatar.ts` en niet via de barrel, met één reden op
//    één plek: `docs/decisions/2026-09-11-een-kiezer-is-geen-ui.md` §5.
import { metGetekendeAvatars } from '../auth/avatar';

import type { Database, Tables, TablesUpdate } from '../../lib/database.types';
import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import {
  apparaatTijdzone,
  groupPeriod,
  normaliseerZone,
  now,
  type Groepsperiode,
  type Weekday,
} from '../../shared/time';
import { invoerfout, type Pagina, type Resultaat, type RpcRij } from '../../shared/api';

import { weigeringstekst } from './deelbevestiging';
import type { DoelGroep } from './deling';
import { huidigeGroepsperiode } from './periods';
import {
  codeSchema,
  groepPatchSchema,
  groepSchema,
  leesKlassementAan,
  leesZichtbaarheid,
  normaliseerCode,
  type GroepInvoer,
  type GroepPatch,
  type Zichtbaarheid,
} from './schemas';
import { toonNaam } from '@/shared/naam';

// ⚠️ Opnieuw geëxporteerd zodat de aanroepers via `modules/<naam>/index.ts`
//    ongemoeid blijven. De definitie staat sinds 25-08-2026 in `shared/api`;
//    hij stond hiervoor zeven keer woordelijk in deze codebase.
export type { Pagina, Resultaat };

/**
 * Buddy-groepen — EPIC 5.
 *
 * ⚠️ Vier dingen die hier niet gebeuren, en waar de reden bij hoort:
 *
 *    1. **Er wordt nergens een uitnodigingscode bedacht.** Die komt uit
 *       `create_group()` of `rotate_invite_code()`. Een code die de client kiest,
 *       is geen code maar een verzoek — dezelfde fout als de vier
 *       client-gekozen waarden die migratie 0006 heeft dichtgezet.
 *
 *    2. **Er wordt nergens een week uitgerekend.** Het groepsoverzicht krijgt de
 *       begindatum van de lopende periode mee uit `periods.ts`, die hem uit
 *       `shared/time` haalt (CLAUDE.md, correctheidsregel 7).
 *
 *    3. **Er wordt nergens op lidmaatschap gefilterd om iets te verbergen.** Dat
 *       doen de policies. Een `.eq('user_id', ...)` erbij zou suggereren dat de
 *       beveiliging hier zit, en dat is precies het misverstand dat je niet wilt.
 *
 *    4. **Er komt nooit servertekst op het scherm.** De RPC's geven sinds 0017 en
 *       0018 een kort kenmerk terug (`rate_limited`, `not_admin`) en de zin
 *       hoort thuis in dit bestand. Een eerdere versie liet "leesbare"
 *       servermeldingen door en dat lekte Postgres-jargon en tabelnamen —
 *       precies wat `shared/ui/AsyncView.tsx` verbiedt.
 */

export type Groep = Tables<'groups'>;

/**
 * Een groep zoals `fetchMijnGroepen()` hem oplevert — QS8-387.
 *
 * ⚠️ **De sleutels zijn exact de kolomlijst van die query en geen kolom meer.**
 *    Ontbreekt `invite_code` hier, dan is dat geen vergeetachtigheid maar de hele
 *    bedoeling: een lijstquery die overal draait, hoort geen deelbare code op te
 *    halen. Wie de code nodig heeft, gebruikt `fetchGroep()`.
 *
 * ⚠️ **Voeg hier nooit een sleutel toe zonder hem ook aan de `select` toe te
 *    voegen.** Dat is precies de fout die dit type moest wegnemen — dan liegt
 *    het type weer, alleen in een nieuwe vorm.
 *
 *    Zelfde vorm als `Mijlpaal` in `src/modules/goals/weekly.ts`, dat dit al
 *    goed deed.
 */
export type Lijstgroep = Pick<
  Groep,
  | 'id'
  | 'name'
  | 'icon'
  | 'huddle_day'
  | 'tz'
  | 'status'
  | 'created_at'
  | 'created_by'
  | 'zichtbaarheid'
  // QS8-651: `isTeamgroep()` leest dit veld; zonder gaat een teamgroep als enige kandidaat stil door voor een keuze.
  | 'organization_id'
  // QS8-908: in een automatische groep deel je geen omschrijving van een to-do (besluit op QS8-906).
  | 'automatisch'
  // QS8-908: en niet in een vindbare groep (tweede besluit op QS8-906).
  | 'ontdekbaar'
>;
export type Lidmaatschap = Tables<'group_members'>;


export const LEDEN_PER_PAGINA = 20;


// ---------------------------------------------------------------------------
// Uitkomsten van de RPC's
// ---------------------------------------------------------------------------

/**
 * De RPC's geven `{ ok, reason }` terug in plaats van een exception te gooien.
 *
 * ⚠️ Dat is geen stijlkeuze. Een `raise exception` in een SECURITY DEFINER-RPC
 *    rolt de transactie terug, inclusief alles wat je net wilde onthouden — zo
 *    telde de limiet op uitnodigingspogingen jarenlang niets (migratie 0017).
 */
interface RpcUitkomst {
  readonly ok?: boolean;
  readonly reason?: string;
  readonly group?: Groep;
  readonly group_id?: string;
  readonly invite_code?: string;
  readonly invite_revoked?: boolean;
}

/**
 * De redenen die de RPC's teruggeven, in gewone taal.
 *
 * ⚠️ **Een functie en geen constante** — QS8-115. Een `const` met `t()` erin
 *    wordt één keer bij het importeren opgebouwd, en dat is vóórdat het profiel
 *    geladen is; de taal staat dan vast op de apparaattaal. Zelfde val als bij
 *    `BEVESTIGING` in `shared/ui`, `verwijderMelding()` in `auth` en de twee
 *    tabellen in `completions/approvals.ts`.
 *
 * ⚠️ Geen van deze zinnen noemt wélke groep of wie erin zit. Een onbekende code
 *    hoort geen informatie op te leveren over een groep waar je niet in zit —
 *    anders is een uitnodigingslink een zoekmachine.
 */
function meldingen(): Readonly<Record<string, string>> {
  return {
    // join_group_with_code
    rate_limited: t('groep.rate_limited'),
    invalid: t('groep.ongeldige_link'),
    group_full: t('groep.vol'),
    too_many_groups: t('groep.te_veel_groepen'),
    // ⚠️ Migratie 0092: een uitnodigingslink naar een gearchiveerde groep. De
    //    code blijft geldig, de groep niet meer.
    //
    // ⚠️ **Een eigen sleutel en niet `groep.gearchiveerd`, en dat verschil is het
    //    publiek.** Deze melding gaat naar een **niet-lid** dat een link volgt.
    //    `groep.gearchiveerd` zegt sinds 0153 "je kunt alles teruglezen" — waar
    //    voor een lid, en onzin voor iemand die er nooit in zat en er ook niet in
    //    komt. Gevonden door de security-ronde: één sleutel op twee plekken die
    //    verschillende dingen moeten zeggen.
    archived: t('groep.link_gearchiveerd'),

    // create_group
    name_too_short: t('groep.naam_kort'),
    name_too_long: t('groep.naam_lang'),
    // ⚠️ QS8-515, migratie 0287. `create_group()` strijkt de naam tot een vast
    //    punt; weigert een CHECK op `groups.name` hem dán nog, dan komt deze
    //    reden terug in plaats van een kale 23514. Via de app is dat onbereikbaar
    //    — `groepSchema` strijkt dezelfde naam client-side — maar een
    //    rechtstreekse RPC-aanroep hoort een leesbare melding te krijgen en geen
    //    constraintnaam.
    name_invalid: t('groep.naam_ongeldig'),
    bad_huddle_day: t('groep.slechte_huddledag'),
    daily_limit: t('groep.daglimiet'),

    // rotate_invite_code, set_invite_revoked en zet_huddledag
    not_admin: t('groep.geen_beheerder'),

    // zet_huddledag (QS8-360, migratie 0208)
    //
    // ⚠️ De drie periodefouten hieronder zijn geen gebruikersfout maar een
    //    scherm dat met een verouderde groep rekent: de client stuurt de oude en
    //    de nieuwe periodestart mee, en de database toetst ze allebei. Eén
    //    melding voor alle drie — de gebruiker kan alleen verversen.
    ongeldige_dag: t('beheer.huddledag_ongeldig'),
    // ⚠️ `too_soon` staat hier níét, en `not_confirmed` ook niet: die twee
    //    bestaan al voor `zet_groepszichtbaarheid()` en zeggen daar iets over de
    //    zichtbaarheid. Eén reden met twee betekenissen hoort niet in één
    //    tabel — `zetHuddledag()` vertaalt hem bij de aanroep, waar bekend is
    //    wélke handeling er geweigerd is.
    ongeldige_periode: t('beheer.huddledag_verlopen'),
    periode_valt_niet_op_huddledag: t('beheer.huddledag_verlopen'),
    oude_periode_valt_niet_op_huddledag: t('beheer.huddledag_verlopen'),
    periode_bevat_vandaag_niet: t('beheer.huddledag_verlopen'),

    // verlaat_groep (QS8-57, migratie 0102)
    not_member: t('verlaten.geen_lid'),
    last_admin: t('verlaten.laatste_beheerder'),
    unknown_successor: t('verlaten.geen_geldige_opvolger'),
    successor_is_self: t('verlaten.geen_geldige_opvolger'),

    // zet_groepszichtbaarheid (besluit A41, migratie 0076)
    not_confirmed: t('zichtbaarheid.niet_bevestigd'),
    unknown_visibility: t('zichtbaarheid.onbekend'),
    unchanged: t('zichtbaarheid.ongewijzigd'),
    too_soon: t('zichtbaarheid.te_snel'),
    // Migratie 0442: een groep met onbekenden (vindbaar geweest, of uitgenodigd vanaf een profiel) kan niet open.
    met_onbekenden: t('zichtbaarheid.met_onbekenden'),
  };
}

function melding(reason: string | undefined, terugval: string): string {
  return meldingen()[reason ?? ''] ?? terugval;
}

function uitkomstVan(data: unknown): RpcUitkomst {
  return (data ?? {}) as RpcUitkomst;
}

// ---------------------------------------------------------------------------
// Lezen
// ---------------------------------------------------------------------------

/**
 * De groepen waar deze gebruiker lid van is.
 *
 * ⚠️ Geen filter op `user_id` nodig: `groups_select` laat uitsluitend groepen
 *    door waar je lid van bent.
 *
 * ⚠️ Een expliciete kolomlijst en geen `select('*')`. Het lijstscherm heeft de
 *    uitnodigingscode niet nodig, en een code die je niet ophaalt kan niet in een
 *    cache of een schermafbeelding belanden.
 *
 * ⚠️⚠️ **En daarom is het retourtype een `Lijstgroep` en geen `Groep`** — QS8-387.
 *    Tot 09-09-2026 stond hier `Promise<readonly Groep[]>` met
 *    `as unknown as Groep[]` eronder, en dan staan `invite_code` en
 *    `invite_revoked` **wel in het type en niet in de gegevens**. TypeScript
 *    zwijgt, `groep.invite_code` typecheckt als `string`, is `undefined`, en
 *    `normaliseerCode(undefined)` doet `.trim()` op undefined: een wit scherm.
 *    📏 Bij QS8-229 was dat precies de knop waar dat issue over ging — de
 *    uitnodigingslink delen.
 *
 *    De cast wás de enige controle op de kolomkeuze, en een cast controleert
 *    niets. Nu draagt het type de lijst, en supabase-js leidt de kolommen zelf
 *    af — dus valt het uit elkaar lopen van beide kanten op.
 */
export async function fetchMijnGroepen(): Promise<readonly Lijstgroep[]> {
  const { data, error } = await supabase()
    .from('groups')
    .select('id, name, icon, huddle_day, tz, status, created_at, created_by, zichtbaarheid, organization_id, automatisch, ontdekbaar')
    // ⚠️ **Deze filter is er sinds 0153 en hij is dragend, geen vangnet.** Tot die
    //    migratie gaf `groups_select` een gearchiveerde groep helemaal niet terug,
    //    dus elke aanroeper kreeg vanzelf alleen levende groepen. Nu niet meer, en
    //    dat raakt meer dan het lijstscherm: `Straf` op `app/doel/[id].tsx` bouwt
    //    hier zijn keuzelijst van begunstigde groepen mee, en zou een archief
    //    aanbieden als ontvanger van een commitment device — waarna
    //    `commitments_insert` weigert en de gebruiker een generieke storing ziet,
    //    op het scherm waar domeinregel 5 juist maximale zorgvuldigheid vraagt.
    //
    //    Gevonden door de security-ronde op 0153. Een archief lees je terug via
    //    `fetchGroep()` en het beheerscherm; hij hoort niet mee te doen in lijsten
    //    waar je iets mee áán gaat.
    .neq('status', 'archived')
    .order('created_at', { ascending: true })
    .limit(50);

  if (error) {
    reportError(error, 'groups.mine');
    throw new Error(t('groep.groepen_laden'));
  }

  // ⚠️ Geen cast meer. Klopt de kolomlijst hierboven niet meer met `Lijstgroep`,
  //    dan is dat hier een compileerfout in plaats van een verrassing op het
  //    scherm.
  return data ?? [];
}

/**
 * Eén groep, met de uitnodigingscode erbij.
 *
 * ⚠️ Een niet-lid krijgt hier `null`, precies zoals bij een groep die niet
 *    bestaat. Dat onderscheid hoort niet te bestaan: anders is dit een orakel
 *    dat vertelt welke groeps-id's echt zijn.
 */
export async function fetchGroep(groupId: string): Promise<Groep | null> {
  const { data, error } = await supabase()
    .from('groups')
    .select('*')
    .eq('id', groupId)
    .maybeSingle();

  if (error) {
    reportError(error, 'groups.get', { group_id: groupId });
    throw new Error(t('groep.groep_laden'));
  }

  return data;
}

/**
 * Het lidmaatschap van één gebruiker in één groep.
 *
 * ⚠️ Hiermee en niet met een regel uit het overzicht wordt bepaald of je
 *    beheerder bent. Dat lijkt omslachtig — de rol staat ook in
 *    `group_overview` — maar dan hangt een autorisatie-afgeleide aan de vraag of
 *    je toevallig op pagina één staat.
 */
export async function fetchMijnLidmaatschap(
  groupId: string,
  userId: string,
): Promise<Lidmaatschap | null> {
  const { data, error } = await supabase()
    .from('group_members')
    .select('*')
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    reportError(error, 'groups.membership', { group_id: groupId });
    throw new Error(t('groep.lidmaatschap_laden'));
  }

  return data;
}

/**
 * Eén regel van het groepsoverzicht — QS8-55.
 *
 * ⚠️ Wat hier niet in staat, staat er met opzet niet in: geen puntentotaal, geen
 *    gemiste weken, geen weekstatus, geen `last_cycle_start` en sinds migratie
 *    0019 ook geen `best_streak` — want `best_streak > current_streak` is
 *    sluitend bewijs dat iemand een reeks verbroken heeft. Wat er wél staat,
 *    staat er omdat het een positief signaal is.
 *
 * ⚠️ `closed_this_period` is aanwezigheid en geen prestatie: De Ketting telt
 *    opdagen. Binnen de lopende periode betekent `false` niets anders dan "nog
 *    niet" — en daarom vraagt deze module uitsluitend de lopende periode op.
 *
 * ⚠️ **Buiten die periode betekent het sinds 0104 `null` en niet `false`.** Wie
 *    hier ooit een periodekiezer of een terugblik bovenop bouwt, krijgt van
 *    TypeScript een fout in plaats van een lijst zonder vinkjes die leest als
 *    "iedereen heeft die week gemist".
 */
export interface Groepslid {
  readonly user_id: string;
  readonly display_name: string;
  readonly avatar_url: string | null;
  readonly role: string;
  readonly member_status: string;
  readonly goal_id: string | null;
  readonly goal_title: string | null;
  readonly goal_target_date: string | null;
  readonly milestones_total: number;
  readonly milestones_done: number;
  readonly current_streak: number | null;
  /**
   * De beste reeks ooit — **alleen gevuld in een open groep** (besluit A41,
   * migratie 0078) en voor de eigenaar zelf.
   *
   * ⚠️ `null` betekent hier "niet voor jou" en niet "geen waarde":
   *    `user_streaks.best_streak` is `not null default 0`. In een beschermde
   *    groep is dit veld dus altijd `null`, en dát is de bescherming — `best >
   *    current` is sluitend bewijs van een verbroken reeks.
   */
  readonly best_streak: number | null;
  /**
   * De laatste cyclus die in de reeks meetelde — zelfde regel als
   * `best_streak`.
   *
   * ⚠️ Hier is `null` wél dubbelzinnig (de kolom is nullable: niemand heeft nog
   *    een cyclus afgerond), en dat valt de goede kant op. Wie hem niet mag
   *    zien, leert niets uit een `null` die twee dingen kan betekenen; wie hem
   *    wél mag zien, krijgt altijd de echte waarde.
   */
  readonly last_cycle_start: string | null;
  /**
   * Heeft dit lid deze groepsperiode iets afgerond?
   *
   * ⚠️ **Drie standen sinds migratie 0104, en de derde is de belangrijkste.**
   *    `true` = afgerond, `false` = nog niet, **`null` = geen antwoord**: de
   *    gevraagde periode valt buiten het venster van acht dagen dat een
   *    beschermde groep teruggeeft.
   *
   *    Tot 0104 was `null` en `false` hetzelfde, en dat is een liegend geheel
   *    (onwrikbare regel 18): de bescherming ís een `false` en een lijst zónder
   *    vinkjes leest als "iedereen heeft die week gemist". Dat er vandaag maar
   *    één aanroeper is die de lópende periode doorgeeft, maakt het geen
   *    non-probleem — het maakt het een landmijn met een lange lont.
   *
   * ⚠️ Zelfde regel als bij `best_streak` hierboven: geen `?? false`. Dat zou
   *    van "daar zeg ik niets over" een bewering maken waar de database er geen
   *    deed.
   */
  readonly closed_this_period: boolean | null;
}

/**
 * De rij zoals de RPC hem teruggeeft.
 *
 * ⚠️ Afgeleid van het gegenereerde type en niet met de hand overgetypt. Dat is
 *    het hele punt van dit patroon: hernoemt iemand een kolom in
 *    `group_overview()`, dan breekt de build hier en niet pas op een scherm.
 *    De nullability klopt in de generator níét — kolommen van een
 *    set-returning functie komen er nooit als nullable uit, terwijl de left joins
 *    ze wel degelijk leeg kunnen laten — dus die wordt hier toegevoegd.
 */
type RpcOverzichtRij = Database['public']['Functions']['group_overview']['Returns'][number];
type OverzichtRij = RpcRij<RpcOverzichtRij>;

/**
 * Zet een rij om, of geeft `null` als hij niet bruikbaar is.
 *
 * ⚠️ De controle staat op `user_id`. `display_name` staat er bewust níét bij:
 *    `profiles.display_name` is NOT NULL en de functie doet een inner join, dus
 *    die controle zou nooit afgaan — een vangnet onder een plek waar niemand
 *    valt. Wat wél leeg kan zijn (`goal_id`, `goal_title`, `current_streak`) komt
 *    uit left joins en is een geldige uitkomst, geen fout.
 */
function naarGroepslid(rij: OverzichtRij): Groepslid | null {
  if (typeof rij.user_id !== 'string') {
    reportError(new Error('Rij uit group_overview zonder user_id'), 'groups.parse');
    return null;
  }

  return {
    user_id: rij.user_id,
    display_name: toonNaam(rij.display_name),
    avatar_url: rij.avatar_url,
    role: rij.role ?? 'member',
    member_status: rij.member_status ?? 'active',
    goal_id: rij.goal_id,
    goal_title: rij.goal_title,
    goal_target_date: rij.goal_target_date,
    milestones_total: rij.milestones_total ?? 0,
    milestones_done: rij.milestones_done ?? 0,
    current_streak: rij.current_streak,
    // ⚠️ Geen `?? 0` op deze twee. Dat zou van "niet voor jou" een `0` maken, en
    //    dan toont een beschermde groep "beste reeks: 0" — een getal dat een
    //    bewering doet waar de database er geen deed. Zie besluit A41.
    best_streak: rij.best_streak,
    last_cycle_start: rij.last_cycle_start,
    // ⚠️ Geen `?? false`. `null` is hier een stand en geen ontbrekende waarde —
    //    zie de uitleg bij het veld, en migratie 0104.
    closed_this_period: rij.closed_this_period,
  };
}

/**
 * Waar de volgende pagina leden begint — 0152 (QS8-149).
 *
 * ⚠️ **Een waarde en geen plek, en dat is het hele punt.** De rij waar deze
 *    cursor naar wijst mag verdwijnen; `(joined_at, user_id) >` blijft dan een
 *    geldige vergelijking. Een `offset` verwijst naar een plek in een lijst die
 *    onder je handen korter wordt — en hier maakt niet de kijker hem korter maar
 *    een vertrek of een beheerder, wat precies de reden was dat deze van de drie
 *    offsetlijsten als laatste ging.
 */
export interface Ledencursor {
  readonly joinedAt: string;
  readonly userId: string;
}

export interface Ledenpagina extends Pagina<Groepslid> {
  /** De cursor voor de vólgende pagina, of `null` als er niets meer achter zit. */
  readonly cursor: Ledencursor | null;
}

/**
 * Het groepsoverzicht in één ronde — QS8-55.
 *
 * ⚠️ De klassieke N+1 van dit project. Eén RPC levert lid, gekoppeld doel,
 *    mijlpaalvoortgang, reeks én of deze periode al afgesloten is. Per lid
 *    opnieuw bevragen is hier de valkuil die het beslisdocument met naam noemt,
 *    en er staat een test op met twaalf leden die telt hoeveel verzoeken het
 *    kost: `overzicht-rondes.test.ts`.
 *
 * ⚠️ **Die zin stond hier vanaf het begin, en de test bestond niet** — nergens.
 *    Sinds 25-08-2026 klopt hij. Dat is de duurste vorm die dit project kent, in
 *    zijn zuiverste gedaante: een bewéring over een controle in plaats van de
 *    controle, waardoor iedereen die het commentaar leest de vraag overslaat.
 *    Verplaats deze verwijzing niet zonder de test mee te nemen.
 */
export async function fetchGroepsoverzicht(
  groupId: string,
  periode: Groepsperiode,
  opties: { readonly na?: Ledencursor | null } = {},
): Promise<Ledenpagina> {
  const na = opties.na ?? null;

  // ⚠️ **Beide cursorwaarden of geen van beide, en dat staat hier als vórm.**
  //    Migratie 0152 behandelt een half ingevulde cursor als "geen cursor", maar
  //    dat is de tweede grendel. Deze is de eerste: er is geen tak waarin er één
  //    van de twee meegaat, dus de fout is hier niet te máken. Dezelfde
  //    constructie als in `fetchBeoordelingen()` (0125).
  const argumenten =
    na === null
      ? { p_group_id: groupId, p_period_start: periode.startDate, p_limit: LEDEN_PER_PAGINA }
      : {
          p_group_id: groupId,
          p_period_start: periode.startDate,
          p_limit: LEDEN_PER_PAGINA,
          p_na_joined_at: na.joinedAt,
          p_na_user_id: na.userId,
        };

  const { data, error } = await supabase().rpc('group_overview', argumenten);

  if (error) {
    reportError(error, 'groups.overview', { group_id: groupId });
    throw new Error(t('groep.overzicht_laden'));
  }

  const ruw = (data ?? []) as readonly OverzichtRij[];
  const rijen = await metGetekendeAvatars(
    ruw.map(naarGroepslid).filter((lid): lid is Groepslid => lid !== null),
    'avatar_url',
  );

  // ⚠️ Onbruikbare rijen gaan óók van het totaal af. Zonder die aftrek blijft
  //    `meer` op waar staan en toont de UI voor altijd "11 van 12" zonder dat er
  //    een twaalfde te laden valt.
  const overgeslagen = ruw.length - rijen.length;
  const totaal = Math.max(0, (ruw[0]?.total_members ?? rijen.length) - overgeslagen);

  return {
    rijen,
    totaal,
    // ⚠️ **`meer` is voortaan "er kwam een volle pagina terug" en geen rekensom.**
    //    Het was `offset + opgehaald < totaal`, en juist die klopt niet zodra er
    //    tussendoor iemand vertrekt: het totaal daalt, de teller niet. Een volle
    //    pagina kost hoogstens één leeg verzoek aan het eind en kan niet liegen.
    meer: ruw.length === LEDEN_PER_PAGINA,
    cursor: volgendeLedencursor(ruw),
  };
}

/**
 * De cursor voor de volgende pagina, uit de laatste rij die de server stuurde.
 *
 * ⚠️ **Uit `ruw` en niet uit `rijen`, en dat verschil is een vastloper.** Een rij
 *    die `naarGroepslid()` niet kan lezen valt uit `rijen` weg. Zou de cursor
 *    daaruit komen, dan is de laatste brúikbare rij de grens, komt de onleesbare
 *    rij bij de volgende pagina weer mee, valt daar weer weg — en blijf je "meer
 *    laden" indrukken op dezelfde pagina. Uit `ruw` schuift hij er definitief
 *    langs, precies één keer gemeld door `reportError`.
 *
 * ⚠️ **En daarom de láátste rij en niet de laatste brúikbare.** Bij 0125 zocht de
 *    eerste versie terug naar een rij die allebei de waarden had, en dat is
 *    exact dezelfde lus met een stap ertussen. `naarGroepslid()` valt bovendien
 *    op `user_id` — één van de twee cursorkolommen — dus een rij die afvalt kan
 *    nog steeds een geldige cursor dragen zolang `joined_at` er staat.
 *
 * ⚠️ **Kan de laatste rij zélf geen cursor leveren, dan is er geen cursor.** Het
 *    bladeren stopt dan, en dat is de goede kant om op te leunen: `user_id` en
 *    `joined_at` staan allebei in de primaire sleutel of op NOT NULL, dus dit
 *    kán alleen als de functie iets anders teruggeeft dan haar handtekening
 *    zegt. Doorgaan zou betekenen dat je gokt waar je bent.
 */
function volgendeLedencursor(ruw: readonly OverzichtRij[]): Ledencursor | null {
  const laatste = ruw[ruw.length - 1];
  if (typeof laatste?.joined_at !== 'string' || typeof laatste.user_id !== 'string') {
    return null;
  }
  return { joinedAt: laatste.joined_at, userId: laatste.user_id };
}

// ---------------------------------------------------------------------------
// Schrijven
// ---------------------------------------------------------------------------

/**
 * Maakt een groep aan — QS8-52.
 *
 * ⚠️ Loopt via de RPC en niet via een insert. Twee losse inserts kunnen halverwege
 *    stranden en laten dan een groep zonder leden achter — een groep die
 *    vervolgens voor niemand zichtbaar is, ook niet voor zijn eigen oprichter.
 *    De policy `groups_insert` staat sinds migratie 0016 dan ook op `false`.
 */
export async function maakGroep(invoer: GroepInvoer): Promise<Resultaat<Groep>> {
  // Wél valideren, net als `wijzigGroep`. De server is de waarheid en weigert dit
  // ook, maar een lege naam hoort niet eerst een netwerkronde te kosten.
  const gevalideerd = groepSchema.safeParse(invoer);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('groep.invoer')) };
  }

  const { data, error } = await supabase().rpc('create_group', {
    group_name: gevalideerd.data.name,
    huddle_day: gevalideerd.data.huddle_day,
    // ⚠️ Uit `shared/time` en niet rechtstreeks uit `Intl`. Dit is de groepsklok
    //    van domeinregel 1: `groups.tz` bepaalt de huddledag, de weekafsluiting
    //    en De Ketting voor iedereen in deze groep. Een lege of onbekende waarde
    //    is hier geen persoonlijk ongemak maar een groep waarvan de week op het
    //    verkeerde moment omslaat. Zie `apparaatTijdzone()`.
    tz: apparaatTijdzone(),
    // ⚠️ Besluit A41 (migratie 0076). De server valt bij een onbekende waarde
    //    terug op `beschermd` en weigert niet — dat is dezelfde keuze als bij
    //    `tz`: een groep die per ongeluk beschermd is, kan alsnog open; een groep
    //    die per ongeluk open is, heeft de gemiste weken van zijn leden al laten
    //    zien.
    zichtbaarheid: gevalideerd.data.zichtbaarheid,
  });

  if (error) {
    reportError(error, 'groups.create');
    return { ok: false, melding: t('groep.aanmaken_mislukt_kort') };
  }

  const uitkomst = uitkomstVan(data);
  if (uitkomst.ok !== true || uitkomst.group === undefined) {
    return {
      ok: false,
      melding: melding(uitkomst.reason, t('groep.aanmaken_mislukt')),
    };
  }

  return { ok: true, waarde: uitkomst.group };
}

/**
 * Werkt de instellingen van een groep bij — QS8-58 voor de huddledag.
 *
 * ⚠️ Alleen een beheerder komt hier doorheen (`groups_update`), en zelfs een
 *    beheerder raakt de uitnodigingscode niet: sinds 0019 heeft `authenticated`
 *    geen UPDATE-recht op die kolom, en de trigger `groups_guard` zet hem
 *    bovendien terug. Wie de link wil vervangen, gebruikt `vernieuwUitnodiging()`.
 *
 * ⚠️ **De huddledag gaat hier sinds QS8-360 niet meer doorheen.** Hij verschuift
 *    de groepsperiode, en een kale PATCH liet de lopende periode onbereikbaar
 *    achter: een lid met een openstaande weekafsluiting kon die nooit meer
 *    afronden, en het groepsoverzicht bleef daar `false` melden — een gemiste
 *    week van iemand anders, veroorzaakt door een derde. De weg is
 *    `zetHuddledag()` hieronder.
 *
 * ⚠️ Wat er níét verandert: de geschiedenis wordt niet herberekend. Een
 *    `chain_links`-rij van een afgelopen periode draagt de `group_period_start`
 *    waarmee hij gelegd is. Alleen de periode die nú loopt verhuist mee, want
 *    zijn start ís de afspraak die verzet wordt.
 */
export async function wijzigGroep(
  groupId: string,
  patch: GroepPatch,
): Promise<Resultaat<Groep>> {
  const gevalideerd = groepPatchSchema.safeParse(patch);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('groep.invoer')) };
  }

  // ⚠️ **Deze lijst is met de hand en dat is een bekende val.** Staat een veld
  //    wél in `groepPatchSchema` en niet hier, dan typecheckt de aanroep,
  //    valideert hij, geeft `ok: true` terug — en verandert er niets. De
  //    code-critic-ronde van 24-08 vond dat bij `zichtbaarheid`; de reden staat
  //    boven het schema. `wijzigen.test.ts` legt de twee lijsten sinds QS8-65
  //    naast elkaar, zodat een volgend veld niet stilletjes doodvalt.
  const update: TablesUpdate<'groups'> = {};
  if (gevalideerd.data.name !== undefined) update.name = gevalideerd.data.name;
  if (gevalideerd.data.evidence_policy !== undefined) {
    update.evidence_policy = gevalideerd.data.evidence_policy;
  }
  if (gevalideerd.data.approval_rule !== undefined) {
    update.approval_rule = gevalideerd.data.approval_rule;

    // ⚠️ Terug naar `any` of `majority` léégt het quorum, ook als de aanroeper er
    //    niets over zei. Anders blijft het getal staan en weigert de database de
    //    hele update op `groups_quorum_bij_regel` — een storingsmelding op een
    //    handeling die de gebruiker correct deed.
    if (gevalideerd.data.approval_rule !== 'quorum') update.approval_quorum = null;
  }
  if (gevalideerd.data.approval_quorum !== undefined) {
    update.approval_quorum = gevalideerd.data.approval_quorum;
  }
  if (gevalideerd.data.season_cadence !== undefined) {
    update.season_cadence = gevalideerd.data.season_cadence;
  }

  // ⚠️ QS8-231. Alle drie mogen `null` zijn — dat is "haal weg" en niet "laat
  //    staan"; zie het schema. `ontdekbaar` staat hier bewust niet: die kolom
  //    heeft geen kolomgrant, `guard_group_update()` zet hem terug, en de enige
  //    route is `zet_groepsontdekbaarheid()`.
  if (gevalideerd.data.categorie !== undefined) update.categorie = gevalideerd.data.categorie;
  if (gevalideerd.data.omschrijving !== undefined) {
    update.omschrijving = gevalideerd.data.omschrijving;
  }
  if (gevalideerd.data.voertaal !== undefined) update.voertaal = gevalideerd.data.voertaal;

  const { data, error } = await supabase()
    .from('groups')
    .update(update)
    .eq('id', groupId)
    .select('*')
    .single();

  if (error) {
    reportError(error, 'groups.update', { group_id: groupId });
    return { ok: false, melding: t('groep.opslaan_mislukt') };
  }

  return { ok: true, waarde: data };
}

/**
 * Verzet de huddledag van een groep — QS8-360, migratie 0208.
 *
 * ⚠️ **Waarom dit geen kolom in `wijzigGroep()` meer is.** De huddledag bepaalt
 *    waar de groepsperiode begint. 📏 Gemeten vóór 0208: na een kale PATCH kon
 *    een lid zijn openstaande weekafsluiting nooit meer afronden
 *    (`bewaak_week_review_periode()` gaf 22023), bleef het groepsoverzicht daar
 *    `closed_this_period = false` melden — een gemiste week van iemand anders,
 *    zichtbaar voor de groep — en telde de schakel van wie wél had afgesloten
 *    niet meer mee, zodat hij een tweede kon leggen voor dezelfde week.
 *
 * ⚠️ **De twee periodestarts komen hiervandaan en niet uit de database**, want
 *    de groepsklok hoort in `shared/time` (correctheidsregel 7). De database
 *    toetst ze allebei: elk op zijn eigen huddledag, en beide vensters moeten
 *    vandaag bevatten. Rekent dit scherm met een verouderde groep, dan is dat
 *    een weigering en geen stille verschuiving.
 *
 * ⚠️ De aanroeper geeft de groep mee zoals hij hem heeft — de oude huddledag en
 *    de tijdzone staan erin. Ze opnieuw ophalen zou een tweede bron maken voor
 *    iets waar de aanroeper al mee op het scherm rekent.
 *
 * ⚠️ **`bevestigd` is geen formaliteit.** 📏 Een verzetting kan de lopende week
 *    van de ánderen tot vandaag inkorten — gemeten: `09-08 .. 09-14` werd
 *    `09-02 .. 09-08`. Dat is niet te verbieden, want élke verzetting maakt de
 *    week korter of langer; het hoort een bewuste handeling te zijn
 *    (domeinregel 5). De RPC weigert zonder, en remt bovendien op één
 *    wisseling per dag.
 */
export async function zetHuddledag(
  groep: { readonly id: string; readonly huddle_day: number; readonly tz: string },
  nieuweDag: Weekday,
  bevestigd: boolean,
): Promise<Resultaat<number>> {
  const oude = huidigeGroepsperiode(groep);
  const nieuwe = groupPeriod({ huddleDay: nieuweDag, tz: normaliseerZone(groep.tz) }, now());

  const { data, error } = await supabase().rpc('zet_huddledag', {
    p_group_id: groep.id,
    p_dag: nieuweDag,
    p_oude_start: oude.startDate,
    p_nieuwe_start: nieuwe.startDate,
    p_bevestigd: bevestigd,
  });

  if (error) {
    reportError(error, 'groups.set_huddle_day', { group_id: groep.id });
    return { ok: false, melding: t('groep.opslaan_mislukt') };
  }

  const uit = data as unknown as { ok?: boolean; reason?: string; huddle_day?: number };
  if (uit.ok !== true) {
    // ⚠️ `too_soon` betekent hier iets anders dan in de gedeelde tabel, waar hij
    //    over de zichtbaarheidsrem gaat. Zelfde woord, andere handeling.
    if (uit.reason === 'too_soon') {
      return { ok: false, melding: t('beheer.huddledag_te_snel') };
    }
    return { ok: false, melding: melding(uit.reason, t('groep.opslaan_mislukt')) };
  }

  return { ok: true, waarde: uit.huddle_day ?? nieuweDag };
}

/** Nieuwe uitnodigingscode. De oude link werkt daarna niet meer — QS8-52. */
export async function vernieuwUitnodiging(groupId: string): Promise<Resultaat<string>> {
  const { data, error } = await supabase().rpc('rotate_invite_code', { p_group_id: groupId });

  if (error) {
    reportError(error, 'groups.rotate', { group_id: groupId });
    return { ok: false, melding: t('groep.link_vernieuwen_mislukt') };
  }

  const uitkomst = uitkomstVan(data);
  if (uitkomst.ok !== true || typeof uitkomst.invite_code !== 'string') {
    return { ok: false, melding: melding(uitkomst.reason, t('groep.link_vernieuwen_mislukt_kort')) };
  }

  return { ok: true, waarde: uitkomst.invite_code };
}

/** Sluit of heropent de uitnodigingslink zonder de code te vervangen — QS8-52. */
export async function zetUitnodigingIngetrokken(
  groupId: string,
  ingetrokken: boolean,
): Promise<Resultaat<boolean>> {
  const { data, error } = await supabase().rpc('set_invite_revoked', {
    p_group_id: groupId,
    p_revoked: ingetrokken,
  });

  if (error) {
    reportError(error, 'groups.revoke', { group_id: groupId });
    return { ok: false, melding: t('groep.actie_mislukt') };
  }

  const uitkomst = uitkomstVan(data);
  if (uitkomst.ok !== true) {
    return { ok: false, melding: melding(uitkomst.reason, t('groep.actie_mislukt_kort')) };
  }

  return { ok: true, waarde: uitkomst.invite_revoked ?? ingetrokken };
}

/**
 * Zet de zichtbaarheid van een groep om — besluit A41, grens 3 (QS8-132).
 *
 * ⚠️ **`bevestigd` is geen formaliteit en hoort daarom een parameter te zijn.**
 *    De RPC weigert zonder, en de default in de database is `false`. Een groep
 *    die van beschermd naar open gaat, verandert met terugwerkende kracht wat er
 *    over de ándere leden zichtbaar wordt — dat is dezelfde zwaarte als een
 *    commitment device (domeinregel 5), en dus nooit één klik.
 *
 * ⚠️ De kolom is voor geen enkele client schrijfbaar (migratie 0076 §2), dus dit
 *    is de énige route. Een `update` op `groups` zou stil niets doen: de trigger
 *    zet de waarde terug.
 *
 * ⚠️ Terug naar `beschermd` kan altijd; naar `open` hooguit één keer per etmaal.
 *    De rem staat alleen op de onveilige richting, want een beheerder die zich
 *    vergist heeft, moet dat onmiddellijk kunnen terugdraaien.
 */
export async function zetGroepszichtbaarheid(
  groupId: string,
  naar: Zichtbaarheid,
  bevestigd: boolean,
): Promise<Resultaat<Zichtbaarheid>> {
  const { data, error } = await supabase().rpc('zet_groepszichtbaarheid', {
    p_group_id: groupId,
    p_naar: naar,
    p_bevestigd: bevestigd,
  });

  if (error) {
    reportError(error, 'groups.visibility', { group_id: groupId });
    return { ok: false, melding: t('groep.actie_mislukt') };
  }

  const uitkomst = uitkomstVan(data);
  if (uitkomst.ok !== true) {
    return { ok: false, melding: melding(uitkomst.reason, t('groep.actie_mislukt_kort')) };
  }

  return { ok: true, waarde: naar };
}

/**
 * Archiveert een groep — migratie 0092.
 *
 * ⚠️ **Dit is de vervanger van het verwijderen van een groep, en niet een extra
 *    knop ernaast.** Tot 0092 kon elke beheerder de rij weggooien, en dat
 *    cascadeerde naar zes tabellen — onomkeerbaar, zonder audit, en op de gratis
 *    tier zonder backups. `groups_delete` staat nu op `false`; dit is de enige
 *    manier om een groep af te sluiten.
 *
 * ⚠️ `bevestigd` is om dezelfde reden een parameter als bij
 *    `zetGroepszichtbaarheid()`: de handeling neemt iets weg bij álle leden, en
 *    domeinregel 5 zegt dat zoiets expliciet bevestigd moet zijn. De database
 *    weigert zonder.
 *
 * ⚠️ **Dit stond hier andersom tot 0153 en het is nu onwaar.** Er stond: "ná deze
 *    aanroep is de groep voor jou ook niet meer leesbaar". Dat klopte onder 0092
 *    — `is_group_member()` was onwaar voor een archief en `groups_select` liep
 *    langs diezelfde functie — en het is precies wat QS8-217 repareerde. Een
 *    gearchiveerde groep is sinds 0153 gewoon te openen; er is alleen niets meer
 *    in te schrijven.
 *
 *    Het scherm navigeert nog steeds weg na het archiveren, maar dat is nu een
 *    keuze over waar je daarna wilt staan en geen noodzaak.
 */
export async function archiveerGroep(
  groupId: string,
  bevestigd: boolean,
): Promise<Resultaat<true>> {
  const { data, error } = await supabase().rpc('archiveer_groep', {
    p_group_id: groupId,
    p_bevestigd: bevestigd,
  });

  if (error) {
    reportError(error, 'groups.archive', { group_id: groupId });
    return { ok: false, melding: t('groep.actie_mislukt') };
  }

  const uitkomst = uitkomstVan(data);
  if (uitkomst.ok !== true) {
    return { ok: false, melding: melding(uitkomst.reason, t('groep.actie_mislukt_kort')) };
  }

  return { ok: true, waarde: true };
}

/**
 * Haalt een groep terug uit het archief — migratie 0153 (QS8-217).
 *
 * ⚠️ **Dit is de vierde route terug, en de eerste met een naam.** 0092 vond er
 *    vier door in `pg_proc` te zoeken naar elke functie die `update groups` doet,
 *    en zette er één trigger op die voor élke rol pint — ook voor `service_role`
 *    en definer-functies, want drie van de vier wáren definer-functies. Die pin
 *    blijft staan; `heropen_groep()` heeft er één sleutel voor, en die draagt het
 *    id van precies deze groep.
 *
 * ⚠️ `bevestigd` om dezelfde reden als bij `archiveerGroep()`: de handeling geeft
 *    bij álle leden iets terug wat weg was, en domeinregel 5 zegt dat zoiets
 *    expliciet bevestigd moet zijn. De database weigert zonder.
 *
 * ⚠️ Alleen een actieve beheerder. `is_group_admin()` geeft onwaar voor een
 *    archief, dus de functie kijkt rechtstreeks in `group_members` — dat is geen
 *    omweg maar de enige weg, en het staat sinds 0092 in de kop van die migratie
 *    opgeschreven.
 */
export async function heropenGroep(
  groupId: string,
  bevestigd: boolean,
): Promise<Resultaat<true>> {
  const { data, error } = await supabase().rpc('heropen_groep', {
    p_group_id: groupId,
    p_bevestigd: bevestigd,
  });

  if (error) {
    reportError(error, 'groups.reopen', { group_id: groupId });
    return { ok: false, melding: t('groep.actie_mislukt') };
  }

  const uitkomst = uitkomstVan(data);
  if (uitkomst.ok !== true) {
    return { ok: false, melding: melding(uitkomst.reason, t('groep.actie_mislukt_kort')) };
  }

  return { ok: true, waarde: true };
}

/**
 * Wat een geslaagd vertrek heeft opgeleverd — QS8-57.
 *
 * ⚠️ Alle drie de velden zijn er voor de gebruiker en niet voor de logica. Het
 *    scherm loopt na een geslaagd vertrek weg naar het groepsoverzicht, en dan
 *    is dit het enige moment waarop je kunt vertellen wát er gebeurd is: hoeveel
 *    doelen deze groep uit gingen, of het beheer is overgedragen, en of de groep
 *    achter je is dichtgetrokken omdat je het laatste lid was.
 */
export interface Vertrek {
  readonly ontkoppeldeDoelen: number;
  readonly overgedragenAan: string | null;
  readonly gearchiveerd: boolean;
}

/**
 * Een groep verlaten — QS8-57, PRD 5.6.
 *
 * ⚠️ **Één RPC en geen DELETE.** Sinds migratie 0102 staat
 *    `group_members_delete` op `using (false)`: de eis "de laatste beheerder kan
 *    niet zomaar weg" is een uitspraak over de rijen die óverblijven, en dat kan
 *    een RLS-policy per definitie niet zien.
 *
 * ⚠️ **`bevestigd` is geen formaliteit.** Vertrekken is vanuit de app niet terug
 *    te draaien — terugkomen vraagt een geldige uitnodigingscode, en die heeft de
 *    vertrekker misschien niet meer. De database weigert zonder, net als bij
 *    `archiveerGroep()` en `zetGroepszichtbaarheid()`.
 *
 * ⚠️ **`nieuweBeheerder` is de overdracht, en die hoort in dezelfde aanroep.**
 *    Twee losse stappen betekent dat er een moment bestaat waarop de overdracht
 *    lukte en het vertrek niet, of andersom — en het tweede geval is precies de
 *    beheerderloze groep die dit issue moet voorkomen.
 */
export async function verlaatGroep(
  groupId: string,
  bevestigd: boolean,
  nieuweBeheerder?: string,
): Promise<Resultaat<Vertrek>> {
  // ⚠️ De opvolger wordt weggelaten en niet op `undefined` gezet:
  //    `exactOptionalPropertyTypes` staat aan, en de RPC heeft een default van
  //    `null` die je alleen krijgt door de sleutel niet mee te sturen.
  const { data, error } = await supabase().rpc('verlaat_groep', {
    p_group_id: groupId,
    p_bevestigd: bevestigd,
    ...(nieuweBeheerder === undefined ? {} : { p_nieuwe_beheerder: nieuweBeheerder }),
  });

  if (error) {
    reportError(error, 'groups.leave', { group_id: groupId });
    return { ok: false, melding: t('groep.actie_mislukt') };
  }

  const uitkomst = uitkomstVan(data) as RpcUitkomst & {
    readonly ontkoppelde_doelen?: number;
    readonly overgedragen_aan?: string | null;
    readonly gearchiveerd?: boolean;
  };

  if (uitkomst.ok !== true) {
    return { ok: false, melding: melding(uitkomst.reason, t('groep.actie_mislukt_kort')) };
  }

  return {
    ok: true,
    waarde: {
      ontkoppeldeDoelen: uitkomst.ontkoppelde_doelen ?? 0,
      overgedragenAan: uitkomst.overgedragen_aan ?? null,
      gearchiveerd: uitkomst.gearchiveerd === true,
    },
  };
}

/**
 * Toetreden met een code — QS8-53.
 *
 * ⚠️ Al lid zijn is hier geen fout maar een succes: de RPC geeft dan gewoon de
 *    groeps-id terug. Bij Habit Huddle liep hier stil elke uitnodiging dood, en
 *    dat staat met naam in de acceptatiecriteria.
 *
 * ⚠️ Ingetrokken en nooit-bestaan geven hetzelfde antwoord, en dus ook dezelfde
 *    melding. Een apart antwoord per geval maakt van deze route een orakel dat
 *    vertelt welke codes bestaan.
 */
export async function neemDeel(code: string): Promise<Resultaat<string>> {
  const gevalideerd = codeSchema.safeParse(code);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('groep.controleer_link')) };
  }

  const { data, error } = await supabase().rpc('join_group_with_code', {
    code: gevalideerd.data,
  });

  if (error) {
    // ⚠️ QS8-1074 (0439): zonder naam weigert de database elk nieuw lidmaatschap, met een
    //    uitzondering en niet met een `reason`. Dat is geen storing maar een stap die ontbreekt.
    if (error.message === 'naam_ontbreekt') return { ok: false, melding: t('naam.eerst_kiezen') };
    reportError(error, 'groups.join');
    return { ok: false, melding: t('groep.deelnemen_mislukt') };
  }

  const uitkomst = uitkomstVan(data);
  if (uitkomst.ok !== true || typeof uitkomst.group_id !== 'string') {
    return {
      ok: false,
      melding: melding(uitkomst.reason, t('groep.deelnemen_mislukt_link')),
    };
  }

  return { ok: true, waarde: uitkomst.group_id };
}

// ---------------------------------------------------------------------------
// De gastvrije uitnodiging (QS8-59)
// ---------------------------------------------------------------------------

export interface UitnodigingLid {
  readonly display_name: string;
  readonly avatar_url: string | null;
  readonly goal_title: string | null;
}

export interface Uitnodiging {
  readonly group_id: string;
  readonly group_name: string;
  readonly icon: string | null;
  readonly huddle_day: number;
  /**
   * Staat deze groep open of beschermd? Besluit A41, migratie 0080.
   *
   * ⚠️ **Dit is het enige feit op dit scherm dat over de weken van de bezoeker
   *    zélf gaat.** Meedoen met een open groep maakt zijn gemiste weken zichtbaar
   *    voor de anderen — dezelfde overgang als wanneer een groep wordt opengezet,
   *    maar zonder systeembericht, want er verandert niets aan de groep. Dit veld
   *    is de enige plek waar dat kan staan.
   *
   * ⚠️ Ontbreekt hij (een oudere server), dan `beschermd`. Onbekend is beschermd
   *    — overal in dit besluit dezelfde kant op.
   */
  readonly zichtbaarheid: Zichtbaarheid;
  /**
   * Staat het klassement in díe groep aan? Migratie 0341, QS8-801. `null` als de
   * server het niet noemt (van vóór 0341): dan toont het scherm de standaard.
   */
  readonly klassement_aan: boolean | null;
  /**
   * Is dit een teamgroep van een organisatie waar de bezoeker actief lid van is?
   * Migratie 0341. ⚠️ `false` voor iedereen anders, ook bij een teamgroep: zie de
   * kop van 0341 en `join_group_with_code()` (0317). Ontbreekt hij, dan `false`.
   */
  readonly teamgroep: boolean;
  /** Migratie 0370: legt de app bij aansluiten via de knop onder de uitleg een ja vast? `false` bij twijfel. */
  readonly ruim_standaard: boolean;
  /** `null` als de server niet geteld heeft: de link is dit uur vaak geopend zonder account (0417). Toon dan geen aantal. */
  readonly member_count: number | null;
  /** Ziet deze bezoeker het volledige beeld? Alleen waar voor een actief lid van de groep, of een actief organisatielid bij een teamgroep (0371). */
  readonly detailed: boolean;
  readonly members: readonly UitnodigingLid[];
}

/**
 * De groep achter een uitnodigingslink, zónder account — QS8-59.
 *
 * ⚠️ Dit is het enige eindpunt van de app dat zonder in te loggen bereikbaar is.
 *    Sinds migratie 0371 (QS8-947) krijgt wie geen lid is, met of zonder account,
 *    alleen de naam van de groep, het aantal leden en de groepsinstellingen.
 *    Namen en doeltitels zijn voor leden (en bij een teamgroep voor actieve
 *    organisatieleden).
 *
 *    De reden: koppelen is toestemming voor de gróép, niet voor iedereen aan wie
 *    de link ooit wordt doorgestuurd — en een link is nu juist bedoeld om door te
 *    sturen.
 *
 * ⚠️ `null` betekent: ingetrokken, verlopen of nooit bestaan. Die drie geven met
 *    opzet hetzelfde antwoord.
 */
/**
 * Is dit het limietantwoord van `invite_preview()` in plaats van een groep?
 *
 * ⚠️ Een eigen wacht en niet `'limiet_bereikt' in data`, omdat `data` hier
 *    `Json` is: dat is ook een getal, een string of een array, en `in` gooit op
 *    alles wat geen object is. Een oudere server stuurt dit veld niet — dan is
 *    dit `false` en loopt de gewone route door.
 */
function isLimietBereikt(data: unknown): boolean {
  return (
    typeof data === 'object' &&
    data !== null &&
    !Array.isArray(data) &&
    (data as Record<string, unknown>).limiet_bereikt === true
  );
}

export async function fetchUitnodiging(code: string): Promise<Uitnodiging | null> {
  const schoon = normaliseerCode(code);
  if (schoon.length === 0) return null;

  const { data, error } = await supabase().rpc('invite_preview', { code: schoon });

  if (error) {
    reportError(error, 'groups.preview');
    throw new Error(t('groep.uitnodiging_laden'));
  }

  if (data === null) return null;

  // ⚠️ Sinds 0417 krijgt alleen een ingelogde dit, op zijn eigen teller. Zonder
  //    account komt er boven de limiet een kaart zonder ledental.
  // ⚠️ **De limiet uit 0131, en die is met opzet géén `null`.** `null` betekent
  //    hier sinds 0019 "ingetrokken, verlopen of nooit bestaan" — één antwoord
  //    voor drie gevallen, zodat de functie geen orakel is dat vertelt welke
  //    codes bestaan. Een bereikte limiet hoort daar niet bij: die code klópte,
  //    hij is alleen te vaak geopend. Zou hij hier op `null` uitkomen, dan hoort
  //    een échte genodigde dat zijn uitnodiging niet meer geldt terwijl hij over
  //    een uur gewoon werkt — en niemand ziet dat gebeuren.
  if (isLimietBereikt(data)) {
    throw new Error(t('groep.uitnodiging_te_druk'));
  }

  const gelezen = data as unknown as Uitnodiging & {
    zichtbaarheid?: unknown;
    klassement_aan?: unknown;
    teamgroep?: unknown;
    ruim_standaard?: unknown;
    member_count?: unknown;
  };

  // ⚠️ **Onbekend is beschermd**, en dat is geen defensieve reflex maar de kant
  //    waar dit hele besluit op leunt. Een oudere server die dit veld nog niet
  //    stuurt, hoort geen "open" te suggereren: dan zou een bezoeker denken dat
  //    hij iets deelt wat hij niet deelt, of erger, andersom.
  return {
    ...gelezen,
    zichtbaarheid: leesZichtbaarheid(gelezen.zichtbaarheid),
    klassement_aan: leesKlassementAan(gelezen.klassement_aan),
    teamgroep: gelezen.teamgroep === true,
    ruim_standaard: gelezen.ruim_standaard === true,
    member_count: typeof gelezen.member_count === 'number' ? gelezen.member_count : null,
  };
}

// ---------------------------------------------------------------------------
// Doelen koppelen (QS8-54)
// ---------------------------------------------------------------------------

/** `vraagtBevestiging`: de database weigert om de gevoeligheidsvraag (0368), en het scherm stelt haar dan. */
export type Koppeluitkomst = Resultaat<true> & { readonly vraagtBevestiging?: true };

/**
 * Koppelt een eigen doel aan een groep — QS8-54.
 *
 * ⚠️ Koppelen is de toestemming. Tot dit gebeurt staat het doel in geen enkele
 *    ledenlijst, ook niet van een groep waar je wél in zit. Hetzelfde doel kan in
 *    groep A staan en in groep B niet — dat is het acceptatiecriterium uit de PRD
 *    en het is de reden dat `goal_group_links` een aparte tabel is.
 *
 * ⚠️ **`ignoreDuplicates` en geen gewone upsert, en dat is een reparatie.** Tot
 *    28-08 stond hier `upsert(...)` zonder die vlag, en dat vertaalt PostgREST
 *    naar `on conflict do update`. `goal_group_links` heeft bewust geen
 *    UPDATE-policy — er valt aan een koppeling niets bij te werken — dus liep een
 *    tweede koppeling van hetzelfde paar op `new row violates row-level security
 *    policy` en zag de gebruiker "koppelen mislukt" terwijl de koppeling er
 *    gewoon stond. Gemeten op een echte Postgres 16, niet beredeneerd.
 *
 * ⚠️ **En het is de voorwaarde onder migratie 0118.** `on conflict do update`
 *    eist het UPDATE-tabelrecht al bij het plannen, óók als er geen conflict is —
 *    ook dát is gemeten. Zolang deze regel een upsert was, hield precies dat
 *    inerte recht een werkende knop overeind, en had het intrekken ervan het
 *    koppelen in zijn geheel gesloopt. `do nothing` heeft het recht niet nodig.
 */
export async function koppelDoelAanGroep(
  goalId: string,
  groupId: string,
): Promise<Koppeluitkomst> {
  const { error } = await supabase()
    .from('goal_group_links')
    .upsert(
      { goal_id: goalId, group_id: groupId },
      { onConflict: 'goal_id,group_id', ignoreDuplicates: true },
    );

  if (error) {
    const weigering = weigeringstekst(error.details);
    if (weigering !== null) return { ok: false, melding: weigering, vraagtBevestiging: true };

    reportError(error, 'groups.link', { group_id: groupId, goal_id: goalId });
    // ⚠️ QS8-926 (0387): een doel met een straf of belofte past niet bij een groep zonder goedkeuring; zelfde fragment als
    //    in `commitments/weekbelofte.ts`, dat bij het aangaan dezelfde weigering vertaalt.
    if (error.code === '23514' && error.message.includes('zonder goedkeuring')) {
      return { ok: false, melding: t('goedkeuring.straf_zonder_goedkeuring') };
    }
    return { ok: false, melding: t('groep.koppelen_mislukt') };
  }

  return { ok: true, waarde: true };
}

/**
 * Ontkoppelt een doel van een groep — QS8-54.
 *
 * ⚠️ Wist geen geschiedenis. Voltooiingen, goedkeuringen, punten en
 *    kettingschakels blijven staan; alleen de zichtbaarheid in déze groep stopt.
 *    Een toestemming die je niet kunt intrekken is geen toestemming, dus deze
 *    functie hoort een knop te hebben — en die staat op het groepsscherm.
 */
export async function ontkoppelDoelVanGroep(
  goalId: string,
  groupId: string,
): Promise<Resultaat<true>> {
  const { error } = await supabase()
    .from('goal_group_links')
    .delete()
    .eq('goal_id', goalId)
    .eq('group_id', groupId);

  if (error) {
    reportError(error, 'groups.unlink', { group_id: groupId, goal_id: goalId });
    return { ok: false, melding: t('groep.ontkoppelen_mislukt') };
  }

  return { ok: true, waarde: true };
}

/**
 * De groepen waar dít doel aan gekoppeld is — Q-TODO A7, uitgebreid in QS8-56.
 *
 * ⚠️ De omgekeerde vraag van `fetchGekoppeldeDoelIds`, en nodig sinds de
 *    streefdatum van een gedeeld doel alleen met akkoord van de groep verschuift:
 *    het doelscherm moet weten óf er een groep is, en zo ja welke het verzoek
 *    krijgt. Sinds QS8-56 zijn dat er meer dan één en is "welke" een vraag aan de
 *    gebruiker geworden in plaats van een aanname.
 *
 * ⚠️ `goal_group_links_select` eist lidmaatschap van de groep, dus dit levert
 *    alleen groepen op waar je zelf in zit. Voor de eigenaar van het doel is dat
 *    hetzelfde antwoord — koppelen kan hij immers alleen bij eigen groepen, en
 *    `verlaat_groep()` (migratie 0102) haalt de koppeling weg zodra hij vertrekt.
 *
 * ⚠️ **De volgorde ligt vast en dat hoort bij de limiet.** Een `limit()` zonder
 *    `order()` kapt een willekeurige twintig af, en tot QS8-56 stond hier alleen
 *    de limiet. Zolang niemand een doel aan twéé groepen kon hangen viel dat niet
 *    op; nu wel. `linked_at` staat op de rij zelf, dus dit is één vraag en geen
 *    sortering over een ingebedde tabel.
 */
export async function fetchGroepenVanDoel(goalId: string): Promise<readonly DoelGroep[]> {
  const { data, error } = await supabase()
    .from('goal_group_links')
    .select('group_id, linked_at, groups(name, zichtbaarheid, organization_id)')
    .eq('goal_id', goalId)
    .order('linked_at', { ascending: true })
    .limit(20);

  if (error) {
    reportError(error, 'groups.ofGoal', { goal_id: goalId });
    throw new Error(t('groep.gekoppelde_groepen_laden'));
  }

  return (data ?? []).map((rij) => ({
    group_id: rij.group_id,
    name: rij.groups?.name ?? t('groep.naamloos'),
    zichtbaarheid: leesZichtbaarheid(rij.groups?.zichtbaarheid),
    // QS8-651: de hulpvraag leest `DoelGroep` en niet de rij; zonder dit veld is een teamgroep niet te herkennen.
    organization_id: rij.groups?.organization_id ?? null,
  }));
}

/**
 * Het plafond op wat één groep aan gekoppelde doelen teruggeeft.
 *
 * ⚠️ **Een genoemd plafond en geen kale `.limit(50)`.** Een grens met een naam is
 *    te vinden en te verantwoorden; een getal in een queryregel is een stille
 *    afkapping. Twaalf leden maal tien doelen is ruim binnen dit getal, dus in de
 *    praktijk kapt hij niets af — en zodra dat verandert, is dit de plek.
 */
const GEKOPPELDE_DOELEN_MAX = 200;

/**
 * De doelen die aan deze groep gekoppeld zijn en die jij mag zien.
 *
 * ⚠️ **Geen scherm gebruikt hem meer sinds QS8-342**, en hij staat met die reden
 *    in `BEKENDE_ONBEREIKBAAR`. Wat hij nog wél doet is het groepsoppervlak
 *    meten: `tests/rls/doorloop.test.ts` toetst er mee dat een ánder groepslid
 *    het gekoppelde doel ziet. Dat is een leesrecht van een groepsgenoot, en
 *    `fetchKoppelbareDoelen()` kan het niet uitdrukken — die is op je eigen
 *    doelen gescopet.
 *
 * ⚠️ **De `.limit(50)` van hiervoor is weg, en het plafond is niet stil meer.**
 *    Die `limit` kapte af zonder teller: doelen daarboven lazen als "niet
 *    gekoppeld". Een genoemd plafond alleen repareert dat níet — dan heet het
 *    getal 200 in plaats van 50 en kapt het even stil af. Daarom vraagt deze
 *    functie `count: 'exact'` en werpt hij zodra er meer zijn dan hij teruggeeft.
 *    Een halve lijst onder de naam "de doelen die gekoppeld zijn" is de leugen;
 *    een fout is dat niet.
 */
export async function fetchGekoppeldeDoelIds(groupId: string): Promise<readonly string[]> {
  const { data, error, count } = await supabase()
    .from('goal_group_links')
    .select('goal_id', { count: 'exact' })
    .eq('group_id', groupId)
    .order('goal_id', { ascending: true })
    .range(0, GEKOPPELDE_DOELEN_MAX - 1);

  if (error) {
    reportError(error, 'groups.links', { group_id: groupId });
    throw new Error(t('groep.gekoppelde_doelen_laden'));
  }

  // ⚠️ **Liever een fout dan een halve lijst.** Deze functie belooft "de doelen
  //    die gekoppeld zijn"; geeft ze er 200 van de 250, dan lezen de andere 50 als
  //    niet-gekoppeld en biedt de aanroeper ze opnieuw aan. Dat is de klasse
  //    "succes dat er geen is" — dezelfde die QS8-342 op het koppelscherm
  //    repareerde. Een teller kost hier één header en maakt het plafond hoorbaar.
  if (count !== null && count > GEKOPPELDE_DOELEN_MAX) {
    reportError(new Error('gekoppelde doelen boven het plafond'), 'groups.links', {
      group_id: groupId,
      count,
      plafond: GEKOPPELDE_DOELEN_MAX,
    });
    throw new Error(t('groep.gekoppelde_doelen_laden'));
  }

  return (data ?? []).map((rij) => rij.goal_id);
}
