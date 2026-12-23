import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { extname, join, relative, resolve, sep } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { htaccessInhoud } from '../../scripts/deploy-web.mjs';
import { beantwoord } from '../../scripts/htaccess-routering.mjs';
import { bouwIsOuderDanBron } from '../../scripts/prerender-controle.mjs';
import { dsnReden } from './dsn';

import { CHROMIUM_VLAGGEN } from './lettertype';

/**
 * Een onbekend adres geeft geen React-fout #418, op een echte export — QS8-825.
 *
 * ⚠️ **De belofte is een eigenschap van drie dingen samen**, en daarom meet deze test
 *    ze samen: de `.htaccess` die een onbekend adres naar `index.html` stuurt
 *    (`htaccessInhoud()`, geserveerd met het geijkte Apache-model `beantwoord()`),
 *    de vooraf getekende `index.html` uit `expo export`, en de eerste clientronde in
 *    een echte Chromium. 📏 Vóór de reparatie gaf `/groepen` live en lokaal 1× #418
 *    per lading, in nl-NL en en-US: de systeemroute van expo-router tekent buiten
 *    `RootLayout`. De naad in de routeboom bewaakt `tests/beloftes/onbekende-route.test.ts`.
 *
 * ⚠️⚠️ **Zonder export meet hij niets, en dat zegt hij.** `expo export` kost minuten en
 *    de nachtelijke browserbaan (`.github/workflows/browsertest.yml`) bouwt niet. Zonder
 *    `index.html` in de exportmap slaat deze suite zich luid over (ONGEMETEN, niet
 *    groen). Een export die ouder is dan `app/` of `src/` telt ook als ongemeten, want een
 *    verouderde bouw groen meten is ongemeten als groen (`bouwIsOuderDanBron()`, QS8-742).
 *    Wie de map met `ONBEKENDE_ROUTE_EXPORT` noemt, beweert te meten: dan werpen allebei.
 *
 * ⚠️ **Geen verzoek verlaat de machine.** Alles wat niet naar de lokale server gaat,
 *    wordt afgebroken: de export draagt de `EXPO_PUBLIC_SUPABASE_URL` van de bouw, en
 *    die mag nooit productie zijn tijdens een test.
 *
 * ⚠️ **Het eindsignaal is tekst in `#root`**, en niet een vaste wachttijd en ook niet
 *    de doorverwijzing naar `/aanmelden`. Prerender en eerste clientronde zijn leeg
 *    (QS8-740), dus tekst betekent: de hydratie is voorbij, en een #418 is al gevallen.
 *    De doorverwijzing was het eerste signaal, en de ijking liet zien dat dat de
 *    verkeerde grendel brak: zonder de reparatie verwijst de systeemroute niet door,
 *    en de tests vielen om op een time-out in plaats van op de #418.
 *
 * Gebruik:
 *   npm run build                       # of: npx expo export --platform web (dummy EXPO_PUBLIC_*)
 *   npm run test:browser -- tests/browser/onbekende-route.test.ts
 *
 * IJKING — met de hand, 06-12-2026, mutatie per grendel, op een verse export:
 *   met `app/+not-found.tsx`          → 6 van 6 groen (2 onbekende adressen + `/`, × 2 talen)
 *   zonder `app/+not-found.tsx`       → 4 rood (de onbekende adressen, beide talen), elk op
 *                                       `expected [ Array(1) ] to deeply equal []` met
 *                                       "Minified React error #418"; `/` blijft groen
 *   QS8-833, `/_sitemap`, met de systeemroute terug (verse export zonder `app/_sitemap.tsx`,
 *                                       gebouwd met `--clear`) → 2 rood (beide talen) op
 *                                       `not to match /\.tsx\b/` met de routelijst erin;
 *                                       met `app/_sitemap.tsx` groen. ⚠️ Zonder `--clear` gaf
 *                                       de mutant 8 groen: Metro leverde een bundel uit de
 *                                       cache van een eerdere proef met `sitemap: false` in
 *                                       `app.json`. De cachesleutel kijkt niet naar `app.json`.
 *   een eerste versie wachtte op `/aanmelden` → rood op een time-out van 5 s, niet op de
 *                                       #418: de verkeerde grendel. Vervangen, zie boven.
 */

