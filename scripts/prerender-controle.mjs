#!/usr/bin/env node
/**
 * prerender-controle — staat er geen zichtbare tekst in de `<body>` van de
 * geëxporteerde pagina's? — QS8-742. En sinds QS8-829: heeft elke `<head>` een
 * niet-lege titel en het algemene adres als `og:url`, zonder code? (`kopBezwaren()`)
 *
 * ⚠️⚠️ **De belofte van QS8-740 is een eigenschap van de échte bouw.** De prerender
 *    van `expo export` tekent in Node, waar `navigator.language` de `LANG` van de
 *    bouwmachine volgt; elke client met een andere taal dan de prerender gaf
 *    React-fout #418. QS8-740 loste dat op door `Shell` tot de hydratie alleen de
 *    achtergrond te laten tekenen. De test `tests/beloftes/prerender-is-neutraal.test.ts`
 *    leest daarvoor de **bron** en laat zich niet voeden met wat er daadwerkelijk
 *    uit de export komt: een tekst in een provider of in `RootLayout` ernaast, vóór
 *    de poort, brengt #418 terug en laat die test groen (onwrikbare regel 18,
 *    vraag 3). Deze controle leest de **uitvoer**.
 *
 * ⚠️ **"Geen tekst" is de eigenschap, niet "dezelfde tekst".** Wat taalafhankelijk
 *    is, is tekst. Een lege `<body>` is in elke taal en op elke bouwmachine
 *    hetzelfde, dus er hoeft niets met een afwijkende `LANG` vergeleken te worden;
 *    dat zou een tweede bouw kosten voor dezelfde uitspraak.
 *
 * ⚠️ **Zonder `dist/` meet hij niets, en dat zegt hij** — precies zoals
 *    `bundel-controle`: `expo export` kost minuten en een controle die dat elke
 *    keer eist, wordt uitgezet. Zonder bundel gaat er een `OVERGESLAGEN` naar
 *    stderr en is de exitcode 0; de poort telt hem dan als ongemeten en niet als
 *    groen. CI bouwt niet, dus hij staat met reden in `ZONDER_CI`.
 *
 * ⚠️⚠️ **Hij controleert zichzelf op drie manieren.** (1) Elke pagina moet een
 *    `<body` hebben en de pagina's van `VERPLICHT` moeten er zijn, anders is
 *    "geen tekst" een lege uitspraak (een halve of afgebroken `dist/`). (2) Een
 *    kanarie: `zichtbareTekst()` moet tekst vinden op een vaste pagina waar die
 *    staat (`kanarieFaalt()`), anders meldt een kapotte zoekfunctie bij elke run
 *    "geen tekst". (3) De bouw mag niet ouder zijn dan de bron
 *    (`bouwIsOuderDanBron()`): `npm run deploy` laat `dist/` staan, en een
 *    verouderde bouw groen meten is ongemeten als groen. `bundel-controle.mjs` draagt
 *    sinds QS8-767 dezelfde leeftijdscheck (via `bouwIsOuderDanBron`).
 *
 * ⚠️⚠️ **Wat hij toetst, sinds QS8-834, in twee delen:**
 *    1. **Geen tekst in de body**, op elke pagina (de belofte van QS8-740).
 *    2. **`+not-found.html` heeft dezelfde body als `index.html`** (`nietGevondenWijktAf()`,
 *       de belofte van QS8-825). Een onbekend adres krijgt van de `.htaccess` de
 *       `index.html`, en de eerste clientronde is wat `+not-found.html` toont. Dit deel
 *       vergelijkt structuur en geen tekst, dus het vangt ook de vorm van #418 die
 *       deel 1 niet ziet: een ontbrekende Suspense-grens.
 *
 * ⚠️ **Wat hij niet toetst.** Of de client werkelijk hydrateert zonder fout: dat meet
 *    `tests/browser/onbekende-route.test.ts` in een echte Chromium. Een verschil in
 *    structuur tussen andere paren dan deze twee (een pagina tegen haar eigen eerste
 *    clientronde) ziet hij ook niet; die zijn gelijk zolang ze uit dezelfde prerender
 *    komen. 📏 `_sitemap.html` tekende tot QS8-833 zonder `RootLayout`; dat was geen
 *    #418, want de server stuurde voor `/_sitemap` die pagina zelf.
 *
 * ⚠️ **"Geen tekst" is de goede maatstaf maar geen volledige.** #418 ontstaat in
 *    React 19 ook door een verschil in structuur zonder tekst (`{taal === 'en' &&
 *    <View />}` vóór de poort): de body blijft dan leeg en deze controle groen.
 *    Taalonafhankelijke tekst (een merknaam, een `<noscript>`) maakt hem juist
 *    rood zonder dat er een #418 is; dat is dan een bewuste uitzondering.
 *
 * ⚠️ **Attributen tellen niet mee.** `aria-label` en `alt` staan niet in wat React
 *    vergelijkt bij een hydratiefout #418 (dat gaat over tekstknooppunten). Wat hier
 *    telt is tekst die een bezoeker leest.
 *
 * IJKING — met de hand gedraaid op 19-11-2026 tegen een verse bouw, mutatie per
 * grendel, en elke keer eerst bevestigd dat de mutatie er écht in stond (een eerste
 * poging stond er niet in, en gaf een groene uitslag die niets zei; zie A1):
 *
 *   A1 een `<Text>` met een catalogustekst naast `<Shell />` (buiten `Shell`)
 *      → rood op 34 van de 36 pagina's, mét de tekst ("Loading") in de melding,
 *        op een echte export; de bron-test van QS8-740 bleef daarbij **groen**
 *        (6 van 6). Dat is de reden dat deze controle bestaat.
 *   A2 een `<Text>` in `Shell` vóór de poort → rood op dezelfde 34 pagina's
 *   A3 de export van `origin/main` zonder de QS8-740-reparatie → rood op 32 van
 *      de 36 pagina's (de andere vier hebben in die bouw een lege body), mét de
 *      Engelse tekst van de bouwmachine in de melding
 *   B  `zichtbareTekst()` altijd `''` → rood op de unittests én op de kanarie bij
 *      een echte run
 *   C  `zichtbareTekst()` alles laten vinden → rood: elke pagina meldt tekst
 *   D  de `<body`-eis weghalen → rood in 'een pagina zonder body is geen
 *      geslaagde meting'
 *   E  een `dist/` ouder dan de bron → OVERGESLAGEN met de leeftijd (en niet
 *      groen); zonder die check was dit een groene uitslag
 *
 * IJKING van deel 2 — met de hand, 06-12-2026 (QS8-834):
 *   J  de export van `origin/main` `a607bd4a` (vóór QS8-825) → rood met
 *      "+not-found.html heeft een andere body dan index.html", met beide bodies in de
 *      melding (de `<!--$-->` ontbreekt); de export mét QS8-825 → geen bezwaar.
 *
 * Gebruik:
 *   npm run build          # of: npx expo export --platform web (dummy EXPO_PUBLIC_*)
 *   npm run prerender:controle [-- <map met de export>]
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(WORTEL, 'dist');
const BRONNEN = [join(WORTEL, 'app'), join(WORTEL, 'src')];

/**
 * Pagina's die er altijd moeten zijn; ontbreken ze, dan is de bouw niet compleet.
 *
 * ⚠️ `+not-found.html` sinds QS8-834: zonder die pagina is de vergelijking van
 *    `nietGevondenWijktAf()` niet te maken, en dan is "geen verschil" een lege uitspraak.
 */
