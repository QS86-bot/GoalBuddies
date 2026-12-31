#!/usr/bin/env node
/**
 * Deploy van de webbuild naar Hostinger — QS8-100.
 *
 * Eén commando: `npm run deploy`. Bouwt, controleert, pakt in, uploadt en zet
 * live op `goalbuddies.q-projects.tech`.
 *
 * ⚠️ **De belangrijkste stap is de secret-scan, en die staat vóór de upload.**
 *    Een statische webbundel is publiek: alles wat erin zit, kan iedereen lezen.
 *    Expo neemt uitsluitend `EXPO_PUBLIC_*` mee, maar dat is een belofte van de
 *    bundler en geen controle. Deze scan leest `.env`, pakt élke variabele die
 *    níét met `EXPO_PUBLIC_` begint, en zoekt zijn waarde terug in de gebouwde
 *    bestanden. Vindt hij er één, dan stopt de deploy — er gaat niets naar
 *    buiten. Dat is acceptatiecriterium 3 van QS8-100, en het is de enige stap
 *    hier die onherstelbaar is als je hem overslaat: een service-role-key die één
 *    keer publiek heeft gestaan, is gelekt, ook als je hem een minuut later
 *    weghaalt.
 *
 * ⚠️ **Geen Vercel-specifieke API's.** Dit is een gewone statische host: een map
 *    met bestanden en een `.htaccess`. Zie `docs/DEPLOY.md` voor wat er moet
 *    veranderen als het ooit Vercel wordt.
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

import { config } from 'dotenv';

import {
  bestandenMetSleutel,
  oordeel,
  sleutelUit,
  standaardDsnUit,
} from './dsn-controle.mjs';
import { bezwaren as prerenderBezwaren, kanarieFaalt, leesPaginas, zichtbareTekst } from './prerender-controle.mjs';
import { routeringsbezwaren, statischeBezwaren } from './htaccess-routering.mjs';
import { isBeeld, schrijfSchil } from './sw-lijst.mjs';
import { zipVanMap } from './zip-archief.mjs';
import { beoordeel as beoordeelUitrolstand, STANDBESTAND, versiesInMap } from './uitrolstand-controle.mjs';
import { beoordeelAntwoorden, beoordeelSchil, VERPLICHTE_PADEN } from './pwa-controle.mjs';

config({ path: '.env', quiet: true });

/**
 * De basis van de Hostinger-API.
 *
 * ⚠️⚠️ **Hostinger heeft deze API geherstructureerd en dat is stil gebeurd** —
 *    gemeten bij de echte deploy van 16-09-2026 (QS8-504). Twee routes gaven
 *    404 en de deploy liep vast op een script dat maanden had gewerkt. Vandaar
 *    één constante voor de basis: een derde route kan nu niet los afdrijven.
 *
 * ⚠️ **Wat er verhuisd is, en waarheen** (zie `upload()` en `zetLive()`):
 *
 *      GET  …/websites/{user}/{domein}/upload-url
 *        -> POST …/files/upload-urls          met {username, domain} in de body
 *      POST …/websites/{user}/{domein}/static-deploy
 *        -> POST …/accounts/{user}/websites/{domein}/deploy
 *
 * ⚠️⚠️ **Herkomst van die twee vormen, en dat hoort erbij:** ze komen uit een
 *    deploy die daadwerkelijk slaagde — `goalbuddies.q-projects.tech` stond er
 *    daarna live — en niet uit een eigen lezing van de OpenAPI-spec. De sessie
 *    die deze wijziging schreef kon `developers.hostinger.com` niet bereiken
 *    (egress-proxy). Een geslaagde deploy is sterker bewijs dan een specpagina,
 *    maar het is bewijs van één moment: gaat een volgende deploy weer op 404,
 *    kijk dan hier eerst.
 */
const API = 'https://developers.hostinger.com/api/hosting/v1';

const DOMEIN = 'goalbuddies.q-projects.tech';
const GEBRUIKER = 'u349450154';
const DIST = 'dist';
/** Waar de standaard-DSN vandaan komt — één waarheid, zie `standaardDsnUit()`. */
const BRON_MET_DSN = join('src', 'lib', 'env.ts');

/**
 * Een bewust afgebroken deploy — al gemeld aan de lezer, geen stacktrace nodig.
 *
 * ⚠️ **Waarom een worp en geen `process.exit()`.** `upload()` en `zetLive()`
 *    falen ná een `fetch`, en `fetch` (undici) houdt daarna keep-alive-sockets
 *    open. Op Windows zijn dat precies de open async-handles waarop
 *    `process.exit()` een libuv-assertie gaf — `!(handle->flags &
 *    UV_HANDLE_CLOSING)`, `src\win\async.c` — waardoor de deploy afsloot met een
 *    crash in plaats van een nette foutmelding. Door te wérpen loopt de stack
 *    terug naar het entrypoint, dat alleen `process.exitCode` zet en de event
 *    loop laat leeglopen; de sockets sluiten dan zelf en het proces eindigt
 *    schoon. Zie docs/decisions/2026-09-10-hostinger-upload-api-verplaatst.md §2.
 */
class DeployAfgebroken extends Error {}

function fail(bericht, hint) {
  console.error(`\n  ✗ ${bericht}\n`);
  if (hint) console.error(`    ${hint}\n`);
  throw new DeployAfgebroken(bericht);
}

function stap(tekst) {
  console.log(`\n  → ${tekst}`);
}

// ---------------------------------------------------------------------------
// 1. Wat er in de bundel hoort te zitten
// ---------------------------------------------------------------------------

/**
 * De env-variabelen die de app nodig heeft, met hun rol.
 *
 * ⚠️ Deze lijst is acceptatiecriterium 2 van QS8-100: vastleggen welke waarden in
 *    welke omgeving horen. Ontbreekt er één, dan bouwt Expo gewoon door en krijg
 *    je een app die pas bij de eerste aanroep stukloopt — met een lege URL, wat
 *    leest als een storing en niet als een configuratiefout.
 */
const VEREIST = ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY'];

function controleerEnv() {
  const ontbreekt = VEREIST.filter((naam) => !(process.env[naam] ?? '').trim());

  if (ontbreekt.length > 0) {
    fail(
      `Deze variabelen ontbreken in .env: ${ontbreekt.join(', ')}`,
      'Zonder deze waarden bouwt Expo een app die pas bij het eerste verzoek stukloopt.',
    );
  }

  console.log(`    ${VEREIST.length} vereiste variabelen aanwezig.`);
}

// ---------------------------------------------------------------------------
// 2. De secret-scan
// ---------------------------------------------------------------------------

/** Elk bestand onder `map`, plat. */
function alleBestanden(map) {
  const uit = [];

  for (const naam of readdirSync(map)) {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) uit.push(...alleBestanden(pad));
    else uit.push(pad);
  }

  return uit;
}

/**
 * Welke geheimen dit project kent, uit `.env.example` — QS8-242.
 *
 * ⚠️ **Afgeleid en niet met de hand bijgehouden.** Een tweede lijst in dit
 *    script zou onvermijdelijk gaan afwijken van `.env.example`, en dan bewaakt
 *    de controle iets anders dan het project heeft. Dat is de fout van 0032/0034,
 *    waar een test de app-lijst met zichzelf vergeleek.
 *
 * ⚠️ `EXPO_PUBLIC_*` valt eruit: die zijn per definitie publiek en horen in de
 *    bundel te staan.
 *
 * @param {string | undefined} voorbeeld
 * @returns {string[]}
 */
export function bewaakteNamen(voorbeeld) {
  return leesEnv(voorbeeld).namen.filter((n) => !n.startsWith('EXPO_PUBLIC_'));
}

/**
 * De namen in een env-bestand, én de regels die de parser niet kan lezen.
 *
 * ⚠️ **Een onleesbare regel is een aanwijzing en geen ruis, en dat is de kern van
 *    dit issue.** Op 31-08 stond er in `.env` een regel die letterlijk
 *    `Google OAuth secret=…` heette: spaties, kleine letters. Die kwam niet door
 *    `[A-Z0-9_]+` heen, stond dus niet in de namenlijst, en de waarde is nooit
 *    met de bundel vergeleken. De scan meldde geen fout — hij meldde dat er
 *    niets te controleren viel.
 *
 *    Diezelfde spaties lieten `source .env` struikelen. Het bestand vertelde dus
 *    wél dat er iets mis was, alleen tegen de mens en niet tegen de controle.
 *
 * @param {string | undefined} tekst
 * @returns {{namen: string[], onleesbaar: {nummer: number, regel: string}[]}}
 */
export function leesEnv(tekst) {
  const namen = [];
  const onleesbaar = [];

  String(tekst ?? '')
    .split(/\r?\n/)
    .forEach((regel, i) => {
      const kaal = regel.trim();
      if (kaal === '' || kaal.startsWith('#')) return;

      const goed = /^\s*([A-Z0-9_]+)\s*=/.exec(regel);
      if (goed) {
        namen.push(goed[1] ?? '');
        return;
      }
      // Wél een toewijzing, maar niet in een vorm die de controle kent.
      if (kaal.includes('=')) onleesbaar.push({ nummer: i + 1, regel: kaal.split('=')[0] ?? '' });
    });

  return { namen, onleesbaar };
}

