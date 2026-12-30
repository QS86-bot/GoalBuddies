#!/usr/bin/env node
/**
 * definerkeuze-controle — een nieuwe `SECURITY DEFINER`-functie zegt waaróm.
 *
 * ⚠️⚠️ **Waarom deze controle bestaat (QS8-181, besluit Quinten 30-12-2026,
 *    optie A).** 📏 Gemeten op productie op 30-12-2026 (0451, alleen lezen):
 *    **418 van de 558** functies in `public` zijn `SECURITY DEFINER`. Dat is
 *    driekwart van het schema, en voor die driekwart is RLS niet de laatste
 *    verdediging maar de op één na laatste. De grendels die er al zijn toetsen
 *    allemaal een **eigenschap** van zo'n functie: `definer_bewaking()` (0106)
 *    toetst `search_path` en `anon`, `adviseur:controle` telt wie `authenticated`
 *    mag aanroepen, en `definers:controle` registreert wie in een kerntabel leest
 *    of schrijft. Geen ervan vraagt of de **keuze** voor definer klopt. Die keuze
 *    was impliciet, en daarmee de standaard voor elke nieuwe functie.
 *
 *    Deze controle maakt de standaard expliciet: **DEFINER mag, maar alleen met
 *    een opgeschreven reden.** Een migratie ná `LAATSTE_ZONDER_REDEN` die een
 *    functie met `security definer` aanmaakt, draagt direct boven die
 *    `create function` een kopregel
 *
 *        -- definer: <reden> — uitleg in vrije tekst
 *
 *    met een `<reden>` uit `REDENEN`. Zonder die regel, of met een onbekende
 *    reden, is de controle rood. Een `security invoker`-functie vraagt niets.
 *
 * ⚠️ **De bestaande voorraad staat onder een ratel.** Wat er tot en met
 *    `LAATSTE_ZONDER_REDEN` stond, had geen reden en kán er geen hebben: een
 *    migratie verander je niet achteraf. Het aantal definer-functies zonder reden
 *    in het eindbeeld mag alleen dalen (een drop, een omzetting naar invoker, of
 *    een herdefinitie mét reden), en zakt het, dan moet `RATEL` mee omlaag.
 *    Zelfde tweezijdige vorm als `regel15:controle` en `levend:controle`.
 *
 * ⚠️ **Het eindbeeld komt uit de migraties en niet uit de database**, zodat deze
 *    controle in CI draait zonder sleutel. 📏 Geijkt op 30-12-2026 tegen de
 *    productiecatalogus (zie het beslisdocument): de afgespeelde map gaf
 *    hetzelfde aantal definer-functies als `pg_proc` op productie.
 *
 * ⚠️ **Wat hij níét toetst, en dat is met opzet.** Of de opgegeven reden
 *    wáár is, is een oordeel en geen patroon; dat blijft voor de
 *    security-reviewer. Deze controle maakt alleen dat het oordeel geveld wórdt.
 *
 * Uitleg: `docs/decisions/2026-12-30-een-definer-functie-zegt-waarom.md`.
 *
 * Gebruik:
 *   npm run definerkeuze:controle
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { zonderCommentaarSql } from './zonder-sql-commentaar.mjs';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));
const MIGRATIEMAP = join(WORTEL, 'supabase', 'migrations');

/** De laatste migratie die nog zonder reden mocht; alles erna vraagt er een. */
export const LAATSTE_ZONDER_REDEN = 451;

/**
 * Het aantal definer-functies zonder reden in het eindbeeld. Mag alleen dalen.
 *
 * 📏 30-12-2026, map tot en met 0451: 418, gelijk aan productie op 0451.
 */
export const RATEL = 418;

