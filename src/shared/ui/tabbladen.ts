/**
 * Welke schermen de taakbalk dragen, en welk tabblad er oplicht — QS8-437.
 *
 * ⚠️ **Waarom dit een pure module is en niet een stuk van het component.** Er is
 *    geen renderer in dit project en geen enkele test in `app/`. Zou de keuze
 *    "krijgt dit scherm een balk" in JSX zitten, dan is ze structureel
 *    onbewaakt — precies de reden dat `bestemmingVoor()` in
 *    `modules/auth/routewacht.ts` ook een losse functie is. Hier staat wát er
 *    beslist wordt; `Taakbalk.tsx` tekent alleen.
 *
 * ⚠️ **De uitzonderingen zijn een register met een reden per rij en geen prop.**
 *    Een `taakbalk={false}` op zes schermen is zes kansen om het bij het zevende
 *    te vergeten, en dan is de uitkomst een balk op een scherm waar hij schade
 *    doet in plaats van een balk die ontbreekt. Een register is bovendien in één
 *    blik te lezen naast de reden — en `tests/beloftes/taakbalk-overal.test.ts`
 *    legt hem naast de échte routes in `app/`, zodat een nieuw scherm dat hier
 *    niet in staat een bewuste keuze is en geen omissie.
 */

import type { Sleutel } from '../i18n';

/** Een tabblad op de balk: waar hij heen gaat en onder welke sleutel hij heet. */
export interface Tabblad {
  readonly pad: string;
  /**
   * ⚠️ `Sleutel` en niet `string`: een tabblad met een sleutel die niet in de
   *    catalogus staat, hoort een typefout te zijn en geen lege knop.
   */
  readonly sleutel: Sleutel;
}

/**
 * De vijf kernschermen, in de volgorde van de balk.
 *
 * ⚠️ Dezelfde volgorde en dezelfde sleutels als de navigator in
 *    `app/(tabs)/_layout.tsx` — en dat is sinds QS8-437 geen afspraak meer maar
 *    één lijst: die navigator tekent zijn eigen balk niet meer. Waarom dat de
 *    kern van dit besluit is, staat in
 *    `docs/decisions/2026-09-12-een-balk-hoort-bij-het-scherm-en-niet-bij-de-navigator.md`.
 */
export const TABBLADEN: readonly Tabblad[] = [
  { pad: '/', sleutel: 'tab.vandaag' },
  { pad: '/doelen', sleutel: 'tab.doelen' },
  { pad: '/groep', sleutel: 'tab.groep' },
  { pad: '/lijst', sleutel: 'tab.lijst' },
  { pad: '/profiel', sleutel: 'tab.profiel' },
];

/**
 * Alle bestemmingen van het menu, in volgorde: de vijf kernschermen. De enige lijst die het menu, oplichten en
 * de kop lezen.
 *
 * ⚠️ **Geen item Instellingen meer — QS8-1038, besluit Quinten 23-12-2026.** Profiel en Instellingen zijn één
 *    scherm; de onderdelen staan als rijen op Profiel en houden hun adres `/instellingen/<id>`. Daar licht Profiel
 *    op (zie `ONDER`).
 *
 * ⚠️ **Eén lijst zonder groepskoppen — QS8-1037, verzoek Quinten 23-12-2026.** Tot dit issue stonden de items
 *    in twee groepen onder "Dagelijks" en "Jij" (QS8-899). Die koppen zijn weg; de volgorde niet. Komt er ooit
 *    weer een kop boven een deel van het menu, dan is dat een eigen besluit en geen terugzetten van dit type.
 */
export const MENU_BESTEMMINGEN: readonly Tabblad[] = TABBLADEN;

/**
 * Vanaf welke breedte (in punten) het menu een kolom links is — QS8-705.
 *
 * ⚠️ **900 en niet 600.** De inhoud van `Screen` is 620 breed; een kolom van 220
 *    ernaast heeft dan 840 nodig om niets te klemmen. Op een tablet rechtop (768)
 *    is de balk bovenin de conservatieve keuze, en dat is waar dit besluit op
 *    uitkomt: pas wie er echt ruimte voor heeft krijgt de kolom.
 */
export const BREED_VANAF = 900;

/**
 * De breedte van de menukolom (punten) en de maximale breedte van de inhoud — QS8-728.
 *
 * ⚠️ **Eén bron voor stijl én test.** Tot dit issue stond 220 in `Taakbalk` en 620 in
 *    `Screen`, en de test van het breekpunt rekende met losse getallen die een
 *    stijlwijziging niet zagen. `BREED_VANAF` moet kolom + inhoud + marges kunnen
 *    dragen; `tests/beloftes/menu-maten.test.ts` toetst die ongelijkheid op deze
 *    exports, dus wie er één verschuift ziet het in plaats van een geklemde inhoud.
 */
