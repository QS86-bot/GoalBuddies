import { z } from 'zod';

import { t } from '../../shared/i18n';

import { voegOplopendSamen } from './merge';

/**
 * De regels van de groepschat, zonder Supabase en zonder React Native — QS8-69.
 *
 * ⚠️ Dit bestand importeert bewust niets uit `api.ts` of `chat.ts`. Zou het dat
 *    wel doen, dan trekt elke test die deze regels wil controleren de
 *    Supabase-client en AsyncStorage mee, en daarmee React Native in een test die
 *    in Node draait. Zelfde reden als `schemas.ts` en `shared/ui/naming.ts`.
 */

// ---------------------------------------------------------------------------
// Wat er in de chat staat
// ---------------------------------------------------------------------------

/** De maximale tekstlengte. Gelijk aan `chat_messages_body_len` in migratie 0001. */
export const BERICHT_MAX = 4000;

/** Eén pagina geschiedenis. Gelijk aan de bovengrens van `groepschat()`. */
export const BERICHTEN_PER_PAGINA = 30;

/**
 * ⚠️ **`heeftFoto` spiegelt `chat_messages_inhoud_vereist` uit migratie 0024:**
 *    een niet-lege tekst **of** een bijlage. Een foto zonder onderschrift is een
 *    volwaardig bericht; een lege invoer zonder foto is dat niet.
 */
export const berichtSchema = z
  .object({
    body: z
      .string()
      .trim()
      .max(BERICHT_MAX, { error: `Maximaal ${BERICHT_MAX} tekens.` }),
    // ⚠️ Hernoemd bij QS8-72: er is nu meer dan één soort bijlage, en een veld
    //    dat `heeftFoto` heet nodigt de volgende schrijver niet uit om aan een
    //    document te denken. De belofte eronder is ongewijzigd — hij hoort bij
    //    `chat_messages_inhoud_vereist` (0024): een bericht draagt tekst óf een
    //    bijlage.
    heeftBijlage: z.boolean().default(false),
  })
  .refine((v) => v.body !== '' || v.heeftBijlage, {
    error: () => t('chat.leeg'),
    path: ['body'],
  });

export type BerichtInvoer = z.infer<typeof berichtSchema>;

/**
 * ⚠️ Deze lijst is een kopie van de CHECK `chat_messages_system_event_bekend`
 *    uit migratie 0025, en er staat een test op die dat vasthoudt. Dat is met
 *    opzet dubbel werk: het is de plek waar de app en de database elkaar
 *    tegenspreken zodra iemand een nieuw type systeembericht toevoegt zonder
 *    zich af te vragen of het domeinregel 7 breekt (QS8-74).
 *
 * ⚠️ Wat hier níét staat, is de kern van de regel: geen gemiste week, geen
 *    verbroken reeks, geen achterstand, geen doorgeschoven weekdoel, geen laten
 *    vallen mijlpaal, geen afgekeurd bewijs, geen "vertel me meer". Een groep ziet
 *    uitsluitend wat er wél is.
 */
