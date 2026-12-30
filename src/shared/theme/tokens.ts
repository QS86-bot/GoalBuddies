/**
 * Het navy-stelsel: uiterlijk **B**, de standaard — en de vorm van élk palet.
 *
 * ⚠️ **Sinds QS8-723 is dit één van de zeven uiterlijken en niet meer het hele stelsel.**
 *    De andere zes (A en vijf kleurvarianten van C) staan in `uiterlijken.ts`, met hun
 *    eigen waarden; het scherm Uiterlijk kiest ertussen. Dit bestand levert de
 *    `Palette`-vorm, de sleutellijst die elk palet moet dragen, en de waarden van B.
 *    Het stelsel is niet meer gedeeld met de Status Tracker (QS8-722); zie
 *    `docs/decisions/2026-11-19-de-nieuwe-huisstijl-vervangt-a55-en-rustig-gereedschap.md`.
 *
 * ⚠️ **Verzin geen kleur in een component.** Een nieuwe tint komt als token hier en in
 *    `uiterlijken.ts`, voor elk uiterlijk en elke modus, zodat `uiterlijken.test.ts`
 *    hem op contrast kan toetsen.
 *
 * Navy is de ondergrond. Het accent is goud.
 */

export interface Palette {
  /** Achtergrond van het scherm. */
  readonly bg: string;
  /** Vlak waarop inhoud staat: kaarten, panelen. */
  readonly panel: string;
  /** Iets dieper vlak, voor nesting binnen een paneel. */
  readonly panelDark: string;
  readonly border: string;
  /** Merkkleur. Goud, geen blauw. */
  readonly accent: string;
  readonly accentDim: string;
  /** Voortgang: afgerond, goedgekeurd, vloer of plafond gehaald. */
  readonly green: string;
  /** Wacht op actie: goedkeuring pending, week nog niet gestart. */
  readonly orange: string;
  /** ⚠️ Uitsluitend deadline-risico. Nooit voor een gemiste week (domeinregel 7). */
  readonly red: string;
  readonly grey: string;
  readonly text: string;
  readonly textSecondary: string;
  /**
   * De vulling van de primaire knop (QS8-723). Staat in het palet en niet in
   * `Button`, want een ander uiterlijk heeft een ander accent en dus een andere
   * combinatie die de contrastdrempel haalt.
   */
  readonly knop: string;
  /** De tekst op `knop`; moet 4,5 tegen `knop` halen. */
  readonly knopTekst: string;
  /**
   * De rand van een invoerveld (QS8-1064, K56): de hele rand, en hij haalt 3:1 tegen `bg`, `panel` en
   * `panelDark` (WCAG 1.4.11). `border` haalt 1,15 tot 1,55 en zegt dus niet waar je typt. Gekozen uit de
   * bestaande kleuren van het palet (`grey`), geen nieuwe tint; `veldrand.test.ts` toetst elk palet.
   */
  readonly veldRand: string;
  /**
   * De symbooltoon "blauw" (QS8-1064, K61): per uiterlijk afgeleid uit bestaande kleuren, en op afstand van het
   * merk, de statuskleuren en grijs. Tot K61 was dit één vaste waarde voor alle uiterlijken, en die botste in A
   * en C met het accent. `symbooltoon.test.ts` toetst elk palet.
   */
  readonly info: string;
}

/**
 * Alle sleutels die een palet moet dragen. Eén lijst, zodat een test kan zeggen
 * *"dit palet mist `knop`"* in plaats van dat TypeScript het alleen bij de
 * letterlijke definitie ziet (QS8-723, criterium 1).
 */
export const PALETSLEUTELS = [
  'bg',
  'panel',
  'panelDark',
  'border',
  'accent',
  'accentDim',
  'green',
  'orange',
  'red',
  'grey',
  'text',
  'textSecondary',
  'knop',
  'knopTekst',
  'veldRand',
  'info',
] as const satisfies readonly (keyof Palette)[];