export const MENU_KOLOMBREEDTE = 220;
export const MAX_INHOUDSBREEDTE = 620;

/**
 * K62 (QS8-1062, besluit Quinten 24-12-2026): vanaf 1100 punten breed krijgt een
 * scherm met een zijkolom twee kolommen. Daaronder staat de zijkolom ónder de
 * inhoud, zodat er op een smal scherm niets verdwijnt.
 *
 * ⚠️ Een eigen drempel naast `BREED_VANAF` en geen afgeleide: bij 900 is er naast
 *    de menukolom maar 680 punten, en twee kolommen van 330 dragen een weekdoel
 *    met vloer en plafond niet.
 */
export const TWEE_KOLOMMEN_VANAF = 1100;

/** De grootste breedte van de inhoud met twee kolommen, zodat regels leesbaar blijven. */
export const MAX_TWEE_KOLOMMEN_BREEDTE = 1080;

export type Schermindeling = 'een' | 'twee';

export function schermindeling(breedte: number): Schermindeling {
  return breedte >= TWEE_KOLOMMEN_VANAF ? 'twee' : 'een';
}

export type Taakbalkvorm = 'zijkant' | 'bovenrand';

/** Kolom links op een breed scherm, anders dezelfde kolom gestapeld bovenaan. */
export function taakbalkVorm(breedte: number): Taakbalkvorm {
  return breedte >= BREED_VANAF ? 'zijkant' : 'bovenrand';
}

/**
 * Of het menu op een telefoon open begint — QS8-728, besluit van Quinten 20-11-2026.
 *
 * ⚠️ **Dicht, en niet onthouden.** Het besluit zegt "start dicht"; er is geen
 *    opslag en geen voorkeur. `Screen` tekent de balk per scherm, dus elke
 *    navigatie begint weer dicht: je kiest een pagina en het menu ruimt zichzelf
 *    op. Wil iemand ooit dat het menu zijn keuze onthoudt, dan is dat een eigen
 *    besluit en een eigen voorkeur, geen bijvangst hier.
 *
 * ⚠️ Een export en geen letterlijke `false` in het component, zodat de test de
 *    beginstand leest uit de bron die ook het component gebruikt.
 */
export const MENU_BEGINSTAND_OPEN = false;

/** Alleen de gestapelde vorm klapt in; de kolom op een breed scherm nooit. */
export function menuKlaptIn(vorm: Taakbalkvorm): boolean {
  return vorm === 'bovenrand';
}

/** Of de vijf knoppen getekend worden bij deze vorm en stand. */
export function toonMenuknoppen(vorm: Taakbalkvorm, open: boolean): boolean {
  return !menuKlaptIn(vorm) || open;
}

/** Een scherm dat de balk met reden niet krijgt. */
interface Uitzondering {
  /** Het pad zelf, of een prefix met een `/` erachter. */
  readonly pad: string;
  readonly reden: string;
}

/**
 * De schermen zónder balk — acceptatiecriterium 3 van QS8-437.
 *
 * ⚠️ **Elke rij is een besluit.** Wie hier iets aan toevoegt, zegt dat dat scherm
 *    geen uitstap naar de rest van de app hoort te hebben; wie er iets uit haalt,
 *    zegt dat het dat wél mag. Geen van beide is een vormkwestie.
 */
export const ZONDER_TAAKBALK: readonly Uitzondering[] = [
  {
    pad: '/proefplan',
    reden:
      'Een bezoeker zonder sessie heeft hier geen account; de balk wijst naar vijf ' +
      'schermen die de routewacht meteen terugstuurt (QS8-937).',
  },
  {
    pad: '/aanmelden',
    reden:
      'Er is nog geen sessie. Een balk wijst hier naar vijf schermen die de ' +
      'routewacht meteen terugstuurt naar dit scherm; dat zijn vijf knoppen ' +
      'die niets doen.',
  },
  {
    pad: '/wachtwoord-vergeten',
    reden:
      'Zelfde reden als /aanmelden: er is geen sessie, en de routewacht stuurt ' +
      'een ingelogde gebruiker hier weg (QS8-1059).',
  },
  {
    pad: '/wachtwoord-nieuw',
    reden:
      'Een stap in een flow uit de herstelmail (QS8-1059). Wie hier zonder ' +
      'nieuw wachtwoord vertrekt, laat zijn herstel half af; de knop "Naar de ' +
      'app" is de bedoelde volgende stap.',
  },
  {
    pad: '/onboarding/',
    reden:
      'Een stap in een flow, en de routewacht stuurt je hier terug tot ' +
      '`onboarded_at` staat. Een uitstap tonen die er niet is, is een dode knop.',
  },
  {
    pad: '/uitnodiging/',
    reden:
      'Het eerste dat iemand van dit product ziet, en bereikbaar zónder sessie ' +
      '(zie `bestemmingVoor()`). Zelfde reden als /aanmelden, plus: dit scherm ' +
      'heeft precies één bedoelde volgende stap.',
  },
  {
    pad: '/groep/weekafsluiting/',
    reden:
      'Hier staat een vertrekwacht op onopgeslagen tekst (QS8-192). Vijf ' +
      'linkjes naar elders zijn vijf routes die langs `verlaat()` hadden moeten ' +
      'gaan en dat niet doen. `usePreventRemove` ziet een tik op een link in de ' +
      'balk namelijk niet als een vertrek dat hij mag tegenhouden.',
  },
];

