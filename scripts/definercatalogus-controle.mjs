#!/usr/bin/env node
/**
 * definercatalogus-controle — wat de database na het afspelen definer heeft, ziet de tekst ook (QS8-1096).
 *
 * ⚠️⚠️ **Waarom deze controle bestaat.** `definerkeuze:controle` (QS8-181) leest de
 *    tekst van de migraties met een eigen lexer en vraagt een `-- definer: <reden>`
 *    bij elk statement dat het woord `definer` noemt. De security-review B229 vond
 *    vier routes waarlangs een definer-pad ontstaat **zonder dat woord in één stuk**:
 *
 *    1. dynamische SQL (`execute 'create function … security d' || 'efiner …'`,
 *       een escape in een `E'…'`-tekst, `decode()`, `chr()`);
 *    2. `create aggregate` boven op een bestaande definer-functie;
 *    3. `create extension … schema public`, met de functies van de extensie erin;
 *    4. een view zonder `security_invoker`, die als zijn eigenaar leest.
 *
 *    Die zijn alleen te zien in de database zelf, na het afspelen. Deze controle
 *    speelt de migraties af op een eigen lege database en legt de catalogus naast
 *    het beeld dat `definerkeuze:controle` uit de tekst opbouwt.
 *
 * ⚠️⚠️ **De vergelijking is tweezijdig, en dat is de grendel.** Elke routine met
 *    `prosecdef` moet in het tekstbeeld als definer staan (de voorraad tot en met
 *    `LAATSTE_ZONDER_REDEN` plus alles met een `-- definer:`-sleutel), en elke
 *    definer in het tekstbeeld moet in de catalogus staan. Een verschil in de ene
 *    richting is een definer die de tekstcontrole niet zag; een verschil in de
 *    andere richting is een lexer die iets anders leest dan Postgres. In beide
 *    gevallen meet `definerkeuze:controle` iets anders dan hij beweert. 📏 Gemeten
 *    op 30-12-2026 (map tot en met 0452): 421 definer-routines in de catalogus,
 *    419 in het tekstbeeld, en het verschil is precies de twee functies van de
 *    steiger (`supabase/shim`), die op productie niet bestaan.
 *
 * ⚠️⚠️ **De security-review vond vier wegen eromheen, en elk is nu een grendel.**
 *    📏 Elk nagespeeld met een tijdelijke migratie op Postgres 16, en elk las daarna de
 *    privé `points_ledger` van een ander terwijl beide controles groen stonden:
 *    een tab in een functienaam en een eigen type `public.uuid` lieten een nieuwe
 *    definer samenvallen met de sleutel van een bestaande (K1, K2: JSON in plaats van
 *    tabs, een multiset en de soort `schaduwtype`); een view in `information_schema`
 *    of een view die aan een extensie hangt, viel buiten de viewtoets (K3: op oid en
 *    niet op schemanaam); en een rule op een tabel draait met de rechten van de
 *    eigenaar (K4: de soort `rule`). Een view die als eigenaar leest, staat in het
 *    register met de vingerafdruk van zijn definitie (M2).
 *
 * ⚠️ **De steiger leest hij uit de steiger, niet uit een lijst.** De definers van
 *    `supabase/shim/0000_supabase_shim.sql` haalt hij met dezelfde lexer uit dat
 *    bestand. Een lijst met de hand zou de vorm toetsen die je toevallig intypt.
 *
 * ⚠️ **Wat hij níét ziet.** Een dynamische `create or replace` die het lichaam van
 *    een functie vervangt die al definer was, verandert `prosecdef` niet en valt
 *    dus buiten deze toets. Dat is geen nieuwe definer-keuze maar een nieuw
 *    lichaam, en dat leest de security-reviewer. Een trigger die een bestaande
 *    definer-triggerfunctie aan een nieuwe tabel hangt, ziet hij ook niet (M1): die
 *    functie heeft al een reden of staat in de voorraad, en de grendel is de policy op
 *    de schrijfactie (zie `definers:controle`); dat staat als ER-rij. Verder kijkt hij naar het beeld
 *    na de laatste migratie: een definer die ontstaat en in dezelfde reeks weer
 *    verdwijnt, ziet hij niet; daar is ook niets meer van over om aan te roepen.
 *
 * Uitleg: `docs/decisions/2026-12-30-een-definer-functie-zegt-waarom.md` §8.
 *
 * Gebruik:
 *   npm run definercatalogus:controle
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { migratiesUitDeMap, speelAf } from './definerkeuze-controle.mjs';
import { psqlArgumenten, verbindingsmelding } from './psql.mjs';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));
const OPBOUW = fileURLToPath(new URL('schema-opbouwen.sh', import.meta.url));
const STEIGER = fileURLToPath(new URL('../supabase/shim/0000_supabase_shim.sql', import.meta.url));

/** De database die deze controle zelf aanmaakt en weggooit. */
export const CATALOGUS_DB = 'goalbuddies_catalogus';

