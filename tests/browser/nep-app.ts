import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, relative, resolve, sep } from 'node:path';

import { htaccessInhoud } from '../../scripts/deploy-web.mjs';
import { beantwoord } from '../../scripts/htaccess-routering.mjs';
import { bouwIsOuderDanBron } from '../../scripts/prerender-controle.mjs';

import { dsnReden } from './dsn';

/**
 * De echte webexport met een nagebootste Supabase erachter, voor een browsertest — QS8-950.
 *
 * Verzoeken naar buiten worden afgebroken en de sessie is verzonnen. Die onderschepping is niet waterdicht
 * (QS8-1057), daarom laadt geen test een export met een Sentry-DSN. Zonder verse
 * export meet een test niets en zegt hij dat; met zijn omgevingsvariabele gezet werpt
 * hij dan, zodat een run die beweert te meten niet stil kan overslaan.
 *
 * ⚠️ `antwoord` bepaalt per verzoek wat de server doet: `null` is het gewone antwoord,
 *    een getal is die foutstatus, en `'hangt'` is geen antwoord. Een functie en geen vaste
 *    waarde, zodat een test de server halverwege weer gezond kan maken. Geeft hij een belofte
 *    terug, dan wacht het antwoord daarop: zo komt het van een vorig account te laat (QS8-961).
 */

const WORTEL = resolve(__dirname, '..', '..');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
};
export const IK = '11111111-1111-4111-8111-111111111111';
export const ANDER = '33333333-3333-4333-8333-333333333333';

interface Verzoek { url: () => string; method: () => string; headers: () => Record<string, string> }
interface Route { request: () => Verzoek; continue: () => Promise<void>; fulfill: (o: { status: number; headers: Record<string, string>; body?: string }) => Promise<void> }
interface Plek { filter: (o: { visible: boolean }) => Plek; first: () => Plek; last: () => Plek; click: (o?: { timeout?: number }) => Promise<void>; count: () => Promise<number>; waitFor: (o: { timeout: number }) => Promise<void> }
export interface Pagina {
  goto: (url: string, o?: { waitUntil?: string }) => Promise<unknown>;
  url: () => string;
  getByText: (t: string, o?: { exact: boolean }) => Plek;
  getByRole: (rol: 'button' | 'progressbar' | 'link', o?: { name: string; exact: boolean }) => Plek;
  screenshot: (o: { path: string }) => Promise<unknown>;
  waitForTimeout: (ms: number) => Promise<void>;
  evaluate: <A, R>(f: (a: A) => R, arg: A) => Promise<R>;
  on: (soort: 'pageerror', f: (e: Error) => void) => void;
}
export interface Context {
  route: (p: string, f: (r: Route) => Promise<void>) => Promise<void>;
  routeWebSocket: (p: RegExp, f: () => void) => Promise<void>;
  addInitScript: (f: (s: string) => void, arg: string) => Promise<void>;
  newPage: () => Promise<Pagina>;
  on: (soort: 'request', f: (v: Verzoek & { postData: () => string | null }) => void) => void;
  close: () => Promise<void>;
}
export interface Browser {
  newContext: (o: { locale: string; viewport: { width: number; height: number }; colorScheme?: 'light' | 'dark'; timezoneId?: string; deviceScaleFactor?: number }) => Promise<Context>;
  close: () => Promise<void>;
}
export type Pw = { chromium: { launch: (o?: { args?: string[] }) => Promise<Browser> } };

/** De map van de export, of `null` als er niets te meten valt. */
export function zoekExport(variabele: string, genoemd: string | undefined): string | null {
  const map = resolve(WORTEL, genoemd ?? 'dist');
  let reden: string | null = null;
  try {
    statSync(join(map, 'index.html'));
    const achterstand = bouwIsOuderDanBron(map);
    if (achterstand > 0) reden = `de export is ${Math.round(achterstand / 1000)} s ouder dan app/ of src/; bouw opnieuw`;
    reden ??= dsnReden(map);
  } catch {
    reden = 'geen export (bouw met `npm run build`)';
  }
  if (reden !== null && genoemd !== undefined) throw new Error(`${variabele}=${genoemd}: ${reden}`);
  if (reden !== null) process.stderr.write(`⚠ browsertest: ONGEMETEN in ${map}: ${reden}\n`);
  return reden === null ? map : null;
}

export function laadPlaywright(): Pw | null {
  try {
    return createRequire(import.meta.url)('playwright') as Pw;
  } catch (fout) {
    if (process.env.BROWSER_TEST === '1') throw new Error('BROWSER_TEST=1 maar `playwright` is niet te laden', { cause: fout });
    process.stderr.write('⚠ browsertest: ONGEMETEN, `playwright` is hier niet te laden\n');
    return null;
  }
}

