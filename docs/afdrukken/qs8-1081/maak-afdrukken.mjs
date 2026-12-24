/**
 * De afdrukken van QS8-1081: de gevulde hoofdknop "Nieuw doel" op Doelen en "Nieuwe groep" op Groep, gevuld en leeg.
 *
 * Gebruik: `node docs/afdrukken/qs8-1081/maak-afdrukken.mjs <export> <uitmap>`, met als export een map uit
 * `npx expo export --platform web --output-dir <map>` (neppe `EXPO_PUBLIC_*`, zoals in `browsertest.yml`).
 *
 * Dezelfde aanpak als `docs/afdrukken/qs8-1068/maak-afdrukken.mjs`: de echte webexport achter de `.htaccess`-routering,
 * een nagebootste Supabase en een verzonnen sessie. Er gaat geen verzoek de machine uit. Alle gegevens zijn verzonnen.
 * Per afdruk telt het script de gevulde knoppen (achtergrond gelijk aan die van de hoofdknop) en meet het of de kop op
 * 390 breed binnen het scherm blijft; het faalt als het er niet precies één is of als de kop uitsteekt.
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

/** Een weekdoel in de week die op maandag 14-12 begon: zo valt maandag 21-12 07:00 in de coulance. */
const WEEKDOEL = {
  id: '44444444-4444-4444-8444-444444444444', goal_id: DOEL, title: 'Drie keer hardlopen', status: 'todo', cycle_start_date: '2026-12-14',
  ceiling_days: 3, floor_days: 1, ceiling_text: null, floor_text: null, points_ceiling: 2, points_floor: 1, points_miss: -1,
  milestone_id: null, ai_generated: false, beoordeelbaar: true, created_at: '2026-12-14T08:00:00Z', goals: { owner_id: IK },
};

const PLAN = {
  title: 'Een halve marathon lopen', category: 'fitness', identity_statement: 'Ik ben iemand die loopt.',
  milestones: [{ title: 'Vijf kilometer zonder stoppen' }, { title: 'Tien kilometer' }, { title: 'Vijftien kilometer' }],
  first_weekly_goal: { title: 'Drie keer hardlopen', ceiling_days: 3, floor_days: 1 },
};