export const SYSTEEM_GEBEURTENISSEN = [
  'group_sleeping',
  'member_joined',
  'completion_pending',
  'completion_approved',
  'milestone_done',
  'goal_completed',
  'commitment_unlocked',
  'commitment_due',
  /**
   * ⚠️ Een uitzondering op domeinregel 7 die Quinten zelf gemaakt heeft (Q-TODO
   *    A7, migratie 0032), en de enige gebeurtenis in deze lijst die niet
   *    onvoorwaardelijk positief is. Toegestaan omdat de gebruiker hem zélf
   *    verstuurt, met een argument dat hij zelf schrijft — dezelfde route als
   *    vraag 2 van de weekafsluiting.
   *
   *    Het bericht noemt de persoon en de gebeurtenis, nooit de doeltitel, de
   *    datum of het argument. Alleen het vrágen wordt aangekondigd; een
   *    afwijzing niet, want dát is wel een tegenslagsignaal over een ander.
   */
  'deadline_requested',
  /**
   * ⚠️ De achtste en laatste gebeurtenis van 7.2, toegevoegd in migratie 0070
   *    (QS8-70). Het enige systeembericht **zonder persoonsnaam**: een
   *    ketting-mijlpaal is van de groep, en wie de schakel toevallig als laatste
   *    plaatste is geen gegeven dat iemand nodig heeft.
   *
   *    De mijlpaal is een rond cumulatief aantal schakels (10, 25, 50, …) en
   *    bewust geen "voltallig deze week" of "N weken op rij". Die twee zijn
   *    conditioneel: komt het bericht niet, dan weet de groep dát er iemand
   *    ontbrak. Een cumulatieve teller kan alleen stijgen, dus er bestaat geen
   *    uitblijvende mijlpaal om iets uit af te leiden. Onderbouwing in de kop van
   *    migratie 0070 en in `docs/decisions/002-domeinregel7-oppervlakken.md` §2,
   *    oppervlak 9.
   */
  'chain_milestone',
  /**
   * ⚠️ De elfde en twaalfde, toegevoegd in migratie 0076 (QS8-132, besluit A41).
   *    Ze gaan over de gróép en niet over een persoon: de zichtbaarheidskeuze is
   *    omgezet, van beschermd naar open of terug.
   *
   *    ⚠️ **Zonder deze twee zou het omzetten stilzwijgend zijn**, en dat is
   *       precies wat grens 3 van het besluit verbiedt. Een groep die opengaat,
   *       verandert met terugwerkende kracht wat er over de ándere leden
   *       zichtbaar wordt; het bericht is het moment waarop een lid kan besluiten
   *       zijn doel te ontkoppelen. Dit is dus geen aankondiging voor de vorm.
   *
   *    De zinnen noemen de beheerder en de nieuwe stand — geen doel, geen week,
   *    geen status.
   */
  'group_opened',
  'group_protected',
  /**
   * ⚠️ **Toegevoegd in migratie 0144 (QS8-231).** De groep is vanaf nu te vinden
   *    voor onbekenden, en niemand mag daar achteraf achter komen — dezelfde
   *    zorgvuldigheid als bij `group_opened`.
   *
   *    Er is met opzet géén tegenhanger voor het weer dichtzetten: dat is geen
   *    tegenslag, maar het is ook geen nieuws, en de regel uit 0070 zegt dat je
   *    een bericht alleen toevoegt als de afwezigheid ervan géén signaal wordt.
   */
  'group_discoverable',
  /**
   * ⚠️ De dertiende, toegevoegd in migratie 0112 (QS8-79). Het enige
   *    systeembericht na `chain_milestone` dat **geen persoon** noemt — een
   *    seizoensrecap is van de groep, en de cijfers erin zijn groepstotalen
   *    zonder namen. Een ranglijst zou ook een lijst zijn van wie onderaan staat.
   */
  'season_recap',
  /**
   * ⚠️ **Toegevoegd in migratie 0208 (QS8-360).** De huddledag van de groep is
   *    verzet, en de lopende week is meeverhuisd naar de nieuwe periodestart.
   *
   *    ⚠️ Het bericht noemt de beheerder en de gebeurtenis — geen aantallen.
   *    `zet_huddledag()` geeft de beheerder terug hoeveel schakels en
   *    afsluitingen er mee zijn gegaan, en dát getal hoort niet in de chat: uit
   *    "twee van de vijf" is af te leiden wie er nog niet had afgesloten. Dat is
   *    domeinregel 7 op een plek waar hij makkelijk over het hoofd te zien is,
   *    want de gebeurtenis zelf is geen tegenslag.
   */
  'huddle_day_changed',
  /**
   * ⚠️ **Toegevoegd in migratie 0309 (QS8-736).** Een gebruiker deelt zelf een
   *    behaalde prestatie in één groep naar keuze. Het bericht noemt de persoon en
   *    de prestatie (de badgesleutel in `payload.badge`), **nooit** een titel,
   *    notitie, niveau, XP of datum.
   *
   *    ⚠️ **Het is er alleen op een uitdrukkelijke handeling van de gebruiker**
   *       (nooit voorgeselecteerd, nooit een vraag per badge) en alleen via
   *       `deel_prestatie()`; wie niets deelt, zegt niets. Wie zijn account
   *       opzegt neemt dit type mee: de tweede benoemde uitzondering naast
   *       QS8-335 (CLAUDE.md, domeinregel 7). Alleen dit type.
   */
  'prestatie_gedeeld',
  /**
   * ⚠️ **Toegevoegd in migratie 0323 (QS8-656).** Twee berichten over een
   *    teamdoel: aangemaakt en afgerond. Ze gaan over de gróép, net als
   *    `chain_milestone` en `season_recap`: **geen persoon en geen titel**. Een
   *    titel in een bericht is een kopie die de autorisatie overleeft, en wie het
   *    teamdoel maakte staat ook in `team_goals` niet in de kolomgrant (0319).
   *
   *    ⚠️ Er is **geen** bericht over een aandeel: geen achterstand, geen
   *       mijlpaal, geen bevestigde week (0321). En geen bericht over wie de
   *       teambonus kreeg.
   *
   *    ⚠️ **Een uitblijvend `team_goal_completed` is wel een signaal**, anders dan
   *       de regel hierboven bij `group_discoverable` vraagt: een teamdoel dat
   *       zijn datum haalt zonder afrondbericht, haalde het niet. Dat is
   *       groepsbreed en noemt niemand, en het teamdoel zelf toont zijn status
   *       toch al aan de groep (002 rij 43). Daarom mag het hier.
   */
  'team_goal_created',
  'team_goal_completed',
  /**
   * ⚠️ **Toegevoegd in migratie 0333 (QS8-666, A57).** Het klassement van de groep gaat aan of uit.
   *    Over de gróép en niet over een persoon: geen naam, geen titel, geen punten. Aan komt ook
   *    bij het openzetten van een groep waar het nog uit stond (besluit 45, P5). Een bericht over
   *    het uitzetten is er om dezelfde reden als bij het aanzetten: een groep waar het klassement
   *    stilzwijgend verdwijnt, is een groep waar iemand zich afvraagt waarom.
   */
  'leaderboard_enabled',
  'leaderboard_disabled',
  /**
   * ⚠️ **Toegevoegd in migratie 0364 (QS8-880, V5).** Een beheerder heeft de organisatie gearchiveerd; het bericht
   *    staat in elk team dat mee het archief in ging. Het noemt de beheerder (`actor_id`) en de gebeurtenis, **nooit**
   *    de naam van de organisatie, een aantal of iets over een aandeel. Een handeling van een beheerder zegt niets
   *    over iemands voortgang (domeinregel 7). Verwijdert de beheerder later zijn account, dan blijft het bericht
   *    staan en wordt `actor_id` leeg. De zin is dan "Een beheerder heeft de organisatie gearchiveerd.", dezelfde
   *    als voor een lid dat de naam niet mag lezen (`systeemberichtTekst()`, securityreview M2).
   */
  'organisatie_gearchiveerd',
  /**
   * ⚠️ **Toegevoegd in migratie 0387 (QS8-926, B66).** Een beheerder zet goedkeuring door een buddy aan of uit voor de
   *    groep. Over de gróép en over de beheerder (`subject_id`), nooit over een titel, een week of een lid: de tekst
   *    zegt alleen wat er voortaan geldt. Geen enkel bericht noemt wie een week zelf bevestigde (domeinregel 7).
   */
  'approval_required_on',
  'approval_required_off',
  /**
   * ⚠️ **Toegevoegd in migratie 0438 (QS8-1048, besluit A van Quinten).** Iemand heeft de goedkeuringsregel van de
   *    groep veranderd (`approval_rule` of `approval_quorum`). Het bericht noemt de persoon (`subject_id`) en de
   *    gebeurtenis, en nooit de regel, een getal, een week of een lid. Het zegt erbij dat een week die al ingediend is
   *    de regel van toen houdt: dat is de belofte, en zonder die zin leest een buddy een verlaagde regel als een
   *    makkelijkere week.
   */
  'approval_rule_changed',
] as const;

