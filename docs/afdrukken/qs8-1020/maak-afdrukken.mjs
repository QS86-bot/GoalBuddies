/**
 * De afdrukken van QS8-1020: proefplan, sjablonen en de nachtuilvraag, elk dicht en met de i open.
 *
 * Gebruik: `node docs/afdrukken/qs8-1020/maak-afdrukken.mjs <export> <uitmap>`, met als export een map uit
 * `npx expo export --platform web --output-dir <map>` (neppe `EXPO_PUBLIC_*`, zoals in `browsertest.yml`).
 *
 * Dezelfde aanpak als `tests/browser/nep-app.ts`: de echte webexport achter de `.htaccess`-routering, een nagebootste
 * Supabase en een verzonnen sessie. Er gaat geen verzoek de machine uit. De klok staat op woensdag 23-12-2026 07:00 in
 * Amsterdam, zodat de nachtuilvraag komt; daarvoor is er één ritme-weekdoel in de week van gisteren.
 *
 * ⚠️ Wegwerpgereedschap voor afdrukken, geen test: het schrijft alleen PNG's in de uitmap die je noemt.
 */
import { Buffer } from 'node:buffer';
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, relative, resolve, sep } from 'node:path';

import { htaccessInhoud } from '../../../scripts/deploy-web.mjs';
import { beantwoord } from '../../../scripts/htaccess-routering.mjs';

const IK = '11111111-1111-4111-8111-111111111111';
const DOEL = '22222222-2222-4222-8222-222222222222';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf' };

