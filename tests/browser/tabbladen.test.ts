import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { extname, join, relative, resolve, sep } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { nl } from '../../src/shared/i18n/nl';
import { htaccessInhoud } from '../../scripts/deploy-web.mjs';
import { beantwoord } from '../../scripts/htaccess-routering.mjs';
import { bouwIsOuderDanBron } from '../../scripts/prerender-controle.mjs';
import { dsnReden } from './dsn';

import { CHROMIUM_VLAGGEN } from './lettertype';

/**
 * Van Vandaag naar Groep naar Beoordelen, zonder te herladen — QS8-940.
 *
 * ⚠️ **De fout bestond alleen in deze route.** Elk scherm apart geopend werkte. Pas
 *    het tweede scherm viel om, want tabbladen blijven gemount en allebei vroegen ze
 *    om hetzelfde realtime-kanaal. `tests/beloftes/realtime-tegelijk.test.ts` toetst
 *    de datalaag; dit is de naad met de echte navigator en de echte bundel.
 *
 * De sessie is verzonnen en Supabase is nagebootst: er gaat geen enkel verzoek de
 * machine uit. Zonder verse export meet hij niets en zegt hij dat; met
 * `TABBLADEN_EXPORT` gezet werpt hij dan, zoals `offline.test.ts`.
 */

const WORTEL = resolve(__dirname, '..', '..');
const GENOEMD = process.env.TABBLADEN_EXPORT;
const EXPORT = resolve(WORTEL, GENOEMD ?? 'dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
};
const IK = '11111111-1111-4111-8111-111111111111';
const BUDDY = '22222222-2222-4222-8222-222222222222';
const ANDER = '33333333-3333-4333-8333-333333333333';
const FOUTKOP = 'Dit scherm kon niet getoond worden';

interface Verzoek { url: () => string; method: () => string; headers: () => Record<string, string> }
interface Route { request: () => Verzoek; continue: () => Promise<void>; fulfill: (o: { status: number; headers: Record<string, string>; body?: string }) => Promise<void> }
interface Socket { onMessage: (f: (m: string) => void) => void; onClose: (f: () => void) => void; send: (m: string) => void }
interface Plek { filter: (o: { visible: boolean }) => Plek; first: () => Plek; click: (o?: { timeout?: number }) => Promise<void>; fill: (t: string) => Promise<void>; count: () => Promise<number>; waitFor: (o: { timeout: number }) => Promise<void> }
interface Pagina {
  goto: (url: string, o?: { waitUntil?: string }) => Promise<unknown>;
  getByText: (t: string, o?: { exact: boolean }) => Plek;
  getByLabel: (t: string, o: { exact: boolean }) => Plek;
  getByRole: (rol: 'link' | 'button', o: { name: string; exact: boolean }) => Plek;
  waitForTimeout: (ms: number) => Promise<void>;
  on: (soort: 'pageerror', f: (e: Error) => void) => void;
}
interface Context {
  route: (p: string, f: (r: Route) => Promise<void>) => Promise<void>;
  routeWebSocket: (p: RegExp, f: (ws: Socket) => void) => Promise<void>;
  addInitScript: (f: (s: string) => void, arg: string) => Promise<void>;
  newPage: () => Promise<Pagina>;
  close: () => Promise<void>;
}
interface Browser {
  newContext: (o: { locale: string; viewport: { width: number; height: number } }) => Promise<Context>;
  close: () => Promise<void>;
}
type Pw = { chromium: { launch: (o?: { args?: string[] }) => Promise<Browser> } };

function heeftExport(): boolean {
  let reden: string | null = null;
  try {
    statSync(join(EXPORT, 'index.html'));
    const achterstand = bouwIsOuderDanBron(EXPORT);
    if (achterstand > 0) reden = `de export is ${Math.round(achterstand / 1000)} s ouder dan app/ of src/; bouw opnieuw`;
    reden = reden ?? dsnReden(EXPORT);
  } catch {
    reden = 'geen export (bouw met `npm run build`)';
  }
  if (reden !== null && GENOEMD !== undefined) throw new Error(`TABBLADEN_EXPORT=${GENOEMD}: ${reden}`);
  if (reden !== null) process.stderr.write(`⚠ tests/browser/tabbladen: ONGEMETEN in ${EXPORT}: ${reden}\n`);
  return reden === null;
}

function laadPlaywright(): Pw | null {
  try {
    return createRequire(import.meta.url)('playwright') as Pw;
  } catch (fout) {
    if (process.env.BROWSER_TEST === '1') throw new Error('BROWSER_TEST=1 maar `playwright` is niet te laden', { cause: fout });
    process.stderr.write('⚠ tests/browser/tabbladen: ONGEMETEN, `playwright` is hier niet te laden\n');
    return null;
  }
}