export const navy: Palette = {
  bg: '#0e1730',
  panel: '#17224a',
  panelDark: '#121b3b',
  border: 'rgba(255,255,255,0.09)',
  accent: '#e8b648',
  accentDim: '#cd9d34',
  green: '#3fbf8f',
  orange: '#f0803c',
  // ⚠️ QS8-743: het ene statusrood van de hele app, donker. Was `#f05a54`; de reden en de metingen staan in
  //    `docs/decisions/2026-11-19-een-statusrood-voor-de-hele-app.md`. Wijzig deze twee waarden nooit zonder `statusrood.test.ts`.
  red: '#ff3f1e',
  grey: '#6e7fa8',
  text: '#ffffff',
  textSecondary: 'rgba(255,255,255,0.68)',
  knop: '#e8b648',
  knopTekst: '#141e3c',
  veldRand: '#6e7fa8',
  // De waarde die de toon "blauw" tot K61 in elk uiterlijk had (`pictogramkleurenDonker.blauwRand`).
  info: '#60a5fa',
};

export const navyLight: Palette = {
  bg: '#f4f5f8',
  panel: '#ffffff',
  panelDark: '#eef0f5',
  border: '#d8dde8',
  accent: '#a87a22',
  accentDim: '#8a6620',
  green: '#1f7a56',
  orange: '#b3541c',
  // ⚠️ QS8-743: licht. Was `#b8352f`. Haalt ook 4,5:1 voor tekst; waarom deze waarde staat in het beslisdocument.
  red: '#cd0034',
  grey: '#6b7793',
  text: '#141e3c',
  textSecondary: '#55607a',
  knop: '#8a6620',
  knopTekst: '#ffffff',
  veldRand: '#6b7793',
  // De waarde die de toon "blauw" tot K61 in elk uiterlijk had (`pictogramkleurenLicht.blauwRand`).
  info: '#1d4ed8',
};

/**
 * ⚠️ **De categoriekleuren — een uitbreiding van GoalBuddies op het
 *    Q-Projects-stelsel, en nog geen onderdeel ervan.**
 *
 * Besluit A55 (QS8-255): kleur mag erbij, uitsluitend waar hij iets codeert.
 * Alles hierboven komt letterlijk uit `tracker.q-projects.tech`; deze drie niet
 * — ze zijn hier gemeten en gekozen. Ze staan daarom apart en niet in `Palette`,
 * zodat de dag waarop ze wél in het gedeelde stelsel worden opgenomen één
 * bestand kost en geen zoektocht.
 *
 * ✅ **Beantwoord op 03-09-2026 (besluit K1): een uitbreiding van alleen
 *    GoalBuddies.** De Status Tracker erft ze niet, en daarom staan ze hier
 *    apart en niet in `Palette`.
 *
 * ⚠️ **Drie en niet meer, en dat is gemeten en geen smaak.** Op navy is goud
 *    vergeven aan het merk en groen, oranje en rood aan status. Wat overblijft
 *    is een smalle band; elke vierde kandidaat viel om op onderscheid bij
 *    kleurenblindheid of bij gewoon kleurenzicht. De cijfers staan in
 *    `docs/decisions/2026-08-31-ritme-klassement-en-kleur.md` §3, en de grendel
 *    eronder staat in `kleurafstand.test.ts` — die rekent het bij elke run na.
 *
 * ⚠️ **Daaruit volgt de ontwerpregel: de kleur codeert de familie, het pictogram
 *    codeert het gebied.** Vijftien kleuren bestaan niet; vijftien pictogrammen
 *    wel.
 *
 * ⚠️ **De roze wijkt af van het cijfer in A55, en dat is een correctie.** Daar
 *    stond `#e0578f`, gemeten op contrast en op onderlinge afstand tussen de
 *    drie families. Wat er níét gemeten was, is de afstand tot de státuskleuren
 *    — en die was 8.9 tot `red`. Rood betekent in dit stelsel uitsluitend
 *    deadline-risico, dus een roze markering die daar tegenaan ligt, leest als
 *    een waarschuwing over een doel waar niets aan de hand is. Gevonden door
 *    `kleurafstand.test.ts`, niet door te kijken.
 *
 * ⚠️ **De families en twee van de drie kleuren zijn op 04-09-2026 gewijzigd —
 *    besluit A58.** Er waren vier groepen waarvan er één geen kleur had; het zijn
 *    er nu drie van elk vier gebieden. Quinten vroeg om groen, oranje en geel.
 *
 *    **Groen en geel konden, oranje niet, en dat is gemeten en geen smaak.** De
 *    drie gevraagde kleuren zijn in dit stelsel de státuskleuren: afstand 0.0 tot
 *    `green`, `orange` en `accent`. En groen, oranje en geel liggen bovendien in
 *    dezelfde verwarringsband bij rood-groenblindheid — met de felste vrije
 *    kandidaten van het kleurenbord zakt dat drietal bij protanopie naar 3.1,
 *    waar de drempel 10 is.
 *
 *    Wat er staat is de dichtstbijzijnde uitvoering die het wél haalt: **de
 *    groen en de geel blijven, alleen de oranje is geruild voor magenta** — de
 *    enige van de drie die op twee manieren tegelijk onmogelijk was. Cijfers en
 *    de simulatiestrook in
 *    `docs/decisions/2026-09-04-drie-families-en-de-kleuren-die-niet-kunnen.md`.
 *
 * ⚠️ **De marge is krapper dan die van de vorige drie, en dat is de prijs.**
 *    Onderling 11.1 (donker) en 10.8 (licht), tegen 12.1 en 11.9 hiervóór.
 *    `kleurafstand.test.ts` rekent het bij elke run na; wie de groen zachter
 *    maakt, zakt onder de drempel tegen de geel.
 */
