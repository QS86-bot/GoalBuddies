#!/usr/bin/env node
/**
 * Hergenereert `src/lib/database.types.ts`.
 *
 * ⚠️ Waarom dit een script is en niet één regel in `package.json`. Daar stond
 *    `supabase gen types typescript ... > src/lib/database.types.ts`, en de shell
 *    kapt het doelbestand af vóórdat het commando draait. Staat `supabase` niet
 *    op het PATH — en dat is hier het geval, zie Q-TODO C3 — dan is het resultaat
 *    een leeg typesbestand en een build die overal stukloopt, zonder dat één
 *    foutmelding naar de oorzaak wijst. Dat is één keer echt gebeurd.
 *
 *    Dit script schrijft alleen bij een geslaagde generatie, en weigert output
 *    die te klein is om echt te zijn.
 *
 * ⚠️ Werkt dit niet, dan is er nog een tweede route: de Supabase MCP-tool
 *    `generate_typescript_types`. Die vraagt geen access token en geen Docker, en
 *    is waarmee de types van EPIC 7 gemaakt zijn. Bewaar haar uitvoer in een
 *    bestand en geef dat mee: `npm run types:db -- --invoer <bestand>`. Ruwe
 *    TypeScript en de JSON-vorm `{"types": "…"}` worden allebei gelezen.
 *
 * ⚠️⚠️ **Beide routes gaan door `nabewerk()`, en dat is sinds 06-12-2026 geen
 *    keuze maar de enige weg naar het bestand.** 📏 Elke CLI-versie die we
 *    probeerden (2.122.1 t/m 3.2.0) én de MCP-tool gaven twee vormen die het
 *    gecommitte bestand niet had: `ComputedFields: never` (60 keer, één per
 *    tabel) en `Args: Record<PropertyKey, never>` (84 keer, waar `Args: never`
 *    stond). De eerste breekt `groepsrij()` in
 *    `tests/beloftes/geen-stille-eerste-groep.test.ts`; de tweede is opmaakdrift
 *    over het hele bestand. Allebei zeggen ze over het schema niets: een
 *    `never`-veld draagt geen informatie. Wat wél informatie draagt — een
 *    `ComputedFields` met echte velden — laat de nabewerking staan.
 *
 *    Dit is geen handwerk aan het gegenereerde bestand (CLAUDE.md, QS8-569):
 *    het is een vaste stap in de generatie, onder de vormtoetsen in
 *    `tests/scripts/db-types.test.ts`, en hij is idempotent.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const DOEL = 'src/lib/database.types.ts';
const PROJECT_REF = 'wehgocadxehottiiyvsc';

/**
 * De Supabase CLI waarmee de CLI-route genereert: één exacte versie, op één plek.
 *
 * ⚠️ Zonder pin pakt `npx` wat er die dag op npm staat, en een nieuwere CLI kan de
 *    opmaak van het bestand veranderen. 📏 Zo kwam `ComputedFields: never` op
 *    06-12-2026 binnen (QS8-824). Die vorm vangt `nabewerk()` op; de pin is er voor
 *    de **volgende** opmaakwijziging, die de nabewerking nog niet kent.
 *
 *    Ophogen doe je bewust: opnieuw genereren, de diff lezen, de nabewerking of de
 *    guard bijwerken als de opmaak verandert. Zie
 *    `docs/decisions/2026-12-06-de-cli-van-types-db-staat-vast.md`.
 *    `npm run cliversie:controle` wordt rood zonder pin of bij een kale aanroep.
 */
export const SUPABASE_CLI_VERSIE = '3.2.0';

/** De argumenten voor `npx`: altijd de gepinde CLI, nooit een kale `supabase`. */
export function cliArgumenten() {
  return [
    '--yes',
    `supabase@${SUPABASE_CLI_VERSIE}`,
    'gen',
    'types',
    'typescript',
    '--project-id',
    PROJECT_REF,
  ];
}

/** Onder deze grens is het geen schema maar een foutmelding. */
const MINIMAAL_AANTAL_BYTES = 5000;

/** Prettier's regelbreedte, die de generator zelf ook hanteert. */
const REGELBREEDTE = 80;

/**
 * De vaste stappen na de generatie, in volgorde. Elke stap raakt alleen een vorm
 * die over het schema niets zegt.
 */
