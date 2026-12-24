// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.
//
// Kopie van src/modules/notifications, gemaakt door `npm run edge:sync`.
// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat
// verloren en, erger, laat de app en de jobs met verschillende regels werken.

/**
 * Wanneer sturen we wat — EPIC 11, QS8-91 en QS8-77.
 *
 * Puur, zonder Supabase en zonder React Native, om dezelfde reden als
 * `weekly-schemas.ts` en `mijlpaal-schemas.ts`: dit is de plek waar de regels
 * staan, en die horen testbaar te zijn zonder database en zonder renderer.
 * De Edge Function haalt de gegevens op en stelt de vragen; dit bestand geeft
 * de antwoorden.
 *
 * ⚠️ **Domeinregel 7 is hier geen bijzaak maar de begrenzing.** Er zijn precies
 *    vijf soorten, ze staan als CHECK in de database (0053, uitgebreid in 0178),
 *    en vier ervan gaan over jezelf:
 *
 *    - `nudge` — over jezelf, en alleen als je vandaag nog niets deed
 *    - `approval_request` — iemand vraagt jóú om een oordeel
 *    - `approval_received` — goed nieuws over jezelf
 *    - `cycle_summary` — je eigen week, privé
 *    - `commitment_witness` — ⚠️ **de enige die over een ander gaat**
 *
 * ⚠️ **Die vijfde is een uitzondering met een naam en geen verruiming.**
 *    Domeinregel 7 noemt er zelf precies één: *een straf die de gebruiker zelf
 *    vooraf heeft ingesteld en bevestigd.* Drie dingen dragen dat hier, en geen
 *    ervan mag weg — de eigenaar heeft deze getuige zélf aangewezen en het
 *    commitment bevestigd, de melding gaat pas af bij `status = 'due'`
 *    (domeinregel 11), en er gaat niets naar de groep. Volledig uitgeschreven in
 *    migratie 0178 en in
 *    `docs/decisions/2026-09-07-de-getuige-hoort-het-zonder-dat-de-groep-het-hoort.md`.
 *
 *    Een soort die zegt dat een ander een week gemist heeft, zijn reeks kwijt is
 *    of achterloopt, mag er nog steeds niet komen: daar zit geen vooraf
 *    bevestigde afspraak onder. Zie Q-TODO A34 — zelfs "je weekpas heeft je
 *    reeks gered" hoort strikt persoonlijk te zijn en nooit in een groepsmelding.
 */


/**
 * Zoals `notifications_sent.kind` in de database.
 *
 * ⚠️ **Deze unie is een kopie van de CHECK `notifications_sent_kind_bekend`, en
 *    sinds QS8-298 staat die naad onder test.** `tests/rls/meldingsoorten.test.ts`
 *    legt de twee naast elkaar. Ze liepen niet uit de pas — maar er was ook
 *    niets dat het gemerkt zou hebben, en dat is dezelfde vorm als bij
 *    `SYSTEEM_GEBEURTENISSEN` in `chat-schemas.ts`.
 */
export type Melding =
  | 'nudge'
  | 'approval_request'
  | 'approval_received'
  | 'cycle_summary'
  | 'commitment_witness'
  | 'commitment_reverted'
  /** QS8-755: één positieve dagmelding per groep. Standaard uit (0310). */
  | 'group_digest'
  /** QS8-976: een groepsgenoot porde je. Zonder naam of groep. Standaard uit (0380). */
  | 'por_received'
  /** QS8-938: één melding per avond over al je groepen. Achter dezelfde vlag (0381). */
  | 'group_summary'
  /** QS8-932: één bundel per dag voor applaus op een goedgekeurde voltooiing. Aan bij de uitrol, besluit Quinten 22-12-2026 (0382). */
  | 'applause_digest';

/**
 * De soorten, als waarde — zodat een test ze kan opsommen zonder ze over te
 * typen. Een lijst die je met de hand naast een andere lijst legt, is precies
 * de fout van 0032/0034.
 */
export const MELDINGSOORTEN: readonly Melding[] = [
  'nudge',
  'approval_request',
  'approval_received',
  'cycle_summary',
  'commitment_witness',
  'commitment_reverted',
  'group_digest',
  'por_received',
  'group_summary',
  'applause_digest',
] as const;

/** Zoals `profiles.reminder_tone`. */
export type Toon = 'gentle' | 'firm';

export interface NudgeSituatie {
  /** Staat de herinnering aan? `profiles.reminder_enabled`. */
  readonly herinneringAan: boolean;
  /** Het ingestelde uur, 0–23. Uit `profiles.reminder_time`. */
  readonly herinneringUur: number | null;
  /** Het huidige uur in de tijdzone van de gebruiker, 0–23. */
  readonly lokaalUur: number;
  /** Heeft hij vandaag een Dagzet geschreven? */
  readonly heeftDagzet: boolean;
  /** Heeft hij vandaag een weekdoel afgerond? */
  readonly heeftAfronding: boolean;
  /** Staat er überhaupt een weekdoel open om aan te werken? */
  readonly heeftOpenWeekdoel: boolean;
  /** Loopt er een adempauze over de huidige cyclus? */
  readonly inAdempauze: boolean;
  /** Zit hij alleen nog in groepen die slapen? */
  readonly alleenSlapendeGroepen: boolean;
  /** Is de nudge van vandaag al verstuurd? */
  readonly alVerstuurd: boolean;
}

/**
 * Wat er van een profiel bekend is zónder ook maar één databasevraag.
 *
 * ⚠️ Alle drie de velden komen uit de profielrij die de job toch al ophaalt, of
 *    uit de klok. Er zit met opzet niets in wat een query kost.
 */
export interface Nudgevoorpoort {
  readonly herinneringAan: boolean;
  readonly herinneringUur: number | null;
  readonly lokaalUur: number;
}

/**
 * De drie redenen die niets kosten om te beantwoorden — QS8-341.
 *
 * ⚠️ **Waarom dit een eigen functie is en niet gewoon de eerste drie regels van
 *    `nudgeReden()`.** De uurjob stelde per profiel zes databasevragen en gaf ze
 *    daarna aan `magNudgen()`, die op precies deze drie al kortsluit. Voor de 23
 *    van de 24 uren waarin een gebruiker sowieso niets krijgt — en voor iedereen
 *    met `reminder_enabled = false` — was dat allemaal weggegooid werk.
 *
 * ⚠️ **De job roept déze functie aan en niet een eigen kopie van de drie
 *    voorwaarden**, en `nudgeReden()` roept hem óók aan. Zo kan de poort niet uit
 *    de pas lopen met de beslissing: het is dezelfde code, in dezelfde volgorde.
 *    Een tweede plek met dezelfde drie regels zou precies de naad zijn waar dit
 *    project regel 18 voor heeft.
 */
