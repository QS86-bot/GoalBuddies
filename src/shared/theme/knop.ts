import { parseColor } from './contrast';
import { typeschaal, type Palette, type Typeschaal } from './tokens';

/**
 * De kleuren van een knop per variant.
 *
 * ⚠️ **Hier en niet in `Button.tsx`**, om twee redenen: een kleur hoort in het thema (CLAUDE.md, *Visuele
 *    richting*), en dit bestand importeert geen `react-native`, dus `knop.test.ts` kan elke variant in elk
 *    uiterlijk toetsen zonder iets te tekenen.
 *
 * **Sinds QS8-1064 (K02 A, besluit Quinten 24-12-2026) is `primair` weer gevuld**, in de hele app: `knop` met
 * `knopTekst` erop, en in C het accentverloop (`Theme.verloop.accent`, getekend door `Button`). Eén per scherm.
 * Dat vervangt de norm van QS8-897 ("er is geen gevulde primaire knop meer"): op geen enkel scherm sprong eruit
 * wat je nu moet doen.
 *
 * - `secundair` blijft de omlijnde norm van de tracker: `panelDark`, een rand van 1px, tekst in `knop`.
 * - `stil` is dezelfde knop **zonder zichtbare rand** (een transparante rand van 1px, zodat hij bij hover en focus
 *   wél een accentrand krijgt en niet verspringt).
 * - `gevaar` en `link` blijven zoals ze waren.
 */

export type KnopVariant = 'primair' | 'secundair' | 'stil' | 'gevaar' | 'link';

export const KNOPVARIANTEN = ['primair', 'secundair', 'stil', 'gevaar', 'link'] as const satisfies readonly KnopVariant[];

export interface Knopkleuren {
  readonly achtergrond: string;
  readonly rand: string;
  /** De rand bij hover, focus of gekozen. */
  readonly randActief: string;
  /** De vulling bij hover. Alleen `gevaar` verandert hem. */
  readonly achtergrondActief: string;
  readonly tekst: string;
}

/**
 * De dekking van een uitgeschakelde knop.
 *
 * ⚠️ **Een gevulde knop in licht is 0,75 en niet 0,55** (QS8-1064, besluit Quinten 24-12-2026). Op 0,55 viel een donkere
 *    vulling op een licht paneel weg tot een bleke vlek (📏 B 2,24:1 tegen het paneel). Op 0,75 haalt de vulling in elk
 *    licht palet 3:1 tegen het paneel en blijft hij minstens `MIN_AFSTAND` van de ingeschakelde vulling, zodat je ziet
 *    dat hij uit staat. Op 0,8 zakt die afstand onder de drempel. `knop.test.ts` toetst allebei.
 * ⚠️ **En hij tekent dan geen verloop** (`Button.tsx`). Met verloop haalde geen enkele dekking beide drempels: de felle
 *    eerste tint van Pruim (`#b808c0`) blijft vanaf 0,7 te dicht bij aan, en onder 0,72 haalt B geen 3:1. 📏 Gemeten
 *    24-12-2026. Effen `knop` op 0,75 haalt in alle zeven lichte paletten minstens 3,21:1 en een afstand van 11,5.
 *    Donker is niet veranderd: 0,55, met verloop.
 * ⚠️ **Twee componenten tekenen een gevulde knop:** `Button` (tekst) en `Pictogramknop` (symbool met tekst, via
 *    `Symboolknop`). Allebei lezen ze deze functie; `tests/render/uitgeschakelde-knop-qs8-1064.test.ts` toetst ze allebei.
 */
export function uitgeschakeldeDekking(variant: KnopVariant | 'accent', donker: boolean): number {
  return variant === 'primair' && !donker ? 0.75 : 0.55;
}

/** Een kleur op een gegeven dekking, als `rgba()`. Voor de rode rand van 45% (`color-mix` in de tracker). */
export function metDekking(kleur: string, dekking: number): string {
  const { r, g, b, a } = parseColor(kleur);
  const alfa = Math.round(a * dekking * 1000) / 1000;
  return `rgba(${r},${g},${b},${alfa})`;
}