/** De slotregel van een geslaagde opbouw. Zonder die regel telt exitcode 0 niet. */
export const KLAAR = /✓ (\d+) migraties afgespeeld op een lege database/;

/**
 * De views die als hun eigenaar lezen (`security_invoker` niet aan), met de reden en de
 * vingerafdruk van hun definitie per rij.
 *
 * ⚠️ **Smal bedoeld, en elke rij is een besluit dat er al was.** Alle drie dragen
 *    `security_barrier` (`tests/rls/viewopties.test.ts`), en hun `where` ís de
 *    afgrendeling. Een vierde is een nieuwe keuze om RLS te omzeilen en hoort hier
 *    met reden te staan, niet stil in de catalogus.
 *
 * ⚠️⚠️ **De naam alleen is te weinig (security-review, M2).** `create or replace view
 *    public.mijn_profiel as select * from points_ledger` noemt het woord `definer`
 *    niet, en een register op naam liet hem door. `definitie` is de md5 van
 *    `pg_get_viewdef()` met `search_path = pg_catalog`. Verandert een view die als
 *    eigenaar leest, dan is dat rood tot iemand de nieuwe definitie hier zet, en dat
 *    is dan een regel in de diff die de reviewer leest.
 *
 * @type {Readonly<Record<string, {reden: string, definitie: string}>>}
 */
export const VIEWS_ALS_EIGENAAR = Object.freeze({
  'public.group_visible_streaks': {
    reden: 'domeinregel 7 op schemaniveau (0019): de groep leest alleen `current_streak`, achter `shares_group_with_goal()`, en nooit `best_streak`',
    definitie: '1350844c02953e15d76b5af66b96ee00',
  },
  'public.mijn_profiel': {
    reden: 'je eigen rij van `profiles` met alle kolommen, ook die 0089 voor groepsgenoten dichtzette; de `where` houdt hem op `auth.uid()`',
    definitie: '7e23c6df3c51b1c58a50c656eaf38d5f',
  },
  'public.mijn_doelvelden': {
    reden: 'de doelvelden die 0236 voor niet-eigenaars dichtzette, alleen van je eigen doelen (`owner_id = auth.uid()`)',
    definitie: '939e8bdc054ea3cdb50553ab1f93bb5a',
  },
});

/** De eerste oid van een object dat niet uit `initdb` komt (`FirstNormalObjectId`). */
const EIGEN_OID = 16384;

/**
 * De enige eigenaar van een eigen object.
 *
 * ⚠️⚠️ **Ronde 3 van de review (F3).** Een tabel waarvan `authenticated` eigenaar is,
 *    leest elke ingelogde gebruiker helemaal, want de eigenaar omzeilt RLS; hetzelfde
 *    geldt voor een view of functie. Daar is geen superuser voor nodig: 📏 op productie
 *    (30-12-2026, alleen lezen) is `postgres` lid van `authenticated`, en elke relatie
 *    en routine in `public` is van `postgres`. Lokaal is alles van `postgres` (508
 *    relaties, 601 routines, 172 types, 4 schema's).
 */
const EIGENAAR = 'postgres';