export function nudgeVoorpoortReden(s: Nudgevoorpoort): string | null {
  if (!s.herinneringAan) return 'herinnering staat uit';
  if (s.herinneringUur === null) return 'geen tijdstip ingesteld';
  if (s.lokaalUur !== s.herinneringUur) return 'nog niet het ingestelde uur';
  return null;
}

/** Waarom er géén nudge gaat, of `null` als hij wél gaat. */
export function nudgeReden(s: NudgeSituatie): string | null {
  const voorpoort = nudgeVoorpoortReden(s);
  if (voorpoort !== null) return voorpoort;

  // ⚠️ Acceptatiecriterium van QS8-77: "slaat over als er al een Dagzet of
  //    afronding is". Wie vandaag iets gedaan heeft, hoort geen herinnering te
  //    krijgen dat hij niets gedaan heeft — dat is de snelste manier om een
  //    melding te leren negeren.
  if (s.heeftDagzet) return 'er is al een Dagzet vandaag';
  if (s.heeftAfronding) return 'er is vandaag al afgerond';

  // Zonder open weekdoel is er niets om aan te werken, en dan is een nudge een
  // verwijt over iets wat niet bestaat.
  if (!s.heeftOpenWeekdoel) return 'geen open weekdoel';

  // ⚠️ Adempauze betekent dat deze week niet meetelt — niet positief en niet
  //    negatief (domeinregel 10). Een herinnering tijdens je vakantie is precies
  //    het tegenovergestelde van wat een adempauze belooft. QS8-91 noemt dit met
  //    naam.
  if (s.inAdempauze) return 'adempauze';

  // QS8-91 en QS8-77 allebei: niets vanuit slapende groepen (5.9).
  if (s.alleenSlapendeGroepen) return 'alle groepen slapen';

  // De laatste grendel. De unieke index in migratie 0053 is de échte; deze tak
  // bespaart alleen een verzoek aan Expo.
  if (s.alVerstuurd) return 'vandaag al verstuurd';

  return null;
}

/**
 * De taal waarin een melding geschreven wordt.
 *
 * ⚠️ **Deze module gebruikt bewust níét `shared/i18n`,** en dat is geen
 *    inconsistentie maar de enige juiste vorm hier. Twee redenen:
 *
 *    1. **Dit bestand wordt naar de Edge Function gekopieerd** (`npm run
 *       edge:sync`). Een import uit `shared/i18n` zou daar niet oplossen — de
 *       sync zet alleen extensies op imports binnen dezelfde map.
 *
 *    2. **Belangrijker: de taal is hier per óntvanger en niet per proces.**
 *       `shared/i18n` houdt één taal vast voor de hele app, en dat klopt op een
 *       telefoon met één gebruiker. De meldingenjob loopt over álle profielen;
 *       een procesbrede taal zou daar betekenen dat iedereen de taal krijgt van
 *       degene die toevallig als laatste is ingesteld. Die fout is bovendien
 *       onzichtbaar: er staat gewoon een melding, alleen in de verkeerde taal.
 *
 *    Vandaar een parameter en geen globale stand. De aanroeper geeft
 *    `profiles.locale` mee.
 */
export type Taalcode = 'nl' | 'en';

/** Wat er in een taal staat die deze module niet kent. */
const STANDAARDTAALCODE: Taalcode = 'nl';

function kies<T>(tabel: Readonly<Record<Taalcode, T>>, taal: Taalcode | null | undefined): T {
  return taal === 'en' ? tabel.en : tabel[STANDAARDTAALCODE];
}

export interface Bericht {
  readonly titel: string;
  /** De tekst onder de titel. */
  readonly body: string;
  /**
   * Waar de melding heen linkt — QS8-91: "elk met een diepe link naar de juiste
   * plek". Een pad binnen de app, zoals `expo-router` het kent.
   */
  readonly pad: string;
}

/**
 * De tekst van de dagelijkse nudge — QS8-77.
 *
 * ⚠️ De toon volgt `profiles.reminder_tone` (acceptatiecriterium 3, PRD 1.5).
 *    `firm` is directer, niet onaardig: er is verschil tussen "kom op" en "je
 *    hebt gefaald", en dit product zit aan de eerste kant. Een nudge die
 *    beschuldigt, wordt één keer gelezen en daarna uitgezet.
 *
 * ⚠️ Geen aantallen, geen reeks, geen "je hebt al twee dagen niets gedaan".
 *    Dat is een tegenslagsignaal, en ook in een privémelding is het de toon die
 *    bepaalt of iemand de app openmaakt of wegdrukt.
 */
const NUDGE: Readonly<Record<Taalcode, Readonly<Record<Toon, { titel: string; body: string }>>>> = {
  nl: {
    firm: {
      titel: 'Nog even je week',
      body: 'Er staat nog een weekdoel open. Eén kleine zet telt ook.',
    },
    gentle: {
      titel: 'Hoe gaat het met je week?',
      body: 'Je weekdoel staat nog open. De vloer halen telt volledig mee.',
    },
  },
  en: {
    firm: {
      titel: 'About your week',
      body: 'A weekly goal is still open. One small move counts too.',
    },
    gentle: {
      titel: 'How is your week going?',
      body: 'Your weekly goal is still open. Reaching the floor counts in full.',
    },
  },
};

/**
 * Hoe iemand zich wil voelen — de zes voorstellen van de vragenlijst (QS8-733).
 *
 * ⚠️ **Een kopie van `profiles_feeling_bekend` (migratie 0311) en niet de bron.**
 *    Dit bestand wordt naar `supabase/functions/_shared` gekopieerd en mag dus
 *    niets importeren; `tests/rls/gevoel.test.ts` legt de CHECK en deze lijst
 *    in beide richtingen naast elkaar. `GEVOELENS` in
 *    `src/modules/goals/vragenlijst-schemas.ts` is een tweede kopie, want de
 *    doelenmodule importeert deze module niet; een test (`tests/beloftes/
 *    gevoelsregels.test.ts`) legt ze naast elkaar.
 */
