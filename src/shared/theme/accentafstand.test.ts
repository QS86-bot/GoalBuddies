import { describe, expect, it } from 'vitest';

import { contrastRatio, WCAG } from './contrast';
import { kleurafstand, MIN_AFSTAND } from './kleurafstand';
import { MODI, UITERLIJK_IDS, UITERLIJKEN, allePaletten } from './uiterlijken';

/**
 * K60 (QS8-1064, besluit Quinten 24-12-2026): **zeven uiterlijken die je uit elkaar houdt.** Tot dit issue had A
 * donker hetzelfde accent als C Baai (`#22d3ee`, afstand 0,0), en lagen Avondgloed en Pruim op 6,8. Zelfde vorm
 * als de heldentoets (`heldkleuren.test.ts`): de onderlinge afstand is een bodem en geen smaak.
 *
 * ⚠️ Per modus, want een gebruiker vergelijkt A donker met Baai donker en nooit met Baai licht.
 *
 * IJKING, met de hand, 24-12-2026:
 * - `aDonker.accent` terug op `#22d3ee` → 'donker: A tegen C-baai' rood met 0,0.
 * - `pruimLicht.accent` terug op `#8020d0` → 'licht: C-avondgloed tegen C-pruim' rood met 7,0.
 */
describe.each(MODI)('de accenten in %s', (modus) => {
  const paren = UITERLIJK_IDS.flatMap((a, i) => UITERLIJK_IDS.slice(i + 1).map((b) => [a, b] as const));

  it.each(paren)('houdt %s en %s uit elkaar', (a, b) => {
    const ka = UITERLIJKEN[a][modus].colors.accent;
    const kb = UITERLIJKEN[b][modus].colors.accent;
    expect(kleurafstand(ka, kb), `${modus}: ${a} tegen ${b} (${ka}, ${kb})`).toBeGreaterThanOrEqual(MIN_AFSTAND);
  });
});

/**
 * K56 (QS8-1064): de rand van een invoerveld haalt 3:1 tegen elke ondergrond waarop een veld staat, in elk palet.
 *
 * IJKING, met de hand, 24-12-2026: `navy.veldRand` op `navy.border` (`rgba(255,255,255,0.09)`) → 'B (donker)' rood
 * met 1,28.
 */
describe.each(allePaletten())('de veldrand in %s', (naam, { colors }) => {
  it('haalt 3:1 tegen bg, panel en panelDark', () => {
    for (const grond of [colors.bg, colors.panel, colors.panelDark]) {
      expect(contrastRatio(colors.veldRand, grond), `${naam}: ${colors.veldRand} op ${grond}`).toBeGreaterThanOrEqual(WCAG.AA_LARGE);
    }
  });
});

it('meet zeven uiterlijken', () => {
  expect(UITERLIJK_IDS).toHaveLength(7);
});