export const VERPLICHT = ['index.html', 'aanmelden.html', 'welkom.html', '+not-found.html'];

/**
 * De structuur van de `<body>` zoals React hem bij de hydratie naast de eerste
 * clientronde legt: alle elementen, attributen en commentaren, zonder `<script>`.
 *
 * ⚠️ **Commentaar blijft staan.** `<!--$-->` en `<!--/$-->` zijn de Suspense-grenzen
 *    van `RootLayout`; precies hun ontbreken was het verschil van QS8-825.
 *
 * @param {string} html
 * @returns {string | null}
 */
export function bodystructuur(html) {
  const begin = html.search(/<body[\s>]/i);
  if (begin === -1) return null;
  return html
    .slice(begin)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/>\s+</g, '><')
    .trim();
}

/**
 * Wijkt de body van `+not-found.html` af van die van `index.html`? — QS8-825, QS8-834.
 *
 * ⚠️⚠️ **Waarom juist deze twee.** De `.htaccess` stuurt elk onbekend adres naar
 *    `index.html` (`htaccessInhoud()`, "Alles wat overblijft"). De client tekent daar
 *    de route `+not-found`, en zijn eerste ronde is wat `+not-found.html` toont.
 *    Verschillen die twee, dan is dat React-fout #418 op elk onbekend adres. 📏 Zo was
 *    het tot QS8-825: de systeemroute van expo-router tekende buiten `RootLayout`, en
 *    `+not-found.html` miste de Suspense-grens en de achtergrond van `Shell`.
 *
 * @param {ReadonlyArray<{pad: string, html: string}>} paginas
 * @returns {string | null} het bezwaar, of `null`
 */