export const GEVOELENS = [
  'calm',
  'motivated',
  'proud',
  'supported',
  'energetic',
  'focused',
] as const;
export type Gevoel = (typeof GEVOELENS)[number];

/**
 * Eén vaste zin per gevoel, onder de nudge.
 *
 * ⚠️⚠️ **Alleen een voorstel stuurt de tekst, nooit de eigen omschrijving.**
 *    De eigen omschrijving uit de vragenlijst (0311) is vrije tekst van de
 *    gebruiker en komt hier niet binnen: een vrije tekst kan niet in een vaste zin worden gevoegd zonder
 *    risico op rare of pijnlijke meldingen, en een melding staat op een
 *    vergrendeld scherm. Besluit van Quinten, 19-11-2026 (QS8-733).
 *
 * ⚠️ Positief en zonder verwijzing naar een gemiste week, reeks of achterstand
 *    (domeinregel 7); `tests/beloftes/gevoelsregels.test.ts` toetst elke variant
 *    op woorden die falen suggereren, en één per taal en per gevoel.
 */
const GEVOEL_REGEL: Readonly<Record<Taalcode, Readonly<Record<Gevoel, string>>>> = {
  nl: {
    calm: 'Een rustige, kleine zet is genoeg.',
    motivated: 'Eén zet houdt je motivatie in beweging.',
    proud: 'Eén zet en je mag trots zijn op jezelf.',
    supported: 'Je doet dit niet alleen.',
    energetic: 'Een zet nu geeft je energie voor de rest van de dag.',
    focused: 'Eén zet, met volle aandacht.',
  },
  en: {
    calm: 'One calm, small move is enough.',
    motivated: 'One move keeps your motivation going.',
    proud: 'One move and you can be proud of yourself.',
    supported: 'You are not doing this alone.',
    energetic: 'One move now gives you energy for the rest of the day.',
    focused: 'One move, with your full attention.',
  },
};

/**
 * De zin bij een gevoel, of `null` bij niets of iets onbekends.
 *
 * ⚠️ Een onbekende waarde geeft `null` en geen fout: de CHECK weigert hem aan
 *    de databasekant, en een nudge die niet verstuurd wordt omdat een zin
 *    ontbreekt is erger dan een nudge zonder zin.
 */
export function gevoelRegel(gevoel: string | null | undefined, taal?: Taalcode | null): string | null {
  if (gevoel === null || gevoel === undefined) return null;
  if (!(GEVOELENS as readonly string[]).includes(gevoel)) return null;
  return kies(GEVOEL_REGEL, taal)[gevoel as Gevoel];
}

export function nudgeBericht(
  toon: Toon,
  taal?: Taalcode | null,
  gevoel?: string | null,
): Bericht {
  const tekst = kies(NUDGE, taal)[toon];
  const regel = gevoelRegel(gevoel, taal);
  return {
    titel: tekst.titel,
    body: regel === null ? tekst.body : `${tekst.body} ${regel}`,
    pad: '/',
  };
}

/**
 * De tekst voor de andere drie soorten.
 *
 * ⚠️ `approval_request` noemt de persoon en niet wat hij gedaan heeft. Dat is
 *    dezelfde regel als bij systeemberichten (beslisdocument 002 §3): een
 *    melding is een kopie die de autorisatie overleeft waaronder hij gemaakt is,
 *    en een pushmelding staat bovendien op een vergrendeld scherm dat iemand
 *    anders kan meelezen. De doeltitel hoort daar niet.
 *
 * ⚠️ **`commitment_witness` gebruikt letterlijk de zin die `meld_commitment()`
 *    al in de groepschat zet**, en dat is met opzet: het is dezelfde
 *    gebeurtenis, en twee formuleringen voor één ding is hoe een toon uit elkaar
 *    loopt. Ook hier geen doeltitel en geen bedrag — de persoon en de
 *    gebeurtenis, verder niets.
 */
interface SoortTekst {
  readonly titel: string;
  /** Met de naam van de ander erin. */
  readonly metNaam: (naam: string) => string;
  /** Zonder naam — het profiel was niet leesbaar of is verwijderd. */
  readonly zonderNaam: string;
  readonly pad: string;
}

/**
 * De teksten die er zijn, en dat is méér dan er soorten zijn — QS8-202.
 *
 * ⚠️ **`cycle_summary_weekpas` is een tekst en géén soort.** Wat er in
 *    `notifications_sent.kind` belandt, blijft één van de vier uit `Melding`; de
 *    CHECK `notifications_sent_kind_bekend` (migratie 0053) kent er niet meer, en
 *    een vijfde soort zou dus een migratie zijn. Dat is hier niet nodig: het is
 *    dezelfde melding op hetzelfde moment aan dezelfde persoon, met een andere
 *    zin erin.
 *
 * ⚠️ **En het is bewust dezelfde soort en niet alleen een besparing.** De
 *    ontdubbeling van `notificaties/index.ts` loopt op `(user_id, kind,
 *    local_date)`. Zou dit een eigen soort zijn, dan kreeg iemand met een
 *    verbruikte weekpas twéé meldingen over dezelfde week.
 */
type Tekstsleutel = Soort | 'cycle_summary_weekpas';

/**
 * De soorten met een vaste zin over hoogstens één naam. De nudge heeft een toon, en de
 * avondsamenvatting noemt meer groepen (`samenvattingBericht()`); die twee hebben een
 * eigen functie, en hier is een poging tot het verkeerde een typefout.
 */
type Soort = Exclude<Melding, 'nudge' | 'group_summary'>;

