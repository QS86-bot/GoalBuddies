/**
 * De afdrukken van QS8-1076: wat je ziet na "Definitief verwijderen".
 *
 * Gebruik: `node docs/afdrukken/qs8-1076/maak-afdrukken.mjs <export> <uitmap>`, met als export een map uit
 * `npx expo export --platform web --output-dir <map>` (neppe `EXPO_PUBLIC_*`, zoals in `browsertest.yml`).
 *
 * Dezelfde aanpak als `docs/afdrukken/qs8-1063/maak-afdrukken.mjs`: de echte webexport achter de `.htaccess`-routering,
 * een nagebootste Supabase en een verzonnen sessie. Er gaat geen verzoek de machine uit. De nagebootste server gedraagt
 * zich na de verwijdering zoals productie: elke `/auth/v1/`-aanroep geeft 403 `user_not_found`. Het script telt die
 * aanroepen en faalt als er na de verwijdering een is.
 *
 * ⚠️ Wegwerpgereedschap voor afdrukken, geen test: het schrijft alleen PNG's in de uitmap die je noemt.
 */
import { Buffer } from 'node:buffer';
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { htaccessInhoud } from '../../../scripts/deploy-web.mjs';
import { beantwoord } from '../../../scripts/htaccess-routering.mjs';

const IK = '11111111-1111-4111-8111-111111111111';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf' };
const REPO = resolve(fileURLToPath(import.meta.url), '../../../..');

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
    refresh_token: 'nep', token_type: 'bearer', expires_in: 86_400, expires_at: exp,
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

async function nabootsen(context, basis, stand) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = { ...cors, 'content-type': 'application/json' };
  const antwoord = (r, status, lichaam) => r.fulfill({ status, headers: json, body: JSON.stringify(lichaam) });
  await context.route('**/*', async (r) => {
    const verzoek = r.request();
    const url = verzoek.url();
    if (url.startsWith(basis)) return r.continue();
    if (verzoek.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (/\/rest\/v1\/rpc\/verwijder_mijn_account\b/.test(url)) {
      stand.verwijderd = true;
      return antwoord(r, 200, { ok: true });
    }
    if (/\/auth\/v1\//.test(url)) {
      const status = stand.verwijderd ? 403 : 200;
      stand.auth.push({ pad: new URL(url).pathname, status, na: stand.verwijderd });
      return stand.verwijderd ? antwoord(r, 403, { code: 403, error_code: 'user_not_found' }) : antwoord(r, 200, {});
    }
    if (/\/mijn_profiel\b/.test(url)) {
      const enkel = (verzoek.headers()['accept'] ?? '').includes('pgrst.object');
      return antwoord(r, 200, enkel ? PROFIEL : [PROFIEL]);
    }
    return antwoord(r, 200, []);
  });
  await context.routeWebSocket(/./, () => undefined);
}

function uiterlijk(stijl, weergave) {
  const c = stijl === 'C-baai';
  return JSON.stringify({ userId: IK, voorkeur: { stijl: c ? 'c' : 'b', kleurvariant: c ? 'baai' : 'geen', weergave, dichtheid: 'ruim', emoji: true }, basis: null, wacht: false });
}

async function main() {
  const [exportMap, uitmap] = process.argv.slice(2);
  if (!exportMap || !uitmap) throw new Error('gebruik: maak-afdrukken.mjs <export> <uitmap>');
  mkdirSync(uitmap, { recursive: true });
  const { chromium } = createRequire(join(REPO, 'package.json'))('playwright');
  const server = startServer(resolve(exportMap));
  await new Promise((r) => server.once('listening', r));
  const basis = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const fouten = [];
  for (const stijl of ['B', 'C-baai']) {
    for (const weergave of ['donker', 'licht']) {
      const stand = { verwijderd: false, auth: [] };
      const context = await browser.newContext({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2, colorScheme: weergave === 'donker' ? 'dark' : 'light', locale: 'nl-NL' });
      await nabootsen(context, basis, stand);
      await context.addInitScript(([sessie, uit]) => {
        if (!sessionStorage.getItem('gezaaid')) {
          localStorage.setItem('sb-droog-auth-token', sessie);
          localStorage.setItem('goalbuddies.uiterlijk', uit);
          sessionStorage.setItem('gezaaid', '1');
        }
      }, [nepsessie(), uiterlijk(stijl, weergave)]);
      const p = await context.newPage();
      await p.goto(`${basis}/instellingen/account`);
      await p.getByRole('button', { name: 'Ik wil mijn account verwijderen' }).click();
      await p.getByRole('textbox').last().fill('VERWIJDER');
      await p.getByRole('button', { name: 'Definitief verwijderen' }).click();
      await p.getByText('Je account is verwijderd.').waitFor({ timeout: 15_000 });
      await p.waitForTimeout(800);
      await p.screenshot({ path: join(uitmap, `01-welkom-na-verwijderen-${stijl}-${weergave}-390.png`), fullPage: true });
      const naAuth = stand.auth.filter((a) => a.na);
      if (naAuth.length > 0) fouten.push(`${stijl}-${weergave}: ${JSON.stringify(naAuth)}`);
      console.log(`${stijl}-${weergave}: url ${new URL(p.url()).pathname}, auth-aanroepen na verwijderen: ${naAuth.length}`);
      await context.close();
    }
  }
  await browser.close();
  server.close();
  if (fouten.length > 0) throw new Error(`auth-aanroepen na de verwijdering:\n${fouten.join('\n')}`);
}

await main();
