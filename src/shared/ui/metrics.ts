import type { DezeWeek, KettingStand, NiveauVanLid, Pauze, WeekpasStand } from '../standen';
import { getal, t } from '../i18n';

/**
 * De rekenregels achter de visuele componenten.
 *
 * Bewust los van de componenten: dit zijn domeinregels, geen opmaak. Ze horen
 * getest te kunnen worden zonder een renderer, en ze horen op één plek te staan
 * zodat "wat mag de groep zien" niet in elk scherm opnieuw bedacht wordt.
 */

/** Zoals `weekly_goals.status` in de database. */
export type WeeklyGoalStatus =
  | 'todo'
  | 'pending'
  | 'approved'
  | 'missed'
  | 'carried'
  | 'excused'
  /**
   * Zelf afgesloten — A40, migratie 0045. Vervangt het verwijderen van een
   * weekdoel: de rij blijft staan, en de rollover veegt hem bij het verstrijken
   * van de cyclus mee naar `missed`. Binnen de lopende cyclus dus neutraal,
   * daarna een gemiste week.
   */
  | 'cancelled';

/** Wat er gehaald is, zoals `completions.achieved_level`. */
export type Achieved = 'none' | 'floor' | 'ceiling';

/** Wie kijkt er mee. Bepaalt wat er getoond mág worden, niet alleen wat mooi is. */
export type Viewer = 'owner' | 'group';

/** Kleurrollen die een weekdoel mag hebben. Rood zit hier niet bij — zie hieronder. */
export type Tone = 'progress' | 'pending' | 'neutral';

export interface RangeState {
  /**
   * ⚠️ Domeinregel 7. Staat dit op `true`, dan rendert de component níéts.
   *
   * Niet "grijs tonen" en niet "leeg tonen": een lege plek naast drie gevulde
   * plekken is óók een mededeling. Een gemiste week van iemand anders bestaat
   * in de groepsweergave gewoon niet.
   */
  readonly hidden: boolean;
  readonly tone: Tone;
  /** Hoever de balk gevuld staat, 0…1. */
  readonly fill: number;
  readonly label: string;
  /** Wacht dit op een buddy? Dan is het geen tegenslag maar een tussenstand. */
  readonly awaitingApproval: boolean;
}

/**
 * Waar de vloermarkering op de balk staat.
 *
 * 0,55 en niet 0,5: de vloer halen is een echte overwinning en moet er ook zo
 * uitzien. Precies halverwege leest als "half werk", en dat is exact het gevoel
 * dat de vloer moet wegnemen.
 */
export const FLOOR_MARK = 0.55;

/** Een stand zonder vulling en zonder wachtende buddy: adempauze, meegenomen of afgesloten. */
function neutraal(label: string): RangeState {
  return { hidden: false, tone: 'neutral', fill: 0, label, awaitingApproval: false };
}

/**
 * De stand van een weekdoel als bereik tussen vloer en plafond.
 *
 * ⚠️ Rood komt hier nooit uit. `red` is in dit stelsel uitsluitend
 *    deadline-risico (zie `shared/theme/tokens.ts`). Een gemiste week is geen
 *    alarm maar een week; hem rood maken is precies de schaamteprikkel die
 *    volgens de Habit Huddle-analyse groepen opblaast.
 */
