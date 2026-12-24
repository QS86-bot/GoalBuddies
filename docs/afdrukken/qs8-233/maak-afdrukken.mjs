/**
 * De afdrukken van QS8-233 na de merge van main met de onderbalk (T1, QS8-1062): het doeldetail met de
 * kaart "Buddy's zoeken" in drie standen, en het scherm Samen in de stand verlopen.
 *
 * Gebruik: `node docs/afdrukken/qs8-233/maak-afdrukken.mjs <export-voor> <export-na> <uitmap> [scherm]`, met als
 * exports twee mappen uit `npx expo export --platform web --output-dir <map>` (neppe `EXPO_PUBLIC_*`, zoals in
 * `browsertest.yml`): links `main`, rechts deze tak.
 *
 * Afgeleid van `docs/afdrukken/qs8-1063/maak-afdrukken.mjs`: de echte webexport achter de `.htaccess`-routering,
 * een nagebootste Supabase en een verzonnen sessie. Er gaat geen verzoek de machine uit. Alle gegevens zijn verzonnen.
 *
 * ⚠️ Wegwerpgereedschap voor afdrukken, geen test: het schrijft alleen PNG's in de uitmap die je noemt.
 */
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, relative, resolve, sep } from 'node:path';

import { htaccessInhoud } from '../../../scripts/deploy-web.mjs';
import { beantwoord } from '../../../scripts/htaccess-routering.mjs';

const IK = '11111111-1111-4111-8111-111111111111';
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

const PROFIEL = {
  id: IK, display_name: 'Sam', avatar_url: null, week_start_day: 1, tz: 'Europe/Amsterdam', reminder_time: null, reminder_enabled: true,
  reminder_tone: 'gentle', share_moves_by_default: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
  onboarded_at: '2026-01-01T00:00:00Z', wants_own_goal: true, locale: 'nl', focus_areas: null, minutes_per_day: null, when_i_do_it: null,
  what_breaks_it: null, notify_approval_request: true, notify_approval_received: true, notify_cycle_summary: true,
  notify_commitment_witness: true, quiet_from: null, quiet_to: null, vindbaar: false, platform_beheerder: false,
  notify_group_digest: false, meldingsrust: 'direct', notify_por: false, feeling: null, feeling_own: null,
};

const DOEL = '22222222-2222-4222-8222-222222222222';
const GROEP = '44444444-4444-4444-8444-444444444444';
const DASHBOARD = {
  id: DOEL, owner_id: IK, title: 'Halve marathon lopen', description: 'Rustig opbouwen tot 21 kilometer.', category: 'health',
  status: 'active', target_date: '2027-04-11', created_at: '2026-12-01T09:00:00Z', ritme: null,
  milestones_done: 1, milestones_total: 3, weekly_approved: 5, weekly_total: 6,
};
const GROEPRIJ = {
  id: GROEP, name: 'Zaterdaglopers', icon: null, huddle_day: 6, tz: 'Europe/Amsterdam', status: 'active', created_at: '2026-11-01T09:00:00Z',
  created_by: IK, zichtbaarheid: 'beschermd', organization_id: null, automatisch: false, ontdekbaar: false,
};
const MIJLPALEN = [
  { id: 'm1', goal_id: DOEL, title: '10 kilometer zonder stoppen', order_index: 0, status: 'done', completed_at: '2026-12-20T18:00:00Z', ai_generated: false, description: null, target_date: null, created_at: '2026-12-01T09:00:00Z' },
  { id: 'm2', goal_id: DOEL, title: '15 kilometer in een rustig tempo', order_index: 1, status: 'todo', completed_at: null, ai_generated: false, description: null, target_date: null, created_at: '2026-12-01T09:00:00Z' },
  { id: 'm3', goal_id: DOEL, title: 'Proefloop van 18 kilometer', order_index: 2, status: 'todo', completed_at: null, ai_generated: false, description: null, target_date: null, created_at: '2026-12-01T09:00:00Z' },
];
const STAND = {
  wachtend: [{ status: 'wachtend', nog_nodig: 2, sinds: '2026-12-15', verloopt: '2026-12-29', group_id: null }],
  verlopen: [{ status: 'verlopen', nog_nodig: 2, sinds: '2026-12-01', verloopt: '2026-12-15', group_id: null }],
  geen: [],
};