const SOORTEN: Readonly<Record<Taalcode, Readonly<Record<Tekstsleutel, SoortTekst>>>> = {
  nl: {
    approval_request: {
      titel: 'Een buddy wacht op je',
      metNaam: (naam) => `${naam} heeft een week ingediend en wacht op jouw bevestiging.`,
      zonderNaam: 'Er wacht een week op jouw bevestiging.',
      pad: '/beoordelen',
    },
    approval_received: {
      titel: 'Je week is bevestigd',
      metNaam: (naam) => `${naam} heeft je week bevestigd. Die telt.`,
      zonderNaam: 'Een buddy heeft je week bevestigd. Die telt.',
      pad: '/',
    },
    cycle_summary: {
      titel: 'Je week is afgelopen',
      metNaam: () => 'Kijk terug op wat er gelukt is en zet je doelen voor de nieuwe week.',
      zonderNaam: 'Kijk terug op wat er gelukt is en zet je doelen voor de nieuwe week.',
      pad: '/',
    },
    cycle_summary_weekpas: {
      titel: 'Een weekpas heeft je reeks gered',
      metNaam: () => 'Je reeks loopt gewoon door. Voor die week is er wel één punt afgegaan.',
      zonderNaam: 'Je reeks loopt gewoon door. Voor die week is er wel één punt afgegaan.',
      pad: '/',
    },
    commitment_witness: {
      titel: 'Je bent getuige',
      metNaam: (naam) => `De afspraak die ${naam} zelf heeft vastgelegd, is nu aan de beurt.`,
      zonderNaam: 'Een afspraak waarvan jij getuige bent, is nu aan de beurt.',
      pad: '/',
    },
    // ⚠️ **Deze zin zegt wát er veranderd is en niet waaróm** (QS8-321). De weg
    //    terug van `due` naar `set` loopt vandaag via een ingewilligd
    //    uitstelverzoek, en dát is precies de tegenslag die domeinregel 7 uit
    //    andermans blikveld houdt. "De streefdatum is verschoven" zou hier dus
    //    niet mogen staan, ook al is het de aanleiding.
    group_digest: {
      titel: 'Goed nieuws',
      metNaam: (naam) => `Er is iets te vieren in ${naam}.`,
      zonderNaam: 'Er is iets te vieren in een van je groepen.',
      pad: '/',
    },
    // ⚠️ **`metNaam` negeert de naam met opzet** (besluit Quinten, 23-12-2026, QS8-976): geen naam en geen groep, ook
    //    niet als een aanroeper er een meegeeft.
    por_received: {
      titel: 'Een porretje',
      metNaam: () => 'Een groepsgenoot denkt aan je.',
      zonderNaam: 'Een groepsgenoot denkt aan je.',
      pad: '/',
    },
    // ⚠️ Geen naam, geen aantal, geen groep en geen soort reactie (QS8-932): een
    //    bundel die zegt hoeveel of van wie, is een teller, en een teller is een
    //    klassement door de achterdeur. Ook geen emoji (CLAUDE.md, Emoji).
    applause_digest: {
      titel: 'Applaus',
      metNaam: () => 'Je groep gaf je applaus.',
      zonderNaam: 'Je groep gaf je applaus.',
      pad: '/',
    },
    commitment_reverted: {
      titel: 'Die afspraak staat weer open',
      metNaam: (naam) => `De afspraak van ${naam} waarvan jij getuige bent, is niet meer aan de beurt.`,
      zonderNaam: 'Een afspraak waarvan jij getuige bent, is niet meer aan de beurt.',
      pad: '/',
    },
  },
  en: {
    approval_request: {
      titel: 'A buddy is waiting on you',
      metNaam: (naam) => `${naam} submitted a week and is waiting for you to confirm it.`,
      zonderNaam: 'A week is waiting for you to confirm it.',
      pad: '/beoordelen',
    },
    approval_received: {
      titel: 'Your week is confirmed',
      metNaam: (naam) => `${naam} confirmed your week. It counts.`,
      zonderNaam: 'A buddy confirmed your week. It counts.',
      pad: '/',
    },
    cycle_summary: {
      titel: 'Your week has ended',
      metNaam: () => 'Look back at what worked and set your goals for the new week.',
      zonderNaam: 'Look back at what worked and set your goals for the new week.',
      pad: '/',
    },
    cycle_summary_weekpas: {
      titel: 'A week pass saved your streak',
      metNaam: () => 'Your streak continues. One point did come off for that week.',
      zonderNaam: 'Your streak continues. One point did come off for that week.',
      pad: '/',
    },
    commitment_witness: {
      titel: "You're a witness",
      metNaam: (naam) => `The agreement ${naam} set for themselves is up now.`,
      zonderNaam: "An agreement you're a witness to is up now.",
      pad: '/',
    },
    group_digest: {
      titel: 'Good news',
      metNaam: (naam) => `There's something to celebrate in ${naam}.`,
      zonderNaam: "There's something to celebrate in one of your groups.",
      pad: '/',
    },
    por_received: {
      titel: 'A nudge',
      metNaam: () => 'A group member is thinking of you.',
      zonderNaam: 'A group member is thinking of you.',
      pad: '/',
    },
    applause_digest: {
      titel: 'Applause',
      metNaam: () => 'Your group gave you applause.',
      zonderNaam: 'Your group gave you applause.',
      pad: '/',
    },
    commitment_reverted: {
      titel: 'That agreement is open again',
      metNaam: (naam) => `The agreement ${naam} set, which you witness, isn't up anymore.`,
      zonderNaam: "An agreement you're a witness to isn't up anymore.",
      pad: '/',
    },
  },
};

/**
 * Het uur waarop het weekoverzicht mag vallen — QS8-202.
 *
 * ⚠️ **Hier zat de keten onderbroken, en elk schakeltje was af.** Het overzicht
 *    ging om het herinneringsuur de deur uit, standaard 9:00. De rollover schrijft
 *    een gemiste week pas áf ná de coulanceperiode van `GRACE_HOURS` (12 uur):
 *    `closableUserCycle()` geeft binnen dat venster nog de vórige cyclus terug, en
 *    de rollover filtert op `< afsluitbaar.startDate`. Om 9:00 staat de week dus
 *    nog op `todo`, is er geen `missed`, en heeft `verbruik_weekpas()` niets
 *    gedaan — die eist zelf dat de cyclus gemist is (migratie 0042).
 *
 *    Gevolg zonder deze functie: de vraag "is er een weekpas verbruikt" was om
 *    9:00 altijd nee. En de unieke index `notifications_sent_per_dag`
 *    (`user_id, kind, local_date`) zorgt dat er die dag geen tweede melding meer
 *    uitgaat, dus de gebruiker hoorde het alsnog nooit. Precies de klacht waar
 *    QS8-202 voor bestaat, in een nieuwe vorm. Gevonden in de security-review van
 *    03-09-2026, niet door een test — er wás geen test die de tijd raakte.
 *
 * ⚠️ **Dit verschuift ook het gewone weekoverzicht, en dat is een verbetering en
 *    geen bijwerking.** "Kijk terug op wat er gelukt is" om 9:00 gaat over een week
 *    waarvan de statussen nog niet vaststaan; de gebruiker mag hem tot 12:00 nog
 *    afsluiten. Ná de coulanceperiode klopt het bericht pas.
 *
 * ⚠️ De rollover draait op het hele uur en deze job op het halve (zie
 *    `.github/workflows/*.yml`), dus binnen uur 12 is de rollover eerst. Daarom is
 *    `>= GRACE_HOURS` genoeg en niet `>`.
 *
 * ⚠️ **De 12 staat hier als getal en niet als import, want dit bestand heeft er
 *    geen.** Dat is met opzet: het gaat via `edge:sync` naar een Deno-omgeving.
 *    De aanroeper geeft `GRACE_HOURS` mee, en `regels.test.ts` legt de standaard
 *    ernaast — zo kan de kopie niet stil uit de pas lopen met `shared/time`.
 */