export const NABEWERKINGEN = [
  {
    naam: 'ComputedFields: never',
    reden: 'een leeg veld per tabel dat de types van vóór 06-12-2026 niet hadden',
    pas: (tekst) => tekst.replace(/^[ \t]*ComputedFields: never\r?\n/gm, ''),
  },
  {
    naam: 'Args: Record<PropertyKey, never>',
    reden: 'dezelfde betekenis als `Args: never`, de vorm van het gecommitte bestand',
    pas: (tekst) => tekst.replaceAll('Args: Record<PropertyKey, never>', 'Args: never'),
  },
  {
    naam: 'een functie zonder argumenten op één regel',
    reden: 'na de vorige stap past het blok weer binnen de regelbreedte, en dan zet Prettier het op één regel',
    pas: (tekst) =>
      tekst.replace(
        /^([ \t]*)(\w+): \{\n[ \t]*Args: never\n[ \t]*Returns: ([^\n{}]+)\n[ \t]*\}$/gm,
        (blok, inspring, naam, returns) => {
          const regel = `${inspring}${naam}: { Args: never; Returns: ${returns} }`;
          return regel.length <= REGELBREEDTE ? regel : blok;
        },
      ),
  },
];

/** De gegenereerde tekst na alle stappen van `NABEWERKINGEN`. */
export function nabewerk(tekst) {
  return NABEWERKINGEN.reduce((uit, { pas }) => pas(uit), String(tekst));
}

/** Leest de uitvoer van de MCP-tool: ruwe TypeScript of `{"types": "…"}`. */
export function leesInvoer(inhoud) {
  const tekst = String(inhoud);
  if (!tekst.trimStart().startsWith('{')) return tekst;
  const json = JSON.parse(tekst);
  if (typeof json?.types !== 'string') throw new Error('De JSON heeft geen veld `types`.');
  return json.types;
}

function fail(bericht, hint) {
  console.error(`\n  ✗ ${bericht}\n`);
  if (hint) console.error(`    ${hint}\n`);
  process.exit(1);
}

/** De CLI-route: de ruwe uitvoer van `supabase gen types`, of een `fail()`. */
function genereer() {
  const uitvoer = spawnSync('npx', cliArgumenten(), {
    encoding: 'utf8',
    shell: true,
    maxBuffer: 32 * 1024 * 1024,
  });

  if (uitvoer.error) {
    fail(
      `De Supabase CLI kon niet gestart worden: ${uitvoer.error.message}`,
      `Probeer \`npx supabase@${SUPABASE_CLI_VERSIE} --version\`, of gebruik de MCP-tool generate_typescript_types.`,
    );
  }

  const tekst = uitvoer.stdout ?? '';
  if (uitvoer.status !== 0 || !tekst.includes('export type Database')) {
    fail(
      'De CLI gaf geen schema terug.',
      (uitvoer.stderr || tekst || '').trim().split('\n').slice(0, 4).join('\n    ') ||
        'Geen verdere uitleg. Meestal ontbreekt SUPABASE_ACCESS_TOKEN (Q-TODO C3).',
    );
  }
  return tekst;
}

// ⚠️ Het werk staat in een blok achter de main-guard, en niet in een
//    `hoofd()`: zo doet importeren niets (QS8-608) zonder dat er een lange
//    functie bijkomt die coderegel 15 zou breken. Top-level `await` mag
//    binnen dit blok — gemeten, niet aangenomen.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const invoerIndex = process.argv.indexOf('--invoer');
  const invoer = invoerIndex === -1 ? null : process.argv[invoerIndex + 1];
  if (invoerIndex !== -1 && !invoer) fail('`--invoer` vraagt een bestand.');

  const tekst = nabewerk(invoer ? leesInvoer(readFileSync(invoer, 'utf8')) : genereer());

  if (!tekst.includes('export type Database')) {
    fail('De invoer is geen schema.', `${DOEL} is niet aangeraakt.`);
  }

  if (tekst.length < MINIMAAL_AANTAL_BYTES) {
    fail(
      `De uitvoer is maar ${tekst.length} bytes en dat is te klein voor dit schema.`,
      `${DOEL} is niet aangeraakt.`,
    );
  }

  const oud = (() => {
    try {
      return readFileSync(DOEL, 'utf8');
    } catch {
      return '';
    }
  })();

  if (oud === tekst) {
    console.log(`\n  = ${DOEL} was al bij.\n`);
    process.exit(0);
  }

  writeFileSync(DOEL, tekst);
  console.log(`\n  ✓ ${DOEL} bijgewerkt (${tekst.length} bytes).\n`);
}