export function rangeState(input: {
  readonly status: WeeklyGoalStatus;
  readonly achieved: Achieved;
  readonly hasFloor: boolean;
  readonly viewer: Viewer;
  /**
   * Hoeveel bevestigingen deze week al heeft en hoeveel er nodig zijn — QS8-174.
   *
   * ⚠️ **Alleen zinvol voor de eigenaar, en dat wordt hier afgedwongen.** De
   *    beoordelaar ziet dit al in zijn wachtrij; een groepslid dat toekijkt hoort
   *    het niet te zien. Voor élk nieuw oppervlak is beschermd het antwoord tot
   *    iemand het tegendeel besluit.
   *
   * ⚠️ Ontbreekt hij, dan valt het bijschrift terug op "wacht op je buddy" — de
   *    tekst van vóór dit issue. Dat is met opzet: dit is een bijschrift en geen
   *    grendel, en wegvallen mag nooit een leeg scherm opleveren.
   */
  readonly bevestigingen?: { readonly gedaan: number; readonly nodig: number } | undefined;
  /**
   * Of er bij dit doel nu niemand is die deze week kan goedkeuren — QS8-1035, uit `doelenZonderBeoordelaar()`,
   * de spiegel van `heeft_nog_beoordelaar()` (0147).
   *
   * ⚠️ Alleen voor de eigenaar, net als `bevestigingen`. Plafond, vloer en "Gehaald" krijgen dezelfde vorm; de teller
   *    van een meerderheidsgroep gaat voor (besluit Quinten 23-12-2026, V1a, V2a en V3a).
   */
  readonly zonderBeoordelaar?: boolean | undefined;
  /**
   * Heeft de eigenaar deze week zelf bevestigd, omdat zijn groep geen goedkeuring vraagt — QS8-926 (B66)?
   *
   * ⚠️ Alleen voor de eigenaar en alleen bij `approved`, zoals `bevestigingen`: een groepslid dat toekijkt hoort niet
   *    hoe een week tot stand kwam. Het label zegt dan "zelf bevestigd" in plaats van een telling die er niet is.
   */
  readonly zelfBevestigd?: boolean | undefined;
}): RangeState {
  const { status, achieved, hasFloor, viewer, bevestigingen, zelfBevestigd, zonderBeoordelaar } = input;

  const positive = status === 'approved' || status === 'pending';

  // Voor de groep bestaat alleen wat goed gaat. Alles daarbuiten is onzichtbaar.
  if (viewer === 'group' && !positive) return { hidden: true, tone: 'neutral', fill: 0, label: '', awaitingApproval: false };

  if (status === 'excused') {
    return neutraal(t('weekdoel.adempauze'));
  }

  if (positive) {
    const ceiling = achieved === 'ceiling';
    return {
      hidden: false,
      // K24 (QS8-1067): niemand die kan bevestigen is geen waarschuwing. Je hebt iets gehaald, dus de succeskleur.
      tone: status === 'pending' && !(viewer === 'owner' && zonderBeoordelaar === true) ? 'pending' : 'progress',
      fill: ceiling ? 1 : hasFloor ? FLOOR_MARK : 1,
      label: labelFor(achieved, hasFloor, status === 'pending', viewer === 'owner' ? { bevestigingen, zelfBevestigd, zonderBeoordelaar } : {}),
      awaitingApproval: status === 'pending',
    };
  }

  if (status === 'carried') {
    return neutraal(t('weekdoel.meegenomen'));
  }

  if (status === 'cancelled') {
    // ⚠️ "Afgesloten" en niet "verwijderd" of "opgegeven". Je hebt zelf besloten
    //    dat deze week niet doorgaat; dat is een keuze en geen mislukking. Dat
    //    het als gemiste week gaat tellen zodra de cyclus verstrijkt, hoort in
    //    het scherm dat de knop aanbiedt te staan — niet als verwijt achteraf.
    return neutraal(t('weekdoel.afgesloten'));
  }

  if (status === 'missed') {
    // Alleen de eigenaar komt hier. Zakelijk, niet bestraffend.
    return {
      hidden: false,
      tone: 'neutral',
      fill: 0,
      label: t('weekdoel.niet_afgerond'),
      awaitingApproval: false,
    };
  }

  return {
    hidden: false,
    tone: 'neutral',
    fill: 0,
    label: t('weekdoel.nog_te_doen'),
    awaitingApproval: false,
  };
}

