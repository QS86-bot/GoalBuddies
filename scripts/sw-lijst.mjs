/**
 * De lijst van de app-schil en het bouw-id van de service worker — QS8-916.
 *
 * Draait ná `expo export` (in `npm run build` en in `scripts/deploy-web.mjs`,
 * daar ná het strippen van de source maps, want dat verandert de bundel):
 *
 *   1. loopt `dist/` af en neemt alleen statische bestanden op die de schil
 *      vormen (`schilBestand()`), elk met zijn SHA-256;
 *   2. schrijft die naar `dist/sw-lijst.json` met een `bouw` die uit de inhoud
 *      volgt;
 *   3. schrijft `dist/sw.js` opnieuw vanuit `public/sw.js`, met `__GB_BOUW__`
 *      vervangen door die bouw.
 *
 * ⚠️ **Idempotent, en dat is een eis (onwrikbare regel 20).** Stap 3 leest de
 *    bron uit `public/` en niet het bestand in `dist/`: een tweede run vindt het
 *    sjabloon dus altijd terug, en levert byte voor byte hetzelfde op. De lijst
 *    zelf en `sw.js` vallen buiten de lijst, anders zou een tweede run een andere
 *    bouw geven. `tests/scripts/sw-lijst.test.ts` draait hem twee keer.
 *
 * ⚠️ **De bouw volgt uit de inhoud, niet uit de klok.** Een export zonder
 *    wijziging geeft hetzelfde id, dus dezelfde `sw.js`, en dan installeert geen
 *    enkele browser opnieuw. Een gewijzigd bestand geeft een ander id, een andere
 *    `sw.js`, en dus een nieuwe worker met een eigen cache.
 *
 * ⚠️ **Wat hier niet in staat, kan de worker nooit bewaren.** Hij schrijft alleen
 *    bij de installatie, en alleen wat in deze lijst staat (`public/sw.js`). De
 *    regel van `schilBestand()` staat daarom twee keer: hier en in `magUitCache()`
 *    van de worker. `tests/pwa/sw-schil.test.ts` legt ze naast elkaar.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PLAATSHOUDER = '__GB_BOUW__';
const LIJST = 'sw-lijst.json';

/** Dezelfde regel als `magUitCache()` en `isHtml()` in `public/sw.js`. */
export function schilBestand(pad) {
  if (/\.map$/i.test(pad)) return false;
  if (/\.html$/i.test(pad)) return true;
  if (/^\/_expo\/static\/.+\.(js|css)$/i.test(pad)) return true;
  if (/^\/assets\/.+\.(ttf|otf|woff2?|png|jpe?g|svg|webp|gif|ico)$/i.test(pad)) return true;
  return /^\/(favicon\.png|apple-touch-icon\.png|icon-192\.png|icon-512\.png|icon-512-maskable\.png|badge-72\.png|manifest\.json)$/.test(
    pad,
  );
}

function alleBestanden(map) {
  const uit = [];
  for (const naam of readdirSync(map)) {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) uit.push(...alleBestanden(pad));
    else uit.push(pad);
  }
  return uit;
}

function som(inhoud) {
  return createHash('sha256').update(inhoud).digest('hex');
}

/**
 * De lijst voor deze `dist/`. `bronSw` is de inhoud van `public/sw.js`: een
 * wijziging aan de worker alleen geeft ook een nieuwe bouw.
 */
export function maakLijst(map, bronSw) {
  const sommen = {};
  for (const bestand of alleBestanden(map)) {
    const pad = '/' + relative(map, bestand).split(sep).join('/');
    if (pad === '/sw.js' || pad === `/${LIJST}` || !schilBestand(pad)) continue;
    sommen[pad] = som(readFileSync(bestand));
  }
  const bestanden = Object.keys(sommen).sort();
  const geordend = Object.fromEntries(bestanden.map((p) => [p, sommen[p]]));
  const bouw = som(JSON.stringify(geordend) + '\n' + bronSw).slice(0, 16);
  return { versie: 1, bouw, bestanden, sommen: geordend };
}

/** Vult de bouw in. Gooit als het sjabloon de plaatshouder niet precies één keer draagt. */
export function swMetBouw(bronSw, bouw) {
  const delen = bronSw.split(PLAATSHOUDER);
  if (delen.length !== 2) {
    throw new Error(`public/sw.js moet ${PLAATSHOUDER} precies één keer bevatten (nu ${delen.length - 1}).`);
  }
  return delen.join(bouw);
}

/** Schrijft `sw-lijst.json` en `sw.js` in `map`. Geeft de lijst terug. */
export function schrijfSchil(map, bronPad = 'public/sw.js') {
  if (!existsSync(join(map, 'index.html'))) {
    throw new Error(`${map}/index.html ontbreekt: draai eerst \`expo export\`.`);
  }
  const bronSw = readFileSync(bronPad, 'utf8');
  const lijst = maakLijst(map, bronSw);
  // Eerst de worker opbouwen: gooit die, dan is er nog niets geschreven.
  const sw = swMetBouw(bronSw, lijst.bouw);
  writeFileSync(join(map, LIJST), JSON.stringify(lijst, null, 2) + '\n', 'utf8');
  writeFileSync(join(map, 'sw.js'), sw, 'utf8');
  return lijst;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const map = process.argv[2] ?? 'dist';
  try {
    const lijst = schrijfSchil(map);
    console.log(`sw-lijst: bouw ${lijst.bouw}, ${lijst.bestanden.length} bestanden in de app-schil.`);
  } catch (fout) {
    console.error(`sw-lijst: ${fout instanceof Error ? fout.message : String(fout)}`);
    process.exit(1);
  }
}