/**
 * De vraag aan de catalogus: één JSON-lijst, elk element `[soort, …]`.
 *
 * ⚠️⚠️ **JSON en geen tabs (security-review, K1).** Een naam mag een tab of een
 *    regeleinde bevatten. Met `soort<TAB>wat` en `-At` viel
 *    `"shares_group_with_user<TAB>uuid"()` samen met de sleutel van een bestaande
 *    definer, en met een regeleinde kon een naam een hele rij vervalsen. In JSON is
 *    een naam een tekst en niets anders.
 *
 * ⚠️ `search_path` staat op `pg_catalog` zodat `format_type()` een type uit een ander
 *    schema altijd met schema schrijft; `sleutelUitCatalogus()` haalt alleen `public.`
 *    en `pg_catalog.` eraf. Dat die twee niet samenvallen, bewaakt de soort
 *    `schaduwtype` (K2).
 *
 * ⚠️ **Op oid en niet op schemanaam (K3).** Postgres laat een superuser ook in
 *    `information_schema` een view maken, en een view die aan een extensie hangt, is
 *    nog steeds een view. Alles vanaf `FirstNormalObjectId` telt.
 *
 * ⚠️⚠️ **Ronde 2 van de review (R1, R2, R4).** Een rule telt op de oid van de **rule**
 *    en niet van de tabel, want een rule op een tabel uit `initdb` draait net zo goed
 *    als eigenaar. En `_RETURN` is alleen vrij als hij de vorm van een view heeft
 *    (`ev_type = '1'` op een view): een superuser kan een rule op een tabel in de
 *    catalogus tot `_RETURN` hernoemen, en dan gaat hij nog steeds af. Overerving en
 *    partities (`pg_inherits`) zijn rood: wie de ouder leest, krijgt de rijen van het
 *    kind onder de policies van de ouder. 📏 Vandaag nul, lokaal en op productie.
 *    Een `schaduwtype` vergelijkt ook met de getoonde naam (`integer` voor `int4`).
 *
 * ⚠️ Postgres bewaart `security_invoker` zoals hij geschreven is (`on`, `1`, `yes`,
 *    `t`; alleen `TRUE` wordt `true`). 📏 Nagemeten op Postgres 16. Een spelling buiten
 *    de lijst hieronder telt dus als "leest als eigenaar": dat faalt dicht.
 */
export const VRAAG = `
select coalesce(json_agg(r), '[]'::json) from (
select json_build_array('definer', n.nspname, p.proname,
         coalesce((select json_agg(format_type(t, null) order by o)
                     from unnest(p.proargtypes) with ordinality as u(t, o)), '[]'::json)) as r
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where p.prosecdef
union all
select json_build_array('aggregaat', a.aggfnoid::regprocedure::text || ' gebruikt ' || s.oid::regprocedure::text)
  from pg_aggregate a
 cross join lateral unnest(array[a.aggtransfn, a.aggfinalfn, a.aggcombinefn, a.aggserialfn,
                                 a.aggdeserialfn, a.aggmtransfn, a.aggminvtransfn, a.aggmfinalfn]) as x(f)
  join pg_proc s on s.oid = x.f
 where s.prosecdef
union all
select json_build_array('extensie', e.extname || ' staat zelf in public')
  from pg_extension e where e.extnamespace = 'public'::regnamespace
union all
select json_build_array('extensie', e.extname || ': ' || i.type || ' ' || i.identity)
  from pg_depend d
  join pg_extension e on e.oid = d.refobjid
 cross join lateral pg_identify_object(d.classid, d.objid, d.objsubid) as i
 where d.deptype = 'e' and d.refclassid = 'pg_extension'::regclass and i.schema = 'public'
union all
select json_build_array('view', n.nspname || '.' || c.relname, md5(pg_get_viewdef(c.oid)))
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind in ('v', 'm') and c.oid >= ${EIGEN_OID}
   and not (c.relkind = 'v' and coalesce(c.reloptions, '{}') && array['security_invoker=true', 'security_invoker=on', 'security_invoker=1', 'security_invoker=yes'])
union all
select json_build_array('rule', r.rulename || ' op ' || c.oid::regclass::text)
  from pg_rewrite r join pg_class c on c.oid = r.ev_class
 where r.oid >= ${EIGEN_OID}
   and not (r.rulename = '_RETURN' and r.ev_type = '1' and c.relkind in ('v', 'm'))
union all
select json_build_array('schaduwtype', t.oid::regtype::text)
  from pg_type t
 where t.oid >= ${EIGEN_OID}
   and exists (select 1 from pg_type s
                where s.typnamespace = 'pg_catalog'::regnamespace
                  and (s.typname = t.typname or format_type(s.oid, null) = t.typname))
union all
select json_build_array('eigenaar', o.soort || ' ' || o.naam || ' is van ' || o.eigenaar)
  from (select 'relatie' as soort, c.oid::regclass::text as naam, pg_get_userbyid(c.relowner) as eigenaar
          from pg_class c where c.oid >= ${EIGEN_OID}
        union all
        select 'routine', p.oid::regprocedure::text, pg_get_userbyid(p.proowner)
          from pg_proc p where p.oid >= ${EIGEN_OID}
        union all
        select 'type', t.oid::regtype::text, pg_get_userbyid(t.typowner)
          from pg_type t where t.oid >= ${EIGEN_OID}
        union all
        select 'schema', n.nspname::text, pg_get_userbyid(n.nspowner)
          from pg_namespace n where n.oid >= ${EIGEN_OID}) as o
 where o.eigenaar <> '${EIGENAAR}'
union all
select json_build_array('overerving', i.inhrelid::regclass::text || ' erft van ' || i.inhparent::regclass::text)
  from pg_inherits i
 where i.inhrelid >= ${EIGEN_OID} or i.inhparent >= ${EIGEN_OID}
) as bevinding
`;