export interface Categoriekleuren {
  /** Gezondheid: sport, voeding, zelfzorg, meditatie. */
  readonly gezondheid: string;
  /** Softskills: creativiteit, productiviteit, sociaal, overig. */
  readonly softskills: string;
  /** Ambitie: werk, studie, bouwen, vaardigheden. */
  readonly ambitie: string;
}

export const categoriekleurenNavy: Categoriekleuren = {
  gezondheid: '#22cc22',
  softskills: '#dd4fa0',
  ambitie: '#ffe14d',
};

/**
 * ⚠️ Donkerder dan hun tegenhangers hierboven, want de ondergrond is wit.
 *    Dezelfde tint zou op `#ffffff` onder de drempel van 3.0 duiken — dat is
 *    geen smaakverschil maar dezelfde reden waarom `green`, `orange` en `red`
 *    hier ook andere waarden hebben.
 */
export const categoriekleurenNavyLight: Categoriekleuren = {
  gezondheid: '#0a9612',
  softskills: '#b53080',
  ambitie: '#6d5a00',
};

/**
 * Het kleurenpaar van een held — QS8-470, epic QS8-468.
 *
 * ⚠️ **Dit is de benoemde uitzondering op het navystelsel.** CLAUDE.md zei tot
 *    14-09-2026 "uitsluitend Q-Projects-kleurstellingen"; besluit 4 van QS8-468
 *    geeft de zes helden een eigen palet uit `docs/helden-codex.html`. 📏 Geen
 *    van de twaalf waarden komt voor in de tokenset hierboven.
 *
 *    ⚠️ De uitzondering geldt **alleen voor heldenoppervlakken**. Krijgt een
 *       knop of kaart die niets met helden te maken heeft een heldenkleur, dan
 *       is de regel niet verruimd maar afgeschaft.
 *
 * ⚠️ **`primair` is een vulling en `accent` een voorgrond, en dat is geen
 *    smaakverschil maar de reden dat ze verschillend getoetst worden.** Zo
 *    gebruikt de codex ze ook: `primair` tint de badge en de rand, `accent` is
 *    de lijnkleur van het symbool erop. 📏 Gemeten op 14-09-2026: elke `primair`
 *    zakt op de donkere ondergrond onder de 3.0 (1.08 tot 2.94) en haalt het
 *    licht moeiteloos (5.52 tot 14.22). Als voorgrond is hij dus onbruikbaar op
 *    navy — en dat hoort ook niet, want hij staat er niet als voorgrond.
 *
 * ⚠️⚠️ **De zes helden zijn één kleurfamilie en dat is met opzet.** 📏 De
 *    onderlinge afstand van de accenten is **1.08** waar `MIN_AFSTAND` 10 is.
 *    Dat is geen fout in het palet: codexprincipe 01 zegt "één systeem, zes
 *    gezichten — alleen het kleurenpaar en symbool verschillen". Het **symbool**
 *    draagt de identiteit van een held, de kleur draagt zijn stemming.
 *
 *    Voorgelegd op 14-09-2026 mét de meting erbij: zes onderscheidbare kleuren
 *    zijn haalbaar (maximaal 16.07 donker, 19.35 licht), maar alleen door twee
 *    helden naar bijna-wit en grijs te duwen of door de tinten los te laten
 *    waar de namen en symbolen op gebouwd zijn. Quinten heeft de oorspronkelijke
 *    kleuren behouden. `heldkleuren.test.ts` legt de gemeten afstanden vast als
 *    bodem, zodat ze niet verder naar elkaar toe kunnen kruipen.
 */