const WORTEL = resolve(__dirname, '..', '..');
const GENOEMD = process.env.ONBEKENDE_ROUTE_EXPORT;
const EXPORT = resolve(WORTEL, GENOEMD ?? 'dist');
const ONBEKEND = ['/groepen', '/iets/onbekends-xyz'];
const TALEN = ['nl-NL', 'en-US'];

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
};

interface Antwoord {
  status: () => number;
  headers: () => Record<string, string>;
}
interface Pagina {
  on: (soort: 'console' | 'pageerror', f: (x: { type?: () => string; text?: () => string; message?: string }) => void) => void;
  goto: (url: string, o?: { waitUntil?: string }) => Promise<Antwoord | null>;
  waitForFunction: (f: () => boolean, arg?: unknown, o?: { timeout?: number }) => Promise<unknown>;
  waitForTimeout: (ms: number) => Promise<void>;
  evaluate: <T>(f: () => T) => Promise<T>;
}
interface Context {
  route: (patroon: string, f: (r: { request: () => { url: () => string }; abort: () => Promise<void>; continue: () => Promise<void> }) => Promise<void>) => Promise<void>;
  newPage: () => Promise<Pagina>;
  close: () => Promise<void>;
}
interface Browser {
  newContext: (o: { locale: string }) => Promise<Context>;
  close: () => Promise<void>;
}
type Pw = { chromium: { launch: (o?: { args?: string[] }) => Promise<Browser> } };

function bestandenIn(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    return statSync(pad).isDirectory() ? bestandenIn(pad) : [pad];
  });
}

/**
 * Is er een verse export om te meten? Zo niet: luid overslaan, of werpen als iemand beweerde te meten.
 *
 * ⚠️ **Een verouderde export is ongemeten, geen rood**, net als in `prerender:controle`.
 *    `npm run deploy` laat `dist/` staan; werpen zou de poort van elke sessie rood maken die
 *    daarna één bronbestand raakt. 📏 Zo gebeurde het in de eerste poortrun (06-12-2026), en
 *    dat sloeg ook de indeling van de browserstap in `tests/scripts/poort.test.ts` om.
 */
function heeftExport(): boolean {
  let reden: string | null = null;
  try {
    if (!statSync(join(EXPORT, 'index.html')).isFile()) reden = 'geen index.html';
  } catch {
    reden = 'geen index.html';
  }
  if (reden === null) {
    const achterstand = bouwIsOuderDanBron(EXPORT);
    if (achterstand > 0) reden = `de export is ${Math.round(achterstand / 1000)} s ouder dan app/ of src/; bouw opnieuw`;
    reden ??= dsnReden(EXPORT);
  }
  if (reden !== null && GENOEMD !== undefined) {
    throw new Error(`ONBEKENDE_ROUTE_EXPORT=${GENOEMD}: ${reden}`);
  }
  // `process.stderr` en niet `console.warn`: vitest slikt console-uitvoer van een bestand dat
  // zich helemaal overslaat, en dan is "ongemeten" niet meer te zien (gemeten, 06-12-2026).
  if (reden !== null) process.stderr.write(`⚠ tests/browser/onbekende-route: ONGEMETEN in ${EXPORT}: ${reden}\n`);
  return reden === null;
}

function laadPlaywright(): Pw | null {
  try {
    return createRequire(import.meta.url)('playwright') as Pw;
  } catch (fout) {
    if (process.env.BROWSER_TEST === '1') {
      throw new Error('BROWSER_TEST=1 maar `playwright` is niet te laden', { cause: fout });
    }
    console.warn('⚠ tests/browser/onbekende-route: ONGEMETEN, `playwright` is hier niet te laden');
    return null;
  }
}