/**
 * ⚠️ **De tekst van een knop is `knop` en niet `accent`.** In de tracker is het `--bp-accent`, maar die heeft voor
 *    navy-licht een eigen, donkerder goud (`#7e5b12`). Hier blijven de kleuren van de zeven uiterlijken (besluit
 *    QS8-896), en het lichte goud van B (`#a87a22`) komt op `panelDark` maar op 3,37. `knop` is per palet al de
 *    accenttint die de contrastdrempel haalt (in de donkere paletten gelijk aan `accent`); `knop.test.ts` legt
 *    4,5 vast voor elk palet.
 */
export function knopkleuren(c: Palette, variant: KnopVariant): Knopkleuren {
  switch (variant) {
    case 'primair':
      // ⚠️ De rand is de vulling: zo is de gevulde knop even groot als de omlijnde. Bij hover verschijnt het accent
      //    als rand; in de donkere paletten is dat dezelfde tint, en daar doet de focusring (K58) het werk.
      return { achtergrond: c.knop, rand: c.knop, randActief: c.accent, achtergrondActief: c.knop, tekst: c.knopTekst };
    case 'secundair':
      return { achtergrond: c.panelDark, rand: c.border, randActief: c.accent, achtergrondActief: c.panelDark, tekst: c.knop };
    case 'stil':
      return { achtergrond: c.panelDark, rand: 'transparent', randActief: c.accent, achtergrondActief: c.panelDark, tekst: c.knop };
    case 'gevaar':
      return {
        // QS8-1061 punt 24: `panelDark` en niet transparant. Op `panel` haalt het rood in zes donkere paletten 4,39
        // tot 4,46; op `panelDark` haalt het 4,5 in elk palet. Het rood zelf blijft.
        achtergrond: c.panelDark,
        rand: metDekking(c.red, 0.45),
        randActief: c.red,
        achtergrondActief: metDekking(c.red, 0.12),
        tekst: c.red,
      };
    case 'link':
      // ⚠️ Een transparante rand en niet geen rand: zo krijgt een link bij focus wél een accentrand (`focusRing`). De
      //    tracker heeft `border: none`; daar doet de browser de focus. Hover verandert niets aan een link.
      return { achtergrond: 'transparent', rand: 'transparent', randActief: 'transparent', achtergrondActief: 'transparent', tekst: c.knop };
  }
}

/**
 * De maten van een knop. Het label is 15/600 (K02 en K50, QS8-1064): de maat `knop` van de typeschaal. De afstanden
 * zijn die van de tracker en blijven (K51 C: de vormtaal verandert niet). `link` heeft geen padding en een
 * onzichtbare rand van 1 (zie boven), en de maat `label` van de schaal, want hij staat in lopende tekst.
 */
export const knopmaat = {
  norm: { fontSize: 15, lineHeight: 20, letterSpacing: 0, gewicht: '600', paddingVertical: 6, paddingHorizontal: 12, borderWidth: 1 },
  link: { fontSize: 13, lineHeight: 18, letterSpacing: 0, gewicht: '400', paddingVertical: 0, paddingHorizontal: 0, borderWidth: 1 },
} as const;

/**
 * De knopmaat bij een typeschaal (QS8-921). Alleen de lettergrootte volgt de schaal: `norm` krijgt de maat `knop`
 * (15 op het toestel, 13 op de computer) en `link` de maat `label`. **De regelhoogte en de afstanden blijven**, zodat
 * een tekstknop op de computer even hoog blijft als een symboolknop en als een veld van één regel.
 */
export function knopmaatVoor(schaal: Typeschaal = typeschaal) {
  return {
    norm: { ...knopmaat.norm, fontSize: schaal.knop.fontSize },
    link: { ...knopmaat.link, fontSize: schaal.label.fontSize },
  } as const;
}