/** Serveert de export zoals Hostinger: via de gegenereerde `.htaccess`. */
function startServer(): Server {
  const bestanden = readdirSync(EXPORT, { recursive: true, encoding: 'utf8' })
    .filter((pad) => statSync(join(EXPORT, pad)).isFile())
    .map((pad) => relative(EXPORT, join(EXPORT, pad)).split(sep).join('/'));
  const htaccess = htaccessInhoud(bestanden.filter((pad) => /\[[^/]+\]\.html$/.test(pad)));
  return createServer((verzoek, antwoord) => {
    const uit = beantwoord(htaccess, bestanden, decodeURIComponent((verzoek.url ?? '/').split('?')[0]!));
    if (uit.status !== 200 || uit.bestand === undefined) {
      antwoord.writeHead(uit.status);
      antwoord.end();
      return;
    }
    const pad = join(EXPORT, uit.bestand.replace(/^\//, ''));
    antwoord.writeHead(200, { 'content-type': TYPES[extname(pad)] ?? 'application/octet-stream' });
    antwoord.end(readFileSync(pad));
  }).listen(0, '127.0.0.1');
}

/** Een verzonnen, niet-ondertekende sessie: geldig voor supabase-js, waardeloos voor elke server. */
function nepsessie(wie: string): string {
  const deel = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 86_400;
  return JSON.stringify({
    access_token: `${deel({ alg: 'HS256', typ: 'JWT' })}.${deel({ sub: wie, exp, role: 'authenticated' })}.nep`,
    refresh_token: 'nep',
    token_type: 'bearer',
    expires_in: 86_400,
    expires_at: exp,
    user: { id: wie, aud: 'authenticated', role: 'authenticated', email: 'test@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  });
}

/** Van wie een token is. */
function wieHeeft(token: string | undefined): string | null {
  const lichaam = token?.split('.')[1];
  if (lichaam === undefined) return null;
  return (JSON.parse(Buffer.from(lichaam, 'base64url').toString()) as { sub?: string }).sub ?? null;
}

/** Eén profiel en één week die op een oordeel wacht; al het andere is leeg. */
function rijenVoor(url: string, wie: string | null): unknown[] {
  if (/\/(mijn_profiel|profiles)\b/.test(url)) {
    return [{ id: wie ?? IK, display_name: 'Test', avatar_url: null, tz: 'Europe/Amsterdam', week_start_day: 1, locale: 'nl', onboarded_at: '2026-01-01T00:00:00Z', wants_own_goal: true }];
  }
  if (url.includes('openstaande_beoordelingen')) {
    return [{ completion_id: IK, weekly_goal_id: IK, group_id: IK, owner_id: BUDDY, owner_name: 'Buddy', goal_title: 'Hardlopen', weekly_title: 'Drie rondjes', achieved_level: 'ceiling', submitted_at: '2026-01-02T08:00:00Z', approvals_done: 0, approvals_required: 1, total_open: 1 }];
  }
  return [];
}

/** Wat er bij de nagebootste realtime-server openstaat: per topic met welk account het geopend is. */
type OpenKanalen = Map<string, string | null>;

async function bootsSupabaseNa(context: Context, basis: string): Promise<OpenKanalen> {
  const openKanalen: OpenKanalen = new Map();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await context.route('**/*', async (r) => {
    const verzoek = r.request();
    if (verzoek.url().startsWith(basis)) return r.continue();
    if (verzoek.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const json = { ...cors, 'content-type': 'application/json' };
    // Inloggen kan alleen als het andere account; de eerste sessie staat al in de opslag.
    if (verzoek.url().includes('/auth/v1/token')) return r.fulfill({ status: 200, headers: json, body: nepsessie(ANDER) });
    const rijen = rijenVoor(verzoek.url(), wieHeeft(verzoek.headers()['authorization']));
    const enkel = (verzoek.headers()['accept'] ?? '').includes('pgrst.object');
    return r.fulfill({ status: 200, headers: json, body: JSON.stringify(enkel ? (rijen[0] ?? null) : rijen) });
  });
  await context.routeWebSocket(/./, (ws) => {
    const vanDezeSocket = new Set<string>();
    ws.onClose(() => vanDezeSocket.forEach((topic) => openKanalen.delete(topic)));
    ws.onMessage((m) => {
      const [joinRef, ref, topic, event, inhoud] = JSON.parse(m) as [string, string, string, string, { access_token?: string; config?: { postgres_changes?: object[] } }];
      // ⚠️ Het account van de JOIN en niet van een later token: een kanaal dat blijft hangen en B's token krijgt, is nog steeds het kanaal van A.
      if (event === 'phx_join') {
        openKanalen.set(topic, wieHeeft(inhoud.access_token));
        vanDezeSocket.add(topic);
      }
      if (event === 'phx_leave') openKanalen.delete(topic);
      const wijzigingen = (inhoud.config?.postgres_changes ?? []).map((b, i) => ({ ...b, id: i + 1 }));
      const response = event === 'phx_join' ? { postgres_changes: wijzigingen } : {};
      ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response }]));
    });
  });
  // De sleutel hangt af van de host in de export; elke `sb-…-auth-token` krijgt daarom deze sessie, tot de app hem zelf wist of vervangt.
  await context.addInitScript((sessie) => {
    const isSessie = (sleutel: string) => /^sb-.*-auth-token$/.test(sleutel);
    const { getItem, setItem, removeItem } = Storage.prototype;
    const gewijzigd = (s: Storage) => getItem.call(s, 'test-sessie-gewijzigd') !== null;
    Storage.prototype.getItem = function (sleutel: string) {
      return isSessie(sleutel) && !gewijzigd(this) ? sessie : getItem.call(this, sleutel);
    };
    Storage.prototype.setItem = function (sleutel: string, waarde: string) {
      if (isSessie(sleutel)) setItem.call(this, 'test-sessie-gewijzigd', '1');
      setItem.call(this, sleutel, waarde);
    };
    Storage.prototype.removeItem = function (sleutel: string) {
      if (isSessie(sleutel)) setItem.call(this, 'test-sessie-gewijzigd', '1');
      removeItem.call(this, sleutel);
    };
  }, nepsessie(IK));
  return openKanalen;
}

const meetbaar = heeftExport();
const pw = meetbaar ? laadPlaywright() : null;

describe.skipIf(!meetbaar || pw === null)('twee tabbladen tegelijk gemount', () => {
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
    server?.closeAllConnections();
    server?.close();
  });

  async function open(pad: string): Promise<{ pagina: Pagina; fouten: string[]; context: Context; openKanalen: OpenKanalen }> {
    const context = await browser.newContext({ locale: 'nl-NL', viewport: { width: 1280, height: 900 } });
    const openKanalen = await bootsSupabaseNa(context, basis);
    const pagina = await context.newPage();
    const fouten: string[] = [];
    pagina.on('pageerror', (e) => fouten.push(e.message));
    await pagina.goto(`${basis}${pad}`, { waitUntil: 'load' });
    return { pagina, fouten, context, openKanalen };
  }
  const zichtbaar = (p: Pagina, tekst: string) => p.getByText(tekst, { exact: true }).filter({ visible: true }).first();
  /**
   * Een knop op zijn toegankelijke naam. ⚠️ Sinds QS8-1000 is "Bevestigen" (tot QS8-1067 "Beoordelen") een symboolknop: de tekst staat niet
   * meer op het scherm maar is de naam voor de schermlezer en de tooltip (`accessibilityLabel` in `Button.tsx`).
   * Zoek een knop dus op rol en naam en niet op zichtbare tekst, dan blijft de test staan als een knop van vorm wisselt.
   */
  const knop = (p: Pagina, naam: string) => p.getByRole('button', { name: naam, exact: true }).filter({ visible: true }).first();
  /** Het menu-item, en niet de kop met dezelfde naam op een gemount scherm erachter. */
  const menu = (p: Pagina, naam: string) => p.getByRole('link', { name: naam, exact: true }).filter({ visible: true }).first();
  /** Wacht op het scherm óf op de foutstaat, zodat een breuk zegt wat er stuk is en niet alleen dat het te lang duurde. */
  async function verwacht(p: Pagina, tekst: string): Promise<void> {
    const fout = () => p.getByText(FOUTKOP).filter({ visible: true }).count();
    const daar = () => p.getByText(tekst).filter({ visible: true }).count();
    for (let i = 0; i < 75 && (await fout()) === 0 && (await daar()) === 0; i++) await p.waitForTimeout(200);
    expect(await fout(), `foutstaat bij het openen van "${tekst}"`).toBe(0);
    expect(await daar(), `"${tekst}" kwam niet in beeld`).toBeGreaterThan(0);
  }

  // Een zin die alleen op dat scherm staat, als deel van de tekst (titel en uitleg staan in één element); het menu draagt de namen Vandaag en Groep altijd.
  const VANDAAG = nl['vandaag.eerste_titel'];
  const GROEP = 'Nog geen buddy-groep';

  it.each([
    { start: '/', eerst: VANDAAG, klik: 'Groep', dan: GROEP, terug: 'Vandaag' },
    { start: '/groep', eerst: GROEP, klik: 'Vandaag', dan: VANDAAG, terug: 'Groep' },
  ])('$start, dan $klik, dan weer $terug', { timeout: 60_000 }, async ({ start, eerst, klik, dan, terug }) => {
    const { pagina, fouten, context } = await open(start);
    try {
      await verwacht(pagina, eerst);
      await menu(pagina, klik).click({ timeout: 10_000 });
      await verwacht(pagina, dan);
      await menu(pagina, terug).click({ timeout: 10_000 });
      await verwacht(pagina, eerst);
      expect(fouten).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it('de knop Bevestigen op Vandaag opent de wachtrij', { timeout: 60_000 }, async () => {
    const { pagina, fouten, context } = await open('/');
    try {
      await zichtbaar(pagina, 'Een buddy wacht op je').waitFor({ timeout: 15_000 });
      await knop(pagina, 'Bevestigen').click();
      await verwacht(pagina, 'Drie rondjes');
      expect(fouten).toEqual([]);
    } finally {
      await context.close();
    }
  });

  /** Vandaag, Groep en Beoordelen, alle drie gemount als account A. */
  async function openAlleDrie(p: Pagina): Promise<void> {
    await verwacht(p, VANDAAG);
    await menu(p, 'Groep').click({ timeout: 10_000 });
    await verwacht(p, GROEP);
    await menu(p, 'Vandaag').click({ timeout: 10_000 });
    await knop(p, 'Bevestigen').click({ timeout: 10_000 });
    await verwacht(p, 'Drie rondjes');
  }
  /**
   * ⚠️ QS8-1091: de namen komen uit de catalogus en niet als letterlijke tekst, zodat een andere formulering de test niet
   * stil laat zoeken naar iets wat er niet meer staat.
   */
  const HEB_AL_ACCOUNT = nl['aanmelden.heb_al_account'];
  async function logInAlsAnder(p: Pagina): Promise<void> {
    await knop(p, HEB_AL_ACCOUNT).click({ timeout: 10_000 });
    await p.getByLabel(nl['aanmelden.email'], { exact: true }).fill('ander@example.test');
    await p.getByLabel(nl['aanmelden.wachtwoord'], { exact: true }).fill('verzonnen-en-nergens-geldig');
    await knop(p, nl['aanmelden.knop_inloggen']).click({ timeout: 10_000 });
    await verwacht(p, VANDAAG);
  }

  it.each([{ waar: 'op Profiel' }, { waar: 'in een ander browsertabblad, met Beoordelen open' }])(
    'uitloggen $waar en inloggen als een ander: geen kanaal van het vorige account blijft open',
    { timeout: 90_000 },
    async ({ waar }) => {
      const { pagina, fouten, context, openKanalen } = await open('/');
      try {
        await openAlleDrie(pagina);
        expect([...openKanalen.values()]).toEqual([IK]);

        let uitlogger = pagina;
        if (waar !== 'op Profiel') {
          uitlogger = await context.newPage();
          await uitlogger.goto(`${basis}/profiel`, { waitUntil: 'load' });
        } else {
          await menu(pagina, 'Ik').click({ timeout: 10_000 });
        }
        // Sinds QS8-1038 staat Uitloggen onder Account op Profiel: dezelfde weg die een gebruiker loopt.
        await knop(uitlogger, 'Account').click({ timeout: 15_000 });
        await knop(uitlogger, 'Uitloggen').click({ timeout: 15_000 });
        // ⚠️ QS8-1091: sinds QS8-1063 (K06) komt wie uitlogt op het welkomstscherm en niet op het aanmeldformulier. Hier
        // stond tot QS8-1091 een wacht op het wachtwoordveld, en die liep zes dagen lang vast op een scherm zonder dat veld.
        await knop(pagina, HEB_AL_ACCOUNT).waitFor({ timeout: 15_000 });
        await pagina.waitForTimeout(500);
        expect([...openKanalen.entries()], 'na het uitloggen').toEqual([]);

        await logInAlsAnder(pagina);
        await pagina.waitForTimeout(500);
        // B luistert zelf wél: anders zou "geen kanaal van A" ook waar zijn als realtime dood was.
        expect(new Set(openKanalen.values()), 'na het inloggen').toEqual(new Set([ANDER]));
        expect(fouten).toEqual([]);
      } finally {
        await context.close();
      }
    },
  );
});
