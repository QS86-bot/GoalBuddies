#!/usr/bin/env node
/**
 * netblootstelling-controle — staat schema `net` (pg_net) open via de Data API
 * van productie? — QS8-893, optie 1.
 *
 * ⚠️⚠️ **Waarom dit bestaat.** De grants op `net` aan `anon`, `authenticated` en
 *    PUBLIC zijn op productie niet in te trekken (grantor `supabase_admin`, 📏
 *    gemeten 10-12-2026). Besluit van Quinten: niet via Supabase-support, maar
 *    bewaken dat `net` nooit bereikbaar wordt. Staat `net` in de exposed schemas,
 *    dan heeft elke bezoeker met de publieke anon-sleutel:
 *
 *    1. een SSRF-primitief: `rpc/http_post` naar elk adres vanaf het
 *       Supabase-netwerk;
 *    2. de wachtrij `http_request_queue`, met het cron-geheim in de headers zolang
 *       een uurjob-aanroep er staat.
 *
 *    Eén dashboardklik is genoeg. Daarom een meter en geen afspraak.
 *
 * ## Twee meetwegen, en de eerste wint
 *
 * | meetweg | sleutel | wat hij ziet |
 * | -- | -- | -- |
 * | Management API `GET /v1/projects/{ref}/postgrest` | `SUPABASE_ACCESS_TOKEN` | `db_schema` én `db_extra_search_path` |
 * | REST-proef `Accept-Profile: net` | `EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_ANON_KEY` | alleen `db_schema`: een 2xx is rood, PGRST106 is **half gemeten** (ongemeten, met `--streng` rood) |
 *
 * ⚠️ **Het extra zoekpad telt ook.** PostgREST zet dat pad op elke aanvraag; een
 *    functie of view in een exposed schema die `net` niet kwalificeert, vindt dan
 *    `net`. De REST-proef ziet dat niet, en zegt dat ook.
 *
 * ⚠️⚠️ **Ongemeten is niet groen.** Zonder token én zonder anon-sleutel print hij
 *    `OVERGESLAGEN` en exitcode 0; de poort telt dat als ongemeten. Met
 *    `--streng` (stap 23c van `/audit`) of `--half-is-genoeg` (`netproef.yml`)
 *    is het rood. Een antwoord dat hij niet kan duiden is rood, nooit "dicht".
 *
 * ⚠️ **Het antwoord van de Management API kan meer bevatten dan we lezen** (de
 *    PostgREST-configuratie). Dit script print daarvan alleen de twee
 *    schemavelden, nooit het hele antwoord.
 *
 * 📏 **pg_graphql staat niet aan op productie** (10-12-2026, `pg_extension`). Pad 2
 *    van de security-review (graphql-introspectie) is daarmee dicht; zet iemand
 *    de extensie aan, dan hoort die proef hier bij.
 *
 * Draaien: `npm run netblootstelling:controle`. Staat in `ZONDER_CI`: CI heeft de
 * sleutels niet, en een netwerkaanroep maakt de uitslag afhankelijk van
 * bereikbaarheid. Dagelijks draait de halve proef in `.github/workflows/netproef.yml`.
 */

import process from 'node:process';
import { pathToFileURL } from 'node:url';

import { config } from 'dotenv';

config({ path: '.env', quiet: true });

const PROJECT_REF = 'wehgocadxehottiiyvsc';
const SCHEMA = 'net';

/**
 * Een PostgREST-schemalijst als verzameling namen.
 *
 * ⚠️ Spaties, aanhalingstekens en hoofdletters vallen weg: `public, "Net"` is
 *    voor PostgREST hetzelfde als `public,net` — een vergelijking op de ruwe tekst
 *    zou dat missen.
 *
 * @param {unknown} lijst
 * @returns {string[]}
 */
export function schemasUit(lijst) {
  if (typeof lijst !== 'string') return [];
  return lijst
    .split(',')
    .map((s) => s.trim().replace(/^"(.*)"$/, '$1').toLowerCase())
    .filter((s) => s.length > 0);
}

/**
 * Oordeel over de PostgREST-instelling uit de Management API.
 *
 * @param {unknown} instelling
 * @returns {{oordeel: 'dicht' | 'open' | 'onbekend', melding: string}}
 */