export type SysteemGebeurtenis = (typeof SYSTEEM_GEBEURTENISSEN)[number];

/**
 * Gebeurtenissen die tegenslag van iemand ánders zouden zijn.
 *
 * ⚠️ Deze lijst wordt nergens gerenderd. Hij bestaat om de test in
 *    `chat-schemas.test.ts` iets te geven om tegen te vergelijken: staat één van
 *    deze namen ooit in `SYSTEEM_GEBEURTENISSEN` of in de CHECK van de database,
 *    dan wordt de test rood. Zo hoeft niemand de regel te ónthouden.
 */
export const VERBODEN_GEBEURTENISSEN = [
  'week_missed',
  'streak_broken',
  'behind_schedule',
  'deadline_passed',
  'weekly_goal_carried',
  'milestone_dropped',
  'goal_missed',
  'completion_more_info',
  'points_lost',
  'member_inactive',
] as const;

export interface ChatBericht {
  readonly id: string;
  /** `null` betekent: systeembericht. */
  readonly sender_id: string | null;
  readonly sender_name: string;
  readonly sender_avatar: string | null;
  /**
   * De opgeslagen tekst.
   *
   * ⚠️ Bij een systeembericht is dit sinds migratie 0059 **niet** meer wat het
   *    scherm toont. De zin wordt gemaakt door `systeemberichtTekst()` uit
   *    `system_event` plus de namen hieronder; `body` is alleen nog de terugval
   *    voor rijen van vóór 0059 en voor een gebeurtenis die deze app niet kent.
   *    Gebruik voor een systeembericht dus nooit dit veld rechtstreeks.
   */
  readonly body: string;
  readonly type: string;
  /**
   * Het opslagpad van de bijlage, of — ná `metGetekendeChatfotos()` — een
   * ondertekende URL. `null` als er geen foto is, én als het tekenen mislukte.
   *
   * ⚠️ **Een kaal pad hoort nooit in een `<Image>` te belanden.** De realtime-
   *    payload draagt het pad ongetekend; het scherm haalt daarom bij een signaal
   *    de nieuwste pagina op in plaats van de payload in te voegen.
   */
  readonly attachment_url: string | null;
  /**
   * De oorspronkelijke bestandsnaam van een document — QS8-72, migratie 0242.
   *
   * ⚠️ Alleen gevuld bij `type = 'doc'`; een foto heeft er geen. Dit is
   *    **gebruikerstekst**: emoji mogen erin, dus nooit afkappen met `slice()`
   *    of `[0]` — gebruik `telTekens()`/`kapAf()` uit `src/shared/tekst`.
   *
   * ⚠️ De getoonde **soort** ("PDF") komt niet hieruit maar uit het pad, want dat
   *    ligt vast in de CHECK van 0242. Zo kunnen naam en soort nooit misleidend
   *    uit elkaar lopen — de reden dat die CHECK bidi-overrides weigert.
   */
  readonly attachment_name: string | null;
  readonly system_event: string | null;
  /** Over wie het systeembericht gaat. `null` bij een mensbericht. */
  readonly subject_name: string | null;
  /** Wie het veroorzaakte, als dat iemand anders is. Alleen bij `completion_approved`. */
  readonly actor_name: string | null;
  /**
   * Over wie het systeembericht gaat, als id — QS8-932. Alleen om te weten of een
   * `completion_approved` over mij gaat (applaus geven of ontvangen); nooit getoond.
   */
  readonly subject_id: string | null;
  /** De voltooiing uit `payload.completion_id`, alleen bij `completion_approved` — QS8-932. */
  readonly completion_id: string | null;
  /**
   * Het enige getal dat een systeembericht mag dragen: de bereikte drempel van
   * De Ketting. `null` bij elk ander bericht.
   *
   * ⚠️ Komt uit `chat_messages.payload` en niet uit een telling in de app — het
   *    is de stand op het moment van de mijlpaal, en die is later niet meer te
   *    reconstrueren (migratie 0070 herstelt een gemiste melding met de drempel,
   *    niet met de stand van vandaag).
   *
   * ⚠️ `payload` is bewust de plek voor alles wat géén persoon is (migratie
   *    0059). Een persoon hoort er nóóit in: een uuid in jsonb heeft geen foreign
   *    key en overleeft dus een accountverwijdering.
   */
  readonly aantal: number | null;
  readonly created_at: string;
  /**
   * De losse getallen uit `payload`, voor een gebeurtenis die er meer dan één
   * draagt — QS8-79, vandaag alleen `season_recap`. `null` bij alle andere.
   */
  readonly getallen: Readonly<Record<string, number>> | null;
  /**
   * De badgesleutel uit `payload.badge`, alleen bij `prestatie_gedeeld` — QS8-736.
   * `null` bij elke andere gebeurtenis en bij een payload die niets bruikbaars draagt.
   */
  readonly prestatie: string | null;
}

