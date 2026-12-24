import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { extname, join, relative, resolve, sep } from 'node:path';
import { crc32 } from 'node:zlib';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { htaccessInhoud } from '../../scripts/deploy-web.mjs';
import { beantwoord } from '../../scripts/htaccess-routering.mjs';
import { bouwIsOuderDanBron } from '../../scripts/prerender-controle.mjs';
import { dsnReden } from './dsn';
import { schilBestand } from '../../scripts/sw-lijst.mjs';

import { CHROMIUM_VLAGGEN } from './lettertype';

/**
 * De app opent zonder netwerk, op een echte export — QS8-916.
 *
 * ⚠️ **"Zonder netwerk" is hier: de server staat uit**, en niet alleen
 *    `context.setOffline()`. Playwright routeert de verzoeken van een service
 *    worker niet door `context.route()`, en of `setOffline` ze tegenhoudt
 *    verschilt per versie; een server die dicht is, is voor elke laag dicht.
 *    `setOffline` staat er dáárnaast, zodat `navigator.onLine` ook `false` zegt,
 *    zoals op een toestel in de vliegtuigstand.
 *
 * ⚠️ **De belofte is drie dingen samen:** `scripts/sw-lijst.mjs` (welke bestanden),
 *    `public/sw.js` (installeren en offline beantwoorden) en de registratie met de
 *    balk (`src/shared/werker`, `Verbindingsbalk`). Elk heeft zijn eigen test; dit
 *    is de naad (regel 18, vraag 1).
 *
 * ⚠️ **En hij kijkt na afloop in de Cache Storage**: alles wat erin staat is van
 *    deze origin en een schilbestand. Een Supabase-antwoord of een token zou
 *    hier een ander adres of een ander pad dragen.
 *
 * Zonder export, of met een export zonder `sw-lijst.json` (een kale
 * `expo export` in plaats van `npm run build`), meet hij niets en zegt hij dat;
 * met `OFFLINE_EXPORT` gezet werpt hij dan, zoals `onbekende-route.test.ts`.
 *
 * `OFFLINE_AFDRUKKEN=<map>` schrijft de afdrukken van de offline staat weg
 * (390 en 1280 px, licht en donker).
 */

const WORTEL = resolve(__dirname, '..', '..');
const GENOEMD = process.env.OFFLINE_EXPORT;
const EXPORT = resolve(WORTEL, GENOEMD ?? 'dist');
const AFDRUKKEN = process.env.OFFLINE_AFDRUKKEN;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
};

interface Pagina {
  goto: (url: string, o?: { waitUntil?: string; timeout?: number }) => Promise<unknown>;
  reload: (o?: { waitUntil?: string; timeout?: number }) => Promise<unknown>;
  waitForFunction: (f: () => unknown, arg?: unknown, o?: { timeout?: number }) => Promise<unknown>;
  waitForTimeout: (ms: number) => Promise<void>;
  evaluate: <T>(f: () => T | Promise<T>) => Promise<T>;
  screenshot: (o: { path: string; fullPage?: boolean }) => Promise<unknown>;
}
interface Context {
  route: (patroon: string, f: (r: { request: () => { url: () => string }; abort: () => Promise<void>; continue: () => Promise<void> }) => Promise<void>) => Promise<void>;
  newPage: () => Promise<Pagina>;
  setOffline: (uit: boolean) => Promise<void>;
  addInitScript: (f: () => void) => Promise<void>;
  close: () => Promise<void>;
}
interface Browser {
  newContext: (o: { locale: string; colorScheme: 'light' | 'dark'; viewport: { width: number; height: number } }) => Promise<Context>;
  close: () => Promise<void>;
}
type Pw = { chromium: { launch: (o?: { args?: string[] }) => Promise<Browser> } };

function bestandenIn(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    return statSync(pad).isDirectory() ? bestandenIn(pad) : [pad];
  });
}

function heeftExport(): boolean {
  let reden: string | null = null;
  try {
    if (!statSync(join(EXPORT, 'sw-lijst.json')).isFile()) reden = 'geen sw-lijst.json';
  } catch {
    reden = 'geen sw-lijst.json (bouw met `npm run build`)';
  }
  if (reden === null) {
    const achterstand = bouwIsOuderDanBron(EXPORT);
    if (achterstand > 0) reden = `de export is ${Math.round(achterstand / 1000)} s ouder dan app/ of src/; bouw opnieuw`;
    reden ??= dsnReden(EXPORT);
  }
  if (reden !== null && GENOEMD !== undefined) throw new Error(`OFFLINE_EXPORT=${GENOEMD}: ${reden}`);
  if (reden !== null) process.stderr.write(`⚠ tests/browser/offline: ONGEMETEN in ${EXPORT}: ${reden}\n`);
  return reden === null;
}

function laadPlaywright(): Pw | null {
  try {
    return createRequire(import.meta.url)('playwright') as Pw;
  } catch (fout) {
    if (process.env.BROWSER_TEST === '1') throw new Error('BROWSER_TEST=1 maar `playwright` is niet te laden', { cause: fout });
    process.stderr.write('⚠ tests/browser/offline: ONGEMETEN, `playwright` is hier niet te laden\n');
    return null;
  }
}

/**
 * Wat de CDN van Hostinger met elke PNG doet (QS8-1003, gemeten 23-12-2026): een
 * geldige PNG met andere bytes. Hier een `tEXt`-blok vlak vóór `IEND`; met een
 * worker die de som van een PNG toetst, installeert de schil hierop niet.
 */
function hercodeer(png: Buffer): Buffer {
  const data = Buffer.from('tEXtComment\0hcdn', 'latin1');
  const blok = Buffer.alloc(data.length + 8);
  blok.writeUInt32BE(data.length - 4, 0);
  data.copy(blok, 4);
  blok.writeUInt32BE(crc32(data), data.length + 4);
  return Buffer.concat([png.subarray(0, -12), blok, png.subarray(-12)]);
}