export interface Heldkleuren {
  /** Vulling: badge, rand, gloed. Nooit een voorgrondkleur. */
  readonly primair: string;
  /** Voorgrond: de lijnkleur van het symbool. Moet leesbaar zijn op de ondergrond. */
  readonly accent: string;
}

/**
 * De zes sleutels waarop dit palet gesleuteld is.
 *
 * ⚠️⚠️ **Dit is een kopie en geen bron, en dat is een naad om in de gaten te
 *    houden.** `src/modules/helden` bezit de canonieke lijst (QS8-469). Hij
 *    staat hier tóch, omdat `shared/` niet naar `modules/` mag importeren — die
 *    richting is omgekeerd, net zoals `shared/categorieen` bestaat omdat twee
 *    modules dezelfde woordenschat nodig hadden.
 *
 *    Twee lijsten die uit elkaar lopen zonder dat iets rood wordt is precies de
 *    fout van 0032/0034. De toets die ze naast elkaar legt hoort in
 *    `modules/helden`, want dáár mag je beide kanten importeren, en hij landt
 *    met het issue dat als tweede merget. **Staat die toets er niet, dan is deze
 *    lijst onbewaakt** — dat is geen theoretisch risico maar de reden dat dit
 *    blok hier staat in plaats van een regel type.
 */
export const HELDPALETSLEUTELS = [
  'strix',
  'ignis',
  'meridian',
  'forge',
  'lucerna',
  'quip',
] as const;

/** De zes paren. */
export type Heldpalet = Readonly<Record<(typeof HELDPALETSLEUTELS)[number], Heldkleuren>>;

/**
 * Donker thema: de waarden uit `docs/helden-codex.html`, onveranderd.
 *
 * 📏 Elke `accent` haalt hier 4.68 tot 9.76 op `navy.bg` — ruim boven de 3.0.
 */
export const heldkleurenNavy: Heldpalet = {
  strix: { primair: '#1B2A4A', accent: '#C9A24B' },
  ignis: { primair: '#B3211E', accent: '#F2B705' },
  meridian: { primair: '#1F6F5C', accent: '#E07A34' },
  forge: { primair: '#4B2E83', accent: '#B87333' },
  lucerna: { primair: '#8C2F39', accent: '#E8A33D' },
  quip: { primair: '#4A1942', accent: '#D9A62E' },
};

/**
 * Licht thema: dezelfde kleur, leesbaar gemaakt.
 *
 * ⚠️ **Donkerder accenten, om precies dezelfde reden als bij
 *    `categoriekleurenNavyLight`.** 📏 Op wit zakken vijf van de zes
 *    codexaccenten onder de drempel: 1.67 (Ignis) tot 3.00 (Meridian). Alleen
 *    Forge's `#B87333` haalt het al (3.48), en die blijft daarom staan.
 *
 * ⚠️ **Dit is geen andere kleur maar dezelfde tint donkerder**, en dat verschil
 *    is de hele reden dat dit mag: besluit van 14-09-2026 is dat de helden hun
 *    oorspronkelijke kleuren houden. De tint blijft; alleen de helderheid past
 *    zich aan de ondergrond aan.
 *
 * ⚠️ De `primair` staat hier ongewijzigd: die haalt het licht al met 5.52 tot
 *    14.22, en hij is hier evengoed een vulling en geen voorgrond.
 */