function labelFor(
  achieved: Achieved,
  hasFloor: boolean,
  pending: boolean,
  eigenaar: {
    readonly bevestigingen?: { readonly gedaan: number; readonly nodig: number } | undefined;
    readonly zelfBevestigd?: boolean | undefined;
    readonly zonderBeoordelaar?: boolean | undefined;
  },
): string {
  const { bevestigingen, zelfBevestigd, zonderBeoordelaar } = eigenaar;
  // ⚠️ `none` is "niveau onbekend" (nog niet geladen of de ophaal mislukte), en dan geen woord over vloer of
  //    plafond: beweer niet wat we niet weten (QS8-1016, besluit Quinten 23-12-2026).
  const wat =
    achieved === 'ceiling'
      ? t('weekdoel.plafond_gehaald')
      : achieved === 'floor' && hasFloor
        ? t('weekdoel.vloer_gehaald')
        : t('weekdoel.gehaald');

  if (zelfBevestigd === true && !pending) return t('goedkeuring.zelf_bevestigd', { wat });
  if (!pending) return wat;

  // ⚠️ **Alleen tellen als er iets te tellen valt.** Staat de drempel op één —
  //    en dat is de standaard `any` — dan is "0 van de 1" ruis die precies
  //    hetzelfde zegt als "wacht op je buddy", maar met meer woorden. Dit
  //    bijschrift bestaat voor de meerderheids- en quorumgroepen.
  if (bevestigingen !== undefined && bevestigingen.nodig > 1) {
    return t('weekdoel.wacht_op_bevestigingen', {
      wat,
      gedaan: String(bevestigingen.gedaan),
      nodig: String(bevestigingen.nodig),
    });
  }

  // ⚠️ QS8-1035: niemand die kan goedkeuren, dan wacht je niet op een buddy. Voor elk niveau (besluit Quinten, V1a en
  //    V2a); de teller hierboven blijft staan (V3a).
  if (zonderBeoordelaar === true) return t('weekdoel.niemand_kan_goedkeuren', { wat });

  return t('weekdoel.wacht_op_buddy', { wat });
}

/**
 * Voortgang naar een doel, in hele procenten (0…100).
 *
 * ⚠️ Uitsluitend mijlpaalgebaseerd, en daarom uitsluitend stijgend. Score en
 *    voortgang zijn twee dingen (domeinregel 10): de score kan dalen, voortgang
 *    niet. Worden die twee in één element gepropt, dan lijkt het alsof je doel
 *    achteruitgaat omdat je één week miste.
 *
 * ⚠️ Naar beneden afgerond (QS8-999): "100%" staat er alleen als alles gehaald is.
 *    Eerst vermenigvuldigen en dan delen: `29 / 100 * 100` is 28,999… en zou 28 worden.
 */
export function mijlpaalProcent(done: number, total: number): number {
  if (total <= 0) return 0;
  const gehaald = Math.min(total, Math.max(0, done));
  return Math.floor((gehaald * 100) / total);
}

/**
 * Hoe een reeks heet in de UI. Cycli, geen dagen — de week is de enige eenheid
 * die telt (domeinregel 9).
 */
export function streakLabel(cycles: number): string {
  if (cycles <= 0) return t('reeks.geen');
  return cycles === 1 ? t('reeks.een') : t('reeks.meer', { n: cycles });
}

/**
 * De beste reeks, met eenheid.
 *
 * ⚠️ Naast `streakLabel()` — "3 weken op rij" — las "Beste reeks: 7" als zeven
 *    wat. En de meervoudsvorm is een eigen sleutel en geen ternary in de zin:
 *    `t()` kent geen meervoudsregels, en dat is bewust (zie `shared/i18n`).
 */
export function besteReeksLabel(cycles: number): string {
  return cycles === 1 ? t('reeks.beste_een') : t('reeks.beste_meer', { aantal: getal(cycles, 0) });
}

/**
 * De weekregel van een lid, of `null` als er niets te zeggen valt — QS8-927.
 *
 * ⚠️ **`null` in, `null` uit.** Een lid dat niet deelt, krijgt geen regel. Zou hier
 *    een standaardtekst staan, dan wordt een weigering leesbaar als een lege week.
 */
export function dezeWeekLabel(stand: DezeWeek | null | undefined): string | null {
  if (stand === 'bezig') return t('lid.deze_week_bezig');
  if (stand === 'nog_niet') return t('lid.deze_week_nog_niet');
  return null;
}

