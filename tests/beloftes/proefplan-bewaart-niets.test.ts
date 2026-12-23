import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { magSpraak } from '../../src/shared/ui/spraakveld';
import { zonderCommentaar } from '../../scripts/schermingang-controle.mjs';

const WORTEL = join(__dirname, '..', '..');
const BESTANDEN = [
  'src/modules/goals/proefplan.ts',
  'src/schermen/proefplan/Proefplanscherm.tsx',
  'src/schermen/proefplan/Weken.tsx',
  'src/schermen/proefplan/index.ts',
  'app/proefplan.tsx',
];

/** De enige uitgang: hier zit de bewaarknop (QS8-952). */
const UITGANG = 'src/schermen/proefplan/Meenemen.tsx';

/**
 * De gratis proeftool bewaart en verstuurt niets tot de bezoeker op de bewaarknop tikt — QS8-937, QS8-952.
 *
 * ⚠️ **Wat er bij die tik gebeurt staat in `tests/render/proefplan-meenemen.test.ts`**, met een echt scherm. Hier staat
 *    dat er buiten `Meenemen.tsx` geen tweede uitgang is, en dat ook die niets op het toestel of in een adres zet.
 *
 * ⚠️ **De belofte is een eigenschap van het geheel:** geen netwerk, geen opslag,
 *    geen AI, en wat de bezoeker typt komt nergens in een URL. Een test op de
 *    planfunctie alleen ziet niet of het scherm eromheen stiekem iets wegschrijft.
 *    Vandaar een scan op de bron van elk bestand van de tool, met commentaar
 *    eruit (anders matcht de uitleg hierboven zichzelf).
 *
 * ⚠️ **Wat dit niet ziet:** een hook in `src/shared` die zelf opslaat, of wat de
 *    app-schil eromheen doet (sessie, service worker, Sentry). Die grens staat
 *    in `docs/decisions/2026-12-21-een-publieke-route-zonder-opslag.md`.
 */
const VERBODEN: readonly (readonly [string, RegExp])[] = [
  ['fetch', /\bfetch\s*\(/],
  ['XMLHttpRequest', /XMLHttpRequest/],
  ['localStorage', /localStorage/],
  ['sessionStorage', /sessionStorage/],
  ['cookie', /document\.cookie/],
  ['indexedDB', /indexedDB/],
  ['AsyncStorage', /AsyncStorage/],
  ['SecureStore', /SecureStore/],
  ['supabase', /supabase/i],
  ['AI-module', /modules\/ai\b/],
  ['foutmelding', /reportError|captureException|Sentry/],
  ['queryparameters lezen', /useLocalSearchParams|useGlobalSearchParams/],
  ['Linking', /\bLinking\b/],
  ['navigatie met template', /router\.(push|replace|navigate)\s*\(\s*`/],
  ['navigatie met pathname', /pathname\s*:/],
];

describe('de proeftool bewaart en verstuurt niets buiten de bewaarknop', () => {
  it('vindt elk bestand van de tool', () => {
    for (const b of BESTANDEN) expect(readFileSync(join(WORTEL, b), 'utf8').length).toBeGreaterThan(50);
  });

  for (const [naam, patroon] of VERBODEN) {
    it(`bevat geen ${naam}`, () => {
      for (const b of BESTANDEN) {
        const bron = zonderCommentaar(readFileSync(join(WORTEL, b), 'utf8'));
        expect(patroon.test(bron), `${b} bevat ${naam}`).toBe(false);
      }
    });
  }

  const lees = (pad: string) => zonderCommentaar(readFileSync(join(WORTEL, pad), 'utf8'));
  const pushes = (pad: string) => [...lees(pad).matchAll(/router\.\w+\(([^)]*)\)/g)].map((m) => m[1]);

  it('navigeert alleen naar een vaste bestemming, nooit met invoer', () => {
    expect(pushes('src/schermen/proefplan/Proefplanscherm.tsx')).toEqual(["'/doel/plan'"]);
    expect(pushes(UITGANG)).toEqual(['ROUTE_AANMELDEN', 'ROUTE_AANMELDEN']);
  });

  it('roept het bewaren op één plek aan, en die zet niets op het toestel', () => {
    for (const b of BESTANDEN) expect(lees(b), b).not.toMatch(/bewaarProefplan\s*\(/);
    expect(lees(UITGANG).match(/bewaarProefplan\s*\(/g)).toHaveLength(1);
    const TOESTEL = VERBODEN.filter(([naam]) => !['supabase', 'foutmelding'].includes(naam));
    for (const pad of [UITGANG, 'src/modules/goals/proefplan-mee.ts']) {
      for (const [naam, patroon] of TOESTEL) expect(patroon.test(lees(pad)), `${pad} bevat ${naam}`).toBe(false);
    }
  });

  it('sluit de microfoon uit op het doelveld (een opname gaat in Chrome naar de browsermaker)', () => {
    const bron = zonderCommentaar(
      readFileSync(join(WORTEL, 'src/schermen/proefplan/Proefplanscherm.tsx'), 'utf8'),
    );
    const velden = [...bron.matchAll(/<Field\b[\s\S]*?\/>/g)].map((m) => m[0]);
    expect(velden.length).toBeGreaterThan(0);
    for (const veld of velden) expect(veld).toMatch(/\bzonderSpraak\b/);
    expect(magSpraak({ onChangeText: () => undefined, zonderSpraak: true })).toBe(false);
    expect(magSpraak({ onChangeText: () => undefined })).toBe(true);
  });
});
