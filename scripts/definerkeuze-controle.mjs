#!/usr/bin/env node
/**
 * definerkeuze-controle — een nieuwe `SECURITY DEFINER`-routine zegt waaróm.
 *
 * ⚠️⚠️ **Waarom deze controle bestaat (QS8-181, besluit Quinten 30-12-2026,
 *    optie A).** 📏 Gemeten op productie op 30-12-2026 (0451, alleen lezen):
 *    **418 van de 558** functies in `public` zijn `SECURITY DEFINER`. Voor die
 *    driekwart van het schema is RLS niet de laatste verdediging maar de op één
 *    na laatste. De grendels die er al zijn toetsen een **eigenschap** van zo'n
 *    functie: `definer_bewaking()` (0106) het `search_path` en `anon`,
 *    `adviseur:controle` wie `authenticated` mag aanroepen, en
 *    `definers:controle` wie in een kerntabel leest of schrijft. Geen ervan
 *    vraagt of de **keuze** voor definer gemaakt is.
 *
 *    Deze controle maakt de standaard expliciet: **DEFINER mag, maar alleen met
 *    een opgeschreven reden.** Elk statement in een nieuwe migratie dat een
 *    functie of procedure definer maakt (`create`, `alter … security definer`,
 *    of een definer-routine hernoemen) heeft in het commentaarblok direct erboven
 *    een regel
 *
 *        -- definer: <reden> — uitleg in vrije tekst
 *
 *    met een `<reden>` uit `REDENEN`. Dat geldt in elk schema.
 *
 * ⚠️⚠️ **Een eigen lexer, en dat is gemeten en geen gemak.** De eerste versie
 *    matchte reguliere expressies op de ruwe bron en knipte met de gedeelde
 *    SQL-knip. 📏 De security-review van 30-12-2026 liet zeven vormen groen
 *    doorkomen, en elk staat nu als toets: commentaar tussen de sleutelwoorden,
 *    een `)` in een default, een naam buiten `\w` (`"f-x"`, `één`), een
 *    procedure, `alter function … security definer` samen met het opruimen van
 *    een oude functie, een deelmigratie `0451a`, en code die de knip voor
 *    commentaar aanzag omdat hij `"…"`-namen en `E'…'`-tekst niet kent. Dat
 *    laatste is een gat in de gedeelde knip en staat als eigen rij in
 *    `docs/ENGINEER-REVIEW.md`. Deze lexer kent elke soort letterlijke tekst
 *    die Postgres kent, en de controle werkt op statements, niet op tekst.
 *
 * ⚠️ **De bestaande voorraad staat onder een ratel én een vingerafdruk.** Wat
 *    tot en met `LAATSTE_ZONDER_REDEN` staat, had geen reden en kán er geen
 *    hebben. Het aantal definer-functies in `public` zonder reden mag alleen
 *    dalen, tweezijdig zoals `regel15:controle`. Omdat een oude migratie
 *    bewerken of een `0451a` invoegen anders een achterdeur is, legt
 *    `VOORRAAD_HASH` die bestanden vast: verandert er één, of komt er één bij,
 *    dan is de controle rood.
 *
 * ⚠️ **Wat hij níét toetst.** Of de opgegeven reden wáár is, is een oordeel en
 *    geen patroon; dat blijft voor de security-reviewer. En dynamische SQL die
 *    zijn `create function` uit stukken aan elkaar plakt, ziet hij niet. Een
 *    tekst die `create … function … security definer` in één stuk draagt, ziet
 *    hij wel, en die vraagt dan ook een reden (dat faalt dicht).
 *
 * Uitleg: `docs/decisions/2026-12-30-een-definer-functie-zegt-waarom.md`.
 *
 * Gebruik:
 *   npm run definerkeuze:controle
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));
const MIGRATIEMAP = join(WORTEL, 'supabase', 'migrations');

/** Het laatste bestand dat nog zonder reden mocht. Alles wat erna sorteert is nieuw, ook `0451a_…`. */
export const LAATSTE_ZONDER_REDEN = '0451_een_melding_noemt_een_vertrokken_onderwerp_een_oud_lid.sql';

