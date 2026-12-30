/**
 * Waar de routewacht iemand heen stuurt — als pure functie, zodat hij te toetsen is.
 *
 * ⚠️ **Dit stond in `app/_layout.tsx` en er is geen enkele test in `app/`.** De
 *    beslissing zelf is puur: uit sessie, profiel, laadstand en fout volgt één
 *    bestemming. Hij hier neerzetten maakt hem toetsbaar zonder renderer — dat
 *    is regel 18 vraag 3, want de belofte hieronder brak zonder dat er iets rood
 *    werd.
 *
 * ⚠️ **De belofte: een mislukte profielophaling is geen nieuwe gebruiker.**
 *    `profiel` is dan `null` en `isOnboarded(null)` is `false`. Tot 28-08 leidde
 *    dat iemand met zes weken reeks naar de onboarding, waar het formulier zich
 *    met standaardwaarden vulde en bij Bewaren `week_start_day = 1` over zijn
 *    instelling schreef. Dat is klok 1 van domeinregel 1, stilzwijgend verzet.
 *    Supabase pauzeert projecten op de gratis tier, dus dit is geen randgeval.
 */

/**
 * Onboarding-subroutes die bereikbaar blijven zodra `onboarded_at` gezet is.
 *
 * ⚠️ **Dit is de uitzondering die QS8-266 nodig maakte, en hij is met opzet een
 *    lijst.** `/onboarding/vragenlijst` wordt ná het afronden geopend, via de kaart
 *    op Vandaag. Dat hij daar vroeger automatisch na het afronden kwam (besluit
 *    A56), is vervangen door K04 (QS8-1063, besluit Quinten 24-12-2026). De wacht zag alleen het eerste segment, vond `onboarding`, en
 *    stuurde iedereen die er aankwam op hetzelfde moment naar `/`. Elk schakeltje
 *    was af — het scherm, de kolommen, de patch — en de keten was nergens
 *    verbonden.
 *
 * ⚠️ **Wegsturen blijft het antwoord voor élke andere onboardingroute.** Wie hier
 *    iets aan toevoegt, zegt daarmee dat dat scherm ook ná het afronden zin
 *    heeft; dat is een besluit en geen vormkwestie.
 */
/**
 * Wortels die zonder sessie bereikbaar zijn, en ook met.
 *
 * ⚠️ **Dit is een allowlist: een wortel toevoegen maakt een scherm publiek.**
 *    `proefplan` (QS8-937) haalt niets op en stuurt pas iets weg na een tik op de
 *    bewaarknop (QS8-952: `bewaar_proefplan()`, met een rem); `uitnodiging` leest
 *    alleen een code. Voeg er alleen een toe met een even smalle reden, en laat
 *    `security-reviewer` ernaar kijken.
 */
export const PUBLIEKE_WORTELS: readonly string[] = ['uitnodiging', 'proefplan', 'wachtwoord-nieuw'];

/**
 * Wortels voor wie níet ingelogd is: zonder sessie blijf je er, mét sessie ga je naar `/`.
 *
 * ⚠️ `wachtwoord-vergeten` (QS8-1059) hoort hier en niet bij `PUBLIEKE_WORTELS`: wie
 *    ingelogd is heeft geen herstelmail nodig. `wachtwoord-nieuw` staat juist wél bij de
 *    publieke: de link uit de mail levert een sessie, en die sessie mag niet wegsturen
 *    vóór het nieuwe wachtwoord staat, ook niet naar de onboarding. Zonder sessie toont
 *    dat scherm alleen een melding en een knop (`herstelstand()` in `wachtwoordherstel.ts`).
 */
export const UITGELOGDE_WORTELS: readonly string[] = ['welkom', 'aanmelden', 'wachtwoord-vergeten'];

export const NA_ONBOARDING_BEREIKBAAR: readonly string[] = ['vragenlijst'];

/**
 * Routes die met een sessie bereikbaar blijven, ook zonder afgeronde onboarding en zonder naam — QS8-1083.
 *
 * ⚠️⚠️ **Dit is het wisrecht.** Tot QS8-1083 stuurde de wacht `/instellingen/account` door naar
 *    `/onboarding/uitleg` of `/onboarding/naam`, en een account zonder naam kon zichzelf dus niet opzeggen
 *    en niet eens uitloggen. Het paneel daar doet alleen die twee dingen (`AccountPaneel` in
 *    `src/schermen/instellingen/Instellingenscherm.tsx`) en heeft geen naam nodig.
 *
 * ⚠️ **Met opzet één route en geen wortel.** De rest van `instellingen` gaat over een profiel dat er nog niet
 *    is (week-startdag, tijdzone, groepszichtbaarheid); wie hier iets aan toevoegt, zegt dat dat scherm ook
 *    vóór de onboarding zin heeft, en dat is een besluit.
 */
export const ZONDER_ONBOARDING_BEREIKBAAR: readonly (readonly [string, string])[] = [['instellingen', 'account']];

/** Wat de wacht weet op het moment dat hij beslist. */
export interface Routestand {
  readonly heeftSessie: boolean;
  readonly sessieLaadt: boolean;
  readonly profielLaadt: boolean;
  /** De fout van de profielophaling, of `null`. */
  readonly profielFout: unknown;
  readonly isOnboarded: boolean;
  /**
   * Heeft het profiel een naam? Sinds QS8-1074 (0447) begint een account zonder naam, en een
   * naam die uit het mailadres kwam is leeggemaakt.
   */
  readonly heeftNaam: boolean;
  /** Het eerste segment van de huidige route. */
  readonly wortel: string;
  /** Het tweede segment van de huidige route, of `''`. */
  readonly tak: string;
  /**
   * Waar de wacht na een in deze sessie afgeronde onboarding heen stuurt, of `null`
   * — `naAfronden` uit `ProfielProvider` (QS8-793).
   */
  readonly naAfronden: NaAfronden | null;
}