/** Serveert de export zoals Hostinger: via de gegenereerde `.htaccess`, en met hercodeerde PNG's. */
function startServer(poort = 0): Server {
  const bestanden = bestandenIn(EXPORT).map((pad) => relative(EXPORT, pad).split(sep).join('/'));
  const htaccess = htaccessInhoud(bestanden.filter((pad) => /\[[^/]+\]\.html$/.test(pad)));
  return createServer((verzoek, antwoord) => {
    const uitkomst = beantwoord(htaccess, bestanden, decodeURIComponent((verzoek.url ?? '/').split('?')[0]!));
    if (uitkomst.status !== 200 || uitkomst.bestand === undefined) {
      antwoord.writeHead(uitkomst.status);
      antwoord.end();
      return;
    }
    const pad = join(EXPORT, uitkomst.bestand.replace(/^\//, ''));
    antwoord.writeHead(200, { 'content-type': TYPES[extname(pad)] ?? 'application/octet-stream' });
    antwoord.end(extname(pad) === '.png' ? hercodeer(readFileSync(pad)) : readFileSync(pad));
  }).listen(poort, '127.0.0.1');
}

function sluit(server: Server): Promise<void> {
  server.closeAllConnections();
  return new Promise((klaar) => server.close(() => klaar()));
}

const meetbaar = heeftExport();
const pw = meetbaar ? laadPlaywright() : null;

const STANDEN = [
  { breedte: 390, hoogte: 844, thema: 'light' as const },
  { breedte: 390, hoogte: 844, thema: 'dark' as const },
  { breedte: 1280, hoogte: 800, thema: 'light' as const },
  { breedte: 1280, hoogte: 800, thema: 'dark' as const },
];

describe.skipIf(!meetbaar || pw === null)('de app opent zonder netwerk', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await pw!.chromium.launch({ args: CHROMIUM_VLAGGEN });
    if (AFDRUKKEN) mkdirSync(AFDRUKKEN, { recursive: true });
  });

  afterAll(async () => {
    await browser?.close();
  });

  for (const stand of STANDEN) {
    it(`${stand.breedte} px, ${stand.thema}: de schil uit de cache en de balk "Geen verbinding"`, { timeout: 90_000 }, async () => {
      let server = startServer();
      await new Promise<void>((klaar) => server.once('listening', () => klaar()));
      const poort = (server.address() as AddressInfo).port;
      const basis = `http://127.0.0.1:${poort}`;
      const context = await browser.newContext({
        locale: 'nl-NL',
        colorScheme: stand.thema,
        viewport: { width: stand.breedte, height: stand.hoogte },
      });
      try {
        // Het uiterlijk volgt de keuze in de app en niet het systeem (standaard donker); voor licht zetten we die keuze.
        if (stand.thema === 'light') {
          await context.addInitScript(() => localStorage.setItem('goalbuddies.thema', 'navy-licht'));
        }
        await context.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
        const pagina = await context.newPage();
        await pagina.goto(`${basis}/`, { waitUntil: 'load' });

        // Eerst online: de worker installeert, vult zijn cache en neemt de pagina over.
        // ⚠️ Een lus met `evaluate` en niet `waitForFunction`: die nam de belofte van een
        //    async functie als "waar" en ging meteen door (gemeten, eerste run).
        let klaar = false;
        for (let poging = 0; poging < 120 && !klaar; poging++) {
          klaar = await pagina.evaluate(async () => {
            if (!navigator.serviceWorker.controller) return false;
            for (const naam of await caches.keys()) {
              if (naam.startsWith('gb-schil-') && (await caches.match('/sw-lijst.json', { cacheName: naam }))) return true;
            }
            return false;
          });
          if (!klaar) await pagina.waitForTimeout(500);
        }
        expect(klaar, 'de worker installeerde niet binnen 60 s').toBe(true);

        // Dan echt offline: de server dicht, en het toestel zegt `offline`.
        await sluit(server);
        await context.setOffline(true);
        await pagina.reload({ waitUntil: 'load', timeout: 30_000 });
        await pagina.waitForFunction(() => document.querySelector('[data-testid="verbindingsbalk"]') !== null, undefined, {
          timeout: 20_000,
        });
        const tekst = await pagina.evaluate(() => document.body.innerText);
        expect(tekst).toContain('Geen verbinding');

        if (AFDRUKKEN) {
          await pagina.waitForTimeout(500);
          await pagina.screenshot({ path: join(AFDRUKKEN, `offline-${stand.breedte}-${stand.thema}.png`) });
        }

        // Wat er in de Cache Storage staat: alleen deze origin, alleen de schil.
        const inhoud = await pagina.evaluate(async () => {
          const uit: string[] = [];
          for (const naam of await caches.keys()) {
            const c = await caches.open(naam);
            for (const r of await c.keys()) uit.push(r.url);
          }
          return uit;
        });
        expect(inhoud.length).toBeGreaterThan(10);
        for (const url of inhoud) {
          const u = new URL(url);
          expect(u.origin).toBe(basis);
          expect(u.search).toBe('');
          expect(schilBestand(u.pathname) || u.pathname === '/sw-lijst.json').toBe(true);
        }

        // En weer online: de balk gaat weg.
        server = startServer(poort);
        await new Promise<void>((klaar) => server.once('listening', () => klaar()));
        await context.setOffline(false);
        await pagina.waitForFunction(() => document.querySelector('[data-testid="verbindingsbalk"]') === null, undefined, {
          timeout: 10_000,
        });
      } finally {
        await context.close();
        if (server.listening) await sluit(server);
      }
    });
  }
});
