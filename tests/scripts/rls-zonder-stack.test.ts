/**
 * QS8-918 — de stap die de database-vrije tests uit `tests/rls/` ook zonder stack draait.
 *
 * De belofte is dat een bronbelofte in zo'n bestand de lokale poort rood maakt, en dat de stap nooit een database
 * kan bereiken. Beide staan hier op de naad: de indeling van de uitslag (`beoordeel`) en de omgeving van het kind
 * (`schoneOmgeving`), plus de bedrading in `poort.mjs` en `package.json`.
 *
 * IJKING — met de hand, 16-12-2026:
 *   A  de zin `beheer.bewijs_wijzigen` uit `BeheerFormulier.tsx` halen -> `npm run rls:zonderstack` exitcode 1 met
 *      "1 test(s) rood" (`tests/rls/bewijsbijschrift.test.ts`)
 *   B  `describe.skipIf(!beschikbaar)` om de bronlezende test van `bewijsbijschrift` -> "er draaien 30 ... en er zijn er
 *      31 gemeten" (de ondergrens)
 *   C  `'RLS zonder stack'` uit `STAPPEN` halen -> 'de poort draait de database-vrije rls-tests' rood
 *
 * IJKING — met de hand, 22-12-2026 (QS8-993), met een draaiende lokale stack:
 *   D  `uit.PGHOST = GEEN_DATABASE` weghalen -> de stap bereikt de stack en breekt af op de limiet
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { STAPPEN } from '../../scripts/poort.mjs';
import { psqlDoelFout } from '../rls/psql-stack';
import { GEEN_DATABASE, ONDERGRENS, beoordeel, schoneOmgeving, zonderUitslag } from '../../scripts/rls-zonder-stack.mjs';

const rij = (status: string) => ({ status });
const bestand = (...statussen: string[]) => ({ assertionResults: statussen.map(rij) });

describe('beoordeel', () => {
  it('is groen met precies de ondergrens aan geslaagde tests, en de rest overgeslagen telt niet mee', () => {
    const json = { testResults: [bestand(...Array<string>(ONDERGRENS).fill('passed')), bestand('skipped', 'skipped')] };
    expect(beoordeel(json)).toMatchObject({ oordeel: 'groen', gedraaid: ONDERGRENS, overgeslagen: 2, bestanden: 1 });
  });

  it('is rood zodra één test faalt, ook met genoeg geslaagde', () => {
    const json = { testResults: [bestand(...Array<string>(ONDERGRENS).fill('passed'), 'failed')] };
    expect(beoordeel(json)).toMatchObject({ oordeel: 'rood', rood: 1 });
  });

  it('is rood als er minder dan de ondergrens draaien: een stil geskipte test is geen groene test', () => {
    const json = { testResults: [bestand(...Array<string>(ONDERGRENS - 1).fill('passed'), 'skipped')] };
    const uitslag = beoordeel(json);
    expect(uitslag.oordeel).toBe('rood');
    expect(uitslag.reden).toMatch(/stil over of is verdwenen/);
  });

  it('is rood bij nul tests: een lege uitslag is geen groene', () => {
    expect(beoordeel({ testResults: [] }).oordeel).toBe('rood');
    expect(beoordeel({}).oordeel).toBe('rood');
  });
});

describe('schoneOmgeving', () => {
  const bron = {
    PATH: '/usr/bin',
    HOME: '/root',
    RLS_DOEL: 'productie',
    RLS_TEST_ALLOW_PROD: '1',
    SUPABASE_SERVICE_ROLE_KEY: 'geheim',
    EXPO_PUBLIC_SUPABASE_URL: 'https://x.supabase.co',
    DATABASE_URL: 'postgres://x',
    PGPASSWORD: 'x',
    PSQL_HOST: 'x',
  };

  it('haalt elk doel en elke sleutel weg, en laat PATH en HOME staan', () => {
    const uit = schoneOmgeving(bron);
    expect(Object.keys(uit).sort()).toEqual(['GOALBUDDIES_DOTENV', 'HOME', 'PATH', 'PGHOST']);
  });

  it('wijst psql naar een socketmap die niet bestaat, en niet naar de standaard van de lokale stack (QS8-993)', () => {
    const uit = schoneOmgeving(bron);
    expect(uit.PGHOST).toBe(GEEN_DATABASE);
    expect(existsSync(GEEN_DATABASE)).toBe(false);
    // Het productieslot van het psql-pad moet dit doorlaten, anders werpen de tests in plaats van over te slaan.
    expect(psqlDoelFout({ ...uit, NODE_ENV: 'test' })).toBeNull();
  });

  it('laadt .env niet: GOALBUDDIES_DOTENV wijst naar een bestand dat niet bestaat', () => {
    const uit = schoneOmgeving(bron);
    expect(() => readFileSync(uit.GOALBUDDIES_DOTENV ?? '')).toThrow();
  });
});

describe('zonderUitslag', () => {
  it('noemt de tijdslimiet als die afging, en anders niet', () => {
    expect(zonderUitslag(Object.assign(new Error('x'), { code: 'ETIMEDOUT' }))).toMatch(/tijdslimiet van 300 s/);
    expect(zonderUitslag(undefined)).toBe('vitest leverde geen uitslag op.');
  });
});

describe('de bedrading', () => {
  const pakket = JSON.parse(readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8')) as {
    scripts: Record<string, string>;
  };

  it('de poort draait de database-vrije rls-tests vóór de volledige rls-suite', () => {
    const namen = STAPPEN.map((s: { naam: string }) => s.naam);
    expect(namen).toContain('RLS zonder stack');
    expect(namen.indexOf('RLS zonder stack')).toBeLessThan(namen.indexOf('RLS-suite'));
  });

  it('de stap heet niet database: ze is nooit ongemeten', () => {
    const stap = STAPPEN.find((s: { naam: string }) => s.naam === 'RLS zonder stack');
    expect(stap?.database).not.toBe(true);
    expect(pakket.scripts['rls:zonderstack']).toBe('node scripts/rls-zonder-stack.mjs');
  });
});
