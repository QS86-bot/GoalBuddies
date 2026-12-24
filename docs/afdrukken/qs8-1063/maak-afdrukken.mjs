/**
 * De afdrukken van QS8-1063: de eerste indruk uit expertronde T2, vóór en na.
 *
 * Gebruik: `node docs/afdrukken/qs8-1063/maak-afdrukken.mjs <export-voor> <export-na> <uitmap> [scherm]`, met als
 * exports twee mappen uit `npx expo export --platform web --output-dir <map>` (neppe `EXPO_PUBLIC_*`, zoals in
 * `browsertest.yml`): links `main`, rechts deze tak. `<export-voor>` hoort in een worktree van `main` gemaakt te zijn;
 * het oude linkvoorbeeld (`icon-512.png`) komt uit die export.
 *
 * Dezelfde aanpak als `docs/afdrukken/qs8-1061/maak-afdrukken.mjs`: de echte webexport achter de `.htaccess`-routering,
 * een nagebootste Supabase en een verzonnen sessie. Er gaat geen verzoek de machine uit. Alle gegevens zijn verzonnen.
 * Nieuw is dat links en rechts in één run ontstaan en meteen naast elkaar gezet worden, met ImageMagick (`convert`),
 * en dat de schermen 1 tot en met 5 zonder sessie draaien.
 *
 * ⚠️ Wegwerpgereedschap voor afdrukken, geen test: het schrijft alleen PNG's in de uitmap die je noemt.
 */
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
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
    refresh_token: 'nep',
    token_type: 'bearer',
    expires_in: 86_400,
    expires_at: exp,
    user: { id: IK, aud: 'authenticated', role: 'authenticated', email: 'test@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  });
}

/** Het antwoord van GoTrue op een aanmelding terwijl e-mailbevestiging aanstaat: een gebruiker, geen sessie. */
const NIEUWE_GEBRUIKER = {
  id: '99999999-9999-4999-8999-999999999999', aud: 'authenticated', role: 'authenticated', email: 'sam@voorbeeld.nl',
  confirmation_sent_at: '2026-12-21T06:00:00Z', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {},
  identities: [], created_at: '2026-12-21T06:00:00Z', updated_at: '2026-12-21T06:00:00Z',
};

const PROFIEL = {
  id: IK, display_name: 'Sam', avatar_url: null, week_start_day: 1, tz: 'Europe/Amsterdam', reminder_time: null, reminder_enabled: true,
  reminder_tone: 'gentle', share_moves_by_default: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
  onboarded_at: '2026-01-01T00:00:00Z', wants_own_goal: true, locale: 'nl', focus_areas: null, minutes_per_day: null, when_i_do_it: null,
  what_breaks_it: null, notify_approval_request: true, notify_approval_received: true, notify_cycle_summary: true,
  notify_commitment_witness: true, quiet_from: null, quiet_to: null, vindbaar: false, platform_beheerder: false,
  notify_group_digest: false, meldingsrust: 'direct', notify_por: false, feeling: null, feeling_own: null,
};

/** De uitvoer van een afgeronde `plan`-job, zoals de Doelcoach hem wegschrijft. Verzonnen. */
const PLAN = {
  title: 'Mijn scriptie voor 1 april af',
  category: 'study',
  identity_statement: 'Ik ben iemand die elke week een stuk schrijft.',
  milestones: [
    { title: 'Onderzoeksvraag en opzet vast', target_date: '2027-01-15' },
    { title: 'Literatuurhoofdstuk in concept', target_date: '2027-02-12' },
    { title: 'Resultaten en discussie geschreven', target_date: '2027-03-12' },
    { title: 'Laatste versie ingeleverd', target_date: '2027-04-01' },
  ],
  first_weekly_goal: { title: 'Onderzoeksvraag op papier', floor_text: 'Eén zin als onderzoeksvraag', ceiling_text: 'Vraag plus een halve pagina opzet' },
  haalbaarheid: null,
};
const JOB = '77777777-7777-4777-8777-777777777777';