export function beoordeelInstelling(instelling) {
  const cfg = /** @type {Record<string, unknown> | null} */ (
    instelling && typeof instelling === 'object' ? instelling : null
  );
  if (cfg === null || typeof cfg.db_schema !== 'string') {
    return {
      oordeel: 'onbekend',
      melding:
        'De Management API gaf geen `db_schema` terug. Dat is niet "dicht" — er is niets gemeten.',
    };
  }
  const exposed = schemasUit(cfg.db_schema);
  const zoekpad = schemasUit(cfg.db_extra_search_path);
  if (exposed.includes(SCHEMA)) {
    return {
      oordeel: 'open',
      melding: `\`net\` staat in de exposed schemas (${exposed.join(', ')}).`,
    };
  }
  if (zoekpad.includes(SCHEMA)) {
    return {
      oordeel: 'open',
      melding: `\`net\` staat in het extra zoekpad van PostgREST (${zoekpad.join(', ')}).`,
    };
  }
  return {
    oordeel: 'dicht',
    melding:
      `exposed schemas: ${exposed.join(', ') || '(leeg)'}; ` +
      `extra zoekpad: ${zoekpad.join(', ') || '(leeg)'}.`,
  };
}

/**
 * Oordeel over de REST-proef met `Accept-Profile: net`.
 *
 * ⚠️ **Alleen PGRST106 is dicht.** Een 401 (verkeerde sleutel), een 404 of een
 *    5xx zegt niets over de blootstelling en is dus `onbekend` — rood, niet groen.
 *    Een 2xx betekent dat PostgREST het profiel `net` accepteerde.
 *
 * @param {{status: number, body: unknown}} antwoord
 * @returns {{oordeel: 'dicht' | 'open' | 'onbekend', melding: string}}
 */
export function beoordeelProef({ status, body }) {
  const code =
    body && typeof body === 'object' && 'code' in body ? String(/** @type {any} */ (body).code) : '';
  if (status >= 200 && status < 300) {
    return {
      oordeel: 'open',
      melding: `PostgREST accepteerde \`Accept-Profile: net\` (HTTP ${status}).`,
    };
  }
  if (code === 'PGRST106') {
    return {
      oordeel: 'dicht',
      melding: `PostgREST weigert het profiel \`net\` (HTTP ${status}, PGRST106). Het extra zoekpad is zo niet te zien.`,
    };
  }
  return {
    oordeel: 'onbekend',
    melding: `De proef gaf HTTP ${status}${code ? ` (${code})` : ''} en geen PGRST106 — dat zegt niets over \`net\`.`,
  };
}

