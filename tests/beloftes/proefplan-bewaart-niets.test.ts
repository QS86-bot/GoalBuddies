import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { magSpraak } from '../../src/shared/ui/spraakveld';
import { zonderCommentaar } from '../../scripts/schermingang-controle.mjs';

const WORTEL = join(__dirname, '..', '..');
const BESTANDEN = [
  'src/modules/goals/proefplan.ts',
  'src/schermen/proefplan/Proefplanscherm.tsx',
  'src/schermen/proefplan/index.ts',
  'app/proefplan.tsx',
];

/**
 * De gratis proeftool bewaart en verstuurt niets — QS8-937.
 *
 * ⚠️ **De belofte is een eigenschap van het geheel:** geen netwerk, geen opslag,
 *    geen AI, en wat de bezoeker typt komt nergens in een URL. Een test op de
 *    planfunctie alleen ziet niet of het scherm eromheen stiekem iets wegschrijft.
 *    Vandaar een scan op de bron van elk bestand van de tool, met commentaar
 *    eruit (anders matcht de uitleg hierboven zichzelf).
 *
 * ⚠️ **Wat dit niet ziet:** een hook in `src/shared` die zelf opslaat, of wat de
 *    app-schil eromheen doet (sessie, service worker, Sentry). Er is geen
 *    renderer in dit project, dus geen test die het scherm opent; die grens staat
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

describe('de proeftool bewaart en verstuurt niets', () => {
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

  it('stuurt de CTA alleen naar de constante aanmeldroute of de app, nooit met invoer', () => {
    const bron = zonderCommentaar(
      readFileSync(join(WORTEL, 'src/schermen/proefplan/Proefplanscherm.tsx'), 'utf8'),
    );
    const pushes = [...bron.matchAll(/router\.push\(([^)]*)\)/g)].map((m) => m[1] ?? '');
    expect(pushes.length).toBe(1);
    expect(pushes[0]).toMatch(/ROUTE_AANMELDEN/);
    // Na het weghalen van de twee vaste bestemmingen mag er geen invoer-state meer in staan.
    const rest = (pushes[0] ?? '').replace('ROUTE_AANMELDEN', '').replace("'/doel/plan'", '');
    expect(rest).not.toMatch(/\b(doel|dagen|drukte|ervaring)\b|\$\{|`/);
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