/**
 * De toegestane redenen. Smal bedoeld: een vijfde is een besluit, geen bijvangst.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const REDENEN = Object.freeze({
  'rls-recursie': 'een RLS-hulpfunctie die onder invoker zichzelf via een policy zou aanroepen',
  'leest-met-poort': 'leest rijen die de aanroeper zelf niet mag lezen, achter een eigen toets in de functie',
  'schrijft-met-poort': 'schrijft wat de aanroeper zelf niet mag schrijven, achter een eigen toets in de functie',
  systeem: 'draait namens het systeem (geplande taak of service_role) en is niet voor een client',
  trigger: 'een triggerfunctie die een tabel raakt waar de schrijvende rol geen recht op heeft',
});

const NAAM = '((?:"?\\w+"?\\.)?"?\\w+"?)';
const CREATE = new RegExp(`\\bcreate\\s+(?:or\\s+replace\\s+)?function\\s+${NAAM}\\s*\\(`, 'gi');
const DROP = /\bdrop\s+function\s+(?:if\s+exists\s+)?/gi;
const ALTER = new RegExp(`\\balter\\s+function\\s+${NAAM}\\s*`, 'gi');
const REDENREGEL = /^\s*--\s*definer:\s*([\w-]+)/i;
const MARKER = '\u0001';

const ALIAS = Object.freeze({
  int: 'integer',
  int4: 'integer',
  int8: 'bigint',
  int2: 'smallint',
  bool: 'boolean',
  timestamptz: 'timestamp with time zone',
  timestamp: 'timestamp without time zone',
  varchar: 'character varying',
  float8: 'double precision',
  float4: 'real',
  decimal: 'numeric',
});
const MEERWOORDIG = /^(double precision|character varying|timestamp with(out)? time zone|time with(out)? time zone)$/;

/** Staat positie `i` in code of in een literal — dus niet in commentaar? */
export function isCode(bron, i) {
  return zonderCommentaarSql(bron.slice(0, i) + MARKER).endsWith(MARKER);
}

/** De index van de `)` die bij de `(` op `open` hoort. */
function sluitHaakje(sql, open) {
  let diepte = 0;
  for (let j = open; j < sql.length; j += 1) {
    if (sql[j] === '(') diepte += 1;
    if (sql[j] === ')') diepte -= 1;
    if (diepte === 0) return j;
  }
  return sql.length;
}

/** Splitst op komma's op het bovenste haakjesniveau. */
function splitBoven(tekst) {
  const delen = [];
  let diepte = 0;
  let begin = 0;
  for (let j = 0; j < tekst.length; j += 1) {
    if (tekst[j] === '(') diepte += 1;
    else if (tekst[j] === ')') diepte -= 1;
    else if (tekst[j] === ',' && diepte === 0) {
      delen.push(tekst.slice(begin, j));
      begin = j + 1;
    }
  }
  delen.push(tekst.slice(begin));
  return delen.map((d) => d.trim()).filter((d) => d !== '');
}