async function uitManagementApi({ token }) {
  const antwoord = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/postgrest`, {
    headers: { Authorization: `Bearer ${token}` },
    // ⚠️ Elke externe call heeft een timeout — CLAUDE.md, coderegel 14.
    signal: AbortSignal.timeout(30_000),
  });
  if (!antwoord.ok) throw new Error(`de Management API gaf ${antwoord.status}.`);
  const json = await antwoord.json();
  // ⚠️ Alleen de twee velden die we nodig hebben gaan verder dan deze functie.
  return { db_schema: json?.db_schema, db_extra_search_path: json?.db_extra_search_path };
}

async function uitRestProef({ url, anon }) {
  const antwoord = await fetch(`${url}/rest/v1/http_request_queue?limit=0`, {
    headers: { apikey: anon, Authorization: `Bearer ${anon}`, 'Accept-Profile': SCHEMA },
    signal: AbortSignal.timeout(20_000),
  });
  let body = null;
  try {
    body = await antwoord.json();
  } catch {
    // Geen JSON is een eigen uitkomst: zonder `code` is het oordeel `onbekend`.
    body = null;
  }
  return { status: antwoord.status, body };
}

/**
 * De REST-proef zag PGRST106: `net` staat niet in de exposed schemas. Het extra
 * zoekpad ziet hij niet, dus dit is géén groen.
 *
 * ⚠️ `OVERGESLAGEN` en exitcode 0, zodat de poort hem als ongemeten telt — en met
 *    `--streng` rood. Een open `net` maakt de proef wél rood; alleen het
 *    geruststellende antwoord is half.
 *
 * ⚠️ **`--half-is-genoeg` is voor de dagelijkse workflow (`netproef.yml`), en
 *    alleen daarvoor** (besluit Quinten 10-12-2026: dagelijks, anon-proef, geen
 *    nieuw secret). Daar is PGRST106 de verwachte uitslag en exitcode 0, maar de
 *    uitvoer zegt **HALF**: de exposed schemas wel, het extra zoekpad niet. Het
 *    volle meten blijft in `/audit`, met het token en `--streng`.
 */
function halfGemeten(streng, halfIsGenoeg) {
  if (halfIsGenoeg) {
    console.log(
      'netblootstelling-controle (REST-proef, HALF gemeten): `net` staat niet in de exposed schemas ' +
        '(PGRST106).\n  Het extra zoekpad meet deze proef niet; dat doet `/audit` met `--streng` en ' +
        'SUPABASE_ACCESS_TOKEN.',
    );
    return 0;
  }
  const tekst =
    'de REST-proef zag PGRST106 (`net` niet in de exposed schemas), maar het extra zoekpad\n' +
    '  is zo niet te meten. Zet SUPABASE_ACCESS_TOKEN voor de Management API.';
  console.error(
    streng
      ? `✗ netblootstelling-controle: half gemeten — ${tekst}`
      : `⚠ netblootstelling-controle: OVERGESLAGEN — ${tekst}`,
  );
  return streng ? 1 : 0;
}

/**
 * De melding voor de dagelijkse workflow als de URL of de anon-sleutel ontbreekt.
 *
 * ⚠️ **Waarom een repo-variabele en geen secret.** `deploy-web.yml` haalt
 *    `EXPO_PUBLIC_SUPABASE_ANON_KEY` uit de omgeving `productie` (QS8-718). Een
 *    environment-secret bereikt een workflow zonder `environment:` niet, en de
 *    anon-sleutel is openbaar (hij zit in de webbundel). Een repo-variabele is
 *    dus de juiste plek, en geen nieuw secret.
 */
export const ONTBREEKT_PROEF =
  'anon-sleutel of URL ontbreekt: zet de repo-variabelen SUPABASE_URL en SUPABASE_ANON_KEY\n' +
  '  (GitHub → Settings → Secrets and variables → Actions → Variables). De anon-sleutel is\n' +
  '  openbaar; een environment-secret van `productie` bereikt deze workflow niet.';

const ONTBREEKT =
  'geen SUPABASE_ACCESS_TOKEN en geen EXPO_PUBLIC_SUPABASE_URL + EXPO_PUBLIC_SUPABASE_ANON_KEY.\n' +
  '  Deze controle meet de Data API van het échte project; zonder sleutel is er niets te meten.';

/**
 * Draait de controle en geeft de exitcode terug (geen `process.exit()` na een
 * `fetch`, zie QS8-684 in `realtime-identiteit-controle.mjs`).
 *
 * ⚠️ `halfIsGenoeg` maakt hem ook streng: een geplande run zonder sleutel heeft
 *    niets gemeten en hoort rood te zijn, niet overgeslagen.
 *
 * @param {{token?: string, url?: string, anon?: string, streng?: boolean, halfIsGenoeg?: boolean}} omgeving
 * @param {{api?: typeof uitManagementApi, proef?: typeof uitRestProef}} [bronnen]
 * @returns {Promise<number>}
 */
export async function draai(omgeving, bronnen = {}) {
  const { token, url, anon, halfIsGenoeg = false } = omgeving;
  const streng = omgeving.streng === true || halfIsGenoeg;
  const api = bronnen.api ?? uitManagementApi;
  const proef = bronnen.proef ?? uitRestProef;

  let uitslag;
  let weg;
  try {
    if (token) {
      weg = 'Management API';
      uitslag = beoordeelInstelling(await api({ token }));
    } else if (url && anon) {
      weg = 'REST-proef';
      uitslag = beoordeelProef(await proef({ url, anon }));
    } else {
      console.error(
        halfIsGenoeg
          ? `✗ netblootstelling-controle: ${ONTBREEKT_PROEF}`
          : streng
          ? `✗ netblootstelling-controle kon niet draaien — ${ONTBREEKT}`
          : `⚠ netblootstelling-controle: OVERGESLAGEN — ${ONTBREEKT}`,
      );
      return streng ? 1 : 0;
    }
  } catch (fout) {
    console.error(
      `✗ netblootstelling-controle: ${weg} mislukt — ${fout instanceof Error ? fout.message : String(fout)}`,
    );
    return 1;
  }

  if (uitslag.oordeel === 'dicht' && weg === 'REST-proef') return halfGemeten(streng, halfIsGenoeg);
  if (uitslag.oordeel === 'dicht') {
    console.log(`netblootstelling-controle (${weg}): \`net\` is niet bereikbaar — ${uitslag.melding}`);
    return 0;
  }
  if (uitslag.oordeel === 'open') {
    console.error(
      `✗ netblootstelling-controle (${weg}): ${uitslag.melding}\n` +
        '  Elke bezoeker met de anon-sleutel kan nu `net.http_post` aanroepen (SSRF) en de\n' +
        '  wachtrij met het cron-geheim lezen. Haal `net` uit Data API → Exposed schemas\n' +
        '  en Extra search path, en roteer het cron-geheim (QS8-893).',
    );
    return 1;
  }
  console.error(`✗ netblootstelling-controle (${weg}): ${uitslag.melding}`);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await draai({
    token: process.env.SUPABASE_ACCESS_TOKEN,
    url: process.env.EXPO_PUBLIC_SUPABASE_URL,
    anon: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    streng: process.argv.includes('--streng') || process.env.NETBLOOTSTELLING_STRENG === '1',
    halfIsGenoeg: process.argv.includes('--half-is-genoeg'),
  });
}