export function overzichtsuur(herinneringUur: number | null, graceUren = 12): number {
  return Math.max(herinneringUur ?? 9, graceUren);
}

/**
 * Welke tekst hoort bij deze melding — QS8-202.
 *
 * ⚠️ **Apart en geëxporteerd, want dit is de beslissing die je fout kunt hebben.**
 *    De uitkomst mag nooit in `notifications_sent.kind` belanden: `Melding` kent
 *    er vier en de CHECK van 0053 ook. Wat hier uit komt is de sleutel van een
 *    zin, en de aanroeper geeft de soort apart door.
 *
 * ⚠️ **En TypeScript is dáár niet de grendel, hoe erg dat er ook op lijkt.**
 *    `tsconfig.json` sluit `supabase/functions` uit — die code draait op Deno — en
 *    de poort kent geen `deno check`. De enige aanroeper staat dus buiten `tsc`.
 *    Wat de variant uit `kind` houdt is de grep in
 *    `tests/beloftes/weekpas-bereikt-je.test.ts`. Aangewezen in de
 *    security-review van 03-09; het slot klopte, de motivering wees naar het
 *    verkeerde.
 */
/**
 * Op wat voor moment spreekt een held bij deze melding? — QS8-475.
 *
 * ⚠️ **Deze afbeelding staat hier omdat dit bestand `Melding` bezit**, en de
 *    drie momenten staan in `modules/helden` omdat die de stem bezit. Zou de
 *    meldingenjob dit zelf uitrekenen, dan is er een tweede plek die kan gaan
 *    afwijken — precies wat acceptatiecriterium 1 verbiedt.
 *
 * ⚠️ **`cycle_summary_weekpas` is `erkenning` en niet `aansporing`**, en dat is
 *    geen detail. Een weekpas die je reeks redde is goed nieuws; de zin erover
 *    noemt wel dat er een punt af ging, maar de melding bestaat om te zeggen dat
 *    je reeks doorloopt. Een aansporende stem eronder maakt er een terechtwijzing
 *    van, en domeinregel 7 gaat precies over dat verschil.
 */
export function stemmomentVoor(sleutel: Tekstsleutel | 'nudge'): 'aansporing' | 'erkenning' | 'gevraagd' {
  if (sleutel === 'nudge') return 'aansporing';
  if (sleutel === 'approval_request' || sleutel === 'commitment_witness') return 'gevraagd';
  return 'erkenning';
}

export function tekstsleutelVoor(
  soort: Soort,
  weekpasGered = false,
): Tekstsleutel {
  return soort === 'cycle_summary' && weekpasGered ? 'cycle_summary_weekpas' : soort;
}

export function berichtVoor(
  soort: Soort,
  input: {
    readonly naam?: string;
    readonly groepId?: string;
    /**
     * Heeft een weekpas de zojuist afgesloten week gered? — QS8-202.
     *
     * ⚠️ **Alleen zinvol bij `cycle_summary`, en dat wordt hier afgedwongen.** Bij
     *    elke andere soort is dit stil genegeerd in plaats van een tweede tekst
     *    die niemand verwacht.
     */
    readonly weekpasGered?: boolean;
  },
  taal?: Taalcode | null,
): Bericht {
  const tekst = kies(SOORTEN, taal)[tekstsleutelVoor(soort, input.weekpasGered)];

  return {
    titel: tekst.titel,
    body: input.naam ? tekst.metNaam(input.naam) : tekst.zonderNaam,
    pad: soort === 'group_digest' && input.groepId ? `/groep/chat/${input.groepId}` : tekst.pad,
  };
}

/**
 * De drie herinneringsvelden zoals ze naar `profiles` gaan.
 *
 * ⚠️ **"Uit is uit" is een belofte en geen implementatiedetail, en daarom staat
 *    hij hier en niet in een scherm.** Zet de gebruiker de herinnering uit, dan
 *    wordt `reminder_time` léég gemaakt en niet bewaard "voor als je hem weer
 *    aanzet". Dat is het leerpunt uit de Habit Huddle-analyse: een herinnering
 *    die terugkomt nadat je hem uitzette, is de snelste manier om een app van
 *    iemands telefoon te krijgen.
 *
 * ⚠️ **Waarom gedeeld.** Tot 26-08-2026 stond deze regel als één ternary in
 *    `app/onboarding/profiel.tsx`, en toen was hij nergens anders nodig. Zodra
 *    het profieltabblad hetzelfde kan, staat dezelfde belofte op twee plekken —
 *    en dan is het precies de naad die CLAUDE.md regel 18 beschrijft: beide
 *    schermen kloppen op zichzelf, en het gehéél lekt zodra iemand er één
 *    verplaatst of aanpast. Eén functie, en een test op de belofte in plaats van
 *    op het scherm.
 *
 * ⚠️ De toon blijft wél staan als je uitzet. Die is geen herinnering maar een
 *    voorkeur over hoe je aangesproken wilt worden, en die hoort niet te
 *    verdampen omdat je een kanaal dichtzet.
 */
export function herinneringVelden(keuze: {
  readonly aan: boolean;
  readonly tijd: string;
  readonly toon: Toon;
}): {
  readonly reminder_enabled: boolean;
  readonly reminder_time: string | null;
  readonly reminder_tone: Toon;
} {
  return {
    reminder_enabled: keuze.aan,
    reminder_time: keuze.aan ? keuze.tijd.trim() : null,
    reminder_tone: keuze.toon,
  };
}