/** Waar "ouder laden" verder gaat: het oudste bericht dat je al hebt. */
export interface ChatCursor {
  readonly at: string;
  readonly id: string;
}

export function isSysteembericht(bericht: ChatBericht): boolean {
  return bericht.type === 'system' || bericht.sender_id === null;
}

// ---------------------------------------------------------------------------
// Ordenen
// ---------------------------------------------------------------------------

/**
 * Voegt twee lijsten berichten samen tot één oplopende reeks.
 *
 * ⚠️ Dit is de reden dat het scherm bij een realtime-signaal gewoon de nieuwste
 *    pagina opnieuw ophaalt in plaats van het losse bericht in te voegen. De
 *    payload van een realtime-gebeurtenis heeft geen naam en geen avatar erbij —
 *    die staan in `profiles` — dus een ingevoegd bericht zou "Een buddy" heten tot
 *    de volgende verversing. Opnieuw ophalen en samenvoegen kost één verzoek en
 *    is altijd juist.
 *
 * ⚠️ Het sorteren en ontdubbelen zelf staat in `merge.ts`, want de reacties op de
 *    weekafsluiting hebben exact hetzelfde nodig. Die kopie stond eerst in het
 *    scherm — bevinding van de code-review op EPIC 7.
 */
export function voegSamen(
  bestaand: readonly ChatBericht[],
  nieuw: readonly ChatBericht[],
): readonly ChatBericht[] {
  return voegOplopendSamen(bestaand, nieuw);
}