/** Serveert de export zoals Hostinger: via de gegenereerde `.htaccess`. */
export function startServer(map: string): Server {
  const bestanden = readdirSync(map, { recursive: true, encoding: 'utf8' })
    .filter((pad) => statSync(join(map, pad)).isFile())
    .map((pad) => relative(map, join(map, pad)).split(sep).join('/'));
  const htaccess = htaccessInhoud(bestanden.filter((pad) => /\[[^/]+\]\.html$/.test(pad)));
  return createServer((verzoek, antwoord) => {
    const uit = beantwoord(htaccess, bestanden, decodeURIComponent((verzoek.url ?? '/').split('?')[0]!));
    if (uit.status !== 200 || uit.bestand === undefined) {
      antwoord.writeHead(uit.status);
      antwoord.end();
      return;
    }
    const pad = join(map, uit.bestand.replace(/^\//, ''));
    antwoord.writeHead(200, { 'content-type': TYPES[extname(pad)] ?? 'application/octet-stream' });
    antwoord.end(readFileSync(pad));
  }).listen(0, '127.0.0.1');
}

/** Een verzonnen, niet-ondertekende sessie: geldig voor supabase-js, waardeloos voor elke server. */
export function nepsessie(wie: string): string {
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

/** Van wie het token van een verzoek is. */
function wieVraagt(verzoek: Verzoek): string {
  const lichaam = verzoek.headers()['authorization']?.split('.')[1];
  if (lichaam === undefined) return IK;
  return (JSON.parse(Buffer.from(lichaam, 'base64url').toString()) as { sub?: string }).sub ?? IK;
}

export const letter = (wie: string): 'A' | 'B' => (wie === IK ? 'A' : 'B');

/** Per account een profiel dat de onboarding klaar heeft, één groep en één week die op een oordeel wacht; al het andere is leeg. */
function rijenVoor(url: string, wie: string): unknown[] {
  if (isWachtrij(url)) {
    const week = `WEEKDOEL-VAN-${letter(wie)}`;
    return [{ completion_id: wie, weekly_goal_id: wie, group_id: IK, owner_id: IK, owner_name: 'Buddy', goal_title: 'Hardlopen', weekly_title: week, achieved_level: 'ceiling', submitted_at: '2026-01-02T08:00:00Z', approvals_done: 0, approvals_required: 1, total_open: 1 }];
  }
  if (isGroepenlijst(url)) {
    return [{ id: wie, name: `GROEP-VAN-${letter(wie)}`, icon: null, huddle_day: 1, tz: 'Europe/Amsterdam', status: 'active', created_at: '2026-01-01T00:00:00Z', created_by: wie, zichtbaarheid: 'beschermd', organization_id: null }];
  }
  if (isUitnodiging(url)) {
    return [{ group_id: ANDER, group_name: 'GROEP-UIT-DE-LINK', member_count: 1, huddle_day: 1, zichtbaarheid: 'beschermd', detailed: true, members: [] }];
  }
  if (!isProfiel(url)) return [];
  return [nepprofiel(wie)];
}

/**
 * Het profiel van een nagebootst account, met **elke kolom** van de view `mijn_profiel` — QS8-1033.
 *
 * ⚠️ **Een ontbrekende sleutel is iets anders dan een lege kolom.** De echte view geeft elke kolom terug, ook als
 *    hij leeg is: dan staat er `null`. Een nepprofiel dat een kolom weglaat, geeft `undefined`, en dat kan een
 *    echte gebruiker nooit krijgen. 📏 Zo viel `/instellingen/meldingen` om met alleen deze nagebootste sessie:
 *    `tijdVoorInvoer(undefined)` gooide, en de app landde op Vandaag, terwijl hij met een echte profielrij bleef
 *    staan. `tests/beloftes/nepprofiel.test.ts` legt de sleutels hiervan naast de kolomlijst van de laatste migratie
 *    die `mijn_profiel` definieert, en wordt rood zodra er een kolom bij komt die hier ontbreekt.
 *
 *    De waarden zijn die van een account dat net de onboarding af heeft: wat de database als standaard zet, en
 *    `null` waar niets ingevuld is.
 */
export function nepprofiel(wie: string): Record<string, unknown> {
  return {
    id: wie,
    display_name: `NAAM-${letter(wie)}`,
    avatar_url: null,
    week_start_day: 1,
    tz: 'Europe/Amsterdam',
    reminder_time: null,
    reminder_enabled: true,
    reminder_tone: 'gentle',
    share_moves_by_default: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    onboarded_at: '2026-01-01T00:00:00Z',
    wants_own_goal: true,
    locale: 'nl',
    focus_areas: null,
    minutes_per_day: null,
    when_i_do_it: null,
    what_breaks_it: null,
    notify_approval_request: true,
    notify_approval_received: true,
    notify_cycle_summary: true,
    notify_commitment_witness: true,
    quiet_from: null,
    quiet_to: null,
    vindbaar: false,
    platform_beheerder: false,
    notify_group_digest: false,
    // Batch M: meldingsrust (0379, QS8-933) en de por-push (0380, QS8-976), met hun standaardwaarde.
    meldingsrust: 'direct',
    notify_por: false,
    feeling: null,
    feeling_own: null,
  };
}

export function isProfiel(url: string): boolean {
  return /\/mijn_profiel\b/.test(url);
}

export function isWachtrij(url: string): boolean {
  return url.includes('openstaande_beoordelingen');
}

export function isUitnodiging(url: string): boolean {
  return url.includes('/rpc/invite_preview');
}

export function isToetreding(url: string): boolean {
  return url.includes('/rpc/join_group_with_code');
}

export function isGroepenlijst(url: string): boolean {
  return /\/rest\/v1\/groups\?/.test(url);
}

type Uitkomst = number | 'hangt' | null;
export type Antwoord = (url: string, wie: string) => Uitkomst | Promise<Uitkomst>;

/**
 * Eigen rijen voor een verzoek dat de standaard leeg laat (QS8-1088: `gebruikersvoorkeuren` voor het uiterlijk).
 * `null` laat het verzoek aan de standaard over.
 */
export type ExtraRijen = (url: string, wie: string) => unknown[] | null;

export async function bootsSupabaseNa(context: Context, basis: string, antwoord: Antwoord, extra?: ExtraRijen): Promise<void> {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = { ...cors, 'content-type': 'application/json' };
  await context.route('**/*', async (r) => {
    const verzoek = r.request();
    if (verzoek.url().startsWith(basis)) return r.continue();
    if (verzoek.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const uitkomst = await antwoord(verzoek.url(), wieVraagt(verzoek));
    if (uitkomst === 'hangt') return;
    if (uitkomst !== null) return r.fulfill({ status: uitkomst, headers: json, body: '{"message":"nagebootste storing"}' });
    const rijen = extra?.(verzoek.url(), wieVraagt(verzoek)) ?? rijenVoor(verzoek.url(), wieVraagt(verzoek));
    const enkel = isUitnodiging(verzoek.url()) || (verzoek.headers()['accept'] ?? '').includes('pgrst.object');
    return r.fulfill({ status: 200, headers: json, body: JSON.stringify(enkel ? (rijen[0] ?? null) : rijen) });
  });
  await context.routeWebSocket(/./, () => undefined);
  // De sleutel hangt af van de host in de export; elke `sb-…-auth-token` krijgt daarom deze sessie,
  // tot `wisselStil()` er een andere neerzet.
  await context.addInitScript((sessie) => {
    const lees = Storage.prototype.getItem;
    Storage.prototype.getItem = function (sleutel: string) {
      return /^sb-.*-auth-token$/.test(sleutel) ? (lees.call(this, 'test-sessie') ?? sessie) : lees.call(this, sleutel);
    };
  }, nepsessie(IK));
}

/**
 * De sessie wordt die van het andere account zonder dat dit tabblad een uitlogbericht krijgt — QS8-961.
 *
 * Zo gaat het met een tabblad dat sliep terwijl er in een ander tabblad gewisseld werd: supabase-js
 * leest de opslag opnieuw zodra het tabblad weer in beeld komt. Elke 16 ms wordt vanaf hier
 * onthouden welke tekst in beeld stond, want het gaat om een flits.
 */
export async function wisselStil(p: Pagina): Promise<void> {
  await p.evaluate((sessie) => {
    const gezien: string[] = [];
    Object.assign(window, { gezien });
    localStorage.setItem('test-sessie', sessie);
    window.dispatchEvent(new Event('visibilitychange'));
    setInterval(() => gezien.push(document.body.innerText), 16);
  }, nepsessie(ANDER));
}

/** Hoeveel van de beelden sinds `wisselStil()` deze tekst toonden. */
export function beeldenMet(p: Pagina, tekst: string): Promise<number> {
  return p.evaluate((zoek) => (window as unknown as { gezien: string[] }).gezien.filter((b) => b.includes(zoek)).length, tekst);
}