export const heldkleurenNavyLight: Heldpalet = {
  strix: { primair: '#1B2A4A', accent: '#a9883f' },
  ignis: { primair: '#B3211E', accent: '#b18604' },
  meridian: { primair: '#1F6F5C', accent: '#d37331' },
  forge: { primair: '#4B2E83', accent: '#B87333' },
  lucerna: { primair: '#8C2F39', accent: '#b78130' },
  quip: { primair: '#4A1942', accent: '#b08625' },
};

/**
 * Betekenisrollen. Componenten praten in rollen, niet in kleuren — dan blijft
 * "wat betekent deze kleur" op één plek staan.
 */
export function roles(p: Palette) {
  return {
    brand: p.accent,
    progress: p.green,
    pending: p.orange,
    atRisk: p.red,
    neutral: p.grey,
    /**
     * Een beschermde week (QS8-936): een lijn en geen vulling, dus hij moet 3:1 halen tegen `panel` en `bg`
     * (WCAG 1.4.11). Eigen rol, zodat "wat betekent beschermd" op één plek staat en niet `neutral` leent.
     */
    beschermd: p.grey,
  } as const;
}

/**
 * De arcering van een beschermde week — QS8-936. Hoek in graden, lijndikte en tussenruimte in px.
 * ⚠️ De arcering staat hier en nooit in een scherm: `Arcering` leest alleen dit token.
 */
export const arcering = { hoek: 45, lijndikte: 1.5, tussenruimte: 5 } as const;

/**
 * De afronding (QS8-897, besluit Quinten 14-12-2026; de hoek van het blok overal sinds QS8-1026, 23-12-2026).
 *
 * De schaal komt uit `--bp-radius-sm`, `--bp-radius` en `--bp-radius-md` van de tracker (`index.css`, thema `navy`).
 * **Welk onderdeel welke hoek krijgt, staat in `vorm` hieronder**; een scherm kiest geen getal, en
 * `tests/beloftes/geen-eigen-afronding.test.ts` wordt rood zodra er een staat.
 */
export const radius = {
  /** 2: kleine merktekens die je niet aantikt: een balkje, een stip, een vakje in een strook. */
  sm: 2,
  /** 3: de chatbubbel en het risicolabel; geen blok en geen bedieningselement. */
  base: 3,
  /** 4: de hoek van het blok, en dus van alles in `vorm.hoek`. */
  md: 4,
  /** Badges, avatars, stippen, de schakelaar en het afvinkrondje: altijd rond, in elk uiterlijk. */
  pill: 999,
} as const;

/**
 * Welke hoek bij welk onderdeel hoort: **één hoek voor het blok en voor alles wat je aantikt of invult** (QS8-1026,
 * besluit Quinten 23-12-2026, keuze (a)1 t/m (d)1). Het paneel, de kaart in een kaart, de melding, de modal, de knop,
 * de pictogramknop, de keuzeknop, het invoerveld en de uitklaplijst lezen allemaal `vorm.hoek`.
 *
 * ⚠️ **Eén token en geen tweede naam ernaast.** Tot QS8-1026 stonden hier `knop` (2), `veld` (3) en `paneel` (4):
 *    drie namen voor wat Quinten één hoek wil zien, en een knop met een andere hoek dan het blok waarin hij staat.
 *    Komt er weer een onderdeel met een eigen hoek bij, dan is dat een besluit en geen nieuwe sleutel.
 * ⚠️ **Wat rond is, blijft rond** (`radius.pill`), ook in een knop. Een pil is een status of een persoon.
 * ⚠️ **Geen concentrische hoek.** Een knop in een kaart krijgt dezelfde 4: de hoek van het blok min de binnenruimte
 *    (4 − 10) komt onder nul. Waarom we hier van de tracker afwijken (daar is een knop 2) staat in
 *    `docs/decisions/2026-12-23-een-hoek-voor-blok-en-bediening.md`.
 * ⚠️ `tests/render/een-hoek-qs8-1026.test.ts` bewaakt het in de DOM, per uiterlijk en modus.
 */