/** De vingerafdruk van elke migratie tot en met `LAATSTE_ZONDER_REDEN`: naam en inhoud, met LF. */
export const VOORRAAD_HASH = '307289197b53d9d57f562acce4b6ba0967b002b4df2933d6d274021253656afd';

/**
 * Het aantal definer-functies in `public` zonder reden in het eindbeeld. Mag alleen dalen.
 *
 * 📏 30-12-2026, map tot en met 0451: 418, per naam en handtekening gelijk aan `pg_proc` op productie.
 */
export const RATEL = 418;

/**
 * De toegestane redenen. Smal bedoeld: een zesde is een besluit, geen bijvangst.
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

const ROUTINE = new Set(['function', 'procedure', 'routine']);
const REDENREGEL = /^--\s*definer:\s*([\w-]+)/i;
const DYNAMISCH = /\b(?:create|alter)\b[\s\S]*\b(?:function|procedure|routine)\b[\s\S]*\bsecurity\s+definer\b/i;
const WOORD = /^[\p{L}_][\p{L}\p{N}_$]*/u;
const GETAL = /^\p{N}[\p{N}.]*/u;
const DOLLAR = /^\$(?:[\p{L}_][\p{L}\p{N}_]*)?\$/u;

// ── De lexer ──────────────────────────────────────────────────────────────

/** Het eind van een blokcommentaar op `i`, met nesting meegeteld zoals Postgres. */
function naBlok(src, i) {
  let diepte = 0;
  let j = i;
  while (j < src.length) {
    const twee = src.slice(j, j + 2);
    const stap = twee === '/*' ? 1 : twee === '*/' ? -1 : 0;
    diepte += stap;
    j += stap === 0 ? 1 : 2;
    if (diepte === 0) return j;
  }
  return src.length;
}

/** Het eind van tekst tussen `teken`, met verdubbeling als escape en desgewenst ook `\`. */
function naQuote(src, i, teken, backslash) {
  let j = i + 1;
  while (j < src.length) {
    if (backslash && src[j] === '\\') j += 2;
    else if (src[j] === teken && src[j + 1] === teken) j += 2;
    else if (src[j] === teken) return j + 1;
    else j += 1;
  }
  return src.length;
}

/** Het eind van een `$tag$ … $tag$`-literal op `i`, of `null`. */
function naDollar(src, i) {
  const tag = DOLLAR.exec(src.slice(i, i + 64))?.[0];
  if (tag === undefined) return null;
  const dicht = src.indexOf(tag, i + tag.length);
  return dicht === -1 ? src.length : dicht + tag.length;
}

