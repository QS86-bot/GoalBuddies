#!/usr/bin/env node
/**
 * rls-zonder-stack — de tests in `tests/rls/` die geen database nodig hebben, ook zonder stack (QS8-918).
 *
 * ⚠️ **Waarom dit bestaat.** De poort draaide `npm test` (alleen de unit-groep) en de rls-groep uitsluitend met een
 *    stack (`rls:lokaal`). Zonder stack telde de poort de hele groep als *ongemeten* en liet dus ook de tests lopen die
 *    niets met een database te maken hebben. 📏 Zo was #934 lokaal niet rood en in CI wel: `bewijsbijschrift.test.ts`
 *    leest alleen bronbestanden en stond toch in `tests/rls/`. Gemeten op 16-12-2026: **262** bestanden, waarvan er
 *    **6** zonder stack tests draaien (**31** tests: `harness`, `jwt`, en een deel van `bewijsbijschrift`,
 *    `hero-key-draagt-de-trigger`, `naamnormalisatie` en `organisatie-aanmaken`); de overige **256** slaan zich
 *    volledig over. Keuze en afweging: `docs/decisions/2026-12-16-de-poort-draait-de-database-vrije-rls-tests.md`.
 *
 * ⚠️ **De omgeving is schoon, met opzet.** `RLS_DOEL` en `RLS_TEST_ALLOW_PROD` zijn weg, elke Supabase-sleutel ook,
 *    `.env` wordt niet geladen (`GOALBUDDIES_DOTENV` wijst naar een bestand dat niet bestaat) en `PGHOST` wijst naar een
 *    socketmap die niet bestaat. Dit script kan dus nooit een database bereiken, en `tests/rls/doel.ts` weigert ook niet op "sleutels zonder doel" (QS8-702): er zijn geen
 *    sleutels. Een test die zonder stack tóch een database nodig heeft, slaat zich over (`stackBeschikbaarOfFaal()` zwijgt
 *    zonder `RLS_DOEL`) en telt hier niet mee.
 *
 * ⚠️⚠️ **Weghalen van de `PG*`-variabelen is niet genoeg (QS8-993).** De psql-tests vallen dan terug op hun eigen
 *    standaard, `127.0.0.1:5433`, en dat is de lokale stack. Draaide die, dan liepen ruim 900 databasetests hier mee:
 *    de stap deed er 285 s of langer over en viel om op zijn eigen limiet, terwijl er niets mis was. Zonder stack duurt
 *    hij 67 s (gemeten 22-12-2026, vier cores, 31 tests). Die databasetests horen bij de stap `RLS-suite`; hier liepen
 *    ze dubbel. Uitleg in `docs/decisions/2026-12-22-de-stap-zonder-stack-bereikte-de-stack.md`.
 *
 * ⚠️ **De limiet van 300 s blijft**, met ruim vier keer de gemeten duur aan ruimte. Gaat hij weer af, meet dan eerst of
 *    de stap een database bereikt (het aantal gedraaide tests staat in de uitvoer) vóór je hem verruimt.
 *
 * ⚠️ **Een ondergrens en geen vinkje.** Zonder getal is "0 tests, 0 rood" groen: een test die stil is gaan skippen, of
 *    een bestand dat verhuisd is, laat de stap leeg draaien. `ONDERGRENS` is het aantal dat gemeten is; de stap wordt
 *    rood als er minder draaien. Er mogen er wel meer bij komen: dan is het getal alleen een bodem. Verlaag hem nooit
 *    zonder reden in het commit-bericht.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));

/** Het aantal database-vrije tests in `tests/rls/` op 16-12-2026 (QS8-918). Alleen een bodem. */
export const ONDERGRENS = 31;

/** Na hoeveel tijd de stap wordt afgebroken. Zie de kop voor de meting. */
export const LIMIET_MS = 300_000;

/** Een socketmap die niet bestaat: een lokaal doel (QS8-703) waar niets luistert. */
export const GEEN_DATABASE = '/nonexistent/goalbuddies-geen-database';

/** Welke omgevingsvariabelen een database of een doel kunnen aanwijzen. */
const DOELVARIABELEN = /^(?:RLS_DOEL|RLS_TEST_ALLOW_PROD|PSQL_.*|PG.*|DATABASE_URL|(?:EXPO_PUBLIC_)?SUPABASE.*)$/;

