#!/usr/bin/env node
/**
 * cliversie-controle — `types:db` draait één vaste Supabase CLI (QS8-824).
 *
 * ⚠️ **Waarom dit een controle is.** `scripts/db-types.mjs` riep
 *    `npx supabase gen types` aan zonder versie. 📏 Op 06-12-2026 pakte npx een
 *    nieuwere CLI dan op 22-11, en die schreef `ComputedFields: never` in elke
 *    tabel. Daardoor werd `groepsrij()` in
 *    `tests/beloftes/geen-stille-eerste-groep.test.ts` rood. De toets deed zijn
 *    werk; wat niet klopte was dat de generator meeschoof zonder dat iemand dat
 *    besloot.
 *
 *    Een pin is één regel, en die is net zo makkelijk weg te halen als neer te
 *    zetten. Daarom drie grendels, elk met een eigen klacht:
 *
 *    1. `SUPABASE_CLI_VERSIE` is een exacte versie (`x.y.z`). Een lege string,
 *       `latest` of een bereik als `^3.2.0` is geen pin.
 *    2. `cliArgumenten()` noemt de CLI als `supabase@<die versie>`.
 *    3. Nergens in `scripts/` of in `package.json` wordt `supabase gen` kaal
 *       aangeroepen, en nergens staat `supabase@latest` of een andere zwevende
 *       tag. Dat vangt een tweede aanroep die om de pin heen loopt.
 *
 * ⚠️ **Wat hij niet ziet.** Een aanroep die `'supabase'` en `'gen'` uit losse
 *    variabelen samenstelt. Grendel 3 leest de vormen die je intypt: de lijstvorm
 *    (`'supabase', 'gen'`) en de shellvorm (`npx supabase gen`). Commentaar telt
 *    niet mee, want daar wordt de oude vorm juist uitgelegd.
 *
 * Ophogen: `docs/decisions/2026-12-06-de-cli-van-types-db-staat-vast.md`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { cliArgumenten, SUPABASE_CLI_VERSIE } from './db-types.mjs';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));

const EXACTE_VERSIE = /^\d+\.\d+\.\d+$/;

/** Een kale aanroep van de generator: lijstvorm en shellvorm. */
const KALE_AANROEP = [
  /['"`]supabase['"`]\s*,\s*['"`]gen['"`]/,
  /\bnpx\s+(?:-\S+\s+)*supabase\s+gen\b/,
];

/** Een versie die meeschuift: een dist-tag of een bereik. */
const ZWEVENDE_VERSIE = /\bsupabase@(?:latest|next|beta|alpha|rc|[\^~*xX])/;

function isCommentaar(regel) {
  const t = regel.trim();
  return t.startsWith('//') || t.startsWith('*') || t.startsWith('/*');
}

/** Grendel 3: elke regel in elke bron die om de pin heen loopt. */
function kaleAanroepen(bronnen) {
  const klachten = [];
  for (const { pad, inhoud } of bronnen) {
    inhoud.split('\n').forEach((regel, i) => {
      if (isCommentaar(regel)) return;
      if (KALE_AANROEP.some((re) => re.test(regel))) {
        klachten.push(`${pad}:${i + 1} roept \`supabase gen\` aan zonder versie.`);
      }
      if (ZWEVENDE_VERSIE.test(regel)) {
        klachten.push(`${pad}:${i + 1} noemt een Supabase CLI-versie die meeschuift.`);
      }
    });
  }
  return klachten;
}

/**
 * De klachten over de pin. Puur en geëxporteerd, zodat
 * `tests/scripts/cliversie-controle.test.ts` elke grendel los kan breken.
 *
 * @param {{ versie: unknown, argumenten: string[], bronnen: { pad: string, inhoud: string }[] }} invoer
 * @returns {string[]}
 */
export function controleer({ versie, argumenten, bronnen }) {
  const klachten = [];
  if (typeof versie !== 'string' || !EXACTE_VERSIE.test(versie)) {
    klachten.push(
      `SUPABASE_CLI_VERSIE is ${JSON.stringify(versie)} en dat is geen exacte versie (x.y.z).`,
    );
  }
  if (!argumenten.includes(`supabase@${versie}`)) {
    klachten.push(
      `cliArgumenten() noemt de CLI niet als supabase@${versie}: ${JSON.stringify(argumenten)}.`,
    );
  }
  return [...klachten, ...kaleAanroepen(bronnen)];
}

function bronnen() {
  const scripts = readdirSync(join(WORTEL, 'scripts'))
    .filter((naam) => naam.endsWith('.mjs'))
    .map((naam) => ({
      pad: `scripts/${naam}`,
      inhoud: readFileSync(join(WORTEL, 'scripts', naam), 'utf8'),
    }));
  const pakket = JSON.parse(readFileSync(join(WORTEL, 'package.json'), 'utf8'));
  const regels = Object.entries(pakket.scripts ?? {}).map(([k, v]) => `"${k}": ${v}`);
  return [...scripts, { pad: 'package.json', inhoud: regels.join('\n') }];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const klachten = controleer({
    versie: SUPABASE_CLI_VERSIE,
    argumenten: cliArgumenten(),
    bronnen: bronnen(),
  });
  if (klachten.length > 0) {
    console.error('\n  ✗ cliversie:controle\n');
    for (const k of klachten) console.error(`    - ${k}`);
    console.error(
      '\n    Zie docs/decisions/2026-12-06-de-cli-van-types-db-staat-vast.md.\n',
    );
    process.exit(1);
  }
  console.log(`\n  ✓ cliversie:controle — types:db draait supabase@${SUPABASE_CLI_VERSIE}.\n`);
}
