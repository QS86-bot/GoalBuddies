import type { Palette } from './tokens';

/**
 * Welke paletkleur een stuk tekst of een rand draagt, waar dat een contrastbelofte is (QS8-1061, punten 22, 23, 25
 * en 28, uit de toegankelijkheidsronde).
 *
 * ⚠️ **Hier en niet in het component**, om dezelfde reden als `knop.ts`: dit bestand importeert geen `react-native`,
 *    dus `tekstkleuren.test.ts` toetst de kleur die het scherm werkelijk gebruikt, in elk palet. Stond de keuze in
 *    het component, dan toetste de test een kleur die het scherm toevallig ook gebruikt.
 */

/** De voorbeeldtekst in een invoerveld, op `panelDark`. `grey` haalt daar in geen enkel palet 4,5 (punt 22). */
export function voorbeeldtekstKleur(c: Palette): string {
  return c.textSecondary;
}

/**
 * Tekst in de merkkleur: de eyebrow en het menulabel (punt 23). `accent` haalt in B licht als tekst 3,52 tot 3,84;
 * `knop` is per palet de accenttint die 4,5 haalt, en in de donkere paletten gelijk aan `accent`.
 */
export function accentTekstKleur(c: Palette): string {
  return c.knop;
}

/** Het label van de risicobadge (punt 25). De toonkleur zit in de rand en het teken, niet in de tekst. */
export function risicolabelKleur(c: Palette): string {
  return c.text;
}

/** De rand van een lege dag in de weekstrook (punt 28). `border` haalt daar 1,2 tot 1,55; de drempel is 3. */
export function legeDagRand(c: Palette): string {
  return c.textSecondary;
}