/**
 * Het tijdstip waarop een herinnering staat als de gebruiker er nooit een koos.
 *
 * ⚠️ **Zonder tijdstip gaat er niets af.** `reminder_enabled` staat sinds
 *    migratie 0001 op `true` en `reminder_tone` op `gentle`, maar `reminder_time`
 *    heeft geen kolomstandaard — dus tot iemand hem zet, geeft `uurUit(null)`
 *    geen uur en slaat `nudgeReden()` de gebruiker over. Een aan-standaard
 *    zonder tijdstip is een herinnering die nooit komt.
 */
export const STANDAARD_HERINNERINGSTIJD = '20:00';

/**
 * De herinneringsvelden die de onboarding schrijft — QS8-213.
 *
 * ⚠️ **De onboarding vraagt de herinnering niet meer**, en dan is de vraag wie
 *    hem zet. Antwoord: dit, en alleen voor wie de onboarding nog niet gehad
 *    heeft. Voor iedereen daarna is het antwoord "niets".
 *
 * ⚠️ **Waarom `onboarded_at` de maatstaf is en niet `reminder_time === null`.**
 *    Dat tweede lijkt "nog niets gekozen" te betekenen en betekent het niet:
 *    `herinneringVelden()` maakt `reminder_time` juist léég zodra je de
 *    herinnering uitzet, want "uit is uit". Wie hem op het profieltabblad
 *    uitzette en daarna per ongeluk op het onboardingscherm belandt, zou hem dan
 *    terugkrijgen op 20:00 — precies de belofte die
 *    `tests/beloftes/herinnering.test.ts` bewaakt, gebroken langs een tweede weg.
 *
 * ⚠️ **Een leeg object is hier het antwoord en geen vergissing.**
 *    `updateProfiel()` schrijft alleen de velden die je meestuurt, dus niets
 *    meesturen is de enige vorm van "laat staan wat er staat". Een `undefined`
 *    per veld zou hetzelfde doen en leest als een waarde die kwijtraakte.
 */
export function herinneringStandaard(profiel: {
  readonly onboarded_at: string | null;
}): Partial<ReturnType<typeof herinneringVelden>> {
  if (profiel.onboarded_at !== null) return {};

  return herinneringVelden({
    aan: true,
    tijd: STANDAARD_HERINNERINGSTIJD,
    toon: 'gentle',
  });
}

/**
 * Een `time`-waarde uit de database als `HH:MM`, klaar voor een invoerveld.
 *
 * ⚠️ Postgres geeft `20:00:00` terug en een invoerveld toont `20:00`. Bewust
 *    hier en niet in `shared/time`, om dezelfde reden als `uurUit()` hieronder:
 *    dit is het lezen van een `time`-kolom en geen datumberekening. Er komt geen
 *    tijdzone aan te pas.
 *
 * ⚠️ Geeft de terugval bij `null` — dat is "nog niets ingesteld" en niet
 *    "middernacht". Zonder die terugval staat er een leeg veld waar de gebruiker
 *    zelf een formaat moet raden.
 */
export function tijdVoorInvoer(tijd: string | null, terugval = '20:00'): string {
  if (tijd === null) return terugval;

  const match = /^(\d{1,2}):(\d{2})/.exec(tijd.trim());
  const uur = match?.[1];
  const minuut = match?.[2];
  if (uur === undefined || minuut === undefined) return terugval;

  return `${uur.padStart(2, '0')}:${minuut}`;
}

/**
 * Het uur uit een `HH:MM(:SS)`-tijd, of `null` als er niets bruikbaars staat.
 *
 * ⚠️ Bewust hier en niet in `shared/time`: dit is geen datumberekening maar het
 *    lezen van een `time`-kolom. Er komt geen tijdzone aan te pas — het uur ís
 *    al lokaal bedoeld.
 */
export function uurUit(tijd: string | null): number | null {
  if (tijd === null) return null;

  const match = /^(\d{1,2}):(\d{2})/.exec(tijd.trim());
  if (!match) return null;

  const uur = Number(match[1]);
  return Number.isInteger(uur) && uur >= 0 && uur <= 23 ? uur : null;
}

/**
 * De schakelaars van één ontvanger, zoals ze uit `profiles` komen.
 *
 * ⚠️ De sleutels zijn de kolomnamen en niet de soorten. Zo is er precies één
 *    vertaling tussen de twee — `VOORKEUR_PER_SOORT` — in plaats van twee
 *    lijsten die gelijk moeten blijven.
 */
export interface Meldingsvoorkeuren {
  readonly reminder_enabled: boolean;
  readonly notify_approval_request: boolean;
  readonly notify_approval_received: boolean;
  readonly notify_cycle_summary: boolean;
  readonly notify_commitment_witness: boolean;
  /** Opt-in (default false) en bovendien uit zolang `groepsdigest_aan()` false geeft. */
  readonly notify_group_digest: boolean;
  /** Opt-in (default false) en bovendien uit zolang `porpush_aan()` false geeft. */
  readonly notify_por: boolean;
}

/**
 * De kolom op `profiles` die deze soort aan- of uitzet — QS8-92.
 *
 * ⚠️ **`nudge` wijst naar `reminder_enabled` en krijgt géén eigen kolom.** Die
 *    schakelaar bestaat al, en er hangen `reminder_time` en `reminder_tone` aan.
 *    Er een `notify_nudge` naast zetten zou hetzelfde feit op twee plekken
 *    zetten (QS8-125), en dan is het een kwestie van tijd tot er één bijgewerkt
 *    wordt en de andere liegt. `tests/rls/meldingsvoorkeuren.test.ts` verbiedt
 *    het bestaan van die kolom met zoveel woorden.
 *
 * ⚠️ **Dit is een `Record` over `Melding` en geen lijst, en dat is de grendel.**
 *    Komt er een zesde soort bij zonder rij hier, dan is dat een typefout — en
 *    dit bestand valt wél onder `tsc`, in tegenstelling tot de job die het
 *    aanroept. Gratis, en hij vuurt vóórdat er een test aan te pas komt.
 */
