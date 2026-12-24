import { parseColor } from './contrast';
import type { Palette } from './tokens';

/**
 * De kleuren van een knop per variant, exact zoals de Status Tracker (QS8-897).
 *
 * ⚠️ **Hier en niet in `Button.tsx`**, om twee redenen: een kleur hoort in het thema (CLAUDE.md, *Visuele
 *    richting*), en dit bestand importeert geen `react-native`, dus `knop.test.ts` kan elke variant in elk
 *    uiterlijk toetsen zonder iets te tekenen.
 *
 * De norm van de tracker (`index.css:1769-1849`, besluit 3447 daar): **er is geen gevulde primaire knop meer.**
 * Elke knop is omlijnd en klein: tekst in de accentkleur, de vulling `panelDark`, een rand van 1px. Bij hover,
 * focus of `aria-pressed` wordt alleen de rand accentkleurig. Twee uitzonderingen: verwijderen (`gevaar`) en een
 * tekstactie (`link`).
 *
 * ⚠️ `primair`, `secundair` en `stil` blijven als naam bestaan, want 275 knoppen dragen ze en de naam zegt nog
 *    steeds iets over de bedoeling. In de tracker zijn `.btn-primary`, `.btn-secondary` en `.btn-small` ook
 *    "dezelfde knop onder een andere naam". Ze tekenen alle drie de norm.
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
    case 'secundair':
    case 'stil':
      return { achtergrond: c.panelDark, rand: c.border, randActief: c.accent, achtergrondActief: c.panelDark, tekst: c.knop };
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

/** De maten van een knop, letterlijk uit de tracker. `link` heeft geen padding en een onzichtbare rand van 1 (zie boven). */
export const knopmaat = {
  norm: { fontSize: 12, lineHeight: 16, letterSpacing: 0.48, paddingVertical: 6, paddingHorizontal: 12, borderWidth: 1 },
  link: { fontSize: 13, lineHeight: 17, letterSpacing: 0, paddingVertical: 0, paddingHorizontal: 0, borderWidth: 1 },
} as const;