/** Waar "ouder laden" verder moet zoeken, of `null` als er niets is. */
export function cursorVan(berichten: readonly ChatBericht[]): ChatCursor | null {
  const oudste = berichten[0];
  return oudste === undefined ? null : { at: oudste.created_at, id: oudste.id };
}

// ---------------------------------------------------------------------------
// De cache van de lopende periode
// ---------------------------------------------------------------------------

/**
 * Wat er in de opslag staat.
 *
 * ⚠️ De periode staat erbij en is niet af te leiden. Het acceptatiecriterium
 *    luidt "leest ook bij een slechte verbinding uit de cache van de huidige
 *    cyclus", en zonder die stempel kun je niet zien of een cache nog over de
 *    lopende periode gaat. Een chat van drie weken terug tonen als "de groep nu"
 *    is erger dan niets tonen: je denkt dat er niets gebeurd is.
 */
export interface ChatCache {
  readonly periodStart: string;
  readonly berichten: readonly ChatBericht[];
  /** Zie `CACHE_VERSIE`. Ontbreekt in caches van vóór migratie 0059. */
  readonly versie?: number;
}

/**
 * De vorm van een bewaard bericht. Hoog dit op zodra `ChatBericht` velden krijgt
 * waar het scherm op rekent.
 *
 * ⚠️ Waarom dit nodig is. De cache bewaart `ChatBericht` als kale JSON en leest
 *    hem terug met een cast — er is geen schema dat hem controleert. Sinds
 *    migratie 0059 rendert het scherm een systeembericht uit `subject_name` in
 *    plaats van uit `body`, en een bericht dat vóór die upgrade bewaard is, heeft
 *    dat veld niet. Zonder deze versie leest zo'n regel als "Een oud-lid doet
 *    mee" tot de eerste verversing: geen storing, wel een naam die een paar
 *    seconden onwaar is.
 */
// ⚠️ Omhoog bij élke vormwijziging van `ChatBericht`. 4 sinds QS8-72
//    (`attachment_name` erbij); een oude cache mist dat veld en zou een
//    documentbubbel zonder naam tonen.
export const CACHE_VERSIE = 4;

/** Hoeveel berichten er bewaard worden. Eén pagina is genoeg om iets te zien. */
export const CACHE_MAX = BERICHTEN_PER_PAGINA;

export function isCacheGeldig(cache: ChatCache | null, periodStart: string): boolean {
  return (
    cache !== null && cache.periodStart === periodStart && cache.versie === CACHE_VERSIE
  );
}

/**
 * Snijdt de cache af op de nieuwste `CACHE_MAX` berichten.
 *
 * ⚠️ Een bovengrens en geen "alles bewaren". AsyncStorage is op web
 *    `localStorage` met een harde grens van een paar megabyte, gedeeld met de
 *    sessie van Supabase. Een chat die ongelimiteerd groeit, duwt op een dag de
 *    sessie eruit — en dan logt de app iemand uit omdat hij te veel gepraat heeft.
 */
export function beperkVoorCache(berichten: readonly ChatBericht[]): readonly ChatBericht[] {
  const gesneden = berichten.length <= CACHE_MAX ? berichten : berichten.slice(-CACHE_MAX);
  return gesneden.map(zonderVerlopendeUrls);
}

