import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { extname, join, relative, resolve, sep } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { htaccessInhoud } from '../../scripts/deploy-web.mjs';
import { beantwoord } from '../../scripts/htaccess-routering.mjs';
import { bouwIsOuderDanBron } from '../../scripts/prerender-controle.mjs';
import { dsnReden } from './dsn';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';
import { NA_BUNDEL_MS, STARTMELDING_ID, ZONDER_BUNDEL_MS } from '../../src/shared/web/startmelding';

import { CHROMIUM_VLAGGEN } from './lettertype';

/**
 * Laadt de bundel niet, dan staat er een melding met een herlaadknop, en geen leeg scherm (QS8-949).
 *
 * ⚠️ **Op een echte export en via de gegenereerde `.htaccess`.** Zo is ook de naad met QS8-945 gemeten: een bundel die
 *    er niet meer is, geeft 404 en geen HTML.
 *
 * ⚠️ De tweede helft is net zo belangrijk: een trage start die wel werkt, krijgt geen melding.
 *
 * Zonder export meet hij niets en zegt hij dat; met `STARTMELDING_EXPORT` gezet werpt hij dan, zoals
 * `tests/browser/onbekende-route.test.ts`. `STARTMELDING_AFDRUKKEN=<map>` schrijft de afdrukken weg.
 *
 * IJKING: zie de tabel in `docs/decisions/2026-12-22-als-de-app-niet-start.md`.
 */

const WORTEL = resolve(__dirname, '..', '..');
const GENOEMD = process.env.STARTMELDING_EXPORT;
const EXPORT = resolve(WORTEL, GENOEMD ?? 'dist');
const AFDRUKKEN = process.env.STARTMELDING_AFDRUKKEN;
const KIEZER = `#${STARTMELDING_ID}`;
const BUNDEL = /^\/_expo\/static\/js\/web\/entry-[^/]+\.js$/;
/** Langer dan `NA_BUNDEL_MS`, en korter dan `ZONDER_BUNDEL_MS`: een trage verbinding die het wel haalt. */
const TRAAG_MS = NA_BUNDEL_MS + 3_000;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
};

interface Pagina {
  goto: (url: string, o?: { waitUntil?: string }) => Promise<unknown>;
  waitForSelector: (kiezer: string, o?: { timeout?: number; state?: 'attached' | 'detached' }) => Promise<unknown>;
  waitForFunction: (f: () => unknown, arg?: unknown, o?: { timeout?: number }) => Promise<unknown>;
  waitForTimeout: (ms: number) => Promise<void>;
  click: (kiezer: string) => Promise<void>;
  innerText: (kiezer: string) => Promise<string>;
  locator: (kiezer: string) => { count: () => Promise<number> };
  screenshot: (o: { path: string }) => Promise<unknown>;
}
interface Context {
  route: (patroon: string, f: (r: { request: () => { url: () => string }; abort: () => Promise<void>; continue: () => Promise<void> }) => Promise<void>) => Promise<void>;
  newPage: () => Promise<Pagina>;
  addInitScript: (f: () => void) => Promise<void>;
  close: () => Promise<void>;
}
interface Contextkeuze {
  readonly locale: string;
  readonly viewport?: { readonly width: number; readonly height: number };
  readonly deviceScaleFactor?: number;
}
interface Browser {
  newContext: (o: Contextkeuze) => Promise<Context>;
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
    if (!statSync(join(EXPORT, 'index.html')).isFile()) reden = 'geen index.html';
  } catch {
    reden = 'geen index.html (bouw met `npm run build`)';
  }
  if (reden === null) {
    const achterstand = bouwIsOuderDanBron(EXPORT);
    if (achterstand > 0) reden = `de export is ${Math.round(achterstand / 1000)} s ouder dan app/ of src/; bouw opnieuw`;
    reden ??= dsnReden(EXPORT);
  }
  if (reden !== null && GENOEMD !== undefined) throw new Error(`STARTMELDING_EXPORT=${GENOEMD}: ${reden}`);
  if (reden !== null) process.stderr.write(`⚠ tests/browser/app-start-niet: ONGEMETEN in ${EXPORT}: ${reden}\n`);
  return reden === null;
}