/**
 * Welke waarden er in de bundel gezocht worden, en wat er met opzet afvalt.
 *
 * ⚠️ **Twee bronnen, en dat is blinde vlek 2 van QS8-242.** De oude versie
 *    filterde op `naam in leesEnvNamen()`, dus een geheim dat via de omgeving
 *    binnenkomt — een `export` in een shell, of de secrets van een CI-runner —
 *    kwam er niet doorheen, ook al stond de waarde gewoon in `process.env`.
 *    Nu telt een naam mee als hij in `.env` staat **of** in `.env.example`.
 *
 * ⚠️ **Niet de hele omgeving.** Alles uit `process.env` pakken lijkt veiliger en
 *    is het niet: op een runner staan daar honderden variabelen, en `PWD` of
 *    `PATH` komen zó in een bronverwijzing terecht. Een controle die altijd
 *    afgaat, wordt uitgezet.
 *
 * ⚠️ **Korte waarden vallen af, en die val is echt.** `TZ=UTC` zit in élke
 *    bundel en zou de deploy voorgoed blokkeren op een vals alarm.
 *
 * @param {{omgeving: Record<string, string | undefined>,
 *          envTekst?: string | undefined,
 *          voorbeeldTekst?: string | undefined,
 *          minimaleLengte?: number | undefined}} invoer
 */
export function teControleren({ omgeving, envTekst, voorbeeldTekst, minimaleLengte = 12 }) {
  const uitEnv = leesEnv(envTekst).namen;
  const uitVoorbeeld = bewaakteNamen(voorbeeldTekst);
  const bekend = new Set([...uitEnv, ...uitVoorbeeld]);

  const geheimen = [];
  const overgeslagen = [];

  for (const naam of [...bekend].sort()) {
    const waarde = (omgeving[naam] ?? '').trim();

    if (naam.startsWith('EXPO_PUBLIC_')) {
      overgeslagen.push({ naam, reden: 'publiek' });
      continue;
    }
    if (waarde === '') {
      overgeslagen.push({ naam, reden: 'niet gezet' });
      continue;
    }
    if (waarde.length < minimaleLengte) {
      overgeslagen.push({ naam, reden: `korter dan ${minimaleLengte} tekens` });
      continue;
    }
    geheimen.push({ naam, waarde });
  }

  return { geheimen, overgeslagen };
}

/**
 * Welke geheimen in welke bestanden staan.
 *
 * `inhoud` is een `Map` van pad naar tekst, zodat dit los te voeden is — het
 * lezen van schijf hoort niet in de beslissing.
 *
 * @param {{naam: string, waarde: string}[]} geheimen
 * @param {Map<string, string>} inhoud
 */
export function treffersIn(geheimen, inhoud) {
  const uit = [];
  for (const [pad, tekst] of inhoud) {
    for (const { naam, waarde } of geheimen) {
      if (tekst.includes(waarde)) uit.push({ naam, pad });
    }
  }
  return uit;
}

/**
 * Zoekt geheimen terug in de gebouwde bestanden.
 *
 * ⚠️ Waarom de wáárde en niet de naam. Een bundler die `SUPABASE_SERVICE_ROLE_KEY`
 *    inlijnt, zet de sleutel erin en niet de variabelenaam — zoeken op de naam
 *    vindt dus niets terwijl het lek er wel is. Daarom wordt hier op de inhoud
 *    gezocht.
 *
 * ⚠️ **"Nul gecontroleerd" is sinds QS8-242 een andere uitkomst dan "schoon".**
 *    De oude versie printte *"Geen te controleren geheimen in .env gevonden"* en
 *    liet de deploy doorlopen. Dat is exact de val die `docs/DEPLOY.md` elders
 *    zelf benoemt bij `functies:controle`: ongemeten ziet er hetzelfde uit als
 *    groen, en wie naar de exitcode kijkt telt het als bewijs.
 */
function scanOpGeheimen(bestanden) {
  const envTekst = existsSync('.env') ? readFileSync('.env', 'utf8') : undefined;
  const voorbeeldTekst = existsSync('.env.example')
    ? readFileSync('.env.example', 'utf8')
    : undefined;

  const { onleesbaar } = leesEnv(envTekst);
  const { geheimen, overgeslagen } = teControleren({
    omgeving: process.env,
    envTekst,
    voorbeeldTekst,
  });

  // ⚠️ Blinde vlek 1: een regel die de parser niet kan lezen, bestaat niet voor
  //    de controle. Melden en niet overslaan.
  if (onleesbaar.length > 0) {
    console.error('\n  ✗ .env heeft regels die deze controle niet kan lezen:\n');
    for (const { nummer, regel } of onleesbaar) {
      console.error(`    regel ${nummer}: ${regel.slice(0, 40)}…`);
    }
    console.error(
      '\n    Een naam met spaties of kleine letters valt buiten de scan, en dat is\n' +
        '    niet aan de uitvoer te zien. Gebruik SCREAMING_SNAKE_CASE.\n',
    );
    process.exit(1);
  }

  if (geheimen.length === 0) {
    console.error('\n  ✗ NUL geheimen gecontroleerd — dat is niet hetzelfde als schoon.\n');
    console.error(`    ${overgeslagen.length} naam/namen bekend, geen enkele met een waarde`);
    console.error('    van voldoende lengte. Zonder .env is deze deploy ongemeten.\n');
    process.exit(1);
  }

  const inhoud = new Map();
  for (const pad of bestanden) {
    try {
      inhoud.set(pad, readFileSync(pad, 'utf8'));
    } catch {
      // Binair bestand (een plaatje, een lettertype). Slaat niets over dat tekst is.
    }
  }

  const gevonden = treffersIn(geheimen, inhoud);

  if (gevonden.length > 0) {
    console.error('\n  ✗ GEHEIMEN IN DE BUNDEL — er is niets geüpload.\n');
    for (const { naam, pad } of gevonden) console.error(`    ${naam} staat in ${pad}`);
    console.error(
      '\n    Een statische bundel is publiek. Haal de variabele uit de client-code,\n' +
        '    hernoem hem niet naar EXPO_PUBLIC_*, en ververs de sleutel — hij moet als\n' +
        '    gelekt beschouwd worden zodra hij in een build heeft gezeten.\n',
    );
    process.exit(1);
  }

  console.log(
    `    ${geheimen.length} geheimen gecontroleerd in ${inhoud.size} bestanden, ` +
      `geen ervan staat in de bundel.`,
  );
  console.log(`    ${overgeslagen.length} naam/namen overgeslagen (publiek, leeg of te kort).`);
}

// ---------------------------------------------------------------------------
// 3. SPA-routing
// ---------------------------------------------------------------------------

/**
 * Schrijft een `.htaccess` die diepe links laat werken — acceptatiecriterium 4.
 *
 * ⚠️ **Waarom dit nodig is.** `expo export` met `output: "static"` schrijft een
 *    dynamische route weg als een bestand met de haakjes in de naam:
 *    `groep/[id].html`. Apache zoekt bij `/groep/abc-123` naar een bestand
 *    `groep/abc-123` en vindt niets — dus zonder deze regels geeft élke diepe
 *    link een 404. Dat is precies de uitnodigingslink uit QS8-59.
 *
 * ⚠️ **De regels worden gegenereerd uit wat er écht in `dist/` staat** en niet
 *    met de hand bijgehouden. Een route erbij betekent dan alleen opnieuw
 *    deployen; een handgeschreven lijst zou stilletjes achterlopen, en dat merk
 *    je pas als iemand een link deelt die niet werkt.
 */
function schrijfHtaccess() {
  const dynamisch = alleBestanden(DIST)
    .map((pad) => relative(DIST, pad).split(sep).join('/'))
    .filter((pad) => /\[[^/]+\]\.html$/.test(pad));

  const inhoud = htaccessInhoud(dynamisch);
  writeFileSync(join(DIST, '.htaccess'), inhoud, 'utf8');
  console.log(`    .htaccess geschreven, met ${dynamisch.length} regels voor dynamische routes.`);
  eisWerkendeRouting(inhoud, alleBestanden(DIST).map((pad) => relative(DIST, pad).split(sep).join('/')));
}

/**
 * Geeft elk adres in deze bundel een pagina, en geen 301 of 403? — QS8-789.
 *
 * ⚠️ **Tegen de échte `dist/`, en vóór de upload.** Welke paren van een
 *    `.html` en een map met dezelfde naam er zijn, hangt af van de routes van
 *    vandaag; `groep.html` naast `groep/` bestond niet toen deze generator
 *    geschreven werd. De test voedt een vaste boom, deze stap de bouw die
 *    vertrekt. Het model is tegen Apache geijkt; zie `scripts/htaccess-routering.mjs`.
 *
 * @param {string} htaccess
 * @param {string[]} bestanden
 */