export const VOORKEUR_PER_SOORT: Readonly<Record<Melding, keyof Meldingsvoorkeuren>> = {
  nudge: 'reminder_enabled',
  approval_request: 'notify_approval_request',
  approval_received: 'notify_approval_received',
  cycle_summary: 'notify_cycle_summary',
  commitment_witness: 'notify_commitment_witness',
  // ⚠️ **Dezelfde schakelaar als de heenweg, en dat is een keuze** (QS8-321).
  //    Een eigen `notify_commitment_reverted` laat iemand aanzetten dat hij
  //    hoort dát een straf verschuldigd werd, en uitzetten dat hij hoort dat
  //    het niet meer zo is — de helft van een verhaal, en juist de helft die
  //    hem geruststelt. Wie de ene wil, wil de andere.
  commitment_reverted: 'notify_commitment_witness',
  group_digest: 'notify_group_digest',
  por_received: 'notify_por',
  // ⚠️ Dezelfde toestemming: óf je groepsnieuws wilt is één vraag, hóé is `meldingsrust`.
  group_summary: 'notify_group_digest',
  // ⚠️ Geen eigen kolom (QS8-932): applaus is goed nieuws over jezelf, net als
  //    een goedgekeurde week, en wie die meldingen uitzet wil ook dit niet.
  applause_digest: 'notify_approval_received',
} as const;

/**
 * Waarom deze soort nú niet naar deze ontvanger mag, of `null` als hij mag.
 *
 * ⚠️ **Dit is het enige antwoord op die vraag, en dat is het punt.** Het lag voor
 *    de hand om per soort een `if` in de job te zetten; dan zijn er vijf plekken
 *    die het eens moeten blijven, en de zesde soort komt er langs zonder dat
 *    iemand het merkt. De job roept dit aan in `stuur()` — het ene punt waar
 *    alle vijf de soorten doorheen gaan, en vóór de rij in `notifications_sent`.
 *
 * ⚠️ Een réden en geen `false`, om dezelfde reden als bij `nudgeReden()`: in een
 *    job zonder scherm is "waarom niet" het enige dat je achteraf nog hebt. En
 *    de twee redenen zijn met opzet te ónderscheiden: een uitgezette soort is
 *    definitief, stille uren zijn tijdelijk, en ze vragen een andere handeling.
 *
 * @param inStilte Uitkomst van `inStilteVenster()` uit `shared/time`. Dit
 *   bestand gaat via `edge:sync` naar Deno en heeft daarom geen imports —
 *   zelfde vorm en dezelfde reden als `graceUren` bij `overzichtsuur()`.
 */
export function meldingPoortReden(
  soort: Melding,
  voorkeuren: Meldingsvoorkeuren,
  inStilte = false,
): string | null {
  const kolom = VOORKEUR_PER_SOORT[soort];
  if (!voorkeuren[kolom]) return `soort staat uit (${kolom})`;
  return inStilte ? 'stille uren' : null;
}

/**
 * De profielvelden die horen bij "zet deze meldingsoort aan of uit" — QS8-92.
 *
 * ⚠️ **Waarom dit een functie met letterlijke kolomnamen is en geen
 *    `{ [kolom]: aan }`.** Dat laatste is korter en het werkte, maar dan staat er
 *    nergens in `src/` of `app/` nog een leesbare kolomnaam. 📏
 *    `npm run kolomrechten:controle` viel er meteen over: vier UPDATE-grants
 *    "die niets gebruikt". Terecht — een grant waarvan geen mens kan zien dat
 *    en waaróm hij gebruikt wordt, is niet te beoordelen, en dat is precies wat
 *    die controle bewaakt.
 *
 * ⚠️ Eén schrijver, zelfde reden als bij `herinneringVelden()`: een scherm dat
 *    het object zélf samenstelt, is de tweede schrijver en dan loopt de belofte
 *    weg van de test.
 *
 * ⚠️ De `switch` is exhaustief over `Melding` mínus `nudge`; een zesde soort is
 *    hier een typefout en geen scherm dat er stil één mist.
 */
export function meldingsoortVelden(
  soort: Exclude<Melding, 'nudge'>,
  aan: boolean,
): Record<string, boolean> {
  switch (soort) {
    case 'approval_request':
      return { notify_approval_request: aan };
    case 'approval_received':
      return { notify_approval_received: aan };
    case 'cycle_summary':
      return { notify_cycle_summary: aan };
    case 'commitment_witness':
    // ⚠️ **Dezelfde kolom als de heenweg, en hij valt daarom in dezelfde tak**
    //    (QS8-321). Zie `VOORKEUR_PER_SOORT` voor waarom er geen zesde
    //    schakelaar is: wie hoort dát een straf verschuldigd werd en niet dat
    //    het niet meer zo is, houdt de helft van een verhaal over.
    case 'commitment_reverted':
      return { notify_commitment_witness: aan };
    case 'group_digest':
    // Dezelfde toestemming; zie `VOORKEUR_PER_SOORT`.
    case 'group_summary':
      return { notify_group_digest: aan };
    case 'por_received':
      return { notify_por: aan };
    case 'applause_digest':
      return { notify_approval_received: aan };
  }
}

/**
 * De profielvelden voor het stille venster — QS8-406.
 *
 * ⚠️ **Uit is uit, en dat is één schrijver.** Zet de gebruiker de stille uren
 *    uit, dan gaan béide kolommen op `null` — er blijft geen venster bewaard
 *    "voor als je hem weer aanzet". Zelfde belofte en dezelfde reden als bij
 *    `herinneringVelden()`: een instelling die vanzelf terugkomt, is de snelste
 *    manier om een app van iemands telefoon te krijgen.
 *
 * ⚠️ Eén schrijver, want de belofte breekt niet in deze functie maar ernáást: een
 *    scherm dat de twee velden zélf samenstelt, is de tweede schrijver en dan
 *    blijft de unit-test groen terwijl de app niet meer klopt. Dat is precies wat
 *    `tests/beloftes/herinnering.test.ts` bewaakt, en dat register is hiermee
 *    uitgebreid.
 *
 * ⚠️ De database weigert `van === tot` (`profiles_stilte_is_geen_punt`). Deze
 *    functie kiest daar niets voor: hij geeft door wat de gebruiker koos, en het
 *    scherm laat die stand niet toe. De grens is de CHECK.
 */
export function stilleUrenVelden(keuze: {
  readonly aan: boolean;
  readonly van: number;
  readonly tot: number;
}): { readonly quiet_from: number | null; readonly quiet_to: number | null } {
  return {
    quiet_from: keuze.aan ? keuze.van : null,
    quiet_to: keuze.aan ? keuze.tot : null,
  };
}