const onbekend = new Set();
function rijen(url, scherm) {
  if (/\/mijn_profiel\b/.test(url)) return [PROFIEL];
  if (/\/rpc\/buddyzoek_stand\b/.test(url)) return STAND[scherm.stand];
  if (/\/goal_dashboard\b/.test(url)) return [DASHBOARD];
  if (/\/goal_group_links\b/.test(url)) return [{ group_id: GROEP, goal_id: DOEL, linked_at: '2026-12-02T09:00:00Z', groups: { name: GROEPRIJ.name, zichtbaarheid: 'beschermd', organization_id: null } }];
  if (/\/rest\/v1\/groups\b/.test(url)) return [GROEPRIJ];
  if (/\/rest\/v1\/milestones\b/.test(url)) return MIJLPALEN;
  if (/\/rest\/v1\/goals\b/.test(url)) return [{ ...DASHBOARD, title: DASHBOARD.title }];
  if (/\/rpc\/buddyzoekopdrachten_over\b/.test(url)) return 3;
  if (/\/doel_gevoeligheid\b/.test(url)) return [{ goal_id: DOEL, gevoelig: false }];
  onbekend.add(url.replace(/^https?:\/\/[^/]+/, '').split('?')[0]);
  return [];
}

async function nabootsen(context, basis, scherm) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = { ...cors, 'content-type': 'application/json' };
  await context.route('**/*', async (r) => {
    const verzoek = r.request();
    if (verzoek.url().startsWith(basis)) return r.continue();
    if (verzoek.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const lijst = rijen(verzoek.url(), scherm);
    const enkel = (verzoek.headers()['accept'] ?? '').includes('pgrst.object') && Array.isArray(lijst);
    return r.fulfill({ status: 200, headers: json, body: JSON.stringify(enkel ? (lijst[0] ?? null) : lijst) });
  });
  await context.routeWebSocket(/./, () => undefined);
}

function uiterlijk(stijl, weergave) {
  const c = stijl === 'C';
  return JSON.stringify({ userId: IK, voorkeur: { stijl: c ? 'c' : 'b', kleurvariant: c ? 'baai' : 'geen', weergave, dichtheid: 'ruim', emoji: true }, basis: null, wacht: false });
}

const SCHERMEN = [
  { naam: 'doel-niet-gezocht', pad: `/doel/${DOEL}`, wacht: 'Halve marathon lopen', stand: 'geen', sessie: true },
  { naam: 'doel-wachtend', pad: `/doel/${DOEL}`, wacht: 'Halve marathon lopen', stand: 'wachtend', sessie: true },
  { naam: 'doel-verlopen', pad: `/doel/${DOEL}`, wacht: 'Halve marathon lopen', stand: 'verlopen', sessie: true },
  { naam: 'samen-verlopen', hoogte: 1000, pad: `/doel/samen?doel=${DOEL}`, wacht: 'Nieuwe groep maken', stand: 'verlopen', sessie: true },
];

const perKant = (waarde, kant) => (typeof waarde === 'object' && waarde !== null ? waarde[kant] : waarde);