/**
 * Het pad zonder query, fragment en afsluitende schuine streep.
 *
 * ⚠️ `/doelen?x=1` en `/doelen/` zijn hetzelfde scherm. Zonder deze normalisatie
 *    hangt het oplichten van een tabblad af van hoe je er toevallig gekomen bent.
 */
export function normaliseerPad(pad: string): string {
  const kaal = (pad.split('?')[0] ?? '').split('#')[0] ?? '';
  if (kaal === '' || kaal === '/') return '/';
  return kaal.endsWith('/') ? kaal.slice(0, -1) : kaal;
}

/** Of dit scherm de taakbalk draagt. */
export function toontTaakbalk(pad: string): boolean {
  const kaal = normaliseerPad(pad);

  return !ZONDER_TAAKBALK.some(({ pad: uit }) =>
    uit.endsWith('/') ? `${kaal}/`.startsWith(uit) : kaal === uit,
  );
}

/**
 * Welk tabblad oplicht op dit pad, of `null`.
 *
 * ⚠️ **`null` is een geldig antwoord en geen gat.** `/beoordelen` en `/overzicht`
 *    horen bij geen van de vijf: ze komen uit een melding en uit de
 *    groepsafsluiting. Er dan maar één aanwijzen is liegen over waar je bent, en
 *    dat is precies de tweede bron van waarheid die dit besluit wilde vermijden.
 *
 * ⚠️ De langste prefix wint, want `/groep` is een prefix van
 *    `/groep/weekafsluiting` — zou de eerste treffer winnen, dan hangt het
 *    antwoord af van de volgorde van `TABBLADEN` in plaats van van het pad.
 */
export function actiefTabblad(pad: string): string | null {
  const kaal = normaliseerPad(pad);
  if (kaal === '/') return '/';

  const treffers = MENU_BESTEMMINGEN.filter(({ pad: tab }) => tab !== '/' && hoortBij(kaal, tab));
  const langste = treffers.sort((a, b) => b.pad.length - a.pad.length)[0];

  return langste?.pad ?? afgeleid(kaal);
}

/** Of `pad` het tabblad `tab` is of eronder hangt. */
function hoortBij(pad: string, tab: string): boolean {
  return pad === tab || pad.startsWith(`${tab}/`);
}

/**
 * De detailroutes die enkelvoud heten waar hun tabblad meervoud heet.
 *
 * ⚠️ Een kaart met één rij en geen patroon: `/doel/123` hoort bij *Doelen*,
 *    en dat is niet uit de padnaam af te leiden zonder te gokken. Wie hier iets
 *    aan toevoegt, zegt onder welk tabblad dat scherm valt — en dat is een
 *    ontwerpuitspraak, geen tekstbewerking.
 */
const ONDER: Readonly<Record<string, string>> = {
  '/doel': '/doelen',
  // QS8-1038: de onderdelen van Profiel houden hun oude adres (besluit 3); in het menu licht Profiel op.
  '/instellingen': '/profiel',
};

function afgeleid(pad: string): string | null {
  const wortel = `/${pad.split('/')[1] ?? ''}`;
  return ONDER[wortel] ?? null;
}

/**
 * De sleutel van de tekst op de ingeklapte kop: de huidige pagina, of — op een
 * scherm dat bij geen tabblad hoort — de naam van het menu zelf.
 *
 * ⚠️ De actieve pagina blijft zichtbaar in de dichte stand (criterium 4 van
 *    QS8-728); `null` is geen reden om de kop leeg te laten.
 */
export function kopSleutel(actief: string | null): Sleutel {
  return MENU_BESTEMMINGEN.find((tab) => tab.pad === actief)?.sleutel ?? 'tab.navigatie';
}