/**
 * Haalt élke verlopende URL uit een bericht dat de cache in gaat — 0126 en 0222.
 *
 * ⚠️ **Een ondertekende URL verloopt na een uur; de cache leeft een week.** Sinds
 *    0126 is de avatar-bucket privé, dus `sender_avatar` draagt in een geladen
 *    bericht een signed URL. Bewaren we die, dan toont het scherm na een uur geen
 *    avatar maar een *kapotte* avatar — `Avatar` valt alleen terug op initialen
 *    bij `null`, niet bij een URL die 400 teruggeeft.
 *
 *    Dit is dezelfde afweging als in `src/modules/auth/avatar.ts`: een verlopen
 *    URL is erger dan geen URL, want hij ziet er goed uit en doet het niet. De
 *    cache is er voor een slechte verbinding, en dan is een initiaal precies
 *    genoeg.
 *
 * ⚠️⚠️ **Hij heette `zonderAvatar`, en die naam was de val.** Toen `chatfotos`
 *    erbij kwam (QS8-71) ontstond exact dezelfde naad op een tweede veld, en een
 *    functie die "zonder avatar" heet nodigt de volgende schrijver niet uit om
 *    daaraan te denken. De naam noemt nu de eigenschap — *verlopend* — en niet
 *    het veld van toen. Komt er een derde bij, dan hoort hij hier.
 */
/**
 * Welke soort bijlage draagt dit bericht — en dus tegen welke emmer teken je?
 *
 * ⚠️⚠️ **`attachment_url` draagt de emmer niet.** Het pad is
 *    `<groep>/<afzender>/<naam>.<ext>` en dat is voor `chatfotos` en `chatdocs`
 *    identiek. `type` is het enige dat zegt waar dit bestand staat, en migratie
 *    0242 is wat die twee gekoppeld houdt: de extensie is aan de soort gepaard,
 *    dus een `photo`-rij kán niet naar een `.pdf` wijzen.
 *
 *    Zonder die paring breekt er niets zichtbaars als ze uit elkaar lopen — je
 *    tekent tegen de verkeerde emmer, krijgt `null`, en de bubbel zegt "niet meer
 *    beschikbaar". Dat is de reden dat
 *    `tests/rls/een-document-is-wat-het-zegt.test.ts` bestaat.
 *
 * ⚠️ Leid de emmer hier af en nergens anders. Een tweede plek waar dit staat, is
 *    een tweede plek die kan verlopen.
 *
 * ⚠️⚠️ **Waarom dit een functie is en geen `!== null` in het scherm.** `null` op
 *    `attachment_url` betekent twee verschillende dingen: *dit bericht heeft geen
 *    bijlage* én *er was er een maar hij kon niet getekend worden*. Het scherm
 *    hoort het eerste stil te negeren en het tweede te melden, en met alleen die
 *    ene waarde kan het die twee niet uit elkaar houden.
 *
 *    📏 Dat is precies misgegaan: `ChatRegel` kreeg `fotoUrl={attachment_url}`,
 *    en omdat `null !== undefined` rende hij zijn fotoblok voor **elk** bericht —
 *    met de zin "Deze foto is niet meer beschikbaar" onder iedere gewone
 *    tekstbubbel. Gevonden in de securityronde van 09-09-2026; niets werd er rood
 *    van, want er is geen enkele test die dit component tekent.
 *
 *    `type` is wél eenduidig: die zegt wat het bericht ís, en die waarde komt uit
 *    een CHECK op de tabel.
 *
 * ⚠️ **`heeftBijlage()` stond hierboven en is op 10-09-2026 weggehaald** (QS8-72).
 *    Hij was `soortBijlage(...) !== null` en had na de tweede soort geen aanroeper
 *    meer — `exports:controle` vond hem. De belofte hierboven is met hem
 *    meeverhuisd naar deze plek, want een belofte die achterblijft in een
 *    weggehaalde functie is geen belofte meer.
 */
export function soortBijlage(bericht: Pick<ChatBericht, 'type'>): 'foto' | 'doc' | null {
  if (bericht.type === 'photo') return 'foto';
  if (bericht.type === 'doc') return 'doc';
  return null;
}

export function zonderVerlopendeUrls(bericht: ChatBericht): ChatBericht {
  if (bericht.sender_avatar === null && bericht.attachment_url === null) return bericht;
  // ⚠️ `attachment_name` blijft staan: die verloopt niet. Alleen wat een
  //    ondertekening nodig heeft gaat eruit — dat is wat deze functie belooft.
  return { ...bericht, sender_avatar: null, attachment_url: null };
}