function rijen(url, scherm) {
  if (/\/rpc\/vraag_ai_job/.test(url)) return { ok: true, job_id: 'job-1', hergebruikt: true };
  if (/\/rest\/v1\/ai_jobs\?/.test(url)) return [{ id: 'job-1', status: 'done', output: PLAN, error: null }];
  if (scherm.geenDoelen && /\/rest\/v1\/(goals|goal_dashboard|goal_risk|weekly_goals)\?/.test(url)) return [];
  if (scherm.geenGroepen && /\/rest\/v1\/(groups|group_members)\?|\/rpc\/group_overview/.test(url)) return [];
  if (/\/mijn_profiel\b/.test(url)) return [{ ...PROFIEL, ...(scherm.profiel ?? {}) }];
  if (/\/rest\/v1\/weekly_goals\?/.test(url)) return scherm.weekdoelen ? [WEEKDOEL] : [];
  if (/\/rpc\/weekpas_standen/.test(url)) {
    return scherm.weekdoelen ? [{ goal_id: DOEL, voorraad: 1, maximum: 3, voltooide_cycli: 4, tot_volgende: 2, laatst_verbruikt: null }] : [];
  }
  if (/\/rest\/v1\/goal_dashboard\?/.test(url)) {
    return [{ id: DOEL, title: 'Hardlopen', category: 'fitness', target_date: '2027-01-31', milestones_done: 1, milestones_total: 3, weekly_approved: 2, weekly_total: 3, owner_id: IK, status: 'active', ritme: null, created_at: '2026-01-01T00:00:00Z', description: null }];
  }
  if (/\/rest\/v1\/goal_risk\?/.test(url)) return [{ goal_id: DOEL, status: 'at_risk', reason: null, computed_at: '2026-12-20T00:00:00Z' }];
  if (/\/rest\/v1\/todo_items\?/.test(url)) {
    return [{ id: '77777777-7777-4777-8777-777777777777', body: 'Hardloopschoenen kopen', created_at: '2026-12-20T10:00:00Z', done_at: null, order_index: 0, shared_group_id: null, updated_at: '2026-12-20T10:00:00Z', user_id: IK, visibility: 'private' }];
  }
  if (/\/rest\/v1\/goals\?/.test(url)) return [{ id: DOEL, title: 'Hardlopen', owner_id: IK, status: 'active', category: 'fitness' }];
  if (/\/rest\/v1\/badges\?/.test(url)) return [{ badge: 'first_goal', earned_at: '2026-12-01T10:00:00Z' }, { badge: 'first_review', earned_at: '2026-12-08T10:00:00Z' }];
  if (/\/rest\/v1\/groups\?/.test(url)) {
    return [{ id: GROEP, name: 'Hardloopclub', icon: null, huddle_day: 1, tz: 'Europe/Amsterdam', status: 'active', created_at: '2026-01-01T00:00:00Z', created_by: IK, zichtbaarheid: 'beschermd', organization_id: null, goedkeuren_aan: true, klassement_aan: false }];
  }
  if (/\/rpc\/group_overview/.test(url)) {
    const lid = (id, naam, rol) => ({ user_id: id, display_name: naam, avatar_url: null, role: rol, member_status: 'active', joined_at: '2026-01-01T00:00:00Z', total_members: 2, goal_id: DOEL, goal_title: 'Hardlopen', goal_target_date: '2027-01-31', milestones_done: 1, milestones_total: 3, current_streak: 2, best_streak: 2, closed_this_period: false, last_cycle_start: '2026-12-14' });
    return [lid(IK, 'Sam', 'admin'), lid(ANDER, 'Robin', 'member')];
  }
  if (/\/rest\/v1\/group_members\?/.test(url)) {
    return [{ group_id: GROEP, user_id: IK, role: 'admin', status: 'active', joined_at: '2026-01-01T00:00:00Z' }];
  }
  if (/\/rest\/v1\/deadline_requests\?/.test(url)) {
    return [{ id: '66666666-6666-4666-8666-666666666666', goal_id: DOEL, group_id: GROEP, requester_id: ANDER, old_date: '2027-01-31', new_date: '2027-02-28', reason: 'Ik was twee weken ziek.', status: 'open', created_at: '2026-12-20T10:00:00Z', decided_by: null, decided_at: null, reject_reason: null }];
  }
  return [];
}

async function nabootsen(context, basis, scherm) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = { ...cors, 'content-type': 'application/json' };
  await context.route('**/*', async (r) => {
    const verzoek = r.request();
    if (verzoek.url().startsWith(basis)) return r.continue();
    if (verzoek.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    // De weekdoelen van Vandaag blijven hangen: zo is "tijdens het laden" een toestand.
    if (scherm.hangt && scherm.hangt.test(verzoek.url())) return;
    if (scherm.faalt && scherm.faalt.test(verzoek.url())) {
      return r.fulfill({ status: 500, headers: json, body: JSON.stringify({ message: 'nep', code: 'XX000' }) });
    }
    const lijst = rijen(verzoek.url(), scherm);
    const enkel = (verzoek.headers()['accept'] ?? '').includes('pgrst.object');
    return r.fulfill({ status: 200, headers: json, body: JSON.stringify(enkel && Array.isArray(lijst) ? (lijst[0] ?? null) : lijst) });
  });
  await context.routeWebSocket(/./, () => undefined);
}

function uiterlijk(stijl, weergave) {
  const c = stijl === 'C-baai';
  return JSON.stringify({ userId: IK, voorkeur: { stijl: c ? 'c' : 'b', kleurvariant: c ? 'baai' : 'geen', weergave, dichtheid: 'ruim', emoji: true }, basis: null, wacht: false });
}

const SCHERMEN = [
  { naam: '01-doelen', pad: '/doelen', wacht: 'Hardlopen', knop: 'Nieuw doel' },
  { naam: '02-doelen-leeg', pad: '/doelen', wacht: 'Maak een doel met de Doelcoach', geenDoelen: true, knop: 'Maak een doel met de Doelcoach' },
  { naam: '03-groep', pad: '/groep', wacht: 'Hardloopclub', knop: 'Nieuwe groep' },
  { naam: '04-groep-leeg', pad: '/groep', wacht: 'Groep aanmaken', geenGroepen: true, knop: 'Groep aanmaken' },
];