export const vorm = {
  hoek: radius.md,
} as const;

/**
 * De kleinste raakmaat op een aanraakscherm (QS8-897): 32, zoals de tracker bij `pointer: coarse`
 * (`index.css:4818-4831`). ⚠️ **Geen 44 voor gewone knoppen en velden**: Quinten koos voor strakker boven
 * makkelijker aantikbaar. De afweging staat in `docs/decisions/2026-12-14-de-vormtaal-van-de-status-tracker.md`.
 *
 * ⚠️ **Drie benoemde plekken krijgen 44, de handelingen die je elke dag doet:** het vinkje in een lijst en de afvinkcirkel
 *    (`RAAKMAAT_DAGELIJKS`, QS8-1064, K55; met een muis 24), en de tabbladen (`RAAKMAAT_TAB`, QS8-1062, K01; ook met een
 *    muis 44). Een vierde plek is een nieuw besluit. Met een muis is de ondergrens elders `RAAKMAAT_MUIS`.
 */
export const RAAKMAAT_GROF = 32;

/** Het raakvlak van een dagelijkse handeling op een aanraakscherm (K55): vinkje en afvinkcirkel. Een tab: `RAAKMAAT_TAB`. */
export const RAAKMAAT_DAGELIJKS = 44;

/** De ondergrens met een muis (K55, WCAG 2.5.8): 24, overal. */
export const RAAKMAAT_MUIS = 24;

/**
 * De hoogte van een tab in de navigatie: 44, ongeacht de wijzer (K01, besluit Quinten 24-12-2026, QS8-1062).
 *
 * ⚠️ **De benoemde uitzondering op `raakminimum()`.** De tabs zijn de dagelijkse handelingen. Alleen de `Taakbalk`
 *    gebruikt dit getal; `tests/beloftes/geen-eigen-44.test.ts` bewaakt dat.
 */
export const RAAKMAAT_TAB = 44;

/**
 * De maten van een lijstregel, exact zoals de Status Tracker (QS8-898, besluit Quinten 14-12-2026):
 * links een vast vak voor vinkje, stip of markering, daarachter de tekstkolom op één x.
 *
 * ⚠️ **Een scherm kiest geen inspringing.** Titel, omschrijving en meta staan in de tekstkolom van `Regel`
 *    (`src/shared/ui/Regel.tsx`); `tests/beloftes/geen-eigen-inspringing.test.ts` wordt rood zodra een scherm
 *    zelf een `paddingLeft` of `marginLeft` zet.
 */
export const regel = {
  /** 13: `--stip-slot` (`index.css:8`, `:782-790`). De stip staat gecentreerd in dit vak. */
  vak: 13,
  /** 23: het vinkvak op aanraak: 13 plus 5 aan weerszijden (`index.css:4818-4821`). */
  vakGrof: 23,
  /** 8: de ruimte tussen vak en tekst (`.todo-regel`, `index.css:4767`). */
  gap: 8,
  /** 2: de ruimte boven omschrijving en meta (`index.css:4793`, `:4803`). */
  metaGap: 2,
  /** 10: de stip zelf, binnen het vak (`--stip-w`, `index.css:784`). */
  stip: 10,
} as const;

/**
 * Hoever een sectiekop in een detailscherm inspringt (QS8-898): 19, en op een aanraakscherm 36 omdat daar de
 * vouwknop van de tracker links staat (`index.css:2729-2731`, `:2849-2852`). Hier is er geen vouwknop; het is
 * puur inspringing.
 */
export const inspringing = { fijn: 19, grof: 36 } as const;