/** Het woord naast de naam bij een adempauze of een weekpas, of `null` — QS8-958. */
export function pauzeLabel(pauze: Pauze | null | undefined): string | null {
  if (pauze === 'adempauze') return t('lid.adempauze');
  if (pauze === 'weekpas') return t('lid.weekpas');
  return null;
}

/**
 * Niveau en XP van een groepsgenoot, of `null` — QS8-957.
 *
 * ⚠️ Niveau nul geeft ook `null`: "nog geen niveau" naast iemands naam leest als een oordeel, en het onderscheid met een lid
 *    dat niets deelt hoort hier niet zichtbaar te zijn.
 */
export function niveauLabel(stand: NiveauVanLid | null | undefined): string | null {
  if (stand === null || stand === undefined || stand.niveau <= 0) return null;
  return t('lid.niveau', { niveau: stand.niveau, xp: stand.totaal });
}

/**
 * Wat een schermlezer van één ledenrij hoort — QS8-80, gesloten 25-08-2026.
 *
 * ⚠️ **Dit is de gevaarlijkste zin in de app, en tot vandaag bestond hij niet.**
 *    `MemberRow` toonde het "afgerond"-signaal als een gekleurd bolletje van tien
 *    bij tien pixels zónder label. Voor wie kleuren niet onderscheidt of een
 *    schermlezer gebruikt was het positieve signaal daarmee onhoorbaar, terwijl
 *    de rij eromheen (naam, reeks) wél voorgelezen werd. De zorgvuldigheid zat in
 *    de kleur en die is de helft van de gebruikers niet gegeven.
 *
 * ⚠️ **De belofte is niet "de rij is voorleesbaar" maar "de afwezigheid blijft
 *    stil".** Alles wat hier bij komt gaat over iemand ánders (domeinregel 7),
 *    dus deze functie voegt uitsluitend toe wat er wél is: de reeks, een
 *    aangekondigde adempauze, en dát iemand deze periode afrondde. Er is geen tak
 *    die iets zegt over niet-afgerond, en die mag er ook nooit bij komen.
 *
 * ⚠️ **Eén benoemde uitzondering: `dezeWeek`** (QS8-927, besluit van 21-12-2026).
 *    Alleen van wie daar zelf ja op zei. Ontbreekt de waarde, dan is dit label
 *    letterlijk gelijk aan dat van vóór QS8-927.
 *
 * ⚠️ **En sinds QS8-958 `pauze`** (besluit van 22-12-2026). Een lopende adempauze staat alleen en verdringt de rest; een
 *    weekpas gaat over de vorige week en staat dus náást wat er deze week gebeurt.
 *
 * ⚠️ Hij staat hier en niet in het component omdat een zin die een domeinregel
 *    draagt te toetsen moet zijn zonder renderer. Zie `metrics.test.ts`.
 */
export function ledenrijLabel(input: {
  readonly name: string;
  readonly streak: number;
  /**
   * ⚠️ `null` = geen antwoord over deze periode (migratie 0104). Hier telt dat
   *    hetzelfde als `false`: er komt niets bij. Dat is geen versimpeling maar
   *    dezelfde regel als hierboven — deze functie voegt uitsluitend toe wat er
   *    wél is, en "de database zei niets" is geen mededeling over een persoon.
   */
  readonly closedThisPeriod: boolean | null;
  readonly pauze?: Pauze | null;
  readonly bestStreak?: number | null;
  readonly dezeWeek?: DezeWeek | null;
  readonly niveau?: NiveauVanLid | null;
}): string {
  const delen = [input.name, streakLabel(input.streak)];

  // Zelfde regel als in de rij zelf: gelijk voegt niets toe, lager is data die
  // niet klopt, en dan is zwijgen beter dan een tegenstrijdig getal.
  if (input.bestStreak !== null && input.bestStreak !== undefined && input.bestStreak > input.streak) {
    delen.push(besteReeksLabel(input.bestStreak));
  }

  const niveau = niveauLabel(input.niveau);
  if (niveau !== null) delen.push(niveau);

  const pauze = pauzeLabel(input.pauze);
  if (pauze !== null) delen.push(pauze);
  if (input.pauze !== 'adempauze') {
    if (input.closedThisPeriod === true) delen.push(t('lid.afgerond'));
    const weekregel = dezeWeekLabel(input.dezeWeek);
    if (weekregel !== null) delen.push(weekregel);
  }

  return delen.join(', ');
}