export function eisWerkendeRouting(htaccess, bestanden) {
  const bezwaren = routeringsbezwaren(htaccess, bestanden);
  if (bezwaren.length > 0) {
    const regels = bezwaren
      .slice(0, 10)
      .map(({ adres, antwoord }) => `${adres} → ${antwoord.status}${antwoord.bestand ? ` ${antwoord.bestand}` : ''}`);
    fail(
      `${bezwaren.length} adres(sen) geven geen pagina — er is niets geüpload:\n      ${regels.join('\n      ')}`,
      'Een route en een map met dezelfde naam gaven op Hostinger een 403 (QS8-789). Pas htaccessInhoud() aan, niet dist/.htaccess.',
    );
  }
  const zonder404 = statischeBezwaren(htaccess, bestanden);
  if (zonder404.length > 0) {
    fail(
      `Een statisch bestand dat er niet is, geeft geen 404: ${zonder404.map((b) => b.adres).join(', ')}. Er is niets geüpload.`,
      'Een browser die HTML als script krijgt, toont een leeg scherm (QS8-945). Pas htaccessInhoud() aan, niet dist/.htaccess.',
    );
  }
  console.log(`    ${bestanden.filter((p) => p.endsWith('.html')).length} pagina's: elk adres geeft direct een pagina.`);
}

/**
 * De inhoud van `dist/.htaccess`.
 *
 * ⚠️ Apart en geëxporteerd omdat dit bestand eisen draagt die nergens anders
 *    afgedwongen worden: de service worker mag niet gecachet worden en het
 *    manifest heeft een eigen content-type. Die eisen stonden tot 25-08-2026
 *    alleen in `docs/DEPLOY.md`, terwijl dat document zélf verbiedt om
 *    `dist/.htaccess` met de hand bij te werken — deze generator overschrijft
 *    hem bij elke deploy. Zie `tests/scripts/deploy-htaccess.test.ts`.
 */
export function htaccessInhoud(dynamisch) {
  const regels = dynamisch.map((pad) => {
    const map = pad.replace(/\/[^/]+$/, '');
    // Eén segment achter de map, geen schuine streep erin: dat is de parameter.
    const patroon = map === pad ? '^([^/]+)/?$' : `^${map}/[^/]+/?$`;
    return `  RewriteRule ${patroon} /${pad} [L]`;
  });

  const inhoud = `# Gegenereerd door scripts/deploy-web.mjs — niet met de hand bijwerken.
#
# Diepe links naar een dynamische route. \`expo export\` schrijft die weg als
# bijvoorbeeld groep/[id].html; Apache zoekt bij /groep/abc-123 naar een bestand
# dat zo heet en vindt niets. Zonder deze regels geeft elke uitnodigingslink 404.

<IfModule mod_rewrite.c>
  RewriteEngine On

  # ⚠️ QS8-789: een map wordt hier nooit doorgelaten zoals hij is. De export
  #    maakt groep.html én een map groep/ (voor app/groep/*), en ook mappen
  #    zonder eigen pagina (doel/, mensen/). Liet deze regel elke map door, dan
  #    stuurde mod_dir /groep door naar /groep/, en daar staat geen index: 403.
  #    Dat 301 is permanent, dus een browser die hem één keer zag vraagt daarna
  #    zelf /groep/ — vandaar dat ook de vorm met een schuine streep hieronder
  #    naar de pagina gaat.
  <IfModule mod_dir.c>
    DirectorySlash Off
  </IfModule>

  # Bestaat het bestand echt? Dan dat, en verder niets doen.
  RewriteCond %{REQUEST_FILENAME} -f
  RewriteRule ^ - [L]

  # ⚠️ QS8-945: een statisch bestand dat er niet is, is een 404 en nooit de app.
  #    Een oude pagina die naar een weggehaalde bundel wijst, kreeg anders 200 met
  #    HTML als script. "-" laat het adres staan; Apache vindt niets en geeft 404.
  RewriteRule ^_expo/static(/|$) - [L]
  RewriteRule \\.(js|css|map)$ - [L]

  # ⚠️ De eerste voorwaarde van de twee regels hieronder eist dat het adres
  #    ($1) het einde van %{REQUEST_FILENAME} is. Bij /doelen/x vult Apache die
  #    alleen tot /doelen (de rest is PATH_INFO); zonder deze eis vond de toets
  #    doelen.html terwijl de herschrijving doelen/x.html maakte, en dat liep
  #    rond tot een 500 (gemeten op productie, 22-11-2026).

  # Een route zonder parameter, ook als er een map met dezelfde naam is:
  # /doelen, /groep en /groep/ -> groep.html
  RewriteCond $1#%{REQUEST_FILENAME} ^([^#]+)#.*/\\1/*$
  RewriteCond %{REQUEST_FILENAME} ^(.+?)/*$
  RewriteCond %1.html -f
  RewriteRule ^(.+?)/*$ /$1.html [L]

  # Een map met een eigen index: /instellingen en /instellingen/ -> instellingen/index.html
  RewriteCond $1#%{REQUEST_FILENAME} ^([^#]+)#.*/\\1/*$
  RewriteCond %{REQUEST_FILENAME} ^(.+?)/*$
  RewriteCond %1/index.html -f
  RewriteRule ^(.+?)/*$ /$1/index.html [L]

${regels.join('\n')}

  # Alles wat overblijft: de app zelf, die zijn eigen "niet gevonden" toont.
  RewriteRule ^ /index.html [L]
</IfModule>

# Een statische bundel met een hash in de naam mag lang gecachet worden; de
# HTML niet, anders blijft een bezoeker op een oude versie hangen na een deploy.
<IfModule mod_headers.c>
  <FilesMatch "\\.html$">
    Header set Cache-Control "no-cache, must-revalidate"
  </FilesMatch>
  <FilesMatch "\\.(js|css|woff2|png|jpg|svg)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>

  # ⚠️ De service worker is de uitzondering op de regel hierboven, en sw.js
  #    eindigt op .js — dus zonder dit blok werd hij een jaar onveranderlijk
  #    gecachet. Een browser die een oude sw.js vasthoudt, blijft die draaien
  #    tot hij vanzelf verloopt, en levert meldingen af via code van vorige week.
  #    <Files> staat hier na <FilesMatch>: de laatste Header set wint.
  #
  #    Dit stond als eis in docs/DEPLOY.md en niet in dit script, terwijl datzelfde
  #    document verbiedt om dist/.htaccess met de hand te repareren — die wordt
  #    bij elke deploy opnieuw geschreven. Een eis in een document dat door een
  #    generator wordt overschreven, is geen eis maar een wens.
  <Files "sw.js">
    Header set Cache-Control "no-cache, no-store, must-revalidate"
  </Files>

  # ⚠️ QS8-916: de lijst van de app-schil hoort bij precies één sw.js (het
  #    bouw-id). Een lijst uit de HTTP-cache naast een verse worker laat de
  #    installatie mislukken, en dan blijft de vorige bouw hangen.
  <Files "sw-lijst.json">
    Header set Cache-Control "no-cache, no-store, must-revalidate"
  </Files>
</IfModule>

# ⚠️ Sommige Apache-installaties kennen manifest.json niet en sturen
#    text/plain. Safari negeert het manifest dan stil, en dan is er op iOS geen
#    "zet op beginscherm" — en zonder beginscherm geen push (QS8-117).
#
# ⚠️⚠️ En dezelfde klasse trof de service worker zelf, gemeten bij de echte
#    deploy van 16-09-2026 (QS8-504): Hostinger levert .js als
#    \`application/x-javascript\`, en daar registreert geen enkele browser een
#    service worker op. \`pwa:controle\` keurde dat terecht af.
#
#    Het gaat hier om het **content-type** en niet om de cache; dat laatste
#    staat hierboven in het mod_headers-blok. Twee blokken met dezelfde naam dus,
#    en met opzet: ze regelen verschillende dingen en Apache kent geen directive
#    die beide doet. Dit blok staat ná dat andere, zodat de volgordetoets in
#    \`tests/scripts/deploy-htaccess.test.ts\` het cacheblok blijft meten.
<IfModule mod_mime.c>
  AddType application/manifest+json .webmanifest
  AddType text/javascript .js .mjs
</IfModule>
<Files "manifest.json">
  ForceType application/manifest+json
</Files>
# ⚠️ \`ForceType\` bovenop de \`AddType\` hierboven, en dat is geen dubbelop: een
#    AddType is te overrulen door een hogere .htaccess of een servermapping, en
#    dit is het ene bestand waarvoor dat niet mag misgaan.
<Files "sw.js">
  ForceType text/javascript
</Files>
<Files "sw-lijst.json">
  ForceType application/json
</Files>
`;

  return inhoud;
}

// ---------------------------------------------------------------------------
// 3b. Source maps — QS8-24, criterium 2
// ---------------------------------------------------------------------------

