#!/usr/bin/env node
/**
 * netaanroep-controle — komt een client via een functie, view, trigger of
 * expressie buiten `net` bij `net`? — QS8-893, optie 3.
 *
 * ⚠️⚠️ **Waarom dit bestaat: de revoke van 0345 heeft op productie niets gedaan.**
 *    📏 Gemeten 10-12-2026 (read-only): `anon`, `authenticated` én PUBLIC hebben
 *    `usage` op schema `net`, mogen alle twaalf functies erin uitvoeren
 *    (`http_post`, `http_get`, …) en mogen `net.http_request_queue` en
 *    `net._http_response` lezen en schrijven. De grantor is `supabase_admin`; een
 *    revoke door `postgres` trekt daar niets van in, en zonder `supabase_admin` is
 *    dat niet terug te draaien. Besluit van Quinten (10-12, optie 1 + 3): de grants
 *    blijven staan, en alles wat `net` raakt loopt via definer-functies zonder
 *    uitvoerrecht voor een client.
 *
 *    Dat maakt deze controle de grendel van optie 3. **De eerste route van een
 *    client naar code die `net` raakt, is een SSRF-primitief** (`http_post` naar
 *    elk adres vanaf het Supabase-netwerk) of een lek van het cron-geheim (dat
 *    staat in de headers in de wachtrij tot de worker de rij verwerkt, 0345 r. ±250).
 *
 * ## Het model: wie raakt `net`, wie bereikt dat, en mag een client erbij
 *
 * 1. **Raakt `net` direct:** de bron noemt `net.<iets>`, noemt een pg_net-naam
 *    zonder schema (`http_post(`, `http_request_queue`, …), draagt `net` in een
 *    eigen `search_path` (`proconfig`), of hangt er volgens `pg_depend` aan (een
 *    view, of een SQL-functie met `BEGIN ATOMIC`, waarvan `prosrc` leeg is).
 * 2. **Raakt `net` via een ander:** de bron roept een functie uit stap 1 aan, of
 *    een functie die dat doet — de aanroepgraaf, op naam, tot hij niet meer groeit.
 *    Dat is precies het definer-wrapperpatroon van dit project: `public.f()` mag
 *    aangeroepen worden, noemt `net` niet, en roept `g()` aan die het wél doet.
 * 3. **Bereikbaar voor een client:** `anon` of `authenticated` mag de functie
 *    uitvoeren of de view lezen, of de functie is een trigger op een tabel waar
 *    een van beide in mag schrijven. ⚠️ Postgres toetst `EXECUTE` op een
 *    triggerfunctie alleen bij `CREATE TRIGGER`, niet als hij afgaat; het
 *    uitvoerrecht van de functie zegt bij een trigger dus niets.
 *    **Een policy, rule, default of CHECK is altijd bereikbaar** — hij draait mee
 *    met een gewone lees- of schrijfactie — en wordt dus rood zodra hij in stap 1
 *    of 2 valt.
 *
 * ⚠️ **Op naam en niet op handtekening, en dat is de conservatieve kant.** Een
 *    aanroep `f(` telt als aanroep van élke `f` die `net` raakt. Een naambotsing
 *    geeft een melding te veel, nooit een te weinig.
 *
 * ## Wat hij leest, en waarom dat in CI ook iets zegt
 *
 * De catalogus, niet de migratiebestanden — zelfde reden als `definers:controle`.
 * CI bouwt het schema op een kale Postgres zonder `pg_net` (kop van 0345), maar een
 * plpgsql-lichaam dat `net.http_post` noemt wordt daar gewoon aangemaakt. De
 * functiekant meet in CI dus hetzelfde als op productie. Een view of
 * `BEGIN ATOMIC`-functie op `net` kan daar niet bestaan; die kant is op productie
 * gemeten (10-12-2026: nul).
 *
 * ## Aansluiting op `tests/rls/functiegrants.test.ts`
 *
 * Die suite vraagt van élke functie die `authenticated` mag uitvoeren of een
 * migratie dat ooit gunt. Dat dekt de geërfde grant; deze controle dekt de
 * gegunde: een `grant execute … to authenticated` op een functie die bij `net`
 * uitkomt, komt daar door (het is een besluit) en wordt hier rood.
 *
 * ## Grenzen, opgeschreven en niet overschreeuwd
 *
 * - **Dynamische SQL die de naam bouwt** (`format('%I.%I', 'net', …)`,
 *   `'http_' || 'post'`) ontsnapt. Een letterlijke `'net.http_post'` in een
 *   `execute`-tekst niet: de knip haalt commentaar weg, geen strings.
 * - **Een aanroep waarvan de naam dynamisch is**, idem.
 *
 * Draaien: `npm run netaanroep:controle`. Vraagt een database (lokale stack of de
 * CI-databasebaan); zonder database meldt de poort hem als ongemeten, nooit groen.
 */

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