function startServer(map) {
  const bestanden = readdirSync(map, { recursive: true, encoding: 'utf8' })
    .filter((pad) => statSync(join(map, pad)).isFile())
    .map((pad) => relative(map, join(map, pad)).split(sep).join('/'));
  const htaccess = htaccessInhoud(bestanden.filter((pad) => /\[[^/]+\]\.html$/.test(pad)));
  return createServer((verzoek, antwoord) => {
    const uit = beantwoord(htaccess, bestanden, decodeURIComponent((verzoek.url ?? '/').split('?')[0]));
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

function nepsessie() {
  const deel = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 86_400 * 400;
  return JSON.stringify({
    access_token: `${deel({ alg: 'HS256', typ: 'JWT' })}.${deel({ sub: IK, exp, role: 'authenticated' })}.nep`,
    refresh_token: 'nep',
    token_type: 'bearer',
    expires_in: 86_400,
    expires_at: exp,
    user: { id: IK, aud: 'authenticated', role: 'authenticated', email: 'test@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  });
}

const PROFIEL = { id: IK, display_name: 'Sam', avatar_url: null, tz: 'Europe/Amsterdam', week_start_day: 1, locale: 'nl', created_at: '2026-01-01T00:00:00Z', onboarded_at: '2026-01-01T00:00:00Z', wants_own_goal: true };
const WEEKDOEL = {
  id: '44444444-4444-4444-8444-444444444444', goal_id: DOEL, title: 'Drie keer hardlopen', status: 'todo', cycle_start_date: '2026-12-21',
  ceiling_days: 3, floor_days: 1, ceiling_text: null, floor_text: null, points_ceiling: 2, points_floor: 1, points_miss: -1,
  milestone_id: null, ai_generated: false, beoordeelbaar: true, created_at: '2026-12-21T08:00:00Z', goals: { owner_id: IK },
};

function rijen(url) {
  if (/\/mijn_profiel\b/.test(url)) return [PROFIEL];
  if (/\/rest\/v1\/weekly_goals\?/.test(url)) return [WEEKDOEL];
  if (/\/rest\/v1\/goals\?/.test(url)) return [{ id: DOEL, title: 'Hardlopen', owner_id: IK, status: 'active' }];
  return [];
}

async function nabootsen(context, basis) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = { ...cors, 'content-type': 'application/json' };
  await context.route('**/*', async (r) => {
    const verzoek = r.request();
    if (verzoek.url().startsWith(basis)) return r.continue();
    if (verzoek.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const lijst = rijen(verzoek.url());
    const enkel = (verzoek.headers()['accept'] ?? '').includes('pgrst.object');
    return r.fulfill({ status: 200, headers: json, body: JSON.stringify(enkel ? (lijst[0] ?? null) : lijst) });
  });
  await context.routeWebSocket(/./, () => undefined);
}

function uiterlijk(stijl, weergave) {
  const c = stijl === 'C';
  return JSON.stringify({ userId: IK, voorkeur: { stijl: c ? 'c' : 'b', kleurvariant: c ? 'baai' : 'geen', weergave, dichtheid: 'ruim', emoji: true }, basis: null, wacht: false });
}

const SCHERMEN = [
  { naam: 'proefplan', pad: '/proefplan', wacht: 'Maak je weekplan', vul: async (p) => p.getByRole('textbox').first().fill('Hardlopen') },
  { naam: 'sjablonen', pad: '/doel/sjablonen', wacht: 'Kant-en-klare doelen' },
  { naam: 'nachtuil', pad: '/', wacht: 'Heb je gisteren nog iets gedaan?' },
];

async function afdruk(browser, basis, uitmap, scherm, stijl, weergave, breedte) {
  const context = await browser.newContext({ locale: 'nl-NL', timezoneId: 'Europe/Amsterdam', viewport: { width: breedte, height: 900 }, deviceScaleFactor: 2, colorScheme: weergave === 'licht' ? 'light' : 'dark' });
  await nabootsen(context, basis);
  await context.addInitScript(([sessie, kopie]) => {
    const lees = Storage.prototype.getItem;
    Storage.prototype.getItem = function (sleutel) {
      if (/^sb-.*-auth-token$/.test(sleutel)) return sessie;
      if (sleutel === 'goalbuddies.uiterlijk') return kopie;
      return lees.call(this, sleutel);
    };
  }, [nepsessie(), uiterlijk(stijl, weergave)]);
  const p = await context.newPage();
  await p.clock.install({ time: new Date('2026-12-23T06:00:00Z') });
  await p.goto(basis + scherm.pad, { waitUntil: 'load' });
  await p.getByText(scherm.wacht, { exact: false }).first().waitFor({ timeout: 30_000 }).catch(() => undefined);
  if (scherm.vul) await scherm.vul(p).catch(() => undefined);
  await p.waitForTimeout(1200);
  const naam = `${scherm.naam}-${breedte}-${stijl}-${weergave}`;
  await p.screenshot({ path: join(uitmap, `${naam}.png`), fullPage: true });
  const knoppen = p.getByRole('button', { name: /^Uitleg over/ });
  const aantal = await knoppen.count();
  if (aantal > 0) {
    for (let i = 0; i < aantal; i += 1) await knoppen.nth(i).click().catch(() => undefined);
    await p.waitForTimeout(500);
    await p.screenshot({ path: join(uitmap, `${naam}-open.png`), fullPage: true });
  }
  await context.close();
  return aantal;
}

async function hoofd() {
  const [exportmap, uitmap] = process.argv.slice(2).map((a) => resolve(a));
  mkdirSync(uitmap, { recursive: true });
  const pw = createRequire(import.meta.url)('playwright');
  const server = startServer(exportmap);
  await new Promise((klaar) => server.once('listening', klaar));
  const basis = `http://127.0.0.1:${server.address().port}`;
  const browser = await pw.chromium.launch();
  for (const scherm of SCHERMEN) {
    for (const stijl of ['B', 'C']) {
      for (const weergave of ['donker', 'licht']) {
        for (const breedte of [390, 1280]) {
          const i = await afdruk(browser, basis, uitmap, scherm, stijl, weergave, breedte);
          process.stdout.write(`${scherm.naam} ${stijl} ${weergave} ${breedte}: ${i} i\n`);
        }
      }
    }
  }
  await browser.close();
  server.close();
}

await hoofd();