function laadPlaywright(): Pw | null {
  try {
    return createRequire(import.meta.url)('playwright') as Pw;
  } catch (fout) {
    if (process.env.BROWSER_TEST === '1') throw new Error('BROWSER_TEST=1 maar `playwright` is niet te laden', { cause: fout });
    process.stderr.write('⚠ tests/browser/app-start-niet: ONGEMETEN, `playwright` is hier niet te laden\n');
    return null;
  }
}

/** `weg`: het bestand staat er niet meer. `html`: de server van vóór QS8-945. `hangt`: er komt geen antwoord. */
type Bundelstand = 'goed' | 'weg' | 'html' | 'hangt' | 'traag';

interface Opstelling {
  readonly server: Server;
  readonly basis: string;
  stand: Bundelstand;
  /** De status van elk verzoek om de bundel. */
  readonly statussen: number[];
  laatLos: () => void;
}

/** De export achter de gegenereerde `.htaccess`, met een bundel die zich misdraagt. */
async function stelOp(stand: Bundelstand): Promise<Opstelling> {
  const alle = bestandenIn(EXPORT).map((pad) => relative(EXPORT, pad).split(sep).join('/'));
  const htaccess = htaccessInhoud(alle.filter((pad) => /\[[^/]+\]\.html$/.test(pad)));
  const wachtend: (() => void)[] = [];

  const server = createServer((verzoek, antwoord) => {
    const adres = decodeURIComponent((verzoek.url ?? '/').split('?')[0]!);
    const bundel = BUNDEL.test(adres);
    const aanwezig = bundel && o.stand === 'weg' ? alle.filter((pad) => !BUNDEL.test(`/${pad}`)) : alle;
    const uitkomst = beantwoord(htaccess, aanwezig, adres);
    const bestand = bundel && o.stand === 'html' ? 'index.html' : uitkomst.bestand;
    const stuur = () => {
      if (bundel) o.statussen.push(uitkomst.status);
      antwoord.writeHead(uitkomst.status, bestand === undefined ? {} : { 'content-type': TYPES[extname(bestand)] ?? 'application/octet-stream' });
      antwoord.end(bestand === undefined ? undefined : readFileSync(join(EXPORT, bestand)));
    };
    if (bundel && o.stand === 'hangt') wachtend.push(stuur);
    else if (bundel && o.stand === 'traag') setTimeout(stuur, TRAAG_MS);
    else stuur();
  }).listen(0, '127.0.0.1');
  await new Promise<void>((klaar) => server.once('listening', () => klaar()));

  const o: Opstelling = {
    server,
    basis: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stand,
    statussen: [],
    laatLos: () => wachtend.splice(0).forEach((f) => f()),
  };
  return o;
}

const meetbaar = heeftExport();
const pw = meetbaar ? laadPlaywright() : null;