/** Serveert de export zoals Hostinger dat doet: via de gegenereerde `.htaccess`. */
function startServer(): Server {
  const bestanden = bestandenIn(EXPORT).map((pad) => relative(EXPORT, pad).split(sep).join('/'));
  const htaccess = htaccessInhoud(bestanden.filter((pad) => /\[[^/]+\]\.html$/.test(pad)));
  return createServer((verzoek, antwoord) => {
    const uitkomst = beantwoord(htaccess, bestanden, decodeURIComponent(verzoek.url ?? '/'));
    if (uitkomst.status !== 200 || uitkomst.bestand === undefined) {
      antwoord.writeHead(uitkomst.status);
      antwoord.end();
      return;
    }
    const pad = join(EXPORT, uitkomst.bestand.replace(/^\//, ''));
    antwoord.writeHead(200, {
      'content-type': TYPES[extname(pad)] ?? 'application/octet-stream',
      'x-bestand': uitkomst.bestand.replace(/^\//, ''),
    });
    antwoord.end(readFileSync(pad));
  }).listen(0, '127.0.0.1');
}

const meetbaar = heeftExport();
const pw = meetbaar ? laadPlaywright() : null;

describe.skipIf(!meetbaar || pw === null)('een onbekend adres op de webexport', () => {
  let browser: Browser;
  let server: Server;
  let basis: string;

  beforeAll(async () => {
    server = startServer();
    await new Promise<void>((klaar) => server.once('listening', () => klaar()));
    basis = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    browser = await pw!.chromium.launch({ args: CHROMIUM_VLAGGEN });
  });

  afterAll(async () => {
    await browser?.close();
    server?.close();
  });

  /** Laadt één adres en geeft het geserveerde bestand, de status en het aantal #418 terug. */
  async function laad(adres: string, taal: string) {
    const context = await browser.newContext({ locale: taal });
    await context.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
    const pagina = await context.newPage();
    const fouten: string[] = [];
    pagina.on('console', (m) => {
      if (m.type?.() === 'error') fouten.push(m.text?.() ?? '');
    });
    pagina.on('pageerror', (e) => fouten.push(e.message ?? ''));
    const antwoord = await pagina.goto(`${basis}${adres}`, { waitUntil: 'load' });
    // Tekst in #root komt pas ná de hydratie: de prerender en de eerste clientronde
    // zijn allebei leeg (QS8-740), ook bij de systeemroute van expo-router (NoSSR).
    await pagina.waitForFunction(() => (document.getElementById('root')?.innerText ?? '').trim() !== '', undefined, {
      timeout: 20_000,
    });
    await pagina.waitForTimeout(500);
    const tekst = await pagina.evaluate(() => document.body.innerText);
    await context.close();
    return {
      tekst,
      status: antwoord?.status(),
      bestand: antwoord?.headers()['x-bestand'],
      hydratiefouten: fouten.filter((f) => /#418|#419|#423|hydrat/i.test(f)),
    };
  }

  for (const taal of TALEN) {
    for (const adres of ONBEKEND) {
      it(`${adres} in ${taal}: index.html, status 200, geen #418`, { timeout: 30_000 }, async () => {
        const uitkomst = await laad(adres, taal);
        expect(uitkomst.status).toBe(200);
        expect(uitkomst.bestand).toBe('index.html');
        expect(uitkomst.hydratiefouten).toEqual([]);
      });
    }

    // QS8-833: de systeemroute van expo-router somde hier elk bestand in app/ op, met
    // de bestandsnamen erbij ("aanmelden.tsx"). Een routelijst is dus te herkennen aan
    // een bestandsnaam van een route.
    it(`/_sitemap in ${taal}: geen routelijst, status 200, geen #418`, { timeout: 30_000 }, async () => {
      const uitkomst = await laad('/_sitemap', taal);
      expect(uitkomst.status).toBe(200);
      expect(uitkomst.tekst).not.toMatch(/\.tsx\b/);
      expect(uitkomst.hydratiefouten).toEqual([]);
    });

    it(`/ in ${taal} (controle): geen #418`, { timeout: 30_000 }, async () => {
      const uitkomst = await laad('/', taal);
      expect(uitkomst.status).toBe(200);
      expect(uitkomst.hydratiefouten).toEqual([]);
    });
  }
});