export function nietGevondenWijktAf(paginas) {
  const index = paginas.find((p) => p.pad === 'index.html');
  const nietGevonden = paginas.find((p) => p.pad === '+not-found.html');
  if (index === undefined || nietGevonden === undefined) return null; // dat meldt VERPLICHT al
  const a = bodystructuur(index.html);
  const b = bodystructuur(nietGevonden.html);
  if (a === null || b === null || a === b) return null; // een ontbrekende body meldt bezwaren() al
  return (
    '+not-found.html heeft een andere body dan index.html. Een onbekend adres krijgt index.html van de ' +
    'server en tekent eerst wat +not-found.html toont: dat is React-fout #418 (QS8-825). ' +
    `index: "${[...a].slice(0, 80).join('')}" · +not-found: "${[...b].slice(0, 80).join('')}"`
  );
}

/**
 * De tekst die een bezoeker in de `<body>` leest, of `null` zonder `<body`.
 *
 * ⚠️ `null` en `''` zijn niet hetzelfde: `''` is de goede uitslag, `null` is "dit
 *    ben ik niet kunnen meten".
 *
 * @param {string} html
 * @returns {string | null}
 */
export function zichtbareTekst(html) {
  const begin = html.search(/<body[\s>]/i);
  if (begin === -1) return null;

  // ⚠️ **Eén keer van links naar rechts**, niet drie opeenvolgende knippen: wat het
  //    eerst begint wint. Eerst commentaar en dan scripts slokte een tekst op die
  //    tussen een `<!--` in het ene en een `-->` in een ander script stond
  //    (code-critic, gemeten): `<script>var a="<!--";</script><p>Tekst</p>
  //    <script>/*-->*/</script>` gaf `''`.
  return html
    .slice(begin)
    .replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Alle `*.html` onder `map`, als relatieve paden met hun inhoud.
 *
 * @returns {Array<{pad: string, html: string}>}
 */
export function leesPaginas(map = DIST) {
  const uit = [];
  const loop = (pad) => {
    for (const naam of readdirSync(pad)) {
      const vol = join(pad, naam);
      if (statSync(vol).isDirectory()) loop(vol);
      else if (naam.endsWith('.html')) uit.push({ pad: relative(map, vol), html: readFileSync(vol, 'utf8') });
    }
  };
  loop(map);
  return uit;
}

/**
 * Pagina's die buiten `app/_layout.tsx` geprerenderd worden en dus geen `<title>`
 * krijgen — QS8-829. Van deze pagina's wordt alleen de titel niet geëist; `og:url` en
 * "geen code in de head" gelden onverkort, want die komen uit `app/+html.tsx`.
 *
 * ⚠️ **Apache levert `_sitemap.html` nooit voor een gewoon adres.** Een onbekende route
 *    valt in `.htaccess` terug op `index.html` (`scripts/deploy-web.mjs`), en die
 *    heeft de titel. Alleen wie letterlijk `/_sitemap` opvraagt, krijgt dit bestand.
 *
 * ⚠️ **De uitzondering ruimt zichzelf op.** Krijgt een pagina hier tóch een titel, dan
 *    wordt de controle rood met "haal hem uit het register". 📏 Dat is precies zo
 *    gebeurd met `+not-found.html`: sinds QS8-825 (#842) valt die onder de rootlayout,
 *    en zijn rij is in QS8-829 weggehaald. Een uitzondering die niet meer nodig is en
 *    blijft staan, dekt de volgende pagina die zijn titel verliest.
 *    📏 En daarna met `_sitemap.html`: sinds QS8-833 (#849) is dat een eigen route
 *    onder de rootlayout (`app/_sitemap.tsx`), en het register is sindsdien leeg. Het
 *    mechanisme blijft: `kopBezwaren()` neemt een register als parameter, zodat de
 *    tests het met een eigen rij voeden.
 */
export const ZONDER_ROOTLAYOUT = new Map();

/**
 * De `<head>` van een pagina, of `null` als die er niet is.
 *
 * @param {string} html
 * @returns {string | null}
 */
export function kop(html) {
  const m = /<head[^>]*>([\s\S]*?)<\/head>/i.exec(html);
  return m === null ? null : m[1];
}

/**
 * De bezwaren tegen de `<head>` van één pagina — QS8-829.
 *
 * - precies één `<title>`, en die is niet leeg (behalve op `ZONDER_ROOTLAYOUT`);
 * - precies één `og:url`, en dat is het algemene adres van de site: een absoluut
 *   http(s)-adres met pad `/`, zonder query of fragment;
 * - nergens een routeparameter (`[code]`) of een pad onder `/uitnodiging`.
 *
 * ⚠️ Een groepsnaam kan in een statische export niet staan: de bouw kent geen
 *    groep. Dat de head er ook ná de hydratie geen krijgt, bewaakt
 *    `tests/beloftes/een-linkvoorbeeld-draagt-geen-groep.test.ts` in de bron.
 *
 * @param {string} pad
 * @param {string} html
 * @param {ReadonlyMap<string, string>} [vrijstellingen] standaard `ZONDER_ROOTLAYOUT`
 * @returns {string[]}
 */
export function kopBezwaren(pad, html, vrijstellingen = ZONDER_ROOTLAYOUT) {
  const head = kop(html);
  if (head === null) return [`${pad} heeft geen <head>: niet te meten.`];

  const uit = [];
  const titels = [...head.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => m[1].trim());
  const vrijgesteld = vrijstellingen.has(pad);
  if (titels.length !== 1) uit.push(`${pad} heeft ${titels.length} <title>-elementen in plaats van één.`);
  else if (titels[0] === '' && !vrijgesteld) uit.push(`${pad} heeft een lege <title>.`);
  else if (titels[0] !== '' && vrijgesteld) {
    uit.push(`${pad} heeft nu wél een <title>: haal hem uit ZONDER_ROOTLAYOUT.`);
  }

  const urls = [...head.matchAll(/<meta\s[^>]*property="og:url"[^>]*>/gi)].map(
    (m) => /content="([^"]*)"/.exec(m[0])?.[1] ?? '',
  );
  if (urls.length !== 1) uit.push(`${pad} heeft ${urls.length} og:url-tags in plaats van één.`);
  else if (!isAlgemeenAdres(urls[0])) uit.push(`${pad} heeft og:url "${urls[0]}", en dat is niet het algemene adres van de site.`);

  if (/\[[a-z_]+\]|\/uitnodiging/i.test(head)) {
    uit.push(`${pad} noemt een routeparameter of een uitnodigingsadres in de <head>.`);
  }
  return uit;
}

