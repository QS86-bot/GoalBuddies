#!/usr/bin/env node
/**
 * Bewaakt dat elke schakelaar via `Schakelregel` loopt — QS8-1030.
 *
 * ⚠️ **Waarom dit een controle is en geen afspraak.** Quinten wil elke schakelaar uiterst rechts in zijn blok, op de
 *    regel van zijn tekst. 📏 Gemeten op 23-12-2026: van zeven schakelaars op `main` en de open takken stonden er
 *    twee boven of onder hun tekst (toestemming per groep in #957, Niet porren in #1035). Elk scherm bouwde zijn eigen
 *    rij, en twee keer is dat anders gedaan. `Schakelregel` legt de rij één keer vast. Deze controle maakt dat de
 *    enige weg.
 *
 * Wat een losse schakelaar is, buiten de vrijgestelde bestanden hieronder:
 *   - een `<Schakelaar`-tag, of een import van `Schakelaar`;
 *   - `Switch` uit `react-native`, als import of als `<Switch`-tag;
 *   - een eigen schakelaar: `accessibilityRole="switch"` of `role="switch"`.
 *
 * ⚠️ Testbestanden tellen niet mee: een test mag de kale schakelaar renderen om hem te meten.
 *
 * Draaien: `npm run schakelaar:controle`. Hoort mee in de poort en in CI.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));

/** De bestanden die de kale schakelaar mogen noemen, elk met de reden. Smal bedoeld. */
export const VRIJGESTELD = new Map([
  ['src/shared/ui/Schakelaar.tsx', 'de schakelaar zelf'],
  ['src/shared/ui/Schakelregel.tsx', 'de enige rij die hem tekent'],
  ['src/shared/ui/index.ts', 'de export; wie hem importeert valt onder de controle'],
]);

const VORMEN = [
  { soort: 'tag <Schakelaar>', patroon: /<Schakelaar\b/ },
  { soort: 'import van Schakelaar', patroon: /\bimport\s*(?:type\s*)?\{[^}]*(?<![\w$])Schakelaar(?![\w$])[^}]*\}\s*from/ },
  { soort: 'Switch uit react-native', patroon: /\bimport\s*\{[^}]*(?<![\w$])Switch(?![\w$])[^}]*\}\s*from\s*['"]react-native['"]/ },
  { soort: 'tag <Switch>', patroon: /<Switch\b/ },
  { soort: 'eigen schakelaar (rol switch)', patroon: /(?:accessibilityRole|role)\s*=\s*\{?\s*['"]switch['"]/ },
];

/** Hoort dit pad bij de app-code die deze controle leest? */
export function telt(pad) {
  if (!/^(app|src)\//.test(pad)) return false;
  if (!/\.(ts|tsx)$/.test(pad)) return false;
  return !/\.test\.(ts|tsx)$/.test(pad);
}

/**
 * De losse schakelaars in één bestand.
 *
 * ⚠️ Geëxporteerd zodat hij te ijken is: een controle die je niet kunt voeden, kun je niet ijken.
 *
 * @param {string} pad repo-pad met `/`
 * @param {string} bron de inhoud
 * @returns {{ pad: string, regel: number, soort: string }[]}
 */
export function losseSchakelaars(pad, bron) {
  if (VRIJGESTELD.has(pad) || !telt(pad)) return [];
  const vondsten = [];
  for (const { soort, patroon } of VORMEN) {
    const m = new RegExp(patroon.source, 'g').exec(bron);
    if (m) vondsten.push({ pad, regel: bron.slice(0, m.index).split('\n').length, soort });
  }
  return vondsten;
}

function trackedPaden() {
  const uit = execFileSync('git', ['ls-files', '-z', 'app', 'src'], { cwd: WORTEL, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return uit.split('\0').filter(Boolean);
}

function main() {
  const paden = trackedPaden().filter(telt);
  const vondsten = paden.flatMap((p) => losseSchakelaars(p, readFileSync(join(WORTEL, p), 'utf8')));
  if (vondsten.length === 0) {
    console.log(`✓ schakelaar: elke schakelaar loopt via Schakelregel (${paden.length} bestanden gelezen).`);
    return 0;
  }
  console.error(`✗ schakelaar: ${vondsten.length} losse schakelaar(s) buiten Schakelregel.`);
  for (const v of vondsten) console.error(`    ${v.pad}:${v.regel}  ${v.soort}`);
  console.error('  Gebruik <Schakelregel> uit @/shared/ui: de schakelaar staat dan rechts, op de eerste regel van zijn tekst.');
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main());
}