function rijen(url, scherm) {
  if (/\/mijn_profiel\b/.test(url)) return [{ ...PROFIEL, ...(scherm.profiel ?? {}) }];
  if (/\/rpc\/vraag_ai_job\b/.test(url)) return { ok: true, job_id: JOB, hergebruikt: false };
  if (/\/functions\/v1\/doelcoach\b/.test(url)) return { ok: true };
  if (/\/ai_jobs\b/.test(url)) return [{ id: JOB, status: 'done', output: PLAN, error: null }];
  return [];
}

async function nabootsen(context, basis, scherm) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = { ...cors, 'content-type': 'application/json' };
  await context.route('**/*', async (r) => {
    const verzoek = r.request();
    if (verzoek.url().startsWith(basis)) return r.continue();
    if (verzoek.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (/\/auth\/v1\/signup\b/.test(verzoek.url())) return r.fulfill({ status: 200, headers: json, body: JSON.stringify(NIEUWE_GEBRUIKER) });
    const lijst = rijen(verzoek.url(), scherm);
    const enkel = (verzoek.headers()['accept'] ?? '').includes('pgrst.object') && Array.isArray(lijst);
    return r.fulfill({ status: 200, headers: json, body: JSON.stringify(enkel ? (lijst[0] ?? null) : lijst) });
  });
  await context.routeWebSocket(/./, () => undefined);
}

function uiterlijk(stijl, weergave) {
  const c = stijl === 'C-baai';
  return JSON.stringify({ userId: IK, voorkeur: { stijl: c ? 'c' : 'b', kleurvariant: c ? 'baai' : 'geen', weergave, dichtheid: 'ruim', emoji: true }, basis: null, wacht: false });
}

/** Vult het formulier en tikt "Account maken"; het antwoord van de nep-Supabase heeft geen sessie. */
async function maakAccount(p) {
  await p.getByRole('textbox').nth(0).fill('sam@voorbeeld.nl');
  await p.getByRole('textbox').nth(1).fill('een lange wachtzin voor de test');
  await p.getByRole('button', { name: 'Account maken', exact: true }).click();
}

/** Tikt "Kom je via je werk?". Op `main` bestaat die link niet: daar staat het werkblok altijd open. */
async function openWerk(p, kant) {
  if (kant === 'voor') return;
  await p.getByRole('button', { name: 'Kom je via je werk?' }).click();
}

/** Het stuk van het formulier rond het wachtwoordveld, met een ingevuld wachtwoord. */
async function wachtwoordKader(p) {
  await p.getByRole('textbox').nth(1).fill('geheime wachtzin');
  // Zonder focusrand: die valt over de plek waar het oog nu staat.
  await p.evaluate(() => document.activeElement?.blur());
  await p.waitForTimeout(200);
  const boven = await p.getByText('E-mailadres', { exact: true }).first().boundingBox();
  const onder = await p.getByRole('button', { name: 'Ik ben nieuw hier', exact: true }).boundingBox();
  if (boven === null || onder === null) return undefined;
  const y = Math.max(0, boven.y - 24);
  return { x: 0, y, width: 390, height: onder.y + onder.height + 24 - y };
}

/** Vult zin, datum en de gezondheidsvraag in en tikt "Maak mijn plan"; de nep-Doelcoach geeft meteen een plan terug. */
async function vraagPlan(p) {
  await p.getByRole('textbox').nth(0).fill('Mijn scriptie voor 1 april af');
  await p.getByRole('button', { name: /^Wanneer wil je het bereikt hebben\?/ }).click();
  await p.getByRole('button', { name: '31-12-2026', exact: true }).click();
  await p.getByText('Nee', { exact: true }).first().click();
  await p.getByRole('button', { name: 'Maak mijn plan', exact: true }).click();
}

