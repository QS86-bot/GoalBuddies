/**
 * De afdrukken van QS8-1058: de kaart "Je doel delen met deze groep" op de groepspagina, in drie standen.
 *
 * Gebruik: `node docs/afdrukken/qs8-1058/maak-afdrukken.mjs <export> <uitmap> <voor|na>`, met als export een map uit
 * `npx expo export --platform web --output-dir <map>` (neppe `EXPO_PUBLIC_*`, zoals in `browsertest.yml`).
 *
 * Een kopie van `docs/afdrukken/qs8-1069/maak-afdrukken.mjs`, met de standen van dit issue: de echte webexport achter de `.htaccess`-routering,
 * een nagebootste Supabase en een verzonnen sessie. Er gaat geen verzoek de machine uit. Alle gegevens zijn verzonnen.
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
const ANDER = '33333333-3333-4333-8333-333333333333';
const GROEP = '55555555-5555-4555-8555-555555555555';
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

const PROFIEL = {
  id: IK, display_name: 'Sam', avatar_url: null, week_start_day: 1, tz: 'Europe/Amsterdam', reminder_time: null, reminder_enabled: true,
  reminder_tone: 'gentle', share_moves_by_default: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
  onboarded_at: '2026-01-01T00:00:00Z', wants_own_goal: true, locale: 'nl', focus_areas: null, minutes_per_day: null, when_i_do_it: null,
  what_breaks_it: null, notify_approval_request: true, notify_approval_received: true, notify_cycle_summary: true,
  notify_commitment_witness: true, quiet_from: null, quiet_to: null, vindbaar: false, platform_beheerder: false,
  notify_group_digest: false, meldingsrust: 'direct', notify_por: false, feeling: null, feeling_own: null,
};

const DOELRIJ = { id: DOEL, title: 'Hardlopen', category: 'fitness', target_date: '2027-01-31', milestones_done: 1, milestones_total: 3, weekly_approved: 2, weekly_total: 3, owner_id: IK, status: 'active', ritme: null, created_at: '2026-01-01T00:00:00Z', description: null };

/**
 * De drie standen van het issue. `gekoppeld`: je eigen rij in `group_overview` draagt je doel, en `koppelbare_doelen()`
 * is dan leeg. `actief`: wat `heeftActiefDoel()` in `goals` vindt.
 */
const STANDEN = {
  'geen-doel': { gekoppeld: false, koppelbaar: false, actief: false },
  'ongekoppeld-doel': { gekoppeld: false, koppelbaar: true, actief: true },
  'alles-gekoppeld': { gekoppeld: true, koppelbaar: false, actief: true },
};

function rijen(url, stand) {
  if (/\/mijn_profiel\b/.test(url)) return [PROFIEL];
  if (/\/rpc\/koppelbare_doelen/.test(url)) return stand.koppelbaar ? [DOELRIJ] : [];
  if (/\/rest\/v1\/goal_dashboard\?/.test(url)) return stand.actief ? [DOELRIJ] : [];
  if (/\/rest\/v1\/goals\?/.test(url)) return stand.actief ? [{ id: DOEL, title: 'Hardlopen', owner_id: IK, status: 'active', category: 'fitness' }] : [];
  if (/\/rest\/v1\/groups\?/.test(url)) {
    return [{ id: GROEP, name: 'Hardloopclub', icon: null, huddle_day: 1, tz: 'Europe/Amsterdam', status: 'active', created_at: '2026-01-01T00:00:00Z', created_by: IK, zichtbaarheid: 'beschermd', organization_id: null, goedkeuren_aan: true, klassement_aan: false }];
  }
  if (/\/rpc\/group_overview/.test(url)) {
    const lid = (id, naam, rol, doel) => ({ user_id: id, display_name: naam, avatar_url: null, role: rol, member_status: 'active', joined_at: '2026-01-01T00:00:00Z', total_members: 2, goal_id: doel ? DOEL : null, goal_title: doel ? 'Hardlopen' : null, goal_target_date: doel ? '2027-01-31' : null, milestones_done: doel ? 1 : 0, milestones_total: doel ? 3 : 0, current_streak: 2, best_streak: 2, closed_this_period: false, last_cycle_start: '2026-12-14' });
    return [lid(IK, 'Sam', 'admin', stand.gekoppeld), lid(ANDER, 'Robin', 'member', false)];
  }
  if (/\/rest\/v1\/group_members\?/.test(url)) {
    return [{ group_id: GROEP, user_id: IK, role: 'admin', status: 'active', joined_at: '2026-01-01T00:00:00Z' }];
  }
  return [];
}