/**
 * Een type zoals `format_type()` het met `search_path = pg_catalog` schrijft, in de
 * spelling van `definerkeuze`: zonder `public.`, en zonder `pg_catalog.`.
 */
function typeUitCatalogus(type) {
  return type.trim().replace(/^(public|pg_catalog)\./, '').replace(/"/g, '');
}

/** De sleutel van één `definer`-rij, in de vorm van `sleutel()` in `definerkeuze`. */
export function sleutelUitCatalogus(schema, naam, typen) {
  const voor = schema === 'public' ? '' : `${schema}.`;
  return `${voor}${naam}(${typen.map(typeUitCatalogus).join(', ')})`;
}

const SOORTEN = ['definer', 'aggregaat', 'extensie', 'view', 'rule', 'schaduwtype', 'overerving', 'eigenaar'];

/**
 * @typedef {{definer: string[], aggregaat: string[], extensie: string[],
 *   view: {naam: string, definitie: string}[], rule: string[], schaduwtype: string[], overerving: string[], eigenaar: string[]}} Catalogus
 */

/**
 * De JSON-uitvoer van `VRAAG` als lijsten per soort.
 *
 * ⚠️ Een onbekende soort is een fout en wordt niet overgeslagen: dan is de vraag
 *    veranderd zonder dat deze lezer meekwam.
 *
 * @returns {Catalogus}
 */
export function ontleed(uitvoer) {
  /** @type {Catalogus} */
  const uit = { definer: [], aggregaat: [], extensie: [], view: [], rule: [], schaduwtype: [], overerving: [], eigenaar: [] };
  for (const rij of JSON.parse(String(uitvoer).trim() || '[]')) {
    const [soort, ...rest] = rij;
    if (!SOORTEN.includes(soort)) throw new Error(`onbekende soort in de catalogusuitvoer: ${JSON.stringify(rij)}`);
    if (soort === 'definer') uit.definer.push(sleutelUitCatalogus(rest[0], rest[1], rest[2]));
    else if (soort === 'view') uit.view.push({ naam: rest[0], definitie: rest[1] });
    else uit[soort].push(rest[0]);
  }
  return uit;
}

/** De definer-sleutels van een afgespeeld tekstbeeld. */
export function definersVan(beeld) {
  return [...beeld].filter(([, f]) => f.definer).map(([k]) => k);
}

/** De sleutels die vaker dan één keer in de lijst staan. */
function dubbel(lijst) {
  const tel = new Map();
  for (const k of lijst) tel.set(k, (tel.get(k) ?? 0) + 1);
  return [...tel].filter(([, n]) => n > 1).map(([k]) => k).sort();
}

/**
 * Wat de catalogus heeft en de tekst niet, andersom, en wat dubbel staat.
 *
 * ⚠️ **Een multiset en geen verzameling (security-review, K1 en K2).** Valt een nieuwe
 *    definer met zijn sleutel samen met een bestaande, dan maakt een `Set` er één van
 *    en is het verschil leeg. Een sleutel die twee keer voorkomt, is daarom rood.
 */
function verschil(catalogus, verwacht) {
  const zijn = new Set(catalogus);
  const horen = new Set(verwacht);
  return {
    teveel: [...zijn].filter((k) => !horen.has(k)).sort(),
    weg: [...horen].filter((k) => !zijn.has(k)).sort(),
    dubbel: [...dubbel(catalogus), ...dubbel(verwacht)],
  };
}

/** De meldingen over de views: niet in het register, veranderd, of in het register en weg. */
function viewMeldingen(views, register) {
  const zijn = new Set(views.map((v) => v.naam));
  const uit = [];
  for (const { naam, definitie } of [...views].sort((a, b) => a.naam.localeCompare(b.naam))) {
    const rij = register[naam];
    if (rij === undefined) uit.push(`view \`${naam}\` leest als zijn eigenaar (geen security_invoker) en staat niet in VIEWS_ALS_EIGENAAR`);
    else if (rij.definitie !== definitie) uit.push(`view \`${naam}\` leest als eigenaar en zijn definitie is veranderd (nu ${definitie}) — laat hem nakijken en zet de nieuwe in VIEWS_ALS_EIGENAAR`);
  }
  for (const naam of Object.keys(register).filter((v) => !zijn.has(v)).sort()) {
    uit.push(`VIEWS_ALS_EIGENAAR noemt \`${naam}\`, maar die leest niet (meer) als eigenaar — haal de rij weg`);
  }
  return uit;
}

/**
 * Het oordeel: elke afwijking als één melding. Leeg is groen.
 *
 * @param {Catalogus} catalogus
 * @param {{tekst: string[], steiger: string[], views?: typeof VIEWS_ALS_EIGENAAR}} verwacht
 */
export function vergelijk(catalogus, { tekst, steiger, views = VIEWS_ALS_EIGENAAR }) {
  const { teveel, weg, dubbel: twee } = verschil(catalogus.definer, [...tekst, ...steiger]);
  return [
    ...teveel.map((k) => `\`${k}\` is SECURITY DEFINER in de database, maar de tekst van de migraties ziet dat niet`),
    ...weg.map((k) => `\`${k}\` is definer in het tekstbeeld, maar niet in de database — de lexer leest iets anders dan Postgres`),
    ...twee.map((k) => `\`${k}\` staat meer dan eens: twee routines met dezelfde sleutel, en dan telt de vergelijking er één`),
    ...catalogus.aggregaat.map((a) => `aggregaat ${a}, een SECURITY DEFINER-functie`),
    ...catalogus.extensie.map((e) => `extensie in public — ${e}`),
    ...catalogus.rule.map((r) => `rule ${r}: een rule voert zijn acties uit met de rechten van de eigenaar van de tabel`),
    ...catalogus.eigenaar.map((e) => `eigenaar: ${e} — de eigenaar omzeilt RLS; alles hoort van ${EIGENAAR} te zijn`),
    ...catalogus.overerving.map((o) => `overerving ${o}: de ouder leest de rijen van het kind onder zijn eigen policies`),
    ...catalogus.schaduwtype.map((t) => `type ${t} heeft de naam van een ingebouwd type — dan vallen twee handtekeningen samen`),
    ...viewMeldingen(catalogus.view, views),
  ];
}

/** Wat de uitvoer van de opbouw betekent: groen met een aantal, of rood met een reden. */
export function beoordeelOpbouw({ code, uitvoer }) {
  const treffer = KLAAR.exec(uitvoer);
  if (code === 0 && treffer !== null) return { stand: 'groen', aantal: Number(treffer[1]) };
  if (code === 0) return { stand: 'rood', reden: 'de opbouw gaf exitcode 0 maar geen slotregel' };
  return { stand: 'rood', reden: 'de opbouw viel om' };
}

/** Het tekstbeeld: de migratiemap en de steiger, met de lexer van `definerkeuze`. */
export function tekstbeeld() {
  const tekst = definersVan(speelAf(migratiesUitDeMap()).beeld);
  const steiger = definersVan(speelAf([{ bestand: '0000_supabase_shim.sql', bron: readFileSync(STEIGER, 'utf8') }], '\uffff').beeld);
  return { tekst, steiger };
}

/** Een commando met opgevangen uitvoer: `{ code, uitvoer }`. */
function draai(commando, args, env) {
  try {
    return { code: 0, uitvoer: execFileSync(commando, args, { cwd: WORTEL, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env, maxBuffer: 64 * 1024 * 1024 }) };
  } catch (fout) {
    return { code: typeof fout?.status === 'number' ? fout.status : 1, uitvoer: `${fout?.stdout ?? ''}${fout?.stderr ?? ''}` };
  }
}

const LEEST = 'Deze controle speelt de migraties af op een lege database en leest daarna `pg_proc`,\n`pg_aggregate`, `pg_depend`, `pg_class`, `pg_rewrite`, `pg_type`, `pg_inherits` en `pg_namespace`. Zonder server kan dat niet.';

/** Bouwt de database op en leest de catalogus; `null` met een melding als dat niet lukt. */
function meet() {
  const probe = draai('psql', psqlArgumenten('select 1', { ...process.env, DB: 'postgres' }), process.env);
  if (probe.code !== 0) return { melding: verbindingsmelding({ naam: 'definercatalogus-controle', leest: LEEST, melding: probe.uitvoer }) };
  const opbouw = draai('bash', [OPBOUW], { ...process.env, DB: CATALOGUS_DB });
  const oordeel = beoordeelOpbouw(opbouw);
  if (oordeel.stand !== 'groen') {
    const staart = opbouw.uitvoer.split('\n').filter((r) => r.trim() !== '').slice(-20).join('\n');
    return { melding: `✗ definercatalogus-controle: ${oordeel.reden}.\n\nDe opbouw zei, laatste regels:\n${staart}` };
  }
  const env = { ...process.env, DB: CATALOGUS_DB, PGOPTIONS: '-c search_path=pg_catalog' };
  const vraag = draai('psql', psqlArgumenten(VRAAG, env), env);
  if (vraag.code !== 0) return { melding: `✗ definercatalogus-controle: de vraag aan de catalogus viel om.\n\n${vraag.uitvoer}` };
  return { catalogus: ontleed(vraag.uitvoer), aantal: oordeel.aantal };
}

function hoofd() {
  const meting = meet();
  if (meting.catalogus === undefined) {
    console.error(meting.melding);
    return 1;
  }
  const verwacht = tekstbeeld();
  const meldingen = vergelijk(meting.catalogus, verwacht);
  for (const m of meldingen) console.error(`✗ ${m}`);
  if (meldingen.length > 0) {
    console.error('\nWat de database na het afspelen definer heeft of als eigenaar laat lezen, hoort de tekst van de');
    console.error('migraties te zeggen, met een `-- definer: <reden>` erboven. Zie definerkeuze:controle.');
    return 1;
  }
  console.log(
    `definercatalogus-controle: ${meting.aantal} migraties afgespeeld; ${meting.catalogus.definer.length} definer-routines in de ` +
      `catalogus, elk één keer en precies het tekstbeeld (${verwacht.tekst.length}) plus de steiger (${verwacht.steiger.length}); ` +
      `geen aggregaat op een definer, geen extensie in public, geen rule, geen schaduwtype, geen overerving, alles van postgres; ${meting.catalogus.view.length} views als eigenaar, alle in het register met hun definitie.`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = hoofd();
}