/** Het type van één parameter, of `null` voor een `out`-parameter. */
export function typeVan(parameter) {
  const zonderDefault = parameter.replace(/\s+default\s+[\s\S]*$/i, '').replace(/\s*=[\s\S]*$/, '');
  const woorden = zonderDefault.toLowerCase().replace(/"/g, '').split(/\s+/).filter(Boolean);
  if (woorden[0] === 'out') return null;
  if (['in', 'inout', 'variadic'].includes(woorden[0] ?? '')) woorden.shift();
  const geheel = woorden.join(' ');
  const type = woorden.length >= 2 && !MEERWOORDIG.test(geheel.replace(/\[\]$/, '')) ? woorden.slice(1).join(' ') : geheel;
  const kaal = type.replace(/^public\./, '').replace(/\(\s*[\d\s,]*\)/g, '');
  const reeks = kaal.endsWith('[]') ? '[]' : '';
  const basis = kaal.replace(/\[\]$/, '').trim();
  return (ALIAS[basis] ?? basis) + reeks;
}

/** De sleutel van een functie: naam plus de invoertypen. */
export function sleutel(naam, parameters) {
  const kaal = naam.toLowerCase().replace(/"/g, '').replace(/^public\./, '');
  const typen = splitBoven(parameters).map(typeVan).filter((t) => t !== null);
  return `${kaal}(${typen.join(', ')})`;
}

/** Alleen functies in `public`; een ander schema hoort niet bij deze telling. */
function inPublic(naam) {
  return !naam.includes('.') || /^"?public"?\./i.test(naam);
}

/**
 * De attributen van een `create function` vanaf het eind van de parameters,
 * zonder het lichaam: alles tot de afsluitende `;`, met elke literal eruit.
 */
export function attributen(sql) {
  let uit = '';
  let j = 0;
  while (j < sql.length && sql[j] !== ';') {
    const tag = /^\$[A-Za-z_0-9]*\$/.exec(sql.slice(j))?.[0];
    if (tag !== undefined) {
      const dicht = sql.indexOf(tag, j + tag.length);
      j = dicht === -1 ? sql.length : dicht + tag.length;
      uit += ' ';
    } else if (sql[j] === "'") {
      j = naQuote(sql, j);
      uit += ' ';
    } else {
      uit += sql[j];
      j += 1;
    }
  }
  return uit;
}

function naQuote(sql, i) {
  let j = i + 1;
  while (j < sql.length) {
    if (sql[j] === "'" && sql[j + 1] === "'") j += 2;
    else if (sql[j] === "'") return j + 1;
    else j += 1;
  }
  return sql.length;
}

/** De reden in het commentaarblok direct boven positie `i`, of `null`. */
export function redenBoven(bron, i) {
  const regels = bron.slice(0, bron.lastIndexOf('\n', i) + 1).split('\n');
  regels.pop();
  while (regels.length > 0) {
    const regel = regels.pop() ?? '';
    if (!/^\s*--/.test(regel)) return null;
    const m = REDENREGEL.exec(regel);
    if (m !== null) return (m[1] ?? '').toLowerCase();
  }
  return null;
}

/** Eén `create function` als stap: sleutel, definer, en de reden erboven. */
function maakStap(bron, m) {
  const i = m.index ?? 0;
  const naam = m[1] ?? '';
  const knip = zonderCommentaarSql(bron.slice(i));
  const open = knip.indexOf('(', (m[0] ?? '').length - 1);
  const dicht = sluitHaakje(knip, open);
  const definer = /\bsecurity\s+definer\b/i.test(attributen(knip.slice(dicht + 1)));
  const reden = definer ? redenBoven(bron, i) : null;
  return { i, soort: 'create', publiek: inPublic(naam), sleutel: sleutel(naam, knip.slice(open + 1, dicht)), definer, reden };
}

/** De stappen van `drop function`: één per genoemde functie. */
function dropStappen(bron, m) {
  const i = (m.index ?? 0) + (m[0] ?? '').length;
  const knip = zonderCommentaarSql(bron.slice(i));
  const einde = knip.indexOf(';');
  const lijst = knip.slice(0, einde === -1 ? knip.length : einde).replace(/\s+(cascade|restrict)\s*$/i, '');
  return splitBoven(lijst).map((deel) => {
    const open = deel.indexOf('(');
    const naam = (open === -1 ? deel : deel.slice(0, open)).trim();
    if (open === -1) return { i: m.index ?? 0, soort: 'drop-naam', naam: sleutel(naam, '').replace(/\(\)$/, '') };
    return { i: m.index ?? 0, soort: 'drop', sleutel: sleutel(naam, deel.slice(open + 1, sluitHaakje(deel, open))) };
  });
}

/** Een `alter function` die de beveiliging omzet of de functie hernoemt. */
function alterStap(bron, m) {
  const i = m.index ?? 0;
  const knip = zonderCommentaarSql(bron.slice(i + (m[0] ?? '').length));
  const eind = knip.indexOf(';');
  let rest = knip.slice(0, eind === -1 ? knip.length : eind);
  let parameters = null;
  if (rest.startsWith('(')) {
    const dicht = sluitHaakje(rest, 0);
    parameters = rest.slice(1, dicht);
    rest = rest.slice(dicht + 1);
  }
  const naam = m[1] ?? '';
  const nieuw = /\brename\s+to\s+"?(\w+)"?/i.exec(rest)?.[1];
  const beveiliging = /\bsecurity\s+(definer|invoker)\b/i.exec(rest)?.[1]?.toLowerCase();
  return { i, soort: 'alter', naam: sleutel(naam, '').replace(/\(\)$/, ''), parameters, nieuw, beveiliging };
}

/** Alle stappen van één migratie, op tekstvolgorde en alleen uit code. */
export function stappenIn(bron) {
  const stappen = [
    ...[...bron.matchAll(CREATE)].filter((m) => isCode(bron, m.index ?? 0)).map((m) => maakStap(bron, m)),
    ...[...bron.matchAll(DROP)].filter((m) => isCode(bron, m.index ?? 0)).flatMap((m) => dropStappen(bron, m)),
    ...[...bron.matchAll(ALTER)].filter((m) => isCode(bron, m.index ?? 0)).map((m) => alterStap(bron, m)),
  ];
  return stappen.filter((s) => s.soort !== 'create' || s.publiek).sort((a, b) => a.i - b.i);
}

/** Past één `alter function` toe op het beeld. */
function pasAlterToe(beeld, stap) {
  const doelen = [...beeld.keys()].filter((k) =>
    stap.parameters === null ? k.startsWith(`${stap.naam}(`) : k === sleutel(stap.naam, stap.parameters),
  );
  for (const k of doelen) {
    const f = beeld.get(k);
    if (stap.beveiliging !== undefined) beeld.set(k, { ...f, definer: stap.beveiliging === 'definer' });
    if (stap.nieuw !== undefined) {
      beeld.delete(k);
      beeld.set(`${stap.nieuw.toLowerCase()}${k.slice(k.indexOf('('))}`, f);
    }
  }
}

/** Een `drop function f` zonder handtekening: elke overload van die naam. */
function dropOpNaam(beeld, naam) {
  for (const k of [...beeld.keys()].filter((k) => k.startsWith(`${naam}(`))) beeld.delete(k);
}

/** Past één stap toe op het beeld: `sleutel → { definer, reden, migratie }`. */
export function pasToe(beeld, stap, migratie) {
  if (stap.soort === 'create') beeld.set(stap.sleutel, { definer: stap.definer, reden: stap.reden, migratie });
  else if (stap.soort === 'drop') beeld.delete(stap.sleutel);
  else if (stap.soort === 'drop-naam') dropOpNaam(beeld, stap.naam);
  else if (stap.soort === 'alter') pasAlterToe(beeld, stap);
}

/** Het nummer van een migratiebestand. */
export function nummerVan(bestand) {
  return Number(/^(\d+)/.exec(bestand)?.[1] ?? Number.NaN);
}

/**
 * Speelt de migraties af en geeft het eindbeeld plus elke overtreding.
 *
 * @param {readonly {bestand: string, bron: string}[]} migraties op nummervolgorde
 */
export function speelAf(migraties, laatsteZonderReden = LAATSTE_ZONDER_REDEN) {
  const beeld = new Map();
  const overtredingen = [];
  for (const { bestand, bron } of migraties) {
    const nieuw = nummerVan(bestand) > laatsteZonderReden;
    for (const stap of stappenIn(bron)) {
      pasToe(beeld, stap, bestand);
      const fout = nieuw && stap.soort === 'create' && stap.definer ? keurReden(stap.reden) : null;
      if (fout !== null) overtredingen.push({ bestand, functie: stap.sleutel, fout });
    }
  }
  return { beeld, overtredingen };
}

/** `null` als de reden in orde is, anders wat er mis is. */
export function keurReden(reden) {
  if (reden === null) return 'geen `-- definer: <reden>` direct boven de create function';
  if (REDENEN[reden] === undefined) return `onbekende reden \`${reden}\` — kies uit ${Object.keys(REDENEN).join(', ')}`;
  return null;
}

/** Het oordeel over een eindbeeld en zijn overtredingen. */
export function beoordeel({ beeld, overtredingen }, ratel = RATEL) {
  const functies = [...beeld.values()];
  const definer = functies.filter((f) => f.definer).length;
  const zonderReden = functies.filter((f) => f.definer && f.reden === null).length;
  return {
    functies: functies.length,
    definer,
    zonderReden,
    overtredingen,
    teveel: zonderReden > ratel,
    teruim: zonderReden < ratel,
    ok: overtredingen.length === 0 && zonderReden === ratel,
  };
}

/** De migraties uit de map, op nummervolgorde. */
export function migratiesUitDeMap(map = MIGRATIEMAP) {
  return readdirSync(map)
    .filter((n) => n.endsWith('.sql'))
    .sort()
    .map((bestand) => ({ bestand, bron: readFileSync(join(map, bestand), 'utf8') }));
}

function hoofd() {
  const uitslag = beoordeel(speelAf(migratiesUitDeMap()));
  for (const o of uitslag.overtredingen) console.error(`✗ ${o.bestand}: ${o.functie} — ${o.fout}`);
  if (uitslag.overtredingen.length > 0) {
    console.error(`\nEen nieuwe SECURITY DEFINER-functie zegt waaróm. Redenen: ${Object.keys(REDENEN).join(', ')}.`);
    console.error('Of maak hem `security invoker` als hij de rechten niet nodig heeft.');
  }
  if (uitslag.teveel) console.error(`✗ ${uitslag.zonderReden} definer-functies zonder reden, ratel ${RATEL}.`);
  if (uitslag.teruim) {
    console.error(
      `✗ Nog ${uitslag.zonderReden} definer-functies zonder reden, ratel staat op ${RATEL} — goed nieuws en ` +
        'toch rood: zet RATEL omlaag in scripts/definerkeuze-controle.mjs.',
    );
  }
  if (!uitslag.ok) return 1;
  console.log(
    `definerkeuze-controle: ${uitslag.definer} van ${uitslag.functies} functies zijn definer, ` +
      `${uitslag.zonderReden} zonder reden (precies de ratel); geen nieuwe zonder reden.`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = hoofd();
}