async function nabootsen(context, basis, stand) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = { ...cors, 'content-type': 'application/json' };
  await context.route('**/*', async (r) => {
    const verzoek = r.request();
    if (verzoek.url().startsWith(basis)) return r.continue();
    if (verzoek.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const lijst = rijen(verzoek.url(), stand);
    const enkel = (verzoek.headers()['accept'] ?? '').includes('pgrst.object');
    return r.fulfill({ status: 200, headers: json, body: JSON.stringify(enkel ? (lijst[0] ?? null) : lijst) });
  });
  await context.routeWebSocket(/./, () => undefined);
}

function uiterlijk(stijl, weergave) {
  const c = stijl === 'C-baai';
  return JSON.stringify({ userId: IK, voorkeur: { stijl: c ? 'c' : 'b', kleurvariant: c ? 'baai' : 'geen', weergave, dichtheid: 'ruim', emoji: true }, basis: null, wacht: false });
}

async function afdruk(browser, basis, pad, stand, stijl, weergave) {
  const context = await browser.newContext({ locale: 'nl-NL', timezoneId: 'Europe/Amsterdam', viewport: { width: 390, height: 1300 }, deviceScaleFactor: 2, colorScheme: weergave === 'licht' ? 'light' : 'dark' });
  await nabootsen(context, basis, stand);
  await context.addInitScript(([sessie, kopie]) => {
    const lees = Storage.prototype.getItem;
    Storage.prototype.getItem = function (sleutel) {
      if (/^sb-.*-auth-token$/.test(sleutel)) return sessie;
      if (sleutel === 'goalbuddies.uiterlijk') return kopie;
      return lees.call(this, sleutel);
    };
  }, [nepsessie(), uiterlijk(stijl, weergave)]);
  const p = await context.newPage();
  await p.clock.install({ time: new Date('2026-12-21T09:00:00Z') });
  await p.goto(`${basis}/groep/${GROEP}`, { waitUntil: 'load' });
  const kop = p.getByText('Je doel delen met deze groep').first();
  const gezien = await kop.waitFor({ timeout: 30_000 }).then(() => true, () => false);
  await p.waitForTimeout(1500);
  // De pagina scrollt in een binnencontainer van react-native-web en niet in het venster: zet de kop bovenaan en
  // schuif dan een stuk terug, zodat je eigen doelkaart uit `group_overview` er ook op staat.
  await kop.evaluate((el) => {
    el.scrollIntoView({ block: 'start' });
    let ouder = el.parentElement;
    while (ouder && ouder.scrollHeight <= ouder.clientHeight) ouder = ouder.parentElement;
    if (ouder) ouder.scrollTop -= 420;
  }).catch(() => undefined);
  await p.waitForTimeout(400);
  await p.screenshot({ path: pad });
  const tekst = await p.locator('body').innerText();
  await context.close();
  return { gezien, tekst };
}

async function hoofd() {
  const [exportmap, uitmap] = process.argv.slice(2, 4).map((a) => resolve(a));
  const fase = process.argv[4];
  if (fase !== 'voor' && fase !== 'na') throw new Error('gebruik: maak-afdrukken.mjs <export> <uitmap> <voor|na>');
  mkdirSync(uitmap, { recursive: true });
  const pw = createRequire(import.meta.url)('playwright');
  const server = startServer(exportmap);
  await new Promise((klaar) => server.once('listening', klaar));
  const basis = `http://127.0.0.1:${server.address().port}`;
  const browser = await pw.chromium.launch();
  let nr = 0;
  for (const [naam, stand] of Object.entries(STANDEN)) {
    nr += 1;
    for (const stijl of ['B', 'C-baai']) {
      for (const weergave of ['donker', 'licht']) {
        const pad = join(uitmap, `0${nr}-${fase}-${naam}-${stijl}-${weergave}-390.png`);
        const { gezien, tekst } = await afdruk(browser, basis, pad, stand, stijl, weergave);
        const zin = ['Je hebt nog geen doel om te delen', 'Al je doelen staan in deze groep'].filter((z) => tekst.includes(z));
        process.stdout.write(`${fase} ${naam} ${stijl} ${weergave}: ${gezien ? 'gezien' : 'NIET GEZIEN'}; lege staat: ${zin.join(' + ') || 'geen'}\n`);
      }
    }
  }
  await browser.close();
  server.close();
}

await hoofd();
