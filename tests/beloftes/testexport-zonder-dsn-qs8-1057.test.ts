import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { sleutelUit, standaardDsnUit } from '../../scripts/dsn-controle.mjs';
import config from '../../vitest.config.mjs';
import { bestandenMetDsn, dsnReden, HERBOUW } from '../browser/dsn';
import setup from '../browser/globaal';
import { zoekExport } from '../browser/nep-app';

/**
 * Een testexport draagt geen Sentry-DSN, en een export die er toch een draagt wordt niet geladen — QS8-1057.
 *
 * ⚠️ De naad: de workflow bouwt met een lege DSN, de groep `browser` wordt rood op een genoemde export
 *    met DSN, en elke export-opzoeking weigert hem ook als niemand hem noemde.
 *
 * Met de hand gebroken (23-12-2026), één mutatie per grendel:
 *   - `EXPO_PUBLIC_SENTRY_DSN: ''` uit `browsertest.yml` → alleen "de workflow bouwt" rood;
 *   - `globalSetup` uit de groep `browser` → alleen "de groep browser draait de controle" rood;
 *   - de sleutel niet meer zoeken → "de standaardsleutel", "de setup werpt" en "zoekExport weigert" rood;
 *   - het DSN-patroon weg → "een eigen DSN" rood;
 *   - `_EXPORT`-mappen niet meer meenemen in de setup → "de setup werpt" rood;
 *   - `reden ??= dsnReden(map)` uit `zoekExport` → "zoekExport weigert" en "elke eigen opzoeking" rood;
 *   - `dsnReden(EXPORT)` uit `tabbladen.test.ts` → "elke eigen opzoeking" rood.
 */

const WORTEL = join(import.meta.dirname, '..', '..');
const ENV_BRON = readFileSync(join(WORTEL, 'src', 'lib', 'env.ts'), 'utf8');
const SLEUTEL = sleutelUit(standaardDsnUit(ENV_BRON))!;

const tijdelijk = mkdtempSync(join(tmpdir(), 'testexport-'));
afterAll(() => rmSync(tijdelijk, { recursive: true, force: true }));

function exportMap(naam: string, inhoud: string): string {
  const map = join(tijdelijk, naam);
  mkdirSync(join(map, '_expo'), { recursive: true });
  // Een map die op `.js` eindigt mag de controle niet laten struikelen.
  mkdirSync(join(map, 'vreemd.js'), { recursive: true });
  writeFileSync(join(map, '_expo', 'entry.js'), inhoud);
  writeFileSync(join(map, 'index.html'), '<html></html>');
  return map;
}

describe('de browsertest en de Sentry-DSN', () => {
  it('vindt de standaardsleutel, en laat een lege export en een ontbrekende map met rust', () => {
    const met = exportMap('met', `var k="${SLEUTEL}"`);

    expect(SLEUTEL).toMatch(/^[0-9a-f]{32}$/);
    expect(bestandenMetDsn(met)).toEqual([join(met, '_expo', 'entry.js')]);
    expect(bestandenMetDsn(exportMap('zonder', 'var d="",u="https://docs.sentry.io/1"'))).toEqual([]);
    expect(bestandenMetDsn(join(tijdelijk, 'bestaat-niet'))).toEqual([]);
  });

  it('vindt ook een eigen DSN van een ander project', () => {
    const eigen = exportMap('eigen', `var d="https://${'a1'.repeat(16)}@o1.ingest.de.sentry.io/42"`);

    expect(bestandenMetDsn(eigen)).toHaveLength(1);
  });

  it('werpt als de constante niet meer te vinden is', () => {
    expect(() => bestandenMetDsn(tijdelijk, 'const ANDERS = 1;')).toThrow(/STANDAARD_SENTRY_DSN/);
  });

  it('de setup werpt op een genoemde export met de sleutel, met een opdracht die de cache leegt', () => {
    process.env.PROEF_EXPORT = exportMap('genoemd', SLEUTEL);
    try {
      expect(() => setup()).toThrow(/Sentry-DSN staat in een testexport/);
      expect(HERBOUW).toContain('--clear && node scripts/sw-lijst.mjs dist');
    } finally {
      delete process.env.PROEF_EXPORT;
    }
  });

  it('zoekExport weigert een export met de sleutel', () => {
    const met = exportMap('zoek', SLEUTEL);

    expect(dsnReden(met)).toContain('Sentry-DSN');
    expect(() => zoekExport('PROEF_EXPORT', met)).toThrow(/Sentry-DSN/);
    expect(zoekExport('PROEF_EXPORT', exportMap('schoon', ''))).toBe(join(tijdelijk, 'schoon'));
  });

  it('elke eigen opzoeking van een export vraagt naar de DSN', () => {
    const map = join(WORTEL, 'tests', 'browser');
    const eigen = readdirSync(map)
      .filter((naam) => naam.endsWith('.ts'))
      .map((naam) => ({ naam, bron: readFileSync(join(map, naam), 'utf8') }))
      .filter(({ bron }) => bron.includes('bouwIsOuderDanBron('));

    expect(eigen.length).toBeGreaterThanOrEqual(5);
    expect(eigen.filter(({ bron }) => !/reden \?\??=? ?.*dsnReden\(/.test(bron)).map(({ naam }) => naam)).toEqual([]);
  });

  it('de groep browser draait de controle', () => {
    const projecten = (config.test?.projects ?? []) as { test?: { name?: string; globalSetup?: string[] } }[];
    const browser = projecten.find((p) => p.test?.name === 'browser');

    expect(browser?.test?.globalSetup).toContain('tests/browser/globaal.ts');
  });

  it('de workflow bouwt de export voor de browsertest met een lege DSN, en nergens anders', () => {
    const yml = readFileSync(join(WORTEL, '.github', 'workflows', 'browsertest.yml'), 'utf8');
    const bouw = yml.split(/\n {6}- /).filter((s) => /^\s*run: npm run build$/m.test(s));

    expect(bouw).toHaveLength(1);
    expect(bouw[0]).toMatch(/^\s*EXPO_PUBLIC_SENTRY_DSN: ''$/m);
    expect(yml.split('\n').filter((r) => !r.trim().startsWith('#') && r.includes('expo export'))).toEqual([]);
  });
});