describe.skipIf(!meetbaar || pw === null)('de app start niet', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await pw!.chromium.launch({ args: CHROMIUM_VLAGGEN });
    if (AFDRUKKEN) mkdirSync(AFDRUKKEN, { recursive: true });
  });
  afterAll(async () => {
    await browser?.close();
  });

  async function metPagina(
    stand: Bundelstand,
    proef: (pagina: Pagina, o: Opstelling) => Promise<void>,
    keuze: Contextkeuze = { locale: 'nl-NL' },
    voorbereiding?: () => void,
  ) {
    const o = await stelOp(stand);
    const context = await browser.newContext(keuze);
    try {
      if (voorbereiding) await context.addInitScript(voorbereiding);
      await context.route('**/*', (r) => (r.request().url().startsWith(o.basis) ? r.continue() : r.abort()));
      const pagina = await context.newPage();
      // `commit`: bij een hangende bundel komt `load` nooit.
      await pagina.goto(`${o.basis}/aanmelden`, { waitUntil: 'commit' });
      await proef(pagina, o);
    } finally {
      await context.close();
      o.server.closeAllConnections();
      o.server.close();
    }
  }

  const appGestart = (pagina: Pagina) =>
    pagina.waitForFunction(() => (document.getElementById('root')?.innerText ?? '').trim() !== '', undefined, { timeout: 30_000 });

  it.concurrent('een weggehaalde bundel geeft 404 en de melding; opnieuw laden start de app', { timeout: 90_000 }, async () => {
    await metPagina('weg', async (pagina, o) => {
      await pagina.waitForSelector(KIEZER, { timeout: NA_BUNDEL_MS + 10_000 });
      expect(o.statussen).toEqual([404]);
      const tekst = await pagina.innerText(KIEZER);
      expect(tekst).toContain(nl['startmelding.kop']);
      expect(tekst).toContain(nl['startmelding.tekst']);

      o.stand = 'goed';
      await pagina.click(`${KIEZER} button`);
      await appGestart(pagina);
      expect(await pagina.locator(KIEZER).count()).toBe(0);
    });
  });

  it.concurrent('HTML in plaats van JavaScript geeft de melding, in het Engels bij een Engels apparaat', { timeout: 60_000 }, async () => {
    await metPagina(
      'html',
      async (pagina) => {
        await pagina.waitForSelector(KIEZER, { timeout: NA_BUNDEL_MS + 10_000 });
        expect(await pagina.innerText(KIEZER)).toContain(en['startmelding.kop']);
      },
      { locale: 'en-US' },
    );
  });

  it.concurrent('een bundel zonder antwoord geeft de melding, en die gaat weg als hij toch komt', { timeout: 120_000 }, async () => {
    await metPagina('hangt', async (pagina, o) => {
      await pagina.waitForSelector(KIEZER, { timeout: ZONDER_BUNDEL_MS + 10_000 });
      o.laatLos();
      await pagina.waitForSelector(KIEZER, { timeout: 30_000, state: 'detached' });
      await appGestart(pagina);
    });
  });

  it.concurrent('een trage start die wel werkt, krijgt geen melding: niet ervoor en niet erna', { timeout: 90_000 }, async () => {
    await metPagina('traag', async (pagina) => {
      await pagina.waitForTimeout(TRAAG_MS - 1_000);
      expect(await pagina.locator(KIEZER).count(), 'melding terwijl de bundel nog onderweg was').toBe(0);
      await appGestart(pagina);
      await pagina.waitForTimeout(NA_BUNDEL_MS + 1_000);
      expect(await pagina.locator(KIEZER).count(), 'melding terwijl de app draait').toBe(0);
    });
  });

  describe.skipIf(!AFDRUKKEN)('afdrukken', () => {
    for (const [width, height] of [[390, 844], [1280, 800]] as const) {
      for (const [taal, locale] of [['nl', 'nl-NL'], ['en', 'en-US']] as const) {
        for (const licht of [true, false]) {
          it(`${width} ${taal} ${licht ? 'licht' : 'donker'}`, { timeout: 60_000 }, async () => {
            await metPagina(
              'weg',
              async (pagina) => {
                await pagina.waitForSelector(KIEZER, { timeout: NA_BUNDEL_MS + 10_000 });
                await pagina.screenshot({ path: join(AFDRUKKEN!, `melding-${licht ? 'licht' : 'donker'}-${width}-${taal}.png`) });
              },
              { locale, viewport: { width, height }, deviceScaleFactor: 2 },
              licht ? () => localStorage.setItem('goalbuddies.thema', 'navy-licht') : undefined,
            );
          });
        }
      }
    }
  });
});