/**
 * ⚠️ **Vastgepind, en bewust géén devDependency.** Dit gereedschap wordt door
 *    precies één script gebruikt, op één machine, af en toe. In `package.json`
 *    zetten zou betekenen dat élke `npm ci` — ook elke CI-run die niets
 *    deployt — een platformbinary downloadt. `npx` met een exacte versie is
 *    reproduceerbaar en kost de rest van het project niets.
 */
const SENTRY_CLI = '@sentry/cli@3.6.2';

/**
 * De naam waaronder deze build zich bij Sentry meldt.
 *
 * ⚠️ **Moet letterlijk gelijk zijn aan wat de app meestuurt.** Die bouwt hem in
 *    `src/lib/observability/release.ts`; hier staat de tweede helft, want een
 *    `.mjs`-script kan die TypeScript niet importeren. Lopen ze uiteen, dan
 *    hangen de maps aan een release die geen enkele gebeurtenis draagt: alles
 *    lijkt te werken en geen stack wordt leesbaar.
 *
 *    `tests/scripts/release-naam.test.ts` roept beide aan en vergelijkt de
 *    uitkomst. Dat is de naadtest die deze duplicatie draaglijk maakt.
 */
export function releaseVoor(versie) {
  if (typeof versie !== 'string') return undefined;

  const schoon = versie.trim();
  return schoon === '' ? undefined : `goalbuddies@${schoon}`;
}

/** Leest de versie uit `app.json` en maakt er de releasenaam van. */
function releaseNaam() {
  let versie;
  try {
    versie = JSON.parse(readFileSync('app.json', 'utf8'))?.expo?.version;
  } catch {
    versie = undefined;
  }

  const naam = releaseVoor(versie);
  if (naam === undefined) {
    fail(
      'app.json heeft geen bruikbare `expo.version`.',
      'De source maps hebben een release nodig om aan te hangen, en de app stuurt dezelfde naam mee.',
    );
  }

  return naam;
}

/** Wat er nodig is om te uploaden. Zonder deze drie slaat de stap zichzelf over. */
export const SENTRY_VARS = ['SENTRY_AUTH_TOKEN', 'SENTRY_ORG', 'SENTRY_PROJECT'];

/**
 * Welke van de drie ontbreken. Leeg betekent: uploaden kan.
 *
 * ⚠️ Puur, zodat de test hem elke combinatie kan voeren. De overslaan-stap moet
 *    namelijk precies zeggen wát er mist — "Sentry niet geconfigureerd" laat je
 *    zoeken naar welke van de drie het was.
 */
export function ontbrekendeSentryVars(omgeving) {
  return SENTRY_VARS.filter((naam) => (omgeving[naam] ?? '').trim() === '');
}

/**
 * Haalt de verwijzing naar de source map uit een gebouwd bestand.
 *
 * ⚠️ **De map zelf gaat weg, dus de verwijzing ook.** Blijft hij staan, dan
 *    vraagt elke browser met de devtools open een bestand op dat er niet is —
 *    een 404 per paginabezoek, en een lezer die denkt dat de deploy stuk is.
 *
 * ⚠️ Alleen de `//# sourceMappingURL=`-regel aan het eind, en niets anders.
 *    Verder in een geminificeerde bundel snijden is vragen om moeilijkheden.
 */