import { psqlArgumenten, verbindingsmelding } from './psql.mjs';
import { zonderCommentaarSql } from './zonder-sql-commentaar.mjs';

const SCHEIDING = '\x02';
const RIJ = '\x03';

/**
 * De namen in pg_net die ook zonder schema `net` bereiken, mits `net` op het
 * zoekpad staat — het extra zoekpad van PostgREST, of een `set search_path`.
 *
 * ⚠️ Functies tellen alleen met een `(` erachter, tabellen als los woord: een
 *    kolom of variabele die `http_get` heet is geen aanroep.
 */
const NET_FUNCTIES = ['http_get', 'http_post', 'http_delete', 'http_collect_response', 'worker_restart'];
const NET_TABELLEN = ['http_request_queue', '_http_response'];

/**
 * Bereikbare objecten die `net` raken, met de reden dat dat mag.
 *
 * ⚠️ **Op volledige handtekening**, zodat een nieuwe overload met dezelfde naam
 *    niet stil meeliftt.
 *
 * ⚠️ **Eénzijdig, en dat is bewust.** De enige rij bestaat alleen waar het
 *    platform `pg_net` levert, dus op productie en níet in de CI-database.
 *    Tweezijdig zou CI altijd rood maken.
 *
 * @type {Map<string, string>}
 */
export const REGISTER = new Map([
  [
    'extensions.grant_pg_net_access()',
    'Functie van het platform achter de event-trigger `issue_pg_net_access`. ' +
      'Geeft `event_trigger` terug en is dus door niemand aan te roepen; hij vuurt ' +
      'alleen bij `create extension pg_net`. 📏 Productie 10-12-2026: ' +
      '`has_function_privilege(anon)` is t, maar een aanroep faalt altijd.',
  ],
]);

const ontsnap = (naam) => naam.replace(/[$]/g, '\\$&');

/**
 * Noemt deze bron een object in schema `net`?
 *
 * ⚠️ **De grens vóór `net` is het hele punt.** Zonder die grens matcht
 *    `internet.x`, `planet.y` en `iets.net.z` (kolom `net` van tabel `iets`). Een
 *    aanhalingsteken mag wél: `"net".http_post` is dezelfde functie.
 *
 * ⚠️ Commentaar gaat eruit met de gedeelde SQL-knip, die tekstliteralen laat
 *    staan: een `'net.http_post'` in een `execute`-tekst telt dus mee, en een
 *    `--` binnen een string knipt niets weg.
 *
 * @param {string} bron
 * @returns {boolean}
 */