/** Een absoluut http(s)-adres met pad `/` en verder niets. */
export function isAlgemeenAdres(waarde) {
  try {
    const url = new URL(waarde);
    return /^https?:$/.test(url.protocol) && url.pathname === '/' && url.search === '' && url.hash === '';
  } catch {
    // Geen geldig adres: dan is het zeker niet het algemene adres.
    return false;
  }
}

/**
 * De bezwaren tegen deze pagina's: tekst in de body, een ontbrekende body, een
 * onvolledige bouw, of een head zonder titel of algemeen `og:url` (QS8-829).
 *
 * @param {ReadonlyArray<{pad: string, html: string}>} paginas
 * @param {(html: string) => string | null} lees geïnjecteerd zodat een test hem kapot kan voeden
 * @returns {string[]}
 */
export function bezwaren(paginas, lees = zichtbareTekst) {
  const uit = [];

  for (const verplicht of VERPLICHT) {
    if (!paginas.some((p) => p.pad === verplicht)) {
      uit.push(`${verplicht} ontbreekt: de bouw is niet compleet, dus hier is niets te meten.`);
    }
  }

  for (const { pad, html } of paginas) {
    const tekst = lees(html);
    if (tekst === null) uit.push(`${pad} heeft geen <body>: niet te meten, en dus geen geslaagde meting.`);
    else if (tekst !== '') uit.push(`${pad} bevat tekst in de body: "${[...tekst].slice(0, 80).join('')}".`);
    uit.push(...kopBezwaren(pad, html));
  }

  const afwijking = nietGevondenWijktAf(paginas);
  if (afwijking !== null) uit.push(afwijking);

  return uit;
}