export function stripSourceMapVerwijzing(inhoud) {
  return inhoud.replace(/\n?\/\/[#@]\s*sourceMappingURL=[^\n]*/g, '');
}

/**
 * Stuurt de source maps naar Sentry, of slaat zichzelf over met uitleg.
 *
 * ⚠️ **Overslaan is een uitkomst en geen fout.** Zonder token kan niemand
 *    uploaden, en een deploy laten falen omdat de foutrapportage niet compleet
 *    is, zou de app onbereikbaar maken om een leesbaarheidsprobleem. Zelfde
 *    keuze als `meldEdgeFout()` zonder DSN.
 *
 * ⚠️ **`inject` vóór `upload`, en dat is geen volgorde die je mag omdraaien.**
 *    `inject` schrijft debug-id's in de bundel én in de map; daarop koppelt
 *    Sentry ze aan elkaar. Upload je zonder inject, dan komen de maps aan en
 *    matcht er niets — het stille geval waar dit project vandaag genoeg van
 *    gezien heeft.
 */
function stuurSourceMapsNaarSentry(release) {
  const ontbreekt = ontbrekendeSentryVars(process.env);

  if (ontbreekt.length > 0) {
    console.log(`    Overgeslagen: ${ontbreekt.join(', ')} ${ontbreekt.length === 1 ? 'ontbreekt' : 'ontbreken'}.`);
    console.log('    De maps worden hierna gewoon verwijderd; de bundel gaat schoon de deur uit.');
    console.log('    Zie docs/DEPLOY.md voor het aanzetten.');
    return false;
  }

  for (const argumenten of [
    ['sourcemaps', 'inject', DIST],
    ['sourcemaps', 'upload', DIST, '--release', release],
  ]) {
    const uit = spawnSync('npx', ['--yes', SENTRY_CLI, ...argumenten], {
      stdio: 'inherit',
      shell: true,
    });

    if (uit.status !== 0) {
      // ⚠️ Niet fataal. Zie de kop: de app moet live kunnen, ook als Sentry
      //    hapert. Wel luid, want stil mislukken is hier het ergste.
      console.error(`\n  ! sentry-cli ${argumenten.join(' ')} faalde. De deploy gaat door.`);
      console.error('    De maps zijn niet geüpload; stacks blijven onleesbaar tot dit lukt.\n');
      return false;
    }
  }

  return true;
}

/**
 * Haalt elke source map uit de bundel en controleert dat er geen achterblijft.
 *
 * ⚠️ **Dit is de veiligheidsstap van deze hele feature, en hij is niet
 *    overslaanbaar.** Een `.map` naast een publieke bundel geeft iedereen je
 *    volledige broncode — inclusief commentaar. Hij hoort naar Sentry en nooit
 *    naar de webserver.
 *
 * ⚠️ De controle achteraf staat er omdat verwijderen kán mislukken (een
 *    vergrendeld bestand, een pad dat de glob niet zag). Bij twijfel stopt de
 *    deploy: liever niet live dan met je bron erbij.
 */
export function verwijderSourceMaps(map) {
  const bestanden = alleBestanden(map);
  let verwijderd = 0;

  for (const pad of bestanden) {
    if (pad.endsWith('.map')) {
      // ⚠️ In een `try`: een verwijdering die mislukt mag de deploy niet laten
      //    crashen maar moet door de controle hieronder gevonden worden. Anders
      //    is de foutmelding een stacktrace in plaats van "je bron staat er nog".
      try {
        rmSync(pad, { force: true });
        verwijderd += 1;
      } catch {
        // Blijft staan; `achtergeblevenMaps()` ziet hem zo meteen.
      }
      continue;
    }

    if (!pad.endsWith('.js') && !pad.endsWith('.css')) continue;

    try {
      const inhoud = readFileSync(pad, 'utf8');
      const schoon = stripSourceMapVerwijzing(inhoud);
      if (schoon !== inhoud) writeFileSync(pad, schoon);
    } catch {
      continue; // Binair of onleesbaar; dan staat er geen verwijzing in.
    }
  }

  // ⚠️ Opnieuw kijken en niet aannemen dat het verwijderen lukte. Een
  //    vergrendeld bestand of een pad dat de eerste ronde niet zag, is precies
  //    het geval waarin je je bron publiceert terwijl het script zegt dat het
  //    goed ging.
  return { verwijderd, achtergebleven: achtergeblevenMaps(alleBestanden(map)) };
}

/**
 * Welke source maps er nog in een bundel staan.
 *
 * ⚠️ **Losgetrokken omdat de rest niet te voeden is.** Een verwijdering laten
 *    mislukken vraagt een bestandssysteem dat weigert, en dat is in een
 *    testomgeving die als root draait niet na te bootsen. Deze functie is wél te
 *    voeden, en hij draagt de beslissing die telt: staat hier iets in, dan gaat
 *    de bundel niet de deur uit.
 */
export function achtergeblevenMaps(bestanden) {
  return bestanden.filter((pad) => pad.endsWith('.map'));
}

/**
 * Welke van deze omgevingswaarden staan níet letterlijk in de JavaScript van de bundel?
 * — QS8-837, de tweede grendel naast `--clear`.
 *
 * ⚠️ **Alleen waarden zonder standaard in de code.** `EXPO_PUBLIC_SUPABASE_URL` en
 *    `EXPO_PUBLIC_SUPABASE_ANON_KEY` worden door Expo letterlijk ingeplakt en hebben in
 *    `src/lib/env.ts` geen terugvalwaarde: staat de waarde van déze run er niet in, dan
 *    komt de bundel uit een andere bouw. `EXPO_PUBLIC_APP_URL` staat er niet bij — die
 *    valt terug op het productieadres, dus dat adres staat er altijd in en de toets zou
 *    niets bewijzen.
 *
 * ⚠️ Dit is precies het geval van de workflow: de droge run bouwt met
 *    `https://droog.invalid`, de echte deploy daarna in dezelfde job. Zonder `--clear`
 *    kon de productiebundel het adres van de droge run dragen.
 *
 * @param {string} map
 * @param {Record<string, string | undefined>} omgeving
 * @param {readonly string[]} namen
 * @returns {string[]} de namen waarvan de waarde ontbreekt
 */
export function ontbrekendInBundel(map, omgeving, namen = BUNDEL_DRAAGT) {
  const js = alleBestanden(map)
    .filter((pad) => pad.endsWith('.js'))
    .map((pad) => readFileSync(pad, 'utf8'));
  return namen.filter((naam) => {
    const waarde = (omgeving[naam] ?? '').trim();
    return waarde !== '' && !js.some((inhoud) => inhoud.includes(waarde));
  });
}

export const BUNDEL_DRAAGT = Object.freeze(['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY']);

/**
 * Breekt de deploy af als de bundel niet met de omgeving van deze run gebouwd is.
 *
 * @param {string} [map]
 * @param {Record<string, string | undefined>} [omgeving]
 */
export function eisDatDeBundelDeOmgevingDraagt(map = DIST, omgeving = process.env) {
  const mist = ontbrekendInBundel(map, omgeving);
  if (mist.length === 0) {
    console.log(`    de bundel draagt ${BUNDEL_DRAAGT.join(' en ')} van deze run.`);
    return;
  }
  fail(
    `De bundel draagt de waarde van ${mist.join(', ')} niet: hij komt uit een andere bouw. Er is niets geüpload.`,
    'Waarschijnlijk de Metro-cache (QS8-837). Bouw opnieuw met `npx expo export --clear`, of draai de deploy zonder `--geen-build`.',
  );
}

/**
 * Vaste bouwwaarden: geen geheim en geen instelling per machine — QS8-1098.
 *
 * ⚠️⚠️ **Dit is de énige plek waar de Google-vlag staat.** Productie wordt
 *    gedeployd langs twee wegen: `deploy-web.yml` en `npm run deploy` vanuit een
 *    eigen map. Beide komen hier langs, want de workflow bouwt niet zelf maar
 *    draait `npm run deploy` (`tests/scripts/deploy-bouw.test.ts`). 📏 De vlag
 *    stond eerst alleen in de workflow, en in de `.env` van de cloudmap waaruit
 *    productie gedeployd wordt stond hij niet (0 regels, gemeten door U op
 *    30-12-2026). Een export langs dat pad had dus geen Google-knop.
 *
 * ⚠️ **De vaste waarde wint van de omgeving.** Een `EXPO_PUBLIC_OAUTH_GOOGLE=uit`
 *    in een `.env` zet de knop niet stil uit op één machine: dan zouden er twee
 *    plekken zijn, en de deploy hangt af van wie hem draait. Wil je de knop uit,
 *    haal de regel dan hier weg. `bouwOmgeving()` meldt het als hij een andere
 *    waarde overschrijft.
 *
 * ⚠️ **`aan` is wat `oauthProviders()` als aan leest** (`OAUTH_GOOGLE_VLAG` in
 *    `src/modules/auth/oauth-aanbod.ts`). Een `.mjs` kan dat TypeScript-bestand
 *    niet importeren; de test legt de twee naast elkaar.
 *
 * ⚠️ De vlag zegt dat de Google-provider in Supabase aanstaat. Deze regel hoort
 *    pas op `main` te landen nadat Quinten Google heeft aangezet, en de lijst
 *    van terugkeeradressen is bijgezet (QS8-1097).
 */
export const VASTE_BOUWWAARDEN = Object.freeze({
  EXPO_PUBLIC_OAUTH_GOOGLE: 'aan',
});

/**
 * De omgeving voor `expo export`: de omgeving van deze run plus de vaste
 * bouwwaarden, die winnen. Geeft ook terug welke waarden overschreven zijn.
 *
 * @param {Record<string, string | undefined>} omgeving
 * @returns {{ env: Record<string, string | undefined>, overschreven: string[] }}
 */
export function bouwOmgeving(omgeving) {
  const overschreven = Object.entries(VASTE_BOUWWAARDEN)
    .filter(([naam, waarde]) => (omgeving[naam] ?? '') !== '' && omgeving[naam] !== waarde)
    .map(([naam]) => naam);
  return { env: { ...omgeving, ...VASTE_BOUWWAARDEN }, overschreven };
}

/** `bouwOmgeving(process.env)`, en zegt welke waarde uit de omgeving genegeerd is. */
function meldBouwOmgeving() {
  const { env, overschreven } = bouwOmgeving(process.env);
  for (const naam of overschreven) {
    console.log(`    ${naam} uit de omgeving genegeerd; de deploy zet ${VASTE_BOUWWAARDEN[naam]} (QS8-1098).`);
  }
  return env;
}

/**
 * De aanroep van `expo export` voor de deploy — QS8-837.
 *
 * ⚠️⚠️ **`--clear` is geen versnelling die je kunt weglaten.** Metro haalt zonder die
 *    vlag getransformeerde modules uit zijn cache, en die cache kijkt naar de inhoud
 *    van bronbestanden maar niet naar `app.json` en niet naar `EXPO_PUBLIC_*`.
 *    📏 Gemeten op 06-12-2026 (expo-router 57.0.13), met een herkenbare waarde die na
 *    de wijziging wel of niet in de bundel stond:
 *
 *    | wijziging                     | zonder `--clear` | met `--clear` |
 *    |-------------------------------|------------------|---------------|
 *    | `version` in `app.json`       | oude bundel      | nieuw (25 s)  |
 *    | `EXPO_PUBLIC_APP_URL`         | oude bundel      | nieuw (25 s)  |
 *    | een tekst in `src/`           | nieuw (3 s)      | —             |
 *
 *    Erger nog: na een bouw met een afwijkende `EXPO_PUBLIC_APP_URL` stond die
 *    afwijkende waarde óók in de volgende bouw met de goede waarde. Een testbouw met
 *    nepwaarden op dezelfde machine kan zo in een deploy belanden, en niets wordt rood.
 *
 * ⚠️ Waarom `--clear` en geen bundelhash: een hash vergelijken vraagt een verse
 *    bouw om mee te vergelijken, en dat ís `--clear`. De prijs is ~25 s per deploy.
 *    `tests/scripts/deploy-bouw.test.ts` wordt rood als de vlag verdwijnt.
 */
export const BOUW_ARGUMENTEN = Object.freeze([
  'expo',
  'export',
  '--platform',
  'web',
  '--source-maps',
  'external',
  '--clear',
]);

/**
 * Breekt de deploy af als de prerender niet neutraal is. Draait na de geheimenscan
 * en vóór het uploaden. Twee vormen, allebei React #418:
 *   1. een geëxporteerde pagina draagt zichtbare tekst in de body (QS8-742): die
 *      tekst hangt van de taal van de bouwmachine af;
 *   2. `+not-found.html` heeft een andere body dan `index.html` (QS8-834): een
 *      onbekend adres krijgt `index.html` van de `.htaccess` en tekent eerst wat
 *      `+not-found.html` toont (QS8-825).
 * Beide komen uit `bezwaren()` in `scripts/prerender-controle.mjs`.
 *
 * ⚠️ Sinds QS8-829 neemt `bezwaren()` ook de head mee: een lege `<title>`, een
 *    ontbrekend of specifiek `og:url`, of een code in de head breekt de deploy
 *    ook af. Een linkvoorbeeld wordt door een crawler gecachet; wat er live staat,
 *    is niet meer terug te halen.
 */
export function eisEenNeutralePrerender(map = DIST, lees = zichtbareTekst) {
  // ⚠️ QS8-767: de kanarie eerst. Een `zichtbareTekst()` die altijd `''` geeft,
  //    meldt hieronder "geen tekst" bij elke pagina: het enige pad dat in
  //    productie meet zou dan groen zijn. Dat deze stap de kanarie draait wordt
  //    alleen in `tests/scripts/deploy-prerender.test.ts` bewaakt; de leeftijds-
  //    check (`bouwIsOuderDanBron`) is hier niet nodig, want de deploy bouwt zelf.
  if (kanarieFaalt(lees)) {
    fail(
      'De zoekfunctie van de prerender-controle vindt geen tekst op een pagina waar hij die móét vinden. Er is niets geüpload.',
      'Elke uitslag zou nu "geen zichtbare tekst" zijn. Zie `zichtbareTekst()` in scripts/prerender-controle.mjs.',
    );
  }

  const afwijkend = prerenderBezwaren(leesPaginas(map), lees);

  if (afwijkend.length === 0) {
    console.log("    geen zichtbare tekst in de body, +not-found.html gelijk aan index.html, en elke head met titel en algemeen og:url.");
    return;
  }

  fail(
    'De prerender klopt niet: tekst in een body of een +not-found.html die afwijkt van index.html (React #418), of een head zonder titel of algemeen og:url (QS8-829). Er is niets geüpload.',
    `${afwijkend.slice(0, 5).join('\n    ')}\n    Zie docs/decisions/2026-11-19-de-prerender-is-neutraal-en-de-app-start-na-de-hydratie.md\n    en docs/decisions/2026-12-06-de-paginatitel-komt-uit-de-rootlayout.md.`,
  );
}

/**
 * Voert het verwijderen uit en breekt de deploy af als er iets achterblijft.
 *
 * ⚠️ Losgetrokken van `verwijderSourceMaps()` zodat die laatste getoetst kan
 *    worden. Een functie die `process.exit()` aanroept is niet te voeden, en een
 *    veiligheidsstap die je niet kunt ijken is er geen — dat is dezelfde regel
 *    die dit project vandaag twee keer heeft moeten leren.
 */
function eisEenSchoneBundel() {
  const { verwijderd, achtergebleven } = verwijderSourceMaps(DIST);

  if (achtergebleven.length > 0) {
    console.error('\n  ✗ ER STAAN NOG SOURCE MAPS IN DE BUNDEL — er is niets geüpload.\n');
    for (const pad of achtergebleven) console.error(`    ${pad}`);
    console.error(
      '\n    Een source map naast een publieke bundel geeft iedereen je volledige\n' +
        '    broncode. Los dit op voordat je opnieuw deployt.\n',
    );
    process.exit(1);
  }

  console.log(`    ${verwijderd} source maps uit de bundel gehaald; er staat er geen meer in.`);
}

// ---------------------------------------------------------------------------
// 4. Inpakken en uploaden
// ---------------------------------------------------------------------------

/**
 * Pakt `map` in tot `goalbuddies.zip` in een eigen tijdelijke map, en geeft het
 * pad terug.
 *
 * ⚠️ **Gewoon Node en geen `powershell Compress-Archive`, sinds 23-12-2026
 *    (QS8-1032).** Dat bestond alleen op Windows, dus een deploy kon niet vanuit
 *    een cloudsessie of vanaf een Linux-runner. Wat het archief belooft — elk
 *    bestand, `.htaccess` inbegrepen, en geen bovenliggende map — staat in
 *    `scripts/zip-archief.mjs` en onder test in `tests/scripts/zip-archief.test.ts`.
 *    Uitleg in `docs/decisions/2026-12-23-de-deploy-pakt-in-zonder-powershell.md`.
 *
 * @param {string} [map]
 * @returns {string}
 */
export function pakIn(map = DIST) {
  const doel = mkdtempSync(join(tmpdir(), 'goalbuddies-deploy-'));
  const archief = join(doel, 'goalbuddies.zip');

  try {
    writeFileSync(archief, zipVanMap(map));
  } catch (fout) {
    fail(`Inpakken mislukte: ${fout?.message ?? fout}`);
  }
  if (!existsSync(archief)) fail('Inpakken leverde geen archief op.');

  const mb = (statSync(archief).size / 1024 / 1024).toFixed(2);
  console.log(`    ${archief} — ${mb} MB`);

  return archief;
}

async function upload(archief, token) {
  // ⚠️ De gebruiker en het domein zitten sinds 16-09-2026 in de **body** en niet
  //    meer in het pad (QS8-504). Zet je ze alleen in het pad, dan geeft deze
  //    route 404 en niet 400 — de oude URL bestaat simpelweg niet meer.
  const sleutels = await fetch(`${API}/files/upload-urls`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: GEBRUIKER, domain: DOMEIN }),
  });

  if (!sleutels.ok) {
    fail(`Upload-URL opvragen mislukte: HTTP ${sleutels.status} ${await sleutels.text()}`);
  }

  const { url: basis, auth_key: auth, rest_auth_key: rest } = await sleutels.json();
  const bytes = readFileSync(archief);
  const doel = `${basis}/goalbuddies.zip?override=true`;

  const koppen = {
    'X-Auth': auth,
    'X-Auth-Rest': rest,
    'Tus-Resumable': '1.0.0',
  };

  const aangemaakt = await fetch(doel, {
    method: 'POST',
    headers: { ...koppen, 'Upload-Length': String(bytes.length), 'Upload-Offset': '0' },
  });

  if (aangemaakt.status !== 201) {
    fail(`Upload aanmaken mislukte: HTTP ${aangemaakt.status} ${await aangemaakt.text()}`);
  }

  const geschreven = await fetch(doel, {
    method: 'PATCH',
    headers: {
      ...koppen,
      'Content-Type': 'application/offset+octet-stream',
      'Upload-Offset': '0',
    },
    body: bytes,
  });

  if (geschreven.status !== 204) {
    fail(`Uploaden mislukte: HTTP ${geschreven.status} ${await geschreven.text()}`);
  }

  console.log(`    ${(bytes.length / 1024 / 1024).toFixed(2)} MB geüpload.`);
}