/** De route waar de wacht heen stuurt, of `null` als hij niets doet. */
export type Bestemming = '/welkom' | '/onboarding/uitleg' | '/onboarding/naam' | NaAfronden | '/' | null;

/**
 * Waar een net afgerond profiel heen kan — K04 (QS8-1063, besluit Quinten
 * 24-12-2026): naar het eerste doel, of naar een meegenomen proefplan. Vervangt
 * A56, waarbij de vragenlijst na het afronden kwam; die is nu een kaart op Vandaag.
 */
export const NA_AFRONDEN_BESTEMMINGEN = ['/doel/plan', '/doel/proefplan'] as const;

export type NaAfronden = (typeof NA_AFRONDEN_BESTEMMINGEN)[number];

/**
 * Het tweede segment zoals het in de adresbalk staat, en niet zoals het bestand heet — QS8-1083.
 *
 * ⚠️⚠️ **De naad waar deze route op stukliep.** `useSegments()` geeft de bestandsnamen: op
 *    `/instellingen/account` is dat `['instellingen', '[onderdeel]']`. Een toets op `tak === 'account'`
 *    is dan in elke unittest groen en in de app nooit waar. Alleen bij een dynamisch segment (`[…]`) lezen we
 *    het pad; elk ander segment blijft wat het was, zodat `(tabs)` en de onboarding niet verschuiven.
 */
export function echteTak(wortel: string, tak: string, pad: string | undefined): string {
  if (pad === undefined || !/^\[.+\]$/.test(tak)) return tak;
  const delen = pad.split('/').filter((d) => d !== '');
  const i = delen.indexOf(wortel);
  return i < 0 ? tak : (delen[i + 1] ?? '');
}

export function bestemmingVoor(stand: Routestand): Bestemming {
  const opAanmelden = UITGELOGDE_WORTELS.includes(stand.wortel);
  const inOnboarding = stand.wortel === 'onboarding';

  if (stand.sessieLaadt || stand.profielLaadt) return null;

  // Een uitnodigingslink is het eerste dat iemand van dit product ziet en blijft
  // altijd bereikbaar, ingelogd of niet; de proeftool idem.
  //
  // ⚠️ `proefplan` alleen als wortel zelf (`tak === ''`): een route eronder is niet
  //    gecontroleerd publiek en valt terug op de gewone regels.
  if (PUBLIEKE_WORTELS.includes(stand.wortel) && (stand.wortel !== 'proefplan' || stand.tak === '')) return null;

  if (!stand.heeftSessie) return opAanmelden ? null : '/welkom';

  // ⚠️ De tak die 28-08 ontbrak. Blijf staan waar je bent: het scherm eronder
  //    heeft zijn eigen foutstaat met een opnieuw-knop (onwrikbare regel 16).
  if (stand.profielFout !== null && stand.profielFout !== undefined) return null;

  // ⚠️ Vóór de onboarding- en naamtoets: opzeggen hangt niet aan een naam (QS8-1083).
  if (ZONDER_ONBOARDING_BEREIKBAAR.some(([w, t]) => w === stand.wortel && t === stand.tak)) return null;

  if (!stand.isOnboarded) return inOnboarding ? null : '/onboarding/uitleg';

  // ⚠️⚠️ **Wie de onboarding al had maar geen naam heeft, krijgt eerst de naamstap (QS8-1074).**
  //    Dat zijn de accounts waarvan 0447 een naam uit het mailadres leegmaakte. Ze zijn al lid
  //    van een groep, en daar staat tot dan "Nog geen naam". De naamstap is het enige scherm dat
  //    ze krijgen: zonder naam doe je niet mee aan een groep of aan het koppelen, en de database
  //    weigert dat ook (`lid_heeft_een_naam()`, `wachtende_heeft_een_naam()`).
  //    Met een naam is `/onboarding/naam` klaar en gaat het naar `/`.
  if (inOnboarding && stand.tak === 'naam') return stand.heeftNaam ? '/' : null;
  if (!stand.heeftNaam) return '/onboarding/naam';

  // ⚠️⚠️ **De wacht stuurt zelf naar de bestemming na Klaar, en niet het
  //    profielscherm — QS8-793.** Twee navigatoren raceten: het scherm navigeerde
  //    zelf, maar in de render die op `zetProfiel()` volgde stond de route nog op
  //    `profiel`, en deze wacht stuurde naar `/`. 📏 Gemeten op de web-export: 3
  //    van 3 keer `profiel → /`. Nu is er één navigator.
  //
  // ⚠️ Alleen binnen de onboarding en alleen met een waarde: wie al eerder afrondde
  //    (een nieuwe sessie) heeft die niet, en gaat zoals altijd naar `/`.
  if (inOnboarding && stand.naAfronden !== null && !NA_ONBOARDING_BEREIKBAAR.includes(stand.tak)) {
    return stand.naAfronden;
  }

  // ⚠️ Niet élk onboardingscherm is klaar zodra `onboarded_at` staat — zie
  //    `NA_ONBOARDING_BEREIKBAAR`.
  const blijftNaAfronden = inOnboarding && NA_ONBOARDING_BEREIKBAAR.includes(stand.tak);

  return opAanmelden || (inOnboarding && !blijftNaAfronden) ? '/' : null;
}