const SCHERMEN = [
  { nr: '01', naam: 'welkom', pad: { voor: '/', na: '/welkom' }, wacht: { voor: 'Welkom terug', na: 'Doelen haal je samen.' } },
  { nr: '02', naam: 'aanmelden', pad: '/aanmelden', wacht: 'Welkom terug' },
  { nr: '03', naam: 'aanmelden-werk', pad: '/aanmelden', wacht: 'Welkom terug', doe: openWerk, klaar: 'Ik kom via mijn werk', scrollNaar: 'Ik kom via mijn werk' },
  { nr: '04', naam: 'aanmelden-inbox', pad: '/aanmelden?nieuw=1', wacht: 'Account maken', doe: maakAccount, klaar: { voor: 'Gelukt.', na: 'Check je inbox.' } },
  { nr: '05', naam: 'wachtwoordveld', pad: '/aanmelden', wacht: 'Welkom terug', kader: wachtwoordKader },
  { nr: '06', naam: 'onboarding-profiel', pad: '/onboarding/profiel', wacht: 'Hoe heet je?', sessie: true, profiel: { onboarded_at: null } },
  { nr: '07', naam: 'uiterlijk', pad: '/instellingen/uiterlijk', wacht: 'Emoji', sessie: true },
  { nr: '08', naam: 'doel-plan', pad: '/doel/plan', wacht: 'Maak mijn plan', sessie: true },
  { nr: '08b', naam: 'doel-plan-voorstel', pad: '/doel/plan', wacht: 'Maak mijn plan', sessie: true, doe: vraagPlan, klaar: 'Zo is het goed' },
  {
    nr: '10', naam: 'onboarding-uitleg', pad: '/onboarding/uitleg', sessie: true, profiel: { onboarded_at: null },
    wacht: { voor: 'STAP 1 VAN 4', na: 'Eén doel, met een datum erop' },
  },
  { nr: '11', naam: 'groep-uitlegkaart', pad: '/groep', wacht: 'Nog geen buddy-groep', sessie: true },
];

const perKant = (waarde, kant) => (typeof waarde === 'object' && waarde !== null ? waarde[kant] : waarde);

async function afdruk(browser, basis, pad, scherm, stijl, weergave, kant) {
  const context = await browser.newContext({ locale: 'nl-NL', timezoneId: 'Europe/Amsterdam', viewport: { width: 390, height: 1500 }, deviceScaleFactor: 2, colorScheme: weergave === 'licht' ? 'light' : 'dark' });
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
  const tijdelijk = mkdtempSync(join(tmpdir(), 'qs8-1063-'));
  const pw = createRequire(import.meta.url)('playwright');
  const servers = { voor: startServer(voorExport), na: startServer(naExport) };
  await Promise.all(Object.values(servers).map((s) => new Promise((klaar) => s.once('listening', klaar))));
  const basis = (kant) => `http://127.0.0.1:${servers[kant].address().port}`;
  const browser = await pw.chromium.launch();
  for (const scherm of SCHERMEN.filter((s) => alleen === undefined || s.naam === alleen)) {
    for (const stijl of ['B', 'C-baai']) {
      for (const weergave of ['donker', 'licht']) {
        const naam = `${scherm.nr}-${scherm.naam}-${stijl}-${weergave}-390.png`;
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
  if (alleen === undefined || alleen === 'linkvoorbeeld') {
    copyFileSync(join(REPO, 'public/linkvoorbeeld.png'), join(uitmap, '09-linkvoorbeeld.png'));
    copyFileSync(join(voorExport, 'icon-512.png'), join(uitmap, '09-linkvoorbeeld-voor.png'));
    process.stdout.write('09-linkvoorbeeld.png, 09-linkvoorbeeld-voor.png: gekopieerd\n');
  }
  await browser.close();
  Object.values(servers).forEach((s) => s.close());
  rmSync(tijdelijk, { recursive: true, force: true });
}

await hoofd();