async function zetLive(token) {
  // ⚠️ `static-deploy` heette zo tot 16-09-2026 en bestaat niet meer (QS8-504).
  //    De route hangt nu onder `accounts/{user}` in plaats van onder `websites`.
  const url = `${API}/accounts/${GEBRUIKER}/websites/${encodeURIComponent(DOMEIN)}/deploy`;

  const antwoord = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ archive_path: 'goalbuddies.zip' }),
  });

  if (!antwoord.ok) {
    fail(`Live zetten mislukte: HTTP ${antwoord.status} ${await antwoord.text()}`);
  }

  console.log(`    ${await antwoord.text()}`);
}

// ---------------------------------------------------------------------------
// De uitrolstand — QS8-853
// ---------------------------------------------------------------------------

/**
 * De vlag waarmee een echte deploy tóch doorgaat terwijl de migratiemap vóórloopt.
 *
 * ⚠️ Een lange naam met opzet: hij moet in de opdrachtregel staan als een zin die
 *    je leest voordat je hem typt, niet als een afkorting die in de geschiedenis
 *    van je shell blijft hangen. Dezelfde vorm als `--vervolg` van `npm run claim`.
 */
export const VLAG_ACHTER = '--migraties-lopen-achter';

/**
 * Mag de webbundel live, gegeven de opgeschreven productiestand? — QS8-853.
 *
 * ⚠️⚠️ **Waarom weigeren en niet alleen waarschuwen.** De bundel van `main`
 *    leunt op elke migratie in de map: een scherm dat een RPC aanroept die
 *    productie nog niet kent, krijgt `PGRST202`. Met een stille terugval is dat
 *    Sentry-ruis bij elke laadbeurt (`open_weekpasvensters` vóór 0346); zonder
 *    terugval is het een kapot scherm. Een waarschuwing in de uitvoer van een
 *    deploy die daarna gewoon slaagt, leest niemand — de regel "migratie eerst,
 *    deploy daarna" stond al als zin in `docs/DEPLOY.md` en hield niets tegen.
 *
 * ⚠️ **Elk gat telt, niet alleen een gat met een RPC erin.** Welke migratie de
 *    bundel nodig heeft is niet uit de bundel af te lezen zonder een tweede
 *    register (RPC-naam → migratie) dat zelf kan verouderen. Het conservatieve
 *    antwoord is het hele gat, met een uitweg die je moet uitschrijven.
 *
 * ⚠️ **De droge run weigert nooit**, alleen luid. Hij draait in CI op elke PR,
 *    en tussen twee uitrollen loopt de map vóór: dat is de normale toestand
 *    (`uitrolstand-controle.mjs`). Rood in de normale toestand leer je negeren.
 *
 * ⚠️ **Wat dit níet bewijst:** dat productie op `hoogste` staat. Het bestand is
 *    een opgeschreven meting. Geen gat betekent "productie was minstens zo ver",
 *    en dat is de veilige kant: een migratie rolt niet vanzelf terug.
 *
 * @param {ReturnType<typeof beoordeelUitrolstand>} uitslag
 * @param {{ droog: boolean, achterOk: boolean }} opties
 * @returns {{ weiger: boolean, luid: boolean, regels: string[] }}
 */
export function uitrolpoort(uitslag, { droog, achterOk }) {
  if (uitslag.fouten.length > 0) {
    const regels = [
      `${STANDBESTAND} klopt niet met de map, dus de uitrolstand is onbekend:`,
      ...uitslag.fouten.map((f) => `  • ${f}`),
      'Draai `npm run register:controle -- --streng` op een plek mét de productiesleutel.',
    ];
    return { weiger: !droog && !achterOk, luid: true, regels };
  }
  if (uitslag.gat.length === 0) {
    return { weiger: false, luid: false, regels: [`productie draagt elke migratie uit de map (${uitslag.leeftijd?.zin ?? ''}).`] };
  }
  const regels = [
    `De migratiemap loopt ${uitslag.gat.length} bestand(en) vóór op productie: ${uitslag.gat.join(', ')}.`,
    `Volgens ${STANDBESTAND} (${uitslag.leeftijd?.zin ?? ''}).`,
    'Deze bundel kan een RPC aanroepen die productie nog niet kent: een Sentry-event of een kapot scherm per laadbeurt.',
    'Rol eerst de migraties uit (docs/DEPLOY.md) en ververs de stand met `npm run register:controle -- --streng`.',
  ];
  if (droog) regels.push('Droge run: er gaat niets live, dus dit is een melding. Een echte deploy weigert hier.');
  else if (achterOk) regels.push(`${VLAG_ACHTER} staat erbij: de deploy gaat door, op jouw verantwoordelijkheid.`);
  else regels.push(`Weet je wat je doet (bijvoorbeeld: de bundel raakt geen van deze migraties), herhaal dan met \`npm run deploy -- ${VLAG_ACHTER}\`.`);
  return { weiger: !droog && !achterOk, luid: true, regels };
}