export function noemtNet(bron) {
  const schoon = zonderCommentaarSql(bron);
  if (/(?:^|[^\w$."])"?net"?\s*\.\s*"?[a-z_]/i.test(schoon)) return true;
  const functies = new RegExp(`(?:^|[^\\w$."])"?(?:${NET_FUNCTIES.join('|')})"?\\s*\\(`, 'i');
  const tabellen = new RegExp(`(?:^|[^\\w$."])"?(?:${NET_TABELLEN.join('|')})"?(?![\\w$])`, 'i');
  return functies.test(schoon) || tabellen.test(schoon);
}

/**
 * Roept deze bron een van deze functies aan (op korte naam, met `(` erachter)?
 *
 * @param {string} bron
 * @param {Set<string>} namen
 * @returns {boolean}
 */
export function roeptAan(bron, namen) {
  if (namen.size === 0) return false;
  const lijst = [...namen].map(ontsnap).join('|');
  return new RegExp(`(?:^|[^\\w$"])"?(?:${lijst})"?\\s*\\(`, 'i').test(zonderCommentaarSql(bron));
}

/**
 * De korte naam van `schema.naam(args)`, of `null`.
 *
 * ⚠️ Alleen een functie draagt een `(` in haar naam; een view (`public.v`) of een
 *    expressie (`policy p op public.t`) levert dus vanzelf `null` op.
 */
const korteNaam = (rij) => /\.([^.(]+)\(/.exec(rij.naam)?.[1] ?? null;

/**
 * Uit de ruwe psql-uitvoer de rijen.
 *
 * @param {string} uitvoer
 */
export function ontleed(uitvoer) {
  return uitvoer
    .split(RIJ)
    .map((blok) => blok.replace(/^\s+/, ''))
    .filter((blok) => blok.length > 0)
    .map((blok) => {
      const [soort, naam, anon, authenticated, trigger, afhankelijk, ...rest] = blok.split(SCHEIDING);
      return {
        soort: soort ?? '',
        naam: naam ?? '',
        anon: anon === 'ja',
        authenticated: authenticated === 'ja',
        triggerSchrijfbaar: trigger === 'ja',
        hangtAanNet: afhankelijk === 'ja',
        bron: rest.join(SCHEIDING),
      };
    });
}

/**
 * Alle rijen die `net` raken, direct of via de aanroepgraaf.
 *
 * @param {{soort: string, naam: string, hangtAanNet?: boolean, bron: string}[]} rijen
 * @returns {Set<object>}
 */
export function raaktNet(rijen) {
  const geraakt = new Set(rijen.filter((r) => r.hangtAanNet === true || noemtNet(r.bron)));
  for (;;) {
    const namen = new Set([...geraakt].map(korteNaam).filter((n) => n !== null));
    const erbij = rijen.filter((r) => !geraakt.has(r) && roeptAan(r.bron, namen));
    if (erbij.length === 0) return geraakt;
    for (const r of erbij) geraakt.add(r);
  }
}

/** Langs welke rollen of welke route een client bij deze rij komt. */
function routes(rij) {
  if (rij.soort === 'expressie') return ['elke lees- of schrijfactie'];
  const uit = [];
  if (rij.anon) uit.push('anon');
  if (rij.authenticated) uit.push('authenticated');
  if (rij.triggerSchrijfbaar) uit.push('trigger op een schrijfbare tabel');
  return uit;
}

/**
 * Welke rijen raken `net` en zijn bereikbaar voor een client?
 *
 * @param {ReturnType<typeof ontleed>} rijen
 * @param {Map<string, string>} [register]
 */
export function beoordeel(rijen, register = REGISTER) {
  const geraakt = raaktNet(rijen);
  const lekt = [];
  const uitgezonderd = [];
  for (const rij of /** @type {Set<ReturnType<typeof ontleed>[number]>} */ (geraakt)) {
    const via = routes(rij);
    if (via.length === 0) continue;
    if (register.has(rij.naam)) uitgezonderd.push(rij.naam);
    else lekt.push({ soort: rij.soort, naam: rij.naam, rollen: via });
  }
  return { lekt, uitgezonderd, viaNet: geraakt.size };
}

// ⚠️ De SQL beslist niets: alle functies, views en expressies buiten `net` gaan
//    mee, en `raaktNet()` kiest. Een voorfilter op `ilike '%net%'` zou de
//    aanroepgraaf afknippen — de wrapper die `net` níét noemt valt er dan uit.
const ZOEKPAD_NET = `coalesce(array_to_string(p.proconfig, ','), '') ~* 'search_path=.*\\mnet\\M'`;
const BUITEN_NET = `n.nspname not in ('net', 'pg_catalog', 'information_schema')`;
const KOLOMMEN = (soort, naam, anon, auth, trigger, afh, bron) =>
  [soort, naam, anon, auth, trigger, afh, bron].join(` || '${SCHEIDING}' || `) + ` || '${RIJ}'`;
const JANEE = (uitdrukking) => `(case when ${uitdrukking} then 'ja' else 'nee' end)`;

const VRAAG_FUNCTIES = `
  select ${KOLOMMEN(
    `'functie'`,
    `n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'`,
    JANEE(`has_function_privilege('anon', p.oid, 'EXECUTE')`),
    JANEE(`has_function_privilege('authenticated', p.oid, 'EXECUTE')`),
    JANEE(`exists (select 1 from pg_trigger tg where tg.tgfoid = p.oid and not tg.tgisinternal and (
        has_table_privilege('anon', tg.tgrelid, 'INSERT, UPDATE, DELETE, TRUNCATE')
        or has_table_privilege('authenticated', tg.tgrelid, 'INSERT, UPDATE, DELETE, TRUNCATE')
        or has_any_column_privilege('anon', tg.tgrelid, 'INSERT, UPDATE')
        or has_any_column_privilege('authenticated', tg.tgrelid, 'INSERT, UPDATE')))`),
    JANEE(`${ZOEKPAD_NET} or exists (select 1 from pg_depend d
        left join pg_class t on d.refclassid = 'pg_class'::regclass and t.oid = d.refobjid
        left join pg_proc f on d.refclassid = 'pg_proc'::regclass and f.oid = d.refobjid
        where d.classid = 'pg_proc'::regclass and d.objid = p.oid
          and coalesce(t.relnamespace, f.pronamespace) = (select oid from pg_namespace where nspname = 'net'))`),
    `(case when p.prosqlbody is not null then pg_get_functiondef(p.oid) else coalesce(p.prosrc, '') end)`,
  )}
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where ${BUITEN_NET} and p.prokind in ('f', 'p')`;

const VRAAG_VIEWS = `
  select ${KOLOMMEN(
    `'view'`,
    `n.nspname || '.' || c.relname`,
    JANEE(`has_table_privilege('anon', c.oid, 'SELECT')`),
    JANEE(`has_table_privilege('authenticated', c.oid, 'SELECT')`),
    `'nee'`,
    JANEE(`exists (select 1 from pg_rewrite r join pg_depend d on d.objid = r.oid
        join pg_class t on t.oid = d.refobjid join pg_namespace tn on tn.oid = t.relnamespace
        where r.ev_class = c.oid and tn.nspname = 'net')`),
    `coalesce(pg_get_viewdef(c.oid), '')`,
  )}
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where ${BUITEN_NET} and c.relkind in ('v', 'm')`;

// ⚠️ Policies, rules op tabellen, defaults en CHECK's draaien mee met een gewone
//    lees- of schrijfactie. Ze krijgen geen rollen: `routes()` maakt ze altijd
//    bereikbaar.
const EXPRESSIE = (naam, bron, van) => `
  select ${KOLOMMEN(`'expressie'`, naam, `'nee'`, `'nee'`, `'nee'`, `'nee'`, `coalesce(${bron}, '')`)}
  from ${van} join pg_class c on c.oid = x.rel join pg_namespace n on n.oid = c.relnamespace
  where ${BUITEN_NET}`;

const VRAAG_EXPRESSIES = [
  EXPRESSIE(
    `'policy ' || x.polname || ' op ' || n.nspname || '.' || c.relname`,
    `coalesce(pg_get_expr(x.polqual, x.rel), '') || ' ' || coalesce(pg_get_expr(x.polwithcheck, x.rel), '')`,
    `(select polname, polqual, polwithcheck, polrelid as rel from pg_policy) x`,
  ),
  EXPRESSIE(
    `'rule ' || x.rulename || ' op ' || n.nspname || '.' || c.relname`,
    `pg_get_ruledef(x.oid)`,
    `(select oid, rulename, ev_class as rel from pg_rewrite where rulename <> '_RETURN') x`,
  ),
  EXPRESSIE(
    `'default op ' || n.nspname || '.' || c.relname`,
    `pg_get_expr(x.adbin, x.rel)`,
    `(select adbin, adrelid as rel from pg_attrdef) x`,
  ),
  EXPRESSIE(
    `'constraint ' || x.conname || ' op ' || n.nspname || '.' || c.relname`,
    `pg_get_constraintdef(x.oid)`,
    `(select oid, conname, conrelid as rel from pg_constraint where contype = 'c') x`,
  ),
].join('\n  union all\n');

const VRAAG = [VRAAG_FUNCTIES, VRAAG_VIEWS, VRAAG_EXPRESSIES].join('\n  union all\n');

/** De SQL, voor wie hem met de hand wil draaien of nalezen. */
export const SQL = VRAAG;

function psql(vraag) {
  return execFileSync('psql', psqlArgumenten(vraag), { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

function meldLek(lekt) {
  console.error(
    `✗ netaanroep-controle: ${lekt.length} object(en) buiten \`net\` raken \`net\` ` +
      '(direct of via een aanroep) en zijn bereikbaar voor een client:\n',
  );
  for (const { soort, naam, rollen } of lekt) {
    console.error(`    ${soort} ${naam}  [${rollen.join(', ')}]`);
  }
  console.error(
    '\nDe grants op `net` zijn op productie niet in te trekken (QS8-893); dit is\n' +
      'dus een open route naar `http_post` of naar de wachtrij met het cron-geheim.\n' +
      'Trek `execute`/`select` in met `from public, anon, authenticated`, haal de\n' +
      'trigger of expressie weg, of haal `net` eruit. Hoort hij bewust open, zet hem\n' +
      'dan mét reden in REGISTER in scripts/netaanroep-controle.mjs.',
  );
}

/**
 * @param {(vraag: string) => string} [lees]
 * @returns {number}
 */
export function hoofd(lees = psql) {
  let rijen;
  try {
    rijen = ontleed(lees(VRAAG));
  } catch (fout) {
    console.error(
      verbindingsmelding({
        naam: 'netaanroep-controle',
        leest: 'Deze controle leest `pg_proc`, `pg_depend`, views en expressies, niet de migratiebestanden.',
        melding: fout instanceof Error ? fout.message : String(fout),
      }),
    );
    return 1;
  }

  const { lekt, uitgezonderd, viaNet } = beoordeel(rijen);
  if (lekt.length > 0) {
    meldLek(lekt);
    return 1;
  }

  console.log(
    `netaanroep-controle: ${viaNet} van ${rijen.length} object(en) buiten \`net\` raken \`net\`; ` +
      `geen ervan is bereikbaar voor een client` +
      (uitgezonderd.length > 0 ? ` (uitgezonderd met reden: ${uitgezonderd.join(', ')}).` : '.'),
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(hoofd());