/**
 * De omgeving voor het kindproces: alles wat een database kan aanwijzen is weg, en `.env` wordt niet geladen.
 *
 * @param {Record<string, string | undefined>} env
 * @returns {Record<string, string>}
 */
export function schoneOmgeving(env) {
  /** @type {Record<string, string>} */
  const uit = {};
  for (const [sleutel, waarde] of Object.entries(env)) {
    if (waarde !== undefined && !DOELVARIABELEN.test(sleutel)) uit[sleutel] = waarde;
  }
  uit.GOALBUDDIES_DOTENV = join(tmpdir(), 'goalbuddies-geen-dotenv-bestaat-niet');
  uit.PGHOST = GEEN_DATABASE;
  return uit;
}

/**
 * Deelt de uitkomst van `vitest --reporter=json` in.
 *
 * @param {{ testResults?: Array<{ assertionResults?: Array<{ status: string }> }> }} json
 * @param {number} [ondergrens]
 * @returns {{ oordeel: 'groen' | 'rood', gedraaid: number, rood: number, overgeslagen: number, bestanden: number, reden: string | null }}
 */
export function beoordeel(json, ondergrens = ONDERGRENS) {
  const resultaten = json.testResults ?? [];
  const telling = { passed: 0, failed: 0, skipped: 0 };
  let bestanden = 0;
  for (const bestand of resultaten) {
    const rijen = bestand.assertionResults ?? [];
    const gedraaid = rijen.some((r) => r.status === 'passed' || r.status === 'failed');
    if (gedraaid) bestanden += 1;
    for (const r of rijen) {
      if (r.status === 'passed') telling.passed += 1;
      else if (r.status === 'failed') telling.failed += 1;
      else telling.skipped += 1;
    }
  }
  const basis = { gedraaid: telling.passed, rood: telling.failed, overgeslagen: telling.skipped, bestanden };
  if (telling.failed > 0) return { oordeel: 'rood', ...basis, reden: `${telling.failed} test(s) rood` };
  if (telling.passed < ondergrens) {
    return {
      oordeel: 'rood',
      ...basis,
      reden:
        `er draaien ${telling.passed} database-vrije tests en er zijn er ${ondergrens} gemeten: een ervan slaat zich ` +
        'stil over of is verdwenen. Verlaag ONDERGRENS in scripts/rls-zonder-stack.mjs alleen met een reden.',
    };
  }
  return { oordeel: 'groen', ...basis, reden: null };
}

/**
 * Waarom er geen uitslag is. De limiet noemt zichzelf, anders leest een hangende test als een kapotte vitest.
 *
 * @param {(Error & { code?: string }) | undefined} fout
 * @returns {string}
 */
export function zonderUitslag(fout) {
  if (fout?.code === 'ETIMEDOUT') return `afgebroken op de tijdslimiet van ${LIMIET_MS / 1000} s: een test hangt of de stap is te traag.`;
  return 'vitest leverde geen uitslag op.';
}

function draai() {
  const map = mkdtempSync(join(tmpdir(), 'rls-zonder-stack-'));
  const uitvoer = join(map, 'uitslag.json');
  try {
    const kind = spawnSync(
      'npx',
      ['vitest', 'run', '--project', 'rls', '--reporter=json', `--outputFile=${uitvoer}`],
      { cwd: WORTEL, env: schoneOmgeving(process.env), encoding: 'utf8', timeout: LIMIET_MS },
    );
    let json;
    try {
      json = JSON.parse(readFileSync(uitvoer, 'utf8'));
    } catch {
      console.error(kind.stdout ?? '', kind.stderr ?? '');
      console.error(`rls-zonder-stack: ${zonderUitslag(kind.error)}`);
      return 1;
    }
    const uitslag = beoordeel(json);
    const regel =
      `rls-zonder-stack: ${uitslag.gedraaid} tests in ${uitslag.bestanden} bestanden gemeten zonder database, ` +
      `${uitslag.overgeslagen} wachten op de stack`;
    if (uitslag.oordeel === 'groen') {
      console.log(`${regel}.`);
      return 0;
    }
    console.error(`${kind.stdout ?? ''}${kind.stderr ?? ''}`);
    console.error(`${regel}. ROOD: ${uitslag.reden}`);
    return 1;
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(draai());