/** Leest de stand van schijf en past `uitrolpoort()` toe. */
function eisDeUitrolstand(droog) {
  let stand = null;
  try {
    stand = JSON.parse(readFileSync(STANDBESTAND, 'utf8'));
  } catch (fout) {
    console.error(`    ${STANDBESTAND} is niet te lezen: ${fout instanceof Error ? fout.message : String(fout)}`);
  }
  const uitslag = beoordeelUitrolstand(stand, versiesInMap('.'), new Date().toISOString().slice(0, 10));
  const poort = uitrolpoort(uitslag, { droog, achterOk: process.argv.includes(VLAG_ACHTER) });
  const schrijf = poort.luid ? console.error : console.log;
  const [eerste, ...rest] = poort.regels;
  if (poort.weiger) fail(eerste, rest.join('\n    '));
  schrijf(`    ${poort.luid ? '⚠ ' : ''}${eerste}`);
  for (const regel of rest) schrijf(`      ${regel}`);
}

// ---------------------------------------------------------------------------

async function main() {
  // ⚠️ `--droog` doet alles behalve uploaden: bouwen, de routing schrijven en de
  //    bundel op geheimen controleren. Bedoeld om vóór een release te kunnen zien
  //    wát er zou vertrekken zonder iets live te zetten — en het is de stand
  //    waarin dit script draait zonder API-token.
  const droog = process.argv.includes('--droog');

  const token = (process.env.HOSTINGER_API_TOKEN ?? '').trim();
  if (!token && !droog) {
    fail(
      'HOSTINGER_API_TOKEN ontbreekt.',
      'Maak er een in hpanel → Account → API en zet hem in .env. ⚠️ Dit token mag NOOIT in de bundel: het begint niet met EXPO_PUBLIC_, dus de scan hieronder slaat erop aan als het er ooit in belandt. Alleen kijken wat er zou vertrekken? `npm run deploy:droog`.',
    );
  }

  stap('Env controleren');
  controleerEnv();

  // ⚠️ QS8-853: vóór het bouwen, want een weigering hoort niets te kosten.
  stap('Uitrolstand van productie lezen');
  eisDeUitrolstand(droog);

  // ⚠️ `--geen-build` gebruikt `dist/` zoals het er staat. Twee redenen om te
  //    bestaan: opnieuw scannen zonder een minuut te wachten, en — de echte —
  //    kunnen bewijzen dát de secret-scan afgaat. Een controle die nog nooit
  //    rood is geweest, is een aanname en geen controle.
  if (process.argv.includes('--geen-build')) {
    stap('Bouwen overgeslagen (--geen-build)');
  } else {
    // ⚠️ **Mét source maps, altijd — ook zonder Sentry-token.** `expo export`
    //    maakt ze standaard niet; `npm run build` doet dat dus ook niet, en dat
    //    blijft zo voor gewone builds. Hier zijn ze nodig, en hierna worden ze
    //    zonder uitzondering uit de bundel gehaald. Altijd hetzelfde bouwen
    //    scheelt een deploy die zich anders gedraagt naargelang je `.env`.
    stap('Bouwen (met source maps)');
    const bouw = spawnSync('npx', BOUW_ARGUMENTEN, { stdio: 'inherit', shell: true, env: meldBouwOmgeving() });
    if (bouw.status !== 0) fail('De build faalde. Er is niets geüpload.');
  }

  if (!existsSync(DIST)) fail(`\`${DIST}\` bestaat niet na de build.`);

  // ⚠️ QS8-837: ook na `--clear`, en ook bij `--geen-build`. Een `dist/` die met andere
  //    omgevingswaarden gebouwd is, hoort hier te stranden en niet live te gaan.
  stap('Bundel controleren op de omgeving van deze run');
  eisDatDeBundelDeOmgevingDraagt();

  stap('SPA-routing schrijven');
  schrijfHtaccess();

  stap('Bundel controleren op geheimen');
  scanOpGeheimen(alleBestanden(DIST));

  // ⚠️ QS8-742: de prerender is hier vers gebouwd, op deze machine en met zijn
  //    `LANG` — precies waar React-fout #418 ontstond. Staat er tekst in de
  //    `<body>`, dan hangt wat een bezoeker krijgt af van de taal van deze machine.
  //    Vóór het uploaden, net als de geheimenscan: er is nog niets vertrokken.
  stap('Prerender controleren op taalafhankelijke tekst');
  eisEenNeutralePrerender();

  // ⚠️ **Ná de secret-scan, met opzet.** `SENTRY_AUTH_TOKEN` begint niet met
  //    `EXPO_PUBLIC_`, dus de scan slaat erop aan als hij ooit in de bundel
  //    belandt. Die volgorde omdraaien zou betekenen dat we uploaden vóórdat we
  //    weten of de bundel schoon is.
  stap('Source maps naar Sentry');
  stuurSourceMapsNaarSentry(releaseNaam());

  // ⚠️ **Onvoorwaardelijk, ook als het uploaden overgeslagen of mislukt is.**
  //    Een `.map` naast een publieke bundel geeft iedereen je volledige
  //    broncode. Dit is de enige stap hier die de deploy afbreekt.
  stap('Source maps uit de bundel halen');
  eisEenSchoneBundel();

  // ⚠️ QS8-916: ná het strippen van de source maps, want dat verandert de bundel,
  //    en elk bestand in de lijst draagt zijn SHA-256. Ervoor zou de worker bij
  //    elke bezoeker weigeren te installeren (de som klopt niet). Idempotent:
  //    `npm run build` deed dit al één keer, op een bundel die toen nog anders was.
  stap('App-schil voor de service worker (sw-lijst.json)');
  const schil = schrijfSchil(DIST);
  console.log(`    bouw ${schil.bouw}, ${schil.bestanden.length} bestanden in de schil.`);

/**
 * Eist dat de Sentry-DSN daadwerkelijk in de gebouwde bundel staat.
 *
 * ⚠️ **Dit is de eerste van de vier schakels tussen een fout in de app en een
 *    regel in Sentry**, en tot 30-08-2026 was hij nooit gemeten. Er was in vier
 *    dagen geen enkele gebeurtenis uit de app aangekomen en niemand kon zien
 *    waar het spaak liep. Deze stap maakt dat zichtbaar op het moment dat het
 *    nog gratis is: de bundel ligt er, er is nog niets geüpload.
 *
 * ⚠️ **Alleen "wél een DSN, niet in de bundel" breekt af.** Dat is het geval
 *    waarin je dénkt dat je bewaakt wordt — dezelfde vorm als `setErrorSink()`
 *    dat nergens werd aangeroepen. Geen DSN is een keuze en mag door, want een
 *    app onbereikbaar maken om een leesbaarheidsprobleem is de verkeerde ruil;
 *    zie `stuurSourceMapsNaarSentry()`, dat om dezelfde reden overslaat.
 *
 * ⚠️ Draait óók in `--droog`, met opzet: anders is de enige manier om hem te
 *    zien draaien een echte deploy, en dat is precies wat een controle
 *    onijkbaar maakt.
 */
function eisDeDsnInDeBundel() {
  // ⚠️ Dezelfde volgorde als `clientEnv()`: een expliciet gezette waarde wint,
  //    ook als hij leeg is (dat betekent "uit"). Alleen als hij níét gezet is,
  //    telt de standaard uit de bron.
  const standaard = standaardDsnUit(readFileSync(BRON_MET_DSN, 'utf8'));
  if (standaard === null) {
    fail(
      `Kon STANDAARD_SENTRY_DSN niet vinden in ${BRON_MET_DSN}.`,
      'Is de constante hernoemd? Werk `standaardDsnUit()` in scripts/dsn-controle.mjs bij — deze controle meet anders niets.',
    );
  }
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN ?? standaard;
  const sleutel = sleutelUit(dsn);
  const bestanden = alleBestanden(DIST)
    .filter((pad) => pad.endsWith('.js') || pad.endsWith('.html'))
    .map((pad) => ({ pad, inhoud: leesOfLeeg(pad) }));

  const gevonden = bestandenMetSleutel(sleutel, bestanden);
  const uitkomst = oordeel({ dsn, gevonden });

  if (uitkomst === 'aanwezig') {
    console.log(`    De DSN staat in ${gevonden.length} bestand(en); de app kan melden.`);
    return;
  }

  if (uitkomst === 'uit') {
    console.log('    Geen DSN geconfigureerd — deze bundel meldt geen fouten.');
    console.log('    Dat mag, maar je hoort er niets van als er iets omvalt.');
    return;
  }

  console.error('\n  ✗ DE BUNDEL MELDT GEEN FOUTEN, TERWIJL ER EEN DSN IS.\n');
  if (uitkomst === 'onbruikbaar') {
    console.error('    EXPO_PUBLIC_SENTRY_DSN is gezet maar er is geen sleutel uit te halen.');
    console.error('    Verwacht: https://<sleutel>@<host>/<project-id>\n');
  } else {
    console.error(`    De sleutel ${sleutel} komt in geen enkel bestand in ${DIST}/ voor.`);
    console.error('    De DSN is dus niet in de build beland — controleer of `.env` gelezen');
    console.error('    is vóór `expo export`, en niet pas daarna gewijzigd.\n');
  }
  console.error('    Dit is het geval waarin je dénkt dat je bewaakt wordt. Er gaat');
  console.error('    daarom niets de deur uit.\n');
  process.exit(1);
}

/** Leest een bestand, of geeft een lege string als dat niet lukt (binair). */
function leesOfLeeg(pad) {
  try {
    return readFileSync(pad, 'utf8');
  } catch {
    return '';
  }
}

  stap('De DSN in de bundel natrekken');
  eisDeDsnInDeBundel();

  stap('Inpakken');
  const archief = pakIn();

  if (droog) {
    console.log(`\n  ✓ Droge run: de bundel is schoon en ingepakt (${archief}).`);
    console.log('    Er is niets geüpload en niets live gezet.\n');
    return;
  }

  stap(`Uploaden naar ${DOMEIN}`);
  await upload(archief, token);

  stap('Live zetten');
  await zetLive(token);

  stap('De PWA-paden natrekken');
  await controleerPwa();

  stap('De app-schil natrekken zoals een browser hem installeert');
  await controleerSchil();

  console.log(`\n  ✓ https://${DOMEIN} is bijgewerkt.\n`);
}