async function afdruk(browser, basis, pad, scherm, stijl, weergave, kant) {
  const context = await browser.newContext({ locale: 'nl-NL', timezoneId: 'Europe/Amsterdam', viewport: { width: 390, height: scherm.hoogte ?? 3400 }, deviceScaleFactor: 2, colorScheme: weergave === 'licht' ? 'light' : 'dark' });
  await nabootsen(context, basis, scherm);
  await context.addInitScript(([sessie, kopie]) => {
    const lees = Storage.prototype.getItem;
    Storage.prototype.getItem = function (sleutel) {
      if (/^sb-.*-auth-token$/.test(sleutel)) return sessie;
      if (sleutel === 'goalbuddies.uiterlijk') return kopie;
      return lees.call(this, sleutel);
    };
  }, [scherm.sessie ? nepsessie() : null, uiterlijk(stijl, weergave)]);
  const p = await context.newPage();
  if (process.env.AFDRUK_SPOOR) p.on('framenavigated', (fr) => fr === p.mainFrame() && process.stderr.write(`  nav ${fr.url()}\n`));
  if (process.env.AFDRUK_SPOOR) p.on('console', (m) => m.type() !== 'log' && process.stderr.write(`  ${m.type()} ${m.text().slice(0, 300)}\n`));
  if (process.env.AFDRUK_SPOOR) p.on('pageerror', (e) => process.stderr.write(`  pageerror ${e.message.slice(0, 300)}\n`));
  await p.clock.install({ time: new Date('2026-12-21T06:00:00Z') });
  await p.goto(basis + perKant(scherm.pad, kant), { waitUntil: 'load' });
  const wacht = perKant(scherm.wacht, kant);
  let gezien = await p.getByText(wacht, { exact: false }).first().waitFor({ timeout: 30_000 }).then(() => true, () => false);
  if (scherm.doe) await scherm.doe(p, kant).catch((f) => process.stderr.write(`  ${scherm.naam} ${kant}: ${f.message.split('\n')[0]}\n`));
  const klaar = perKant(scherm.klaar, kant);
  if (klaar) gezien = gezien && (await p.getByText(klaar, { exact: false }).first().waitFor({ timeout: 10_000 }).then(() => true, () => false));
  if (scherm.scrollNaar) await p.getByText(scherm.scrollNaar).first().scrollIntoViewIfNeeded().catch(() => undefined);
  await p.waitForTimeout(1200);
  // Zonder focusrand na een tik: die hoort niet bij het scherm.
  if (scherm.doe) await p.evaluate(() => document.activeElement?.blur());
  const clip = scherm.kader ? await scherm.kader(p) : undefined;
  await p.screenshot({ path: pad, ...(clip ? { clip } : { fullPage: !scherm.scrollNaar }) });
  await context.close();
  return gezien;
}

/** Links vóór, rechts na, met een grijze streep van 12 punten ertussen; tot 256 kleuren teruggebracht. */
function zetNaastElkaar(voor, na, uit) {
  const hoogte = Math.max(...[voor, na].map((f) => Number(execFileSync('identify', ['-format', '%h', f], { encoding: 'utf8' }))));
  execFileSync('convert', [
    '-background', '#808080', voor, '-gravity', 'north', '-extent', `x${hoogte}`,
    '(', '-size', `24x${hoogte}`, 'xc:#808080', ')',
    '(', na, '-gravity', 'north', '-extent', `x${hoogte}`, ')',
    '+append', '-colors', '256', `PNG8:${uit}`,
  ]);
}

async function hoofd() {
  const [voorExport, naExport, uitmap] = process.argv.slice(2, 5).map((a) => resolve(a));
  const alleen = process.argv[5];
  mkdirSync(uitmap, { recursive: true });
  const tijdelijk = mkdtempSync(join(tmpdir(), 'qs8-233-'));
  const pw = createRequire(import.meta.url)('playwright');
  const servers = { voor: startServer(voorExport), na: startServer(naExport) };
  await Promise.all(Object.values(servers).map((s) => new Promise((klaar) => s.once('listening', klaar))));
  const basis = (kant) => `http://127.0.0.1:${servers[kant].address().port}`;
  const browser = await pw.chromium.launch();
  for (const scherm of SCHERMEN.filter((s) => alleen === undefined || s.naam === alleen)) {
    for (const stijl of (process.env.AFDRUK_STIJL ? [process.env.AFDRUK_STIJL] : ['B', 'C'])) {
      for (const weergave of (process.env.AFDRUK_WEERGAVE ? [process.env.AFDRUK_WEERGAVE] : ['donker', 'licht'])) {
        const naam = `${scherm.naam}-${stijl}-${weergave}.png`;
        const uitslag = [];
        for (const kant of ['voor', 'na']) {
          const gezien = await afdruk(browser, basis(kant), join(tijdelijk, `${kant}-${naam}`), scherm, stijl, weergave, kant);
          uitslag.push(`${kant} ${gezien ? 'gezien' : 'NIET GEZIEN'}`);
        }
        zetNaastElkaar(join(tijdelijk, `voor-${naam}`), join(tijdelijk, `na-${naam}`), join(uitmap, naam));
        process.stdout.write(`${naam}: ${uitslag.join(', ')}\n`);
      }
    }
  }
  await browser.close();
  Object.values(servers).forEach((s) => s.close());
  if (onbekend.size > 0) process.stderr.write(`niet nagebootst (leeg antwoord): ${[...onbekend].sort().join(', ')}\n`);
  rmSync(tijdelijk, { recursive: true, force: true });
}

await hoofd();