/** De accentlijn boven het hoofdpaneel: 2, zoals `.panel.breed` (`index.css:7356-7358`). */
export const RAND_HOOFDPANEEL = 2;

/**
 * Een vaste afstandsschaal (QS8-723). Naast `space`, dat de Q-Projects-maten per
 * onderdeel draagt: dit is de schaal voor nieuw werk, zodat een nieuw scherm niet
 * opnieuw getallen verzint.
 */
export const afstand = {
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 24,
} as const;

export type Afstandsschaal = { readonly [K in keyof typeof afstand]: number };

/**
 * De afstandsschaal bij een dichtheid (QS8-731). **Ruim is de schaal hierboven, ongewijzigd**; compact is
 * driekwart ervan, naar boven afgerond zodat de kleinste stap nooit onder 3 zakt.
 *
 * ⚠️ Dit is de enige plek waar de dichtheid een getal wordt. De factor is geen besluit van Quinten maar de
 *    aanname van deze bouwsessie (niet gemeten op een toestel); een andere factor is een regel in `COMPACT_FACTOR`.
 */
export const COMPACT_FACTOR = 0.75;

export function afstandVoor(dichtheid: 'ruim' | 'compact'): Afstandsschaal {
  if (dichtheid === 'ruim') return afstand;
  const schaal = (n: number): number => Math.max(3, Math.round(n * COMPACT_FACTOR));
  return {
    xs: schaal(afstand.xs),
    s: schaal(afstand.s),
    m: schaal(afstand.m),
    l: schaal(afstand.l),
    xl: schaal(afstand.xl),
  };
}

/**
 * De grootte van een teller of ander groot cijfer (QS8-723). Sinds QS8-1064 (K50) op de typeschaal: 20, 26 en 34
 * in plaats van 20, 28 en 40.
 */
export const cijfer = {
  klein: 20,
  middel: 26,
  groot: 34,
} as const;

/**
 * De typeschaal (QS8-1064, K50, besluit Quinten 24-12-2026): **zes maten en niet meer.** Een scherm kiest geen
 * `fontSize`; het leest een maat hieruit, en `tests/beloftes/een-typeschaal.test.ts` wordt rood zodra er een
 * andere letterlijke maat in `app/` of `src/` staat.
 *
 * ⚠️ De regelhoogte hoort bij de maat en staat ernaast, zodat twee teksten van dezelfde maat niet uit elkaar lopen.
 */
export const typeschaal = {
  titel: { fontSize: 34, lineHeight: 40 },
  kop: { fontSize: 26, lineHeight: 32 },
  sectie: { fontSize: 20, lineHeight: 26 },
  tekst: { fontSize: 17, lineHeight: 24 },
  knop: { fontSize: 15, lineHeight: 20 },
  label: { fontSize: 13, lineHeight: 18 },
} as const;

export type Typemaat = { readonly fontSize: number; readonly lineHeight: number };
export type Typeschaal = { readonly [K in keyof typeof typeschaal]: Typemaat };

/**
 * De typeschaal op een computer (QS8-921, optie K, besluit Quinten 30-12-2026): tekst 15, knop 13, koppen 30/23/18.
 * **Label 13 en kapitaal 12 blijven gelijk.** Alleen met een muis én vanaf het desktopbreekpunt (`BREED_VANAF`, 900);
 * welke schaal een scherm krijgt, beslist `typeschaalVorm()` in `src/shared/ui/typeschaal-vorm.ts`, en een component
 * leest hem met `useTypeschaal()`. Op een aanraakscherm blijft het altijd `typeschaal` hierboven (K50).
 *
 * ⚠️ De regelhoogtes zijn niet door Quinten gekozen maar door deze bouwsessie: dezelfde verhouding als op het toestel,
 *    afgerond op een even getal. De knop houdt in `knopmaatVoor()` zijn regelhoogte van 20, zodat een tekstknop even
 *    hoog blijft als een symboolknop (30). De afweging staat in
 *    `docs/decisions/2026-12-30-een-kleinere-typeschaal-op-de-computer.md`.
 */