/**
 * Hoe groepsnieuws binnenkomt — QS8-933, migratie 0379. Zoals
 * `profiles.meldingsrust`.
 *
 * ⚠️ **Een voorkeur en geen toestemming.** Of je groepsnieuws krijgt is
 *    `notify_group_digest` (opt-in); dit bepaalt alleen hóé. `direct` is de stand
 *    van vóór dit issue: ten hoogste één bericht per groep per lokale dag. Bij
 *    `samenvatting` komt er één per avond over al je groepen (0381, QS8-938).
 *
 * ⚠️ **Eén uitzondering sinds QS8-976:** de pushmelding bij een por komt alleen bij
 *    `direct`. Zie `porpushToegestaan()`.
 *
 * ⚠️ **Een kopie van de CHECK `profiles_meldingsrust_bekend`**; een test legt ze
 *    in beide richtingen naast elkaar.
 */
export const MELDINGSRUST = ['direct', 'samenvatting'] as const;
export type Meldingsrust = (typeof MELDINGSRUST)[number];

/** Wat een profiel zonder keuze heeft, en wat elke bestaande rij kreeg. */
export const STANDAARD_MELDINGSRUST: Meldingsrust = 'direct';

/** Eén schrijver voor de keuze, zoals `stilleUrenVelden()`: het scherm stelt het veld niet zelf samen. */
export function meldingsrustVelden(keuze: Meldingsrust): { readonly meldingsrust: Meldingsrust } {
  return { meldingsrust: keuze };
}

/**
 * Mag er voor dit profiel een pushmelding bij een por — QS8-976. Opt-in, en alleen bij `direct`.
 *
 * ⚠️ De database beslist (`porpush_voor()`, 0380); dit spaart alleen de vraag uit voor wie hem niet wil.
 */
export function porpushToegestaan(profiel: {
  readonly notify_por: boolean;
  readonly meldingsrust: string;
}): boolean {
  return profiel.notify_por === true && profiel.meldingsrust === 'direct';
}

/**
 * Het uur waarop de groepsdagmelding mag vallen — QS8-755. Eén vast uur, zodat
 * "per dag" geen kalenderrekenwerk is (correctheidsregel 7).
 */
export const GROEPSDIGEST_UUR = 19;

/** De allowlist van `groepsdigest_gebeurtenissen()` (0310); een test legt ze naast elkaar. */
export const GROEPSDIGEST_GEBEURTENISSEN: readonly string[] = [
  'completion_approved',
  'goal_completed',
] as const;

/** Het uur van de avondsamenvatting, in de tijdzone van de ontvanger — besluit Quinten 23-12-2026 (QS8-938). */
export const SAMENVATTING_UUR = 20;

/** Hoeveel groepen de samenvatting bij naam noemt; de rest is een aantal. */
export const SAMENVATTING_NAMEN = 3;

const SAMENVATTING: Readonly<
  Record<Taalcode, { titel: string; body: (groepen: string) => string; en: string; rest: (n: number) => string }>
> = {
  nl: {
    titel: 'Goed nieuws uit je groepen',
    body: (groepen) => `Er is iets te vieren in ${groepen}.`,
    en: 'en',
    rest: (n) => (n === 1 ? 'nog 1 groep' : `nog ${n} groepen`),
  },
  en: {
    titel: 'Good news from your groups',
    body: (groepen) => `There is something to celebrate in ${groepen}.`,
    en: 'and',
    rest: (n) => (n === 1 ? '1 more group' : `${n} more groups`),
  },
};

/**
 * De avondsamenvatting over al je groepen — QS8-938, tekst gekozen door Quinten (23-12-2026).
 *
 * ⚠️ **Alleen groepen: geen persoon, geen doel, geen hoeveelheid nieuws.** Het aantal dat
 *    erin kan staan telt groepen en zegt niets over een lid (domeinregel 7).
 * ⚠️ **Nooit "vandaag" of "vanavond"**: bij stille uren over het tijdstip komt hij 's ochtends.
 * ⚠️ Zonder groepen is er geen bericht: `null`, en de aanroeper stuurt niets. Een "geen
 *    nieuws" zou zelf een signaal zijn.
 *
 * @param groepen In de volgorde van `groepssamenvatting_voor()`: het nieuwste nieuws eerst.
 */
export function samenvattingBericht(
  groepen: readonly { readonly groupId: string; readonly groepsnaam: string }[],
  taal?: Taalcode | null,
): Bericht | null {
  const [eerste] = groepen;
  if (eerste === undefined) return null;

  const tekst = kies(SAMENVATTING, taal);
  const delen = groepen.slice(0, SAMENVATTING_NAMEN).map((g) => g.groepsnaam);
  const rest = groepen.length - delen.length;
  if (rest > 0) delen.push(tekst.rest(rest));

  const laatste = delen.pop() as string;
  return {
    titel: tekst.titel,
    body: tekst.body(delen.length === 0 ? laatste : `${delen.join(', ')} ${tekst.en} ${laatste}`),
    pad: groepen.length === 1 ? `/groep/chat/${eerste.groupId}` : '/groep',
  };
}

/**
 * Het uur waarop de applausbundel mag vallen — QS8-932. Eén vast uur, zodat
 * "per dag" geen kalenderrekenwerk is (correctheidsregel 7), en gelezen in de
 * tijdzone van de ontvanger.
 */
export const APPLAUS_UUR = 19;

/**
 * Het lokale uur vanaf wanneer de applausbundel mag, of `null` als de stille
 * uren hem nooit toelaten.
 *
 * ⚠️ Puur: de aanroeper geeft de stille uren en `verschovenUur` mee. Dit
 *    bestand gaat via `edge:sync` naar Deno en heeft geen imports; de helper
 *    staat in `shared/time`, nooit hier opnieuw uitgerekend.
 */
export function applausMeldUur(
  verschuif: (uur: number, van: number | null, tot: number | null) => number | null,
  stilteVan: number | null,
  stilteTot: number | null,
): number {
  return verschuif(APPLAUS_UUR, stilteVan, stilteTot) ?? APPLAUS_UUR;
}

/** Mag de applausbundel nu, qua klok? Dit is de goedkope poort vóór de database. */
export function applausIsAanDeBeurt(lokaalUur: number, meldUur: number): boolean {
  return lokaalUur >= meldUur;
}
