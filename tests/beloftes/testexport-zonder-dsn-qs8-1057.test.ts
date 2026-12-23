import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { sleutelUit, standaardDsnUit } from '../../scripts/dsn-controle.mjs';
import config from '../../vitest.config.mjs';
import setup, { exportsMetDsn, testexports } from '../browser/globaal';

/**
 * Een testexport draagt nooit de Sentry-DSN — QS8-1057.
 *
 * ⚠️ De naad heeft drie stukken en elk heeft zijn toets: de workflow bouwt met een lege DSN, de
 *    controle wordt rood op een export mét de sleutel, en de groep `browser` draait die controle.
 *
 * Met de hand gebroken (23-12-2026), één mutatie per grendel:
 *   - `EXPO_PUBLIC_SENTRY_DSN: ''` uit `browsertest.yml` → alleen "de workflow bouwt" rood;
 *   - `globalSetup` uit de groep `browser` → alleen "de groep browser draait de controle" rood;
 *   - `bestandenMetSleutel` geeft altijd `[]` → "vindt de sleutel" en "de setup werpt" rood;
 *   - `_EXPORT`-mappen niet meer meenemen → "kiest de genoemde mappen" en "de setup werpt" rood.
 */

const WORTEL = join(import.meta.dirname, '..', '..');
const ENV_BRON = readFileSync(join(WORTEL, 'src', 'lib', 'env.ts'), 'utf8');
const SLEUTEL = sleutelUit(standaardDsnUit(ENV_BRON))!;

const tijdelijk = mkdtempSync(join(tmpdir(), 'testexport-'));
afterAll(() => rmSync(tijdelijk, { recursive: true, force: true }));

function exportMap(naam: string, inhoud: string): string {
  const map = join(tijdelijk, naam);
  mkdirSync(join(map, '_expo'), { recursive: true });
  writeFileSync(join(map, '_expo', 'entry.js'), inhoud);
  return map;
}

describe('de browsertest en de Sentry-DSN', () => {
  it('vindt de sleutel in een export, en laat een lege export met rust', () => {
    const met = exportMap('met', `var d="https://${SLEUTEL}@ingest.example/1"`);
    const zonder = exportMap('zonder', 'var d=""');

    expect(SLEUTEL).toMatch(/^[0-9a-f]{32}$/);
    expect(exportsMetDsn([met, zonder, join(tijdelijk, 'bestaat-niet')], ENV_BRON)).toEqual([
      join(met, '_expo', 'entry.js'),
    ]);
  });

  it('werpt als de constante niet meer te vinden is', () => {
    expect(() => exportsMetDsn([], 'const ANDERS = 1;')).toThrow(/STANDAARD_SENTRY_DSN/);
  });

  it('kiest de genoemde mappen, ook buiten dist', () => {
    const uit = testexports({ MENU_EXPORT: '/x/een', OFFLINE_EXPORT: '/x/twee', PAD: '/x/drie' }, tijdelijk);

    expect(uit).toEqual(['/x/een', '/x/twee']);
  });

  it('de setup werpt op een genoemde export met de sleutel', () => {
    const met = exportMap('genoemd', SLEUTEL);
    process.env.PROEF_EXPORT = met;
    try {
      expect(() => setup()).toThrow(/Sentry-DSN staat in een testexport/);
    } finally {
      delete process.env.PROEF_EXPORT;
    }
  });

  it('de groep browser draait de controle', () => {
    const projecten = (config.test?.projects ?? []) as { test?: { name?: string; globalSetup?: string[] } }[];
    const browser = projecten.find((p) => p.test?.name === 'browser');

    expect(browser?.test?.globalSetup).toContain('tests/browser/globaal.ts');
  });

  it('de workflow bouwt de export voor de browsertest met een lege DSN', () => {
    const stappen = readFileSync(join(WORTEL, '.github', 'workflows', 'browsertest.yml'), 'utf8').split(/\n {6}- /);
    const bouw = stappen.filter((s) => /^\s*run: npm run build$/m.test(s));

    expect(bouw).toHaveLength(1);
    expect(bouw[0]).toMatch(/^\s*EXPO_PUBLIC_SENTRY_DSN: ''$/m);
  });
});
