import { describe, expect, it } from 'vitest';

import { contrastRatio, WCAG } from './contrast';
import { knopkleuren } from './knop';
import { accentTekstKleur, legeDagRand, risicolabelKleur, voorbeeldtekstKleur } from './tekstkleuren';
import { allePaletten } from './uiterlijken';

/**
 * De toegankelijkheidsfouten uit de expertronde (QS8-1061, punten 22 tot en met 25 en 28): elke kleur die een scherm
 * voor deze tekst of rand gebruikt, haalt AA in elk palet, donker en licht.
 *
 * ⚠️ Deze test toetst de functie (`tekstkleuren.ts`) en niet het component. Dat het component die functie ook
 *    gebruikt, toetst `tests/render/tekstkleuren-qs8-1061.test.ts`. `exports:controle` vangt een component dat
 *    terugvalt op `grey` niet, gemeten: hij bleef groen.
 */
describe.each(allePaletten())('%s', (_naam, u) => {
  const c = u.colors;

  it('punt 22: de voorbeeldtekst in een invoerveld haalt 4,5 op de vulling van het veld', () => {
    expect(contrastRatio(voorbeeldtekstKleur(c), c.panelDark)).toBeGreaterThanOrEqual(WCAG.AA_TEXT);
  });

  it('punt 23: tekst in de merkkleur haalt 4,5 op achtergrond en paneel', () => {
    for (const vlak of [c.bg, c.panel]) {
      expect(contrastRatio(accentTekstKleur(c), vlak)).toBeGreaterThanOrEqual(WCAG.AA_TEXT);
    }
  });

  it('punt 24: de tekst van de gevaarknop haalt 4,5 op zijn eigen vulling', () => {
    const g = knopkleuren(c, 'gevaar');
    expect(contrastRatio(g.tekst, g.achtergrond)).toBeGreaterThanOrEqual(WCAG.AA_TEXT);
  });

  it('punt 25: het label van de risicobadge haalt 4,5 op de vulling van de badge', () => {
    expect(contrastRatio(risicolabelKleur(c), c.panelDark)).toBeGreaterThanOrEqual(WCAG.AA_TEXT);
  });

  it('punt 28: de rand van een lege dag haalt 3:1 op de achtergrond en het paneel', () => {
    for (const vlak of [c.bg, c.panel]) {
      expect(contrastRatio(legeDagRand(c), vlak)).toBeGreaterThanOrEqual(WCAG.AA_LARGE);
    }
  });
});
