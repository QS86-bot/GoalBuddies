import { t, type Sleutel } from '../i18n';

/**
 * Het feestelijke moment — QS8-76.
 *
 * Puur, zonder renderer, zelfde reden als `metrics.ts` en `acties.ts`: wát er
 * gevierd wordt en hoe hard, is een productbeslissing die je wilt kunnen testen
 * zonder een scherm te bouwen.
 *
 * ⚠️ **Gedoseerd.** De ontwerprichting van EPIC 10 zegt dat de app standaard
 *    kalm is en dat de vreugde op de verdiende momenten zit. Een app die bij
 *    elke tik juicht, juicht bij niets — en dan valt het moment dat het écht
 *    telt niet meer op. Vandaar drie niveaus en niet één.
 *
 * ⚠️ Er zit met opzet **geen niveau op "vloer gehaald"** naast "plafond
 *    gehaald". Domeinregel 8 zegt dat de vloer halen betekent dat de week telt;
 *    een zuiniger feestje bij de vloer zou dat in de UI weer terugnemen en de
 *    gebruiker leren dat de vloer tweederangs is. Het verschil zit in de punten,
 *    niet in de toon.
 */

/** Waar we een feestje voor geven, oplopend in intensiteit. */
export type VieringSoort = 'weekdoel' | 'zelfbevestigd' | 'mijlpaal' | 'doel';

export interface Viering {
  readonly soort: VieringSoort;
  /** 1 = ingetogen, 3 = het grootste moment dat de app kent. */
  readonly niveau: 1 | 2 | 3;
  readonly titel: string;
  readonly tekst: string;
  /** Hoe lang het in beeld blijft, in ms, vóór de reduced-motion-correctie. */
  readonly duurMs: number;
}

/**
 * Wat er per soort vastligt buiten de tekst om.
 *
 * ⚠️ Niveau en duur zijn geen tekst en horen dus niet in de catalogus — een
 *    vertaler heeft niets te zeggen over hoe lang een animatie duurt. Alleen
 *    `titel` en `tekst` komen uit `shared/i18n` (QS8-113).
 */
const VORM: Record<VieringSoort, { niveau: 1 | 2 | 3; duurMs: number }> = {
  /**
   * Het vaakst voorkomende moment, dus het zuinigst. Iemand die vijf doelen
   * bijhoudt, ziet dit vijf keer per week.
   */
  weekdoel: { niveau: 1, duurMs: 2200 },
  /**
   * ⚠️ QS8-926: een week die meteen telt omdat de groep geen goedkeuring vraagt. Dezelfde vorm als `weekdoel`, maar een
   *    eigen tekst: "een buddy heeft je week goedgekeurd" zou hier onwaar zijn.
   */
  zelfbevestigd: { niveau: 1, duurMs: 2200 },
  mijlpaal: { niveau: 2, duurMs: 3200 },
  /**
   * ⚠️ Het grootste moment dat de app kent, en voor de meeste gebruikers een
   *    handvol keer per jaar. Hier mag het.
   */
  doel: { niveau: 3, duurMs: 4500 },
};

/**
 * ⚠️ Een functie die elke keer opnieuw bouwt, en geen tabel die één keer gevuld
 *    wordt. De teksten hangen van de ingestelde taal af; een module-constante
 *    zou de taal vastleggen op het moment van importeren — en dat is vóórdat het
 *    profiel geladen is.
 */
export function viering(soort: VieringSoort): Viering {
  return {
    soort,
    niveau: VORM[soort].niveau,
    duurMs: VORM[soort].duurMs,
    titel: t(`viering.${soort}.titel` as Sleutel),
    tekst: t(`viering.${soort}.tekst` as Sleutel),
  };
}

/**
 * Hoeveel deeltjes de animatie tekent.
 *
 * ⚠️ Nul bij `prefers-reduced-motion`, en dat is geen afzwakking maar de hele
 *    voorziening: voor iemand met vestibulaire klachten is rondvliegende
 *    confetti misselijkmakend. De tekst blijft wél staan — het moment gaat niet
 *    verloren, alleen de beweging.
 */
export function aantalDeeltjes(niveau: 1 | 2 | 3, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  return niveau * 12;
}

/**
 * Blijft het feestje vanzelf weg?
 *
 * Drie redenen, en ze zijn niet inwisselbaar:
 * - de gebruiker heeft vieringen uitgezet (acceptatiecriterium 3);
 * - dit exemplaar is al een keer getoond;
 * - er is niets te vieren.
 */
export function magVieren(input: {
  readonly aan: boolean;
  readonly alGezien: boolean;
}): boolean {
  return input.aan && !input.alGezien;
}

/**
 * De titel van de weekviering, die per week wisselt — QS8-1066, K08 (besluit Quinten 24-12-2026).
 *
 * ⚠️ **Vast per week, niet willekeurig.** Dezelfde week geeft altijd dezelfde zin, dus een tweede render of een tweede
 *    kaart springt niet. De keuze rekent op de datum zelf en niet op "deze week": er staat hier geen weekberekening
 *    (correctheidsregel 7), alleen een draaiing over een datum die `shared/time` al heeft vastgesteld.
 *
 * ⚠️ **"Dat is week {n} op rij" alleen als het getal klopt.** `reeks` is `null` tenzij de reeks deze week al meetelt
 *    (zie `reeksVoorWeek()`), en onder de twee is er niets "op rij". Zonder bewezen getal wisselen de andere twee zinnen.
 *    Een getal dat er één naast zit, is erger dan geen getal.
 */
export function weekTitel(weekStart: string, reeks: number | null): string {
  if (reeks !== null && reeks >= 2) return t('viering.wissel.op_rij', { n: reeks });
  const dag = Number(weekStart.slice(8, 10));
  return Number.isNaN(dag) || dag % 2 === 0 ? t('viering.wissel.week_binnen') : t('viering.wissel.staat');
}

/**
 * De reeks die je in de weekviering mag noemen, of `null` — QS8-1066, K08.
 *
 * ⚠️ `user_streaks.current_streak` wordt herrekend als een week beslist is, en dat kan later zijn dan het moment dat de
 *    kaart op `approved` springt. Alleen als de laatst getelde cyclus deze week ís, telt het getal deze week mee. Anders
 *    noemen we geen getal.
 */
export function reeksVoorWeek(
  stand: { readonly huidigeReeks: number; readonly laatsteCyclus?: string | null } | undefined,
  weekStart: string,
): number | null {
  if (stand === undefined || stand.laatsteCyclus !== weekStart) return null;
  return stand.huidigeReeks;
}

/**
 * Waar de stipjes van de viering staan: alleen in de rand — QS8-1066, K08.
 *
 * ⚠️ Vroeger lagen ze over het hele kader, ook over de tekst. Nu kiest elke stip een van de vier randen en een vaste
 *    plek erlangs. Een vaste spreiding op de index en geen willekeur, want dan springt het patroon bij elke render.
 */
export type StipPlek =
  | { readonly kant: 'boven' | 'onder'; readonly langs: number }
  | { readonly kant: 'links' | 'rechts'; readonly langs: number };

export function stipPlek(i: number): StipPlek {
  const kanten = ['boven', 'rechts', 'onder', 'links'] as const;
  const kant = kanten[i % 4] ?? 'boven';
  // 4 tot en met 92 procent: de stip blijft binnen de hoek en valt niet over de afronding.
  const langs = 4 + ((i * 37) % 89);
  return { kant, langs };
}