/** De gevulde knoppen op de pagina, en de rechterrand van de verste knop. */
async function meet(p, naam) {
  return p.evaluate((knopnaam) => {
    const knoppen = [...document.querySelectorAll('[role="button"]')];
    const hoofd = knoppen.find((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim() === knopnaam);
    const kleur = hoofd ? getComputedStyle(hoofd).backgroundColor : null;
    const gevuld = knoppen.filter((el) => el.offsetParent !== null && getComputedStyle(el).backgroundColor === kleur);
    const rechts = Math.max(...knoppen.map((el) => el.getBoundingClientRect().right));
    return { gevonden: hoofd !== undefined, gevuld: gevuld.map((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim()), rechts, breedte: document.documentElement.clientWidth };
  }, naam);
}

async function afdruk(browser, basis, uitmap, scherm, stijl, weergave) {
  const context = await browser.newContext({ locale: 'nl-NL', timezoneId: 'Europe/Amsterdam', viewport: { width: 390, height: 900 }, deviceScaleFactor: 2, colorScheme: weergave === 'licht' ? 'light' : 'dark' });
  await nabootsen(context, basis, scherm);
  await context.addInitScript(([sessie, kopie]) => {
    const lees = Storage.prototype.getItem;
    Storage.prototype.getItem = function (sleutel) {
      if (/^sb-.*-auth-token$/.test(sleutel)) return sessie;
      if (sleutel === 'goalbuddies.uiterlijk') return kopie;
      return lees.call(this, sleutel);
    };
  }, [nepsessie(), uiterlijk(stijl, weergave)]);
  const p = await context.newPage();
  // Maandag 21-12-2026 07:00 in Amsterdam: de week van 14-12 is net voorbij en zit nog in de coulance.
  await p.clock.install({ time: new Date('2026-12-21T06:00:00Z') });
  await p.goto(basis + scherm.pad, { waitUntil: 'load' });
  const gezien = await p.getByText(scherm.wacht, { exact: false }).first().waitFor({ timeout: 30_000 }).then(() => true, () => false);
  if (scherm.doe) await scherm.doe(p).catch((f) => process.stderr.write(`  ${scherm.naam}: ${f.message.split('\n')[0]}\n`));
  if (scherm.scrollNaar) await p.getByText(scherm.scrollNaar).first().scrollIntoViewIfNeeded().catch(() => undefined);
  await p.waitForTimeout(scherm.kort ? 600 : 1200);
  const maat = await meet(p, scherm.knop);
  await p.screenshot({ path: join(uitmap, `${scherm.naam}-${stijl}-${weergave}-390.png`), fullPage: true });
  await context.close();
  return { gezien, maat };
}

async function hoofd() {
  const [exportmap, uitmap] = process.argv.slice(2).map((a) => resolve(a));
  const alleen = process.argv[4];
  mkdirSync(uitmap, { recursive: true });
  const pw = createRequire(import.meta.url)('playwright');
  const server = startServer(exportmap);
  await new Promise((klaar) => server.once('listening', klaar));
  const basis = `http://127.0.0.1:${server.address().port}`;
  const browser = await pw.chromium.launch();
  const fouten = [];
  for (const scherm of SCHERMEN.filter((s) => alleen === undefined || s.naam === alleen)) {
    for (const stijl of ['B', 'C-baai']) {
      for (const weergave of ['donker', 'licht']) {
        const { gezien, maat } = await afdruk(browser, basis, uitmap, scherm, stijl, weergave);
        const goed = gezien && maat.gevonden && maat.gevuld.length === 1 && maat.gevuld[0] === scherm.knop && maat.rechts <= maat.breedte;
        if (!goed) fouten.push(`${scherm.naam} ${stijl} ${weergave}`);
        process.stdout.write(`${scherm.naam} ${stijl} ${weergave}: ${gezien ? 'gezien' : 'NIET GEZIEN'}, gevuld ${JSON.stringify(maat.gevuld)}, rechterrand ${Math.round(maat.rechts)} van ${maat.breedte}\n`);
      }
    }
  }
  await browser.close();
  server.close();
  if (fouten.length > 0) throw new Error(`niet precies één gevulde knop, of de kop steekt uit:\n${fouten.join('\n')}`);
}

await hoofd();