/**
 * Bestaat er een bouw om te meten? Alleen "bestaat niet" heet ongemeten.
 *
 * ⚠️ **Elke andere fout (rechten, een bestand waar een map hoort) gooit.** Een
 *    `catch { return false }` maakte van `EACCES` een `OVERGESLAGEN`, en dus een
 *    ongemeten waar het een kapotte omgeving is (dezelfde klasse als QS8-268:
 *    alleen "er is geen server" mag zo heten).
 */
function bundelBestaat(map) {
  try {
    return statSync(map).isDirectory() && readdirSync(map).length > 0;
  } catch (fout) {
    if (fout.code === 'ENOENT' || fout.code === 'ENOTDIR') return false;
    throw fout;
  }
}

/** De nieuwste wijzigingstijd (ms) van een bestand onder deze mappen, of 0. */
export function nieuwsteWijziging(mappen) {
  let nieuwste = 0;
  const loop = (pad) => {
    for (const naam of readdirSync(pad)) {
      const vol = join(pad, naam);
      const stat = statSync(vol);
      if (stat.isDirectory()) loop(vol);
      else nieuwste = Math.max(nieuwste, stat.mtimeMs);
    }
  };
  // Een los bestand (`package-lock.json`) telt ook mee, QS8-767.
  for (const pad of mappen) {
    if (!existsSync(pad)) continue;
    if (statSync(pad).isDirectory()) loop(pad);
    else nieuwste = Math.max(nieuwste, statSync(pad).mtimeMs);
  }
  return nieuwste;
}