// ---------------------------------------------------------------------------
// De Ketting — QS8-80
// ---------------------------------------------------------------------------

/**
 * Hoe De Ketting heet in de UI.
 *
 * ⚠️ De toon is het hele punt van dit component. "1 van 3" leest als een
 *    tekortkoming zolang de week loopt; De Ketting telt **opdagen** en is
 *    onderweg per definitie onaf. Daarom staat er wat er wél is en nooit wat er
 *    mist — geen "nog 2 te gaan", want dat is dezelfde mededeling met een
 *    vriendelijk gezicht.
 *
 * ⚠️ Nul schakels is niet "niemand deed iets" maar "de week is net begonnen".
 *    Dat verschil bestaat alleen in de tekst, dus die tekst doet het werk.
 */
export function kettingLabel(stand: KettingStand): string {
  if (stand.inAanmerking <= 0) return t('ketting.niemand');
  if (stand.schakels <= 0) return t('ketting.net_begonnen');
  if (stand.voltallig) {
    return stand.inAanmerking === 1 ? t('ketting.jij_alleen') : t('ketting.voltallig');
  }
  return stand.schakels === 1
    ? t('ketting.schakels_een')
    : t('ketting.schakels_meer', { n: stand.schakels });
}

/**
 * Hoever de ketting gevuld staat, 0…1.
 *
 * ⚠️ Loopt alleen omhoog binnen een periode, net als `mijlpaalProcent`. Een
 *    lege noemer geeft 0 en niet 1: "voltallig" zonder deelnemers is een
 *    rekenkundige toevalstreffer, geen prestatie.
 */
export function kettingVulling(stand: KettingStand): number {
  if (stand.inAanmerking <= 0) return 0;
  return Math.min(1, Math.max(0, stand.schakels / stand.inAanmerking));
}

// ---------------------------------------------------------------------------
// Weekpassen — QS8-81
// ---------------------------------------------------------------------------

/**
 * Hoe de voorraad heet in de UI.
 *
 * ⚠️ Nul is geen mislukking en klinkt hier ook niet zo. "Geen weekpassen" leest
 *    als een tekort; het gaat om iets dat je kúnt verdienen en nog niet hebt.
 *    Dat verschil zit alleen in de tekst, dus die tekst doet het werk.
 */
export function weekpasLabel(stand: WeekpasStand): string {
  if (stand.voorraad <= 0) return t('weekpas.geen');

  const wat =
    stand.voorraad === 1 ? t('weekpas.een') : t('weekpas.meer', { n: stand.voorraad });

  return t('weekpas.van_maximum', { wat, maximum: stand.maximum });
}

/**
 * Het puntenmodel in één regel — domeinregel 10.
 *
 * ⚠️ Staat onder het puntentotaal omdat een kaal getal daar niets zegt. Zonder
 *    deze regel weet niemand dat een gemiste week een minpunt kost, en dan komt
 *    dat minpunt als een verrassing precies op de dag dat het gebeurt.
 */
export function puntenUitleg(): string {
  return t('punten.uitleg');
}

/**
 * De uitleg die precies één keer op het scherm hoort.
 *
 * ⚠️ Eén constante en geen functie, want hij hangt van niets af. Bij vijf doelen
 *    stond deze tekst vijf keer onder elkaar; dat is geen uitleg meer maar
 *    behang, en dan leest niemand hem — ook niet de ene keer dat het uitmaakt.
 *
 * ⚠️ Drie dingen staan er met zoveel woorden in, en alle drie omdat een
 *    gebruiker er anders het verkeerde van maakt:
 *
 *    1. **Het minpunt blijft.** Domeinregel 10. Wie dat niet weet, ziet zijn
 *       puntentotaal dalen terwijl zijn reeks doorloopt en concludeert dat de
 *       app niet kan rekenen.
 *    2. **Je hoeft meestal niets te doen.** "1 weekpas klaar" leest als een knop
 *       die je moet indrukken. Die knop is er alleen in het ene geval waar hij
 *       iets beschermt: een gemiste week met een open achteraf-venster (QS8-827,
 *       `weekpasAanbod()`). In elk ander geval zet de rollover de pas in — een
 *       pas die je zelf op een lopende week mag zetten, beschermt niets.
 *    3. **Per doel.** `week_pass_events` hangt aan (user_id, goal_id), dus bij
 *       drie doelen zie je drie verschillende standen naast elkaar. Zonder deze
 *       zin ziet dat eruit als een fout.
 */