/** Eén lexeem op `i`: `{ soort, eind }`. Witruimte heeft soort `wit`. */
function lexeem(src, i) {
  const c = src[i] ?? '';
  const twee = src.slice(i, i + 2);
  if (/\s/.test(c)) return { soort: 'wit', eind: i + 1 };
  if (twee === '--') {
    const nl = src.indexOf('\n', i);
    return { soort: 'commentaar', eind: nl === -1 ? src.length : nl };
  }
  if (twee === '/*') return { soort: 'blok', eind: naBlok(src, i) };
  if (/^[eE]'/.test(twee)) return { soort: 'tekst', eind: naQuote(src, i + 1, "'", true) };
  if (c === "'") return { soort: 'tekst', eind: naQuote(src, i, "'", false) };
  if (c === '"') return { soort: 'naam', eind: naQuote(src, i, '"', false) };
  const dollar = c === '$' ? naDollar(src, i) : null;
  if (dollar !== null) return { soort: 'tekst', eind: dollar };
  const woord = WOORD.exec(src.slice(i, i + 256))?.[0] ?? GETAL.exec(src.slice(i, i + 64))?.[0];
  if (woord !== undefined) return { soort: 'woord', eind: i + woord.length };
  return { soort: 'teken', eind: i + 1 };
}

/**
 * De bron als lexemen, zonder witruimte. Commentaar blijft erin, met zijn regels,
 * zodat een statement het blok erboven kan lezen.
 */
export function lees(bron) {
  const src = String(bron).replace(/\r\n/g, '\n');
  const uit = [];
  let i = 0;
  let regel = 1;
  while (i < src.length) {
    const { soort, eind } = lexeem(src, i);
    const tekst = src.slice(i, Math.max(eind, i + 1));
    const regels = (tekst.match(/\n/g) ?? []).length;
    if (soort !== 'wit') uit.push({ soort, tekst, regel, totRegel: regel + regels });
    regel += regels;
    i = Math.max(eind, i + 1);
  }
  return uit;
}

/** Splitst lexemen in statements op `;`. Elk statement draagt het commentaar ervóór. */
export function statements(lexemen) {
  const uit = [];
  let voor = [];
  let code = [];
  for (const lx of lexemen) {
    const isCommentaar = lx.soort === 'commentaar' || lx.soort === 'blok';
    const isEinde = lx.soort === 'teken' && lx.tekst === ';';
    if (isCommentaar && code.length === 0) voor.push(lx);
    else if (!isCommentaar && !isEinde) code.push(lx);
    if (isEinde) {
      if (code.length > 0) uit.push({ voor, code });
      voor = [];
      code = [];
    }
  }
  if (code.length > 0) uit.push({ voor, code });
  return uit;
}

/** De reden in het aaneengesloten `--`-blok direct boven het statement, of `null`. */
export function redenVan(stmt) {
  let verwacht = (stmt.code[0]?.regel ?? 0) - 1;
  for (let k = stmt.voor.length - 1; k >= 0; k -= 1) {
    const lx = stmt.voor[k];
    if (lx === undefined || lx.totRegel !== verwacht || lx.soort !== 'commentaar') return null;
    const m = REDENREGEL.exec(lx.tekst);
    if (m !== null) return (m[1] ?? '').toLowerCase();
    verwacht = lx.regel - 1;
  }
  return null;
}

// ── Namen en handtekeningen ──────────────────────────────────────────────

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

/** Een identifier als tekst: kleine letters, of letterlijk als hij gequote is. */
function ident(lx) {
  if (lx?.soort === 'naam') return lx.tekst.slice(1, -1).replace(/""/g, '"');
  if (lx?.soort === 'woord') return lx.tekst.toLowerCase();
  return null;
}

/** Leest `[schema.]naam` vanaf positie `k`: `{ schema, naam, k }` of `null`. */
export function leesNaam(code, k) {
  const eerste = ident(code[k]);
  if (eerste === null) return null;
  if (code[k + 1]?.tekst !== '.') return { schema: null, naam: eerste, k: k + 1 };
  const tweede = ident(code[k + 2]);
  return tweede === null ? null : { schema: eerste, naam: tweede, k: k + 3 };
}

/** De index van de `)` die bij de `(` op `k` hoort; tekst en namen zijn al eigen lexemen. */
function sluit(code, k) {
  let diepte = 0;
  for (let j = k; j < code.length; j += 1) {
    diepte += code[j]?.tekst === '(' ? 1 : code[j]?.tekst === ')' ? -1 : 0;
    if (diepte === 0) return j;
  }
  return code.length;
}

/** Splitst lexemen op komma's op het bovenste haakjesniveau. */
function splitBoven(lexemen) {
  const delen = [[]];
  let diepte = 0;
  for (const lx of lexemen) {
    diepte += lx.tekst === '(' ? 1 : lx.tekst === ')' ? -1 : 0;
    if (lx.tekst === ',' && diepte === 0) delen.push([]);
    else delen[delen.length - 1]?.push(lx);
  }
  return delen.filter((d) => d.length > 0);
}

/** Het type van één parameter als tekst, of `null` voor een `out`-parameter. */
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

/** Eén parameter als tekst, met de default afgekapt vóór een literal hem kan vervuilen. */
function parameterTekst(lexemen) {
  const tot = lexemen.findIndex((lx) => lx.tekst === '=' || lx.tekst.toLowerCase() === 'default');
  return (tot === -1 ? lexemen : lexemen.slice(0, tot))
    .map((lx) => (lx.soort === 'woord' || lx.soort === 'naam' ? ` ${lx.tekst}` : lx.tekst))
    .join('')
    .trim();
}

/** De sleutel van een routine: `[schema.]naam(invoertypen)`; `public` valt weg. */
export function sleutel(naam, parameterLexemen) {
  const typen = splitBoven(parameterLexemen)
    .map((p) => typeVan(parameterTekst(p)))
    .filter((t) => t !== null);
  const schema = naam.schema === null || naam.schema === 'public' ? '' : `${naam.schema}.`;
  return `${schema}${naam.naam}(${typen.join(', ')})`;
}

const woordOp = (code, k) => (code[k]?.soort === 'woord' ? (code[k]?.tekst.toLowerCase() ?? '') : '');

/** `definer` of `invoker` als het woordpaar `security …` ergens na positie `k` staat, anders `null`. */
function beveiligingNa(code, k) {
  for (let j = k; j < code.length - 1; j += 1) {
    const volgend = woordOp(code, j + 1);
    if (woordOp(code, j) === 'security' && (volgend === 'definer' || volgend === 'invoker')) return volgend;
  }
  return null;
}

// ── Statements naar stappen ──────────────────────────────────────────────

/** `create [or replace] function|procedure naam(…) …` */
function createStap(code) {
  const k = woordOp(code, 1) === 'or' && woordOp(code, 2) === 'replace' ? 3 : 1;
  const routine = woordOp(code, k);
  if (routine !== 'function' && routine !== 'procedure') return null;
  const naam = leesNaam(code, k + 1);
  if (naam === null || code[naam.k]?.tekst !== '(') return { soort: 'onleesbaar', wat: `create ${routine}` };
  const dicht = sluit(code, naam.k);
  return {
    soort: 'create',
    routine,
    publiek: naam.schema === null || naam.schema === 'public',
    sleutel: sleutel(naam, code.slice(naam.k + 1, dicht)),
    definer: beveiligingNa(code, dicht + 1) === 'definer',
  };
}

/** `alter function|procedure|routine naam[(…)] … security …` of `… rename to …` */
function alterStap(code) {
  if (!ROUTINE.has(woordOp(code, 1))) return null;
  const naam = leesNaam(code, 2);
  if (naam === null) return { soort: 'onleesbaar', wat: `alter ${woordOp(code, 1)}` };
  const metHaakjes = code[naam.k]?.tekst === '(';
  const rest = metHaakjes ? sluit(code, naam.k) + 1 : naam.k;
  const hernoem = woordOp(code, rest) === 'rename' && woordOp(code, rest + 1) === 'to' ? ident(code[rest + 2]) : null;
  return {
    soort: 'alter',
    prefix: sleutel(naam, []).replace(/\(\)$/, ''),
    sleutel: metHaakjes ? sleutel(naam, code.slice(naam.k + 1, rest - 1)) : null,
    beveiliging: beveiligingNa(code, rest),
    hernoem,
  };
}

/** `drop function|procedure|routine [if exists] a(…), b …`, één stap per naam. */
function dropStappen(code) {
  if (!ROUTINE.has(woordOp(code, 1))) return [];
  const k = woordOp(code, 2) === 'if' && woordOp(code, 3) === 'exists' ? 4 : 2;
  return splitBoven(code.slice(k)).map((deel) => {
    const naam = leesNaam(deel, 0);
    if (naam === null) return { soort: 'onleesbaar', wat: 'drop function' };
    const prefix = sleutel(naam, []).replace(/\(\)$/, '');
    if (deel[naam.k]?.tekst !== '(') return { soort: 'drop', prefix, sleutel: null };
    return { soort: 'drop', prefix, sleutel: sleutel(naam, deel.slice(naam.k + 1, sluit(deel, naam.k))) };
  });
}

/** De stappen van één statement, en of er dynamische definer-SQL in een tekst staat. */
export function stappenVan(stmt) {
  const code = stmt.code;
  const eerste = woordOp(code, 0);
  const dynamisch = code.some((lx) => lx.soort === 'tekst' && DYNAMISCH.test(lx.tekst));
  let stappen = [];
  if (eerste === 'create') stappen = [createStap(code)];
  else if (eerste === 'alter') stappen = [alterStap(code)];
  else if (eerste === 'drop') stappen = dropStappen(code);
  return { stappen: stappen.filter((s) => s !== null), dynamisch };
}

// ── Afspelen ─────────────────────────────────────────────────────────────

/** De sleutels in het beeld die bij deze stap horen. */
function doelen(beeld, stap) {
  if (stap.sleutel !== null) return beeld.has(stap.sleutel) ? [stap.sleutel] : [];
  return [...beeld.keys()].filter((k) => k.startsWith(`${stap.prefix}(`));
}

/** De sleutel na een hernoeming: zelfde schema en handtekening, nieuwe naam. */
function hernoemd(k, nieuw) {
  const haakje = k.indexOf('(');
  const punt = k.lastIndexOf('.', haakje);
  return `${k.slice(0, punt + 1)}${nieuw}${k.slice(haakje)}`;
}

/** Past een `alter` toe en zegt of die een routine definer maakt of een definer-routine hernoemt. */
function pasAlterToe(beeld, stap) {
  let maaktDefiner = false;
  for (const k of doelen(beeld, stap)) {
    const f = { ...beeld.get(k) };
    if (stap.beveiliging !== null) f.definer = stap.beveiliging === 'definer';
    maaktDefiner = maaktDefiner || (f.definer && (stap.beveiliging === 'definer' || stap.hernoem !== null));
    beeld.delete(k);
    beeld.set(stap.hernoem === null ? k : hernoemd(k, stap.hernoem), f);
  }
  return maaktDefiner;
}

/**
 * Past één stap toe op het beeld (`sleutel → { definer, reden, publiek, routine }`)
 * en zegt of de stap een routine definer maakt.
 */
export function pasToe(beeld, stap, reden) {
  if (stap.soort === 'create') {
    beeld.set(stap.sleutel, { definer: stap.definer, reden: stap.definer ? reden : null, publiek: stap.publiek, routine: stap.routine });
    return stap.definer;
  }
  if (stap.soort === 'drop') {
    for (const k of doelen(beeld, stap)) beeld.delete(k);
    return false;
  }
  return stap.soort === 'alter' ? pasAlterToe(beeld, stap) : false;
}

/** `null` als de reden in orde is, anders wat er mis is. */
export function keurReden(reden) {
  if (reden === null) return 'geen `-- definer: <reden>` direct boven het statement';
  if (REDENEN[reden] === undefined) return `onbekende reden \`${reden}\` — kies uit ${Object.keys(REDENEN).join(', ')}`;
  return null;
}

/** Wat er mis is aan één statement in een nieuwe migratie, als meldingen. */
function keurStatement(beeld, stmt) {
  const reden = redenVan(stmt);
  const fout = keurReden(reden);
  const { stappen, dynamisch } = stappenVan(stmt);
  const uit = [];
  for (const stap of stappen) {
    if (stap.soort === 'onleesbaar') uit.push(`\`${stap.wat}\` is niet te ontleden — schrijf de naam en de haakjes uit`);
    else if (pasToe(beeld, stap, reden) && fout !== null) uit.push(`${stap.sleutel ?? stap.prefix}: ${fout}`);
  }
  if (dynamisch && fout !== null) uit.push(`dynamische SQL met security definer: ${fout}`);
  return uit;
}

/** Een statement uit een oude migratie: toepassen, nooit keuren. */
function speelOud(beeld, stmt) {
  for (const stap of stappenVan(stmt).stappen) pasToe(beeld, stap, null);
  return [];
}

/**
 * Speelt de migraties af en geeft het eindbeeld plus elke overtreding.
 *
 * @param {readonly {bestand: string, bron: string}[]} migraties op naamvolgorde
 */
export function speelAf(migraties, laatste = LAATSTE_ZONDER_REDEN) {
  const beeld = new Map();
  const overtredingen = [];
  for (const { bestand, bron } of migraties) {
    const nieuw = bestand > laatste;
    for (const stmt of statements(lees(bron))) {
      const fouten = nieuw ? keurStatement(beeld, stmt) : speelOud(beeld, stmt);
      overtredingen.push(...fouten.map((fout) => ({ bestand, fout })));
    }
  }
  return { beeld, overtredingen };
}

/** De vingerafdruk van de oude migraties: naam en inhoud, met LF-regeleinden. */
export function vingerafdruk(migraties, laatste = LAATSTE_ZONDER_REDEN) {
  const hash = createHash('sha256');
  for (const { bestand, bron } of migraties.filter((m) => m.bestand <= laatste)) {
    hash.update(`${bestand}\n${bron.replace(/\r\n/g, '\n')}\n\u0000`);
  }
  return hash.digest('hex');
}

/** Het oordeel over een eindbeeld en zijn overtredingen. */
export function beoordeel({ beeld, overtredingen }, ratel = RATEL) {
  const functies = [...beeld.values()].filter((f) => f.publiek && f.routine === 'function');
  const zonderReden = functies.filter((f) => f.definer && f.reden === null).length;
  return {
    functies: functies.length,
    definer: functies.filter((f) => f.definer).length,
    zonderReden,
    overtredingen,
    teveel: zonderReden > ratel,
    teruim: zonderReden < ratel,
    ok: overtredingen.length === 0 && zonderReden === ratel,
  };
}

/** De migraties uit de map, op naamvolgorde. */
export function migratiesUitDeMap(map = MIGRATIEMAP) {
  return readdirSync(map)
    .filter((n) => n.endsWith('.sql'))
    .sort()
    .map((bestand) => ({ bestand, bron: readFileSync(join(map, bestand), 'utf8') }));
}

function hoofd() {
  const migraties = migratiesUitDeMap();
  const uitslag = beoordeel(speelAf(migraties));
  const afdruk = vingerafdruk(migraties);
  for (const o of uitslag.overtredingen) console.error(`✗ ${o.bestand}: ${o.fout}`);
  if (uitslag.overtredingen.length > 0) {
    console.error(`\nEen nieuwe SECURITY DEFINER-routine zegt waaróm. Redenen: ${Object.keys(REDENEN).join(', ')}.`);
    console.error('Of maak hem `security invoker` als hij de rechten niet nodig heeft.');
  }
  if (afdruk !== VOORRAAD_HASH) {
    console.error(`✗ De migraties tot en met ${LAATSTE_ZONDER_REDEN} zijn veranderd, of er is er een tussen gekomen.`);
    console.error(`  Een oude migratie bewerk je niet; schrijf een nieuwe. Vingerafdruk nu: ${afdruk}`);
  }
  if (uitslag.teveel) console.error(`✗ ${uitslag.zonderReden} definer-functies zonder reden, ratel ${RATEL}.`);
  if (uitslag.teruim) console.error(`✗ Nog ${uitslag.zonderReden} definer-functies zonder reden, ratel ${RATEL}: zet RATEL omlaag.`);
  if (!uitslag.ok || afdruk !== VOORRAAD_HASH) return 1;
  console.log(
    `definerkeuze-controle: ${uitslag.definer} van ${uitslag.functies} functies in public zijn definer, ` +
      `${uitslag.zonderReden} zonder reden (precies de ratel); geen nieuwe zonder reden.`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = hoofd();
}