/**
 * Hoeveel ms is de bouw ouder dan de bron? `0` of minder: de bouw is vers genoeg.
 *
 * ⚠️ **Een oude `dist/` wordt anders groen gemeten.** `npm run deploy` laat `dist/`
 *    in de repo staan. Een sessie die daarna een laadtekst in een provider zet en
 *    de poort draait, leest dan de bouw van maandag en meldt "geen tekst": ongemeten
 *    als groen (code-critic, QS8-742). Is de bron nieuwer dan `index.html`, dan is
 *    de uitslag `OVERGESLAGEN` met de leeftijd erbij.
 *
 * ⚠️ Het meet de bronmappen (`app/`, `src/`) en niet git: een gewijzigd bestand
 *    dat nog niet gecommit is, telt ook, en dat is precies het geval waar het om
 *    gaat. `package.json` en configuratie tellen niet mee; die veranderen de
 *    prerender zelden, en een overslag die te vaak afgaat wordt uitgezet.
 */
export function bouwIsOuderDanBron(map, bronnen = BRONNEN) {
  const index = join(map, 'index.html');
  if (!existsSync(index)) return 0;
  return nieuwsteWijziging(bronnen) - statSync(index).mtimeMs;
}

/** Een pagina waar de zoekfunctie tekst in móét vinden. */
const KANARIE_HTML = '<html><head></head><body><div id="root"><p>kanarie</p></div></body></html>';

/**
 * Faalt de zoekfunctie zelf? Een `zichtbareTekst()` die altijd `''` geeft, meldt
 * bij elke echte run "geen tekst": het gevaarlijkste soort groen.
 *
 * ⚠️ Geïnjecteerd (`lees`) zodat de test hem met een kapotte versie kan voeden.
 */
export function kanarieFaalt(lees = zichtbareTekst) {
  return lees(KANARIE_HTML) !== 'kanarie';
}

function meldOverslag(reden) {
  console.error(
    `⚠ prerender-controle: OVERGESLAGEN — ${reden}\n` +
      '  Deze controle leest de geëxporteerde HTML en dwingt die bouw niet af:\n' +
      '  `expo export` kost minuten. Draai `npm run build` met dummy-`EXPO_PUBLIC_*`\n' +
      '  waarden en daarna deze controle opnieuw.\n' +
      '  Dat is geen groene uitslag maar een ongemeten.',
  );
}

/**
 * Draait de controle en geeft de exitcode terug.
 *
 * @param {string} map
 * @param {string[]} bronnen
 * @param {(html: string) => string | null} lees
 */
export function hoofd(map = DIST, bronnen = BRONNEN, lees = zichtbareTekst) {
  if (!bundelBestaat(map)) {
    meldOverslag('er is geen `dist/` om in te zoeken.');
    return 0;
  }

  const ouder = bouwIsOuderDanBron(map, bronnen);
  if (ouder > 0) {
    const uren = Math.max(1, Math.round(ouder / 3_600_000));
    meldOverslag(`de bron is ~${uren} uur nieuwer dan \`dist/index.html\`, dus die bouw zegt niets over de huidige code.`);
    return 0;
  }

  if (kanarieFaalt(lees)) {
    console.error('✗ de zoekfunctie vindt geen tekst op een pagina waar hij die móét vinden; elke uitslag zou nu "groen" zijn.');
    return 1;
  }

  const paginas = leesPaginas(map);
  const afwijkend = bezwaren(paginas, lees);

  if (afwijkend.length > 0) {
    for (const regel of afwijkend) console.error(`✗ ${regel}`);
    console.error(
      '\nDe prerender hoort neutraal te zijn (QS8-740): tekst die van de taal afhangt en vóór\n' +
        'de hydratie getekend wordt, geeft React-fout #418 bij elke client met een andere\n' +
        'taal dan de bouwmachine. Zie `docs/decisions/2026-11-19-de-prerender-is-neutraal-en-de-app-start-na-de-hydratie.md`.\n' +
        'De head hoort een titel en het algemene adres als og:url te dragen, en nooit een\n' +
        'code of groep (QS8-829, `src/shared/web/linkvoorbeeld.ts`).',
    );
    return 1;
  }

  console.log(`prerender-controle: ${paginas.length} pagina's, geen zichtbare tekst in een body, en elke head met titel en algemeen og:url.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(hoofd(process.argv[2] ?? DIST));
}