export function weekpasUitleg(): string {
  return t('weekpas.uitleg');
}

/**
 * Hoe ver je bent naar de volgende pas. Verschilt per doel en staat dus wél bij
 * elk doel.
 *
 * ⚠️ Bij een volle voorraad staat erbij wat er met een extra pas gebeurt: die
 *    gaat niet verloren maar komt vrij zodra je er een verbruikt (migratie
 *    0042). Dat is geen detail — wie zes weken doorwerkt, wil weten of dat werk
 *    ergens heen gaat.
 */
export function weekpasVoortgang(stand: WeekpasStand): string {
  if (stand.voorraad >= stand.maximum) {
    return t('weekpas.vol', { voorraad: stand.voorraad });
  }

  const nog =
    stand.totVolgende === 1
      ? t('weekpas.nog_een_week')
      : t('weekpas.nog_weken', { n: stand.totVolgende });

  return stand.voorraad <= 0 ? t('weekpas.eerste', { nog }) : t('weekpas.volgende', { nog });
}

/**
 * Is de laatst geredde cyclus dezelfde als de cyclus die net is afgesloten?
 *
 * Bepaalt of het scherm de melding achteraf toont ("een weekpas heeft je reeks
 * gered"). QS8-81 vraagt om die melding, en dit is de enige plek waar hij
 * hoort: privé, bij de eigenaar.
 *
 * ⚠️ Vergelijkt twee kale datumstrings en rekent zelf niets uit. De cyclus komt
 *    uit `shared/time` (correctheidsregel 7) en `laatstVerbruikt` komt uit de
 *    database; hier wordt alleen gekeken of ze gelijk zijn.
 */
export function weekpasReddeDezeCyclus(
  stand: WeekpasStand,
  cyclusStart: string | null,
): boolean {
  if (stand.laatstVerbruikt === null || cyclusStart === null) return false;
  return stand.laatstVerbruikt === cyclusStart;
}

/**
 * Het open achteraf-venster van één doel, zoals het scherm het kent — QS8-827.
 *
 * ⚠️ Een kopie van de vorm van `WeekpasVenster` uit `modules/goals`: `shared/ui` importeert niets uit modules.
 */
export interface AchterafVenster {
  /** De week die nog beschermd kan worden. */
  readonly cycleStart: string;
  /** `venster_tot` als tijdstempel. */
  readonly tot: string;
}

/**
 * Hoort het weekpasblok van dit doel het aanbod "achteraf inzetten" te tonen?
 *
 * Vier voorwaarden, alle vier nodig: er is een open venster, er is een pas om in te zetten, die week is nog niet
 * door een pas gered, en er is een reeks die de pas kan beschermen (bij reeks 0 beschermt een pas niets, dus geen
 * aanbod). Het laatste voorkomt dat het aanbod na het inzetten nog even blijft staan tot het venster
 * verlopen is. Dit is de knop en niet de grens: de database toetst alles opnieuw.
 *
 * ⚠️ Vergelijkt kale datumstrings en rekent niets uit (correctheidsregel 7).
 */
export function weekpasAanbod(
  stand: WeekpasStand | null,
  venster: AchterafVenster | undefined,
  reeks: number,
): AchterafVenster | null {
  if (stand === null || venster === undefined) return null;
  if (reeks <= 0) return null;
  if (stand.voorraad < 1) return null;
  if (stand.laatstVerbruikt === venster.cycleStart) return null;
  return venster;
}
