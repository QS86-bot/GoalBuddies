/**
 * De knop van de Status Tracker in elk uiterlijk, donker en licht (QS8-897).
 *
 * IJKING — met de hand (14-12-2026):
 *   A  `tekst: c.knop` → `tekst: c.accent` in de norm van `knop.ts` → 'haalt 4,5 voor de tekst' rood op B (licht), 3,37
 *   B  de dekking van de gevaarrand 0.45 → 0.5 → 'gevaar: rode tekst op panelDark, rand rood op 45%' rood
 *   C  `primair` een eigen vulling `c.knop` → 'tekenen primair, secundair en stil dezelfde knop' rood
 */
import { describe, expect, it } from 'vitest';

import { composite, contrastRatio, parseColor } from './contrast';
import { KNOPVARIANTEN, knopkleuren, knopmaat, metDekking } from './knop';
import { allePaletten } from './uiterlijken';

describe('metDekking', () => {
  it('zet een hex en een rgba op een dekking', () => {
    expect(metDekking('#ff3f1e', 0.45)).toBe('rgba(255,63,30,0.45)');
    expect(metDekking('rgba(10,20,30,0.5)', 0.5)).toBe('rgba(10,20,30,0.25)');
  });
});

describe.each(allePaletten())('%s', (_naam, p) => {
  const c = p.colors;

  it('tekenen primair, secundair en stil dezelfde knop: omlijnd, panelDark, geen gevulde knop', () => {
    const norm = knopkleuren(c, 'secundair');
    expect(knopkleuren(c, 'primair')).toEqual(norm);
    expect(knopkleuren(c, 'stil')).toEqual(norm);
    expect(norm).toEqual({ achtergrond: c.panelDark, rand: c.border, randActief: c.accent, achtergrondActief: c.panelDark, tekst: c.knop });
  });

  it('verandert bij hover of gekozen alleen de rand', () => {
    const k = knopkleuren(c, 'secundair');
    expect(k.achtergrondActief).toBe(k.achtergrond);
    expect(k.randActief).toBe(c.accent);
  });

  it('haalt 4,5 voor de tekst van de norm en de link', () => {
    expect(contrastRatio(knopkleuren(c, 'secundair').tekst, c.panelDark)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(knopkleuren(c, 'link').tekst, c.panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(knopkleuren(c, 'link').tekst, c.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('gevaar: rode tekst op panelDark, rand rood op 45%; bij hover rood op 12% en een volle rode rand', () => {
    const g = knopkleuren(c, 'gevaar');
    expect(g.tekst).toBe(c.red);
    expect(g.achtergrond).toBe(c.panelDark);
    expect(parseColor(g.rand)).toEqual({ ...parseColor(c.red), a: 0.45 });
    expect(parseColor(g.achtergrondActief)).toEqual({ ...parseColor(c.red), a: 0.12 });
    expect(g.randActief).toBe(c.red);
  });

  /**
   * ⚠️ Rood als tekst haalt onder donker geen 4,5, en dat is het besluit van QS8-743 en geen vergeten eis: de bodem
   *    komt uit `statusrood.test.ts` (4,3 donker, 4,5 licht). De tracker lost het op met een eigen `--bp-red-tekst`;
   *    hier blijven de kleuren van de uiterlijken (QS8-896). Bij hover legt de rode vulling van 12% het contrast nog
   *    wat lager; 3,8 is de gemeten bodem (14-12-2026, laagste: C-koraal donker 3,83) en mag niet zakken. Het is een
   *    voorbijgaande stand onder de muis, en de tekst is daar 12px; zie het beslisdocument.
   */
  it('gevaar haalt de bodem van het statusrood op het paneel, en de gemeten bodem bij hover', () => {
    const g = knopkleuren(c, 'gevaar');
    const donker = _naam.includes('donker');
    expect(contrastRatio(g.tekst, c.panel)).toBeGreaterThanOrEqual(donker ? 4.3 : 4.5);
    // QS8-1061 punt 24: in rust staat de knop op zijn eigen vulling, en daar haalt de tekst 4,5 in elk palet.
    expect(contrastRatio(g.tekst, g.achtergrond)).toBeGreaterThanOrEqual(4.5);
    const hover = composite(g.achtergrondActief, c.panel);
    expect(contrastRatio(g.tekst, `rgb(${hover.r},${hover.g},${hover.b})`)).toBeGreaterThanOrEqual(donker ? 3.8 : 4.5);
  });

  it('link: geen rand en geen vulling', () => {
    const l = knopkleuren(c, 'link');
    expect([l.achtergrond, l.rand, l.randActief]).toEqual(['transparent', 'transparent', 'transparent']);
  });
});

describe('de maten', () => {
  it('kent precies vijf varianten', () => {
    expect(KNOPVARIANTEN).toEqual(['primair', 'secundair', 'stil', 'gevaar', 'link']);
  });

  it('zijn die van .btn en .btn-link in de tracker', () => {
    expect(knopmaat.norm).toEqual({ fontSize: 12, lineHeight: 16, letterSpacing: 0.48, paddingVertical: 6, paddingHorizontal: 12, borderWidth: 1 });
    // De rand van een link is 1 en transparant: alleen zo is zijn focus te zien (zie `knop.ts`).
    expect(knopmaat.link).toMatchObject({ fontSize: 13, borderWidth: 1, paddingVertical: 0, paddingHorizontal: 0 });
  });
});
