import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';

/**
 * App installeren zichtbaar — QS8-915. De belofte is de keten, niet de onderdelen: de bron luistert vóór een
 * scherm opent, de knop hangt aan het aanbod, de uitleg wordt onthouden, en beide plekken zijn bereikbaar.
 *
 * IJKING — met de hand, 14-12-2026:
 *   A  `weergave === 'knop'` in InstallerenPaneel.tsx door `true` -> rood: 'de knop staat alleen bij een aanbod'
 *   B  `onthoudUitlegGezien(toestelopslag())` uit `sluit()` in Beginschermbanner.tsx -> rood: 'wegklikken wordt onthouden'
 *   C  `useEffect(() => vangInstallatieaanbod(), [])` uit app/_layout.tsx -> rood: 'de bron luistert vanaf het opstarten'
 *   D  `if (stand.geinstalleerd || draaitZelfstandig(omgeving))` in installatie.ts naar `if (false)` -> rood in installatie.test.ts
 *   E  `e.preventDefault()` uit installatiebron.ts -> rood in installatiebron.test.ts
 */
const bron = (pad: string) => zonderCommentaar(readFileSync(join(__dirname, '../..', pad), 'utf8'));

describe('App installeren is zichtbaar', () => {
  it('de bron luistert vanaf het opstarten en niet pas als Instellingen opent', () => {
    expect(bron('app/_layout.tsx')).toMatch(/useEffect\(\(\) => vangInstallatieaanbod\(\), \[\]\)/);
  });

  it('de knop staat alleen bij een aanbod van de browser', () => {
    expect(bron('src/schermen/instellingen/InstallerenPaneel.tsx')).toMatch(/weergave === 'knop'/);
  });

  it('de iPhone-uitleg komt alleen op iOS-Safari, alleen als hij nog niet gezien is, en wegklikken wordt onthouden', () => {
    const banner = bron('src/schermen/vandaag/Beginschermbanner.tsx');
    expect(banner).toMatch(/weergave !== 'ios-uitleg'/);
    expect(banner).toMatch(/uitlegGezien\(toestelopslag\(\)\)/);
    expect(banner).toMatch(/onthoudUitlegGezien\(toestelopslag\(\)\)/);
  });

  it('beide plekken zijn bereikbaar: de banner op Vandaag, het onderdeel in Instellingen', () => {
    // Sinds QS8-1062 gaat de banner via de ene promotieplek van Vandaag.
    expect(bron('app/(tabs)/index.tsx')).toMatch(/<Promotiekaart\b/);
    expect(bron('src/schermen/vandaag/Promotiekaart.tsx')).toMatch(/useBeginschermbanner\(\)/);
    expect(bron('src/schermen/instellingen/Instellingenscherm.tsx')).toMatch(/<InstallerenPaneel\b/);
  });

  it('elke tekst bestaat in beide talen en bevat geen emoji', () => {
    const sleutels = Object.keys(nl).filter((k) => k.startsWith('installeren.') || k.startsWith('instellingen.installeren_'));
    // Elf sinds QS8-1069: `installeren.titel` is weg, met de dubbele kop op de kaart (besluit Quinten 24-12-2026).
    expect(sleutels.length).toBeGreaterThanOrEqual(11);
    for (const k of sleutels) {
      for (const cat of [nl, en] as Record<string, string>[]) {
        expect(cat[k], k).toBeTruthy();
        expect(cat[k], k).not.toMatch(/\p{Extended_Pictographic}/u);
      }
    }
  });
});