/**
 * Haalt `/sw-lijst.json`, `/sw.js` en elk bestand uit de lijst op en legt ze
 * langs `beoordeelSchil()` — QS8-916 (security-review, M1).
 *
 * `haal` is een argument, zodat de naad tussen ophalen en oordelen te voeden is
 * zonder netwerk (QS8-1003). `hercodeerd` zijn de afbeeldingen die live andere
 * bytes hebben dan de export: geen fout, wel iets om te melden.
 */
export async function trekSchilNa(haal) {
  let lijst = null;
  let swTekst = '';
  try {
    lijst = await (await haal('/sw-lijst.json')).json();
    swTekst = await (await haal('/sw.js')).text();
  } catch (fout) {
    console.error(`    De lijst of de worker is live niet op te halen: ${String(fout)}`);
  }
  const antwoorden = {};
  for (const pad of Array.isArray(lijst?.bestanden) ? lijst.bestanden : []) {
    try {
      antwoorden[pad] = await leesAntwoord(await haal(pad));
    } catch {
      antwoorden[pad] = null;
    }
  }
  const fouten = beoordeelSchil({ lijst, swTekst, antwoorden });
  const hercodeerd = Object.keys(antwoorden).filter((pad) => isBeeld(pad) && antwoorden[pad] && antwoorden[pad].som !== lijst.sommen?.[pad]);
  return { lijst, fouten, hercodeerd };
}

async function leesAntwoord(r) {
  if (r.status !== 200) return null;
  const inhoud = new Uint8Array(await r.arrayBuffer());
  return { som: createHash('sha256').update(inhoud).digest('hex'), type: r.headers.get('content-type'), grootte: inhoud.length };
}

/**
 * De nameting na het live zetten.
 *
 * ⚠️ Zonder querystring en met `redirect: 'error'`, precies zoals de worker het
 *    vraagt. Geeft een cache van de host hier een oud bestand, dan krijgt een
 *    bezoeker dat ook, en dat is wat deze stap hoort te zien.
 */
async function controleerSchil() {
  const { lijst, fouten, hercodeerd } = await trekSchilNa((pad) =>
    fetch(`https://${DOMEIN}${pad}`, { redirect: 'error', cache: 'no-store' }),
  );
  if (fouten.length === 0) {
    console.log(`    bouw ${lijst.bouw}: alle ${lijst.bestanden.length} schilbestanden kloppen live.`);
    if (hercodeerd.length > 0) {
      console.log(`    ${hercodeerd.length} afbeeldingen zijn door de host hercodeerd; die zijn op type en grootte getoetst.`);
    }
    return;
  }
  console.error('\n  ✗ De bundel staat live, maar een browser installeert de app-schil niet:');
  for (const fout of fouten.slice(0, 20)) console.error(`      ${fout}`);
  console.error(
    '\n    Bezoekers houden hun vorige bouw; wie nog nooit een worker had, kan geen\n' +
      '    meldingen aanzetten. Zie docs/DEPLOY.md, *De app-schil offline*: los het op\n' +
      '    of zet de noodschakelaar aan.\n',
  );
  throw new DeployAfgebroken('app-schil');
}

/**
 * Vraagt `/manifest.json` en `/sw.js` op en toetst status én content-type.
 *
 * ⚠️ **Dit is het antwoord op de vraag uit de bevinding van 23-08**: hoort een
 *    deploy die twee paden op te vragen? Ja. Een servicewormer die 404 geeft of
 *    met het verkeerde content-type komt, maakt niets zichtbaars stuk — behalve
 *    de meldingen, en dat merk je pas als iemand klaagt dat hij niets krijgt.
 *
 * ⚠️ **Na het live zetten en niet ervoor**, en met een eigen exitcode. De bundel
 *    staat er dan al; falen betekent hier "ga kijken", niet "de upload is
 *    mislukt". Een netwerkhapering hoort een goede deploy niet ongedaan te
 *    maken, maar hij hoort ook niet stil voorbij te gaan.
 *
 * ⚠️ Het oordeel zelf staat in `pwa-controle.mjs` en is daar geijkt met
 *    verzonnen antwoorden — inclusief de 200-met-het-verkeerde-type. Deze
 *    functie doet alleen het ophalen.
 */
async function controleerPwa() {
  const antwoorden = [];

  for (const { pad } of VERPLICHTE_PADEN) {
    try {
      const antwoord = await fetch(`https://${DOMEIN}${pad}`, { redirect: 'follow' });
      antwoorden.push({
        pad,
        status: antwoord.status,
        contentType: antwoord.headers.get('content-type'),
      });
    } catch (fout) {
      antwoorden.push({ pad, status: 0, contentType: null, fout: String(fout) });
    }
  }

  const fouten = beoordeelAntwoorden(antwoorden);
  if (fouten.length === 0) {
    console.log('    /manifest.json, /sw.js en /sw-lijst.json geven 200 met het juiste content-type.');
    return;
  }

  console.error('\n  ✗ De bundel staat live, maar de PWA-paden kloppen niet:');
  for (const fout of fouten) console.error(`      ${fout}`);
  console.error(
    '\n    Zie docs/DEPLOY.md §3. Er gaat hierdoor niets zichtbaars stuk —\n' +
      '    alleen de meldingen werken niet, en dat merk je pas als iemand klaagt.\n',
  );
  // ⚠️ Werpen en niet `process.exit()`: dit draait ná de fetches naar de live
  //    site, dus met open keep-alive-sockets — zie `DeployAfgebroken`.
  throw new DeployAfgebroken('pwa-paden');
}

// ⚠️ Alleen draaien als dit script zélf aangeroepen wordt. Zonder deze grens
//    start een `import` van dit bestand de hele deploy — en dan kan geen enkele
//    test een van zijn functies voeden. Zie `tests/scripts/deploy-htaccess.test.ts`.
//
// ⚠️ **`process.exitCode` en geen `process.exit()`, en dat is de andere helft van
//    `DeployAfgebroken`.** Een afgebroken deploy is al aan de lezer gemeld; hier
//    wordt alleen de exitcode gezet en verder niets gedaan, zodat de event loop
//    leegloopt en de keep-alive-sockets van `fetch` zichzelf sluiten. Een
//    `process.exit()` hier zou dezelfde libuv-crash op Windows teruggeven die de
//    worp juist vermijdt. De vroege, pré-netwerk stops (de secret-scan, de
//    source-map-controle, de DSN-controle) roepen nog wél `process.exit()` aan:
//    daar staat nog geen socket open, dus daar valt niets te draineren.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch (fout) {
    if (!(fout instanceof DeployAfgebroken)) {
      console.error(`\n  ✗ Onverwachte fout tijdens de deploy:\n    ${fout?.stack ?? fout}\n`);
    }
    process.exitCode = 1;
  }
}