export const typeschaalDesktop: Typeschaal = {
  titel: { fontSize: 30, lineHeight: 36 },
  kop: { fontSize: 23, lineHeight: 28 },
  sectie: { fontSize: 18, lineHeight: 24 },
  tekst: { fontSize: 15, lineHeight: 22 },
  knop: { fontSize: 13, lineHeight: 18 },
  label: typeschaal.label,
};

export type Typeschaalvorm = 'toestel' | 'desktop';

export function typeschaalVoor(vorm: Typeschaalvorm): Typeschaal {
  return vorm === 'desktop' ? typeschaalDesktop : typeschaal;
}

/**
 * De ene kapitaalstijl (K50): bovenkop, sectiekop en veldlabel lezen hem allemaal. 12 is ook de ondergrens: op een
 * aanraakscherm staat er nooit kleinere tekst (`TEKST_MINIMUM`).
 */
export const kapitaal = { fontSize: 12, lineHeight: 16, letterSpacing: 0.96, textTransform: 'uppercase' } as const;

/** De kleinste tekst die de app tekent (K50). Kleiner mag alleen `kapitaal` niet eens. */
export const TEKST_MINIMUM = 12;

/**
 * Het ene lettertype (QS8-1064, K49): **Inter**, OFL-1.1, met tabulaire cijfers. Eén familienaam per gewicht,
 * want op Android kiest React Native bij een geladen lettertype het gewicht niet zelf. `lettertype()` in
 * `src/shared/ui/lettertype.ts` maakt hier een stijl van; laden gebeurt één keer in `app/_layout.tsx`.
 * De afweging staat in `docs/decisions/2026-12-24-een-lettertype-en-een-typeschaal.md`.
 */
export const LETTERFAMILIE = {
  '400': 'Inter_400Regular',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
} as const;

export type Lettergewicht = keyof typeof LETTERFAMILIE;

/** Ruimte in `[verticaal, horizontaal]`, exact zoals in het Q-Projects-stelsel. */
export const space = {
  paneel: { paddingVertical: 10, paddingHorizontal: 13 },
  sectie: { paddingVertical: 10, paddingHorizontal: 14 },
  rij: { paddingVertical: 5, paddingHorizontal: 0 },
  kaart: { paddingVertical: 9, paddingHorizontal: 12 },
  cel: { paddingVertical: 5, paddingHorizontal: 9 },
  veld: { paddingVertical: 6, paddingHorizontal: 10 },
  blokGap: 11,
  shell: 14,
} as const;

/**
 * De terugvalstack achter Inter op het web (QS8-1064). Lato stond hier, maar werd nooit geladen. Er is geen aparte
 * monospace: mono verwijst naar dezelfde stack.
 */
export const fontSans = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const fontMono = fontSans;

/**
 * Schaduw als React Native-stijl. De CSS-equivalenten uit het Q-Projects-stelsel
 * staan erbij, zodat web en native niet uit elkaar lopen.
 */
export const shadow = {
  /** CSS: `0 4px 12px rgba(0,0,0,.3)` */
  navy: {
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  /**
   * CSS in de tracker (`navy-licht`): `0 1px 2px rgba(30,30,40,.06), 0 3px 10px rgba(30,30,40,.05)` (QS8-897).
   * React Native kent één schaduwlaag; dit is de tweede, de laag die de vorm draagt. De eerste (1px, 6%) valt
   * weg; op een rand van 1px is hij niet te zien.
   */
  navyLight: {
    shadowColor: '#1e1e28',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
} as const;

/**
 * De kleuren van de deelkaart — QS8-931.
 *
 * ⚠️ **Vast in elk uiterlijk en in donker én licht.** De kaart wordt een afbeelding die buiten de app terechtkomt, en
 *    een QR-code scant alleen als hij donker op licht staat met een stille rand. Een themakleur hier maakt de code
 *    onleesbaar; daarom is dit geen palet maar een paar.
 */
export const deelkaartKleuren = {
  papier: '#FFFFFF',
  inkt: '#0B1B33',
  rand: '#C9D2E0',
} as const;
