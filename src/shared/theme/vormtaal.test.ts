/**
 * De vormtaal van de Status Tracker in elk uiterlijk, donker en licht (QS8-897).
 *
 * De vorm (hoeken, schaduw, ruimte) is van de tracker, de kleur van het uiterlijk. Deze toets bouwt het thema zoals
 * de app het bouwt (`themeVoorKeuze`) voor alle zeven uiterlijken in beide modi, en legt vast dat de vorm in elk
 * ervan dezelfde is en de kleur niet meeverandert.
 *
 * IJKING — met de hand (14-12-2026):
 *   A  `shadowOpacity: 0.05` → `0.08` in `shadow.navyLight` → 'krijgt de schaduw van de tracker per modus' rood,
 *      alleen op de lichte rijen
 *   B  het veldlabel terug op `accentDim` (in de toets) → 'heeft een veldlabel' rood op C-avondgloed, C-pruim en
 *      C-koraal (donker): 4,19, 4,10 en 3,98
 */
import { describe, expect, it } from 'vitest';

import { contrastRatio } from './contrast';
import { themeVoorKeuze, STANDAARD_THEMAKEUZE, type Themakeuze } from './themes';
import { radius, space, vorm } from './tokens';
import { MODI, UITERLIJK_IDS, UITERLIJKEN } from './uiterlijken';

function keuzeVoor(id: string, modus: 'donker' | 'licht'): Themakeuze {
  const [stijl, variant] = id.split('-') as [string, string | undefined];
  return {
    ...STANDAARD_THEMAKEUZE,
    stijl: stijl.toLowerCase() as Themakeuze['stijl'],
    kleurvariant: (variant ?? 'geen') as Themakeuze['kleurvariant'],
    weergave: modus,
  };
}

const SCHADUW = {
  // `navy`: `0 4px 12px rgba(0,0,0,.3)`
  donker: { shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  // `navy-licht`, de dragende laag: `0 3px 10px rgba(30,30,40,.05)`
  licht: { shadowColor: '#1e1e28', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
} as const;

describe.each(UITERLIJK_IDS.flatMap((id) => MODI.map((m) => [id, m] as const)))('%s (%s)', (id, modus) => {
  const thema = themeVoorKeuze(keuzeVoor(id, modus), 'dark');

  it('is het uiterlijk dat gevraagd is, met zijn eigen kleuren', () => {
    expect(thema.uiterlijk).toBe(id);
    expect(thema.colors).toBe(UITERLIJKEN[id][modus].colors);
  });

  it('krijgt de schaduw van de tracker per modus', () => {
    expect(thema.shadow).toMatchObject(SCHADUW[modus]);
  });

  it('heeft een veldlabel (knop, 10,5px) dat 4,5 haalt op het paneel en de achtergrond', () => {
    expect(contrastRatio(thema.colors.knop, thema.colors.panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(thema.colors.knop, thema.colors.bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('de vorm zelf, gelijk voor elk uiterlijk', () => {
  it('heeft de hoeken 2, 3 en 4 en de pil', () => {
    expect(radius).toEqual({ sm: 2, base: 3, md: 4, pill: 999 });
    // QS8-1026: één hoek voor het blok en alles wat je aantikt of invult, en die hoek is die van het blok.
    expect(vorm).toEqual({ hoek: radius.md });
  });

  it('heeft de ruimte van de tracker: paneel 10/13, veld 6/10, kaart 9/12 en 11 tussen de blokken', () => {
    expect(space.paneel).toEqual({ paddingVertical: 10, paddingHorizontal: 13 });
    expect(space.veld).toEqual({ paddingVertical: 6, paddingHorizontal: 10 });
    expect(space.kaart).toEqual({ paddingVertical: 9, paddingHorizontal: 12 });
    expect(space.blokGap).toBe(11);
  });
});
