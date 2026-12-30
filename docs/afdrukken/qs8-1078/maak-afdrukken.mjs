/**
 * De afdrukken van QS8-1078 (K28-nazorg). Vóór (main) en na (deze tak).
 *
 *   ontdek-meer        Ontdek met meer dan één pagina, waarvan de tweede mislukt. Vóór: de knop "Meer groepen" staat er
 *                      bij het standaardfilter niet. Na: de knop staat er, en na een tik de catalogustekst.
 *   onboarding-leeg    De onboarding zonder profielrij en zonder fout. Vóór: een lege staat met "je doelen en je groepen
 *                      staan er nog". Na: de gedeelde foutvorm met een eigen zin en "Opnieuw proberen".
 *
 * Gebruik: `node docs/afdrukken/qs8-1078/maak-afdrukken.mjs <export> <uitmap> [scherm]`. Zelfde aanpak als
 * `docs/afdrukken/qs8-1072/maak-afdrukken.mjs`; er gaat geen verzoek de machine uit en alle gegevens zijn verzonnen.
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

const groep = (i) => ({
  group_id: `55555555-5555-4555-8555-5555555555${String(i).padStart(2, '0')}`, naam: `Hardloopgroep ${i}`, categorie: 'beweging',
  omschrijving: 'Samen elke week een paar rondjes.', voertaal: 'nl', huddle_day: 1, leden: 3, totaal: 25,
});

function rijen(url, scherm, body) {
  if (/\/mijn_profiel\b/.test(url)) return scherm.geenProfiel ? [] : [PROFIEL];
  if (/\/rpc\/ontdek_groepen/.test(url)) {
    const offset = JSON.parse(body ?? '{}').p_offset ?? 0;
    return offset === 0 ? Array.from({ length: 20 }, (_, i) => groep(i + 1)) : null;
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
    const supabase = /\/(rest\/v1|rpc|rest\/v1\/rpc|storage\/v1)\//.test(verzoek.url());
    const faaltRest = scherm.faaltBehalve && supabase && !scherm.faaltBehalve.test(verzoek.url());
    if (faaltRest || (scherm.faalt && scherm.faalt.test(verzoek.url()))) {
      return r.fulfill({ status: 500, headers: json, body: JSON.stringify({ message: 'nep', code: 'XX000' }) });
    }
    const lijst = rijen(verzoek.url(), scherm, verzoek.postData());
    if (lijst === null) {
      // De tweede pagina van Ontdek: een technische melding, zoals PostgREST die geeft.
      return r.fulfill({ status: 401, headers: json, body: JSON.stringify({ message: 'JWT expired', code: 'PGRST301' }) });
    }
    const enkel = (verzoek.headers()['accept'] ?? '').includes('pgrst.object');
    return r.fulfill({ status: 200, headers: json, body: JSON.stringify(enkel && Array.isArray(lijst) ? (lijst[0] ?? null) : lijst) });
  });
  await context.routeWebSocket(/./, () => undefined);
}

function uiterlijk(stijl, weergave) {
  const c = stijl === 'C';
  return JSON.stringify({ userId: IK, voorkeur: { stijl: c ? 'c' : 'b', kleurvariant: c ? 'baai' : 'geen', weergave, dichtheid: 'ruim', emoji: true }, basis: null, wacht: false });
}


const SCHERMEN = [
  {
    naam: 'ontdek-meer', pad: '/groep/ontdek', wacht: 'Hardloopgroep 1',
    doe: async (p) => {
      const knop = p.getByRole('button', { name: 'Meer groepen', exact: true }).first();
      if ((await knop.count()) > 0) {
        await knop.click();
        await p.getByText('De groepen konden niet geladen worden.').first().waitFor({ timeout: 10_000 });
      }
      await p.getByText('Zelf een groep beginnen', { exact: true }).first().scrollIntoViewIfNeeded();
    },
  },
  { naam: 'onboarding-leeg', pad: '/onboarding/profiel', wacht: 'We kunnen je gegevens even niet ophalen.', geenProfiel: true },
];

async function afdruk(browser, basis, uitmap, scherm, stijl, weergave) {
  const context = await browser.newContext({ locale: 'nl-NL', timezoneId: 'Europe/Amsterdam', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: weergave === 'licht' ? 'light' : 'dark' });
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
  if (scherm.onderaan) await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await p.waitForTimeout(scherm.kort ? 600 : 1200);
  await p.screenshot({ path: join(uitmap, `${scherm.naam}-${stijl}-${weergave}.png`), fullPage: false });
  await context.close();
  return gezien;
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
  for (const scherm of SCHERMEN.filter((s) => alleen === undefined || s.naam === alleen)) {
    for (const stijl of ['B', 'C']) {
      for (const weergave of ['donker', 'licht']) {
        const gezien = await afdruk(browser, basis, uitmap, scherm, stijl, weergave);
        process.stdout.write(`${scherm.naam} ${stijl} ${weergave}: ${gezien ? 'gezien' : 'NIET GEZIEN: ' + scherm.wacht}\n`);
      }
    }
  }
  await browser.close();
  server.close();
}

await hoofd();
