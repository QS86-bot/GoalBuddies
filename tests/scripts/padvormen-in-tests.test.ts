import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { metSchuineStrepen } from '../../scripts/paden.mjs';
import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * Vorm C, maar dan in `tests/`: een pad uit `relative()` wordt pas vergeleken na
 * normalisatie naar `/` (QS8-823).
 *
 * ⚠️ **Waarom dit een eigen grendel is.** `padvormen.test.ts` scant alleen
 *    `scripts/`. QS8-822 vond in `tests/` vier scans die op Windows verkeerd
 *    vergeleken: een pad uit `relative()` of `join()` naast een register met
 *    `/`-literals. De tests draaien niet op de Windows-runner, en `metSchuineStrepen`
 *    is op Linux een no-op. Een uitvoerende test ziet het verschil dus nooit; alleen
 *    de vórm van de bron verraadt het. Dat is dezelfde redenering als bij vorm C.
 *
 * ⚠️ **Smal, en dat is met opzet.** Een ruwe scan met `join()` erbij gaf 23 treffers,
 *    waarvan 3 echt. `join()` bouwt meestal een pad om te lézen, en dat slikken
 *    `readFileSync()` en `join()` in beide vormen (zie `scripts/paden.mjs`). Deze
 *    grendel kijkt alleen naar `relative()`, want dat levert een pad om te vergelijken.
 *    De `join()`-variant van QS8-822 (`hulpscripts.test.ts`, `pad.slice(...)`) valt hier
 *    dus buiten. Dat blijft handwerk.
 *
 * ⚠️ **Per aanroep, en niet per bestand zoals vorm C.** Vorm C laat een heel bestand
 *    met rust zodra het `metSchuineStrepen` importeert. In `tests/` is dat te grof:
 *    `prestaties-blijven-voor-jezelf.test.ts` importeerde hem al en had nog een kale
 *    `relative()` vier regels verder. Daarom heeft elke aanroep zijn eigen toets.
 *
 * Een bestand wordt gemeld als álle vier gelden:
 *
 * 1. Het importeert `relative` uit `node:path`. Zonder import kan het hem niet
 *    aanroepen. Zo blijven ook de ijkstrings hieronder buiten schot, en die in
 *    `padvormen.test.ts`: die noemen `relative(` alleen binnen een string.
 * 2. Er staat een padliteraal in de code, zoals `'src/a.ts'` (dezelfde regex als vorm
 *    C, gelezen ná het knippen van commentaar). Zonder literal is er niets met `/`
 *    om tegen te vergelijken. `tekstinvoer.test.ts` vergelijkt met `join('src', …)`,
 *    en dat klopt op elk platform.
 * 3. Een `relative(…)`-aanroep wordt niet genormaliseerd: hij staat niet direct in
 *    `metSchuineStrepen(…)` en wordt niet direct gevolgd door een van de drie inline
 *    vormen (`.replaceAll('\\', '/')`, `.split('\\').join('/')` of `.split(sep).join('/')`).
 *    Die drie zijn even juist, en acht bestanden gebruiken ze. Ze melden zou vals alarm
 *    zijn op code die niets mankeert.
 * 4. Die aanroep is geen melding. Wat in `${…}` van een template staat, of het
 *    tweede argument van `expect(…, relative(…))` is, wordt getoond en niet vergeleken.
 *
 * ⚠️ **Wat hij niet ziet.** Een pad dat eerst in een variabele gaat en daarna
 *    genormaliseerd wordt (`const k = relative(…); metSchuineStrepen(k)`) meldt hij
 *    toch. Normaliseer dus direct bij de bron. Een `relative(` binnen een string, in een
 *    bestand dat hem óók importeert, telt mee. Dat is een heuristiek en geen parser.
 */

const TESTS = fileURLToPath(new URL('..', import.meta.url));

/** Grendel 1: het bestand importeert `relative` uit `node:path`. */
const IMPORTEERT_RELATIVE = /^import \{[^}]*\brelative\b[^}]*\} from ['"](?:node:)?path['"]/m;

/** Grendel 2: een padliteraal in de code. Gelijk aan `PADLITERAAL` in `padvormen.test.ts`. */
const PADLITERAAL = /['"](?!\.{1,2}\/)[A-Za-z0-9_-]+\/[A-Za-z0-9_./-]+\.(?:tsx?|sql|md)['"]/;

/** Grendel 3, voorkant: direct in `metSchuineStrepen(…)`. */
const GENORMALISEERD_VOOR = /\bmetSchuineStrepen\(\s*$/;

/** Grendel 3, achterkant: een van de drie inline normalisaties direct erachter. */
const GENORMALISEERD_NA =
  /^\s*\.\s*(?:replaceAll\(\s*(['"])\\\\\1\s*,\s*(['"])\/\2\s*\)|split\(\s*(?:(['"])\\\\\3|sep)\s*\)\s*\.\s*join\(\s*(['"])\/\4\s*\))/;

/** Grendel 4: een template-expressie die direct met de aanroep begint. */
const IN_TEMPLATE = /\$\{\s*$/;

/** Grendel 4: het laatste argument van een `expect()`, en niet het eerste. */
const MELDING_VOOR = /,\s*$/;
const MELDING_NA = /^\s*\)\s*\.\s*(?:to[A-Z]\w*|not)\b/;

export interface Bevinding {
  readonly bestand: string;
  /** De aanroep zelf, met wat erachter staat. Een regelnummer klopt niet ná de knip. */
  readonly aanroep: string;
}

/** Het eind van de aanroep die op `open` zijn `(` heeft, of -1. */
function sluitHaakje(code: string, open: number): number {
  let diepte = 0;
  for (let i = open; i < code.length; i += 1) {
    if (code[i] === '(') diepte += 1;
    else if (code[i] === ')') diepte -= 1;
    if (diepte === 0) return i;
  }
  return -1;
}

function isVeilig(voor: string, na: string): boolean {
  if (GENORMALISEERD_VOOR.test(voor) || GENORMALISEERD_NA.test(na)) return true;
  if (IN_TEMPLATE.test(voor)) return true;
  return MELDING_VOOR.test(voor) && MELDING_NA.test(na);
}

export function kaleRelative(
  bestanden: readonly { readonly naam: string; readonly inhoud: string }[],
): Bevinding[] {
  const gevonden: Bevinding[] = [];

  for (const b of bestanden) {
    if (!IMPORTEERT_RELATIVE.test(b.inhoud)) continue;
    const code = zonderCommentaar(b.inhoud);
    if (!PADLITERAAL.test(code)) continue;

    for (const treffer of code.matchAll(/\brelative\(/g)) {
      const begin = treffer.index;
      const eind = sluitHaakje(code, begin + 'relative'.length);
      const voor = code.slice(Math.max(0, begin - 40), begin);
      const na = eind === -1 ? '' : code.slice(eind + 1, eind + 60);
      if (isVeilig(voor, na)) continue;
      const tot = eind === -1 ? begin + 40 : eind + 21;
      gevonden.push({ bestand: b.naam, aanroep: code.slice(begin, tot).replace(/\s+/g, ' ') });
    }
  }

  return gevonden;
}

function alleTests(map: string): { naam: string; inhoud: string }[] {
  return readdirSync(map, { recursive: true, encoding: 'utf8' })
    .filter((n) => n.endsWith('.ts'))
    .map((n) => ({ naam: metSchuineStrepen(n), inhoud: readFileSync(join(map, n), 'utf8') }));
}

describe('tests/ vergelijkt een pad uit relative() pas na normalisatie', () => {
  it('geen enkele test legt een kale relative() naast een padliteraal', () => {
    const bevindingen = kaleRelative(alleTests(TESTS));

    expect(
      bevindingen,
      bevindingen.map((b) => `tests/${b.bestand}: ${b.aanroep}`).join('\n'),
    ).toEqual([]);
  });

  it('en de scan ziet de bestanden die relative() echt gebruiken', () => {
    // De positieve helft (regel 18, vraag 3). Verdwijnt de import-herkenning,
    // dan is een lege bevindingenlijst groen zonder iets te bewijzen. 📏 Op
    // 06-12-2026 importeren 20 bestanden in tests/ `relative` uit node:path.
    const metImport = alleTests(TESTS).filter((b) => IMPORTEERT_RELATIVE.test(b.inhoud));
    expect(metImport.length).toBeGreaterThanOrEqual(15);
  });

  const R = "import { join, relative } from 'node:path';\n";
  const UIT = "const UIT = ['src/modules/goals/api.ts'];\n";

  it.each<[string, string, number]>([
    // ── wat hij moet vinden ──
    ['kaal, in een filter tegen een register', `${R}${UIT}xs.map((p) => relative(W, p)).filter((p) => !UIT.includes(p));`, 1],
    ['kaal, in een push', `${R}${UIT}uit.push(relative(W, pad));`, 1],
    ['kaal, als eigenschap', `${R}${UIT}const r = { pad: relative(W, pad) };`, 1],
    ['kaal, als onderwerp van expect', `${R}${UIT}expect(relative(W, p)).toBe('src/a.ts');`, 1],
    ['kaal, als tweede element van een lijst', `${R}${UIT}const lijst = [a, relative(W, p)];`, 1],
    ['kaal, als tweede argument van een gewone aanroep', `${R}${UIT}if (gelijk(a, relative(W, p))) n += 1;`, 1],
    ['kaal, binnen een includes in expect', `${R}${UIT}expect(UIT.includes(relative(W, p))).toBe(true);`, 1],
    [
      'de import alleen telt niet als normalisatie per aanroep',
      `${R}import { metSchuineStrepen } from '../../scripts/paden.mjs';\n${UIT}` +
        'const a = metSchuineStrepen(relative(W, p));\nconst b = relative(W, q);',
      1,
    ],
    ['twee kale aanroepen zijn twee bevindingen', `${R}${UIT}const a = relative(W, p);\nconst b = relative(W, q);`, 2],
    ['een padliteraal met dubbele aanhalingstekens', `${R}const UIT = ["src/a.tsx"];\nconst k = relative(W, p);`, 1],

    // ── wat hij met rust moet laten ──
    ['met metSchuineStrepen', `${R}${UIT}const k = metSchuineStrepen(relative(W, p));`, 0],
    ['met replaceAll', `${R}${UIT}const k = relative(W, p).replaceAll('\\\\', '/');`, 0],
    ['met split en join', `${R}${UIT}const k = relative(W, join(a, b)).split('\\\\').join('/');`, 0],
    ['met split(sep) en join', `${R}${UIT}const k = relative(W, p).split(sep).join('/');`, 0],
    ['in een template, als melding', `${R}${UIT}uit.push(\`\${relative(W, p)}:\${i}\`);`, 0],
    ['als tweede argument van expect', `${R}${UIT}expect(roeptAan(code, 'x'), relative(W, p)).toBe(false);`, 0],
    ['zonder padliteraal: vergeleken met join()', `${R}const MAG = [join('src', 'a.ts')];\nconst k = relative(W, p);`, 0],
    ['zonder import', `${UIT}const k = relative(W, p);`, 0],
    ['de padliteraal alleen in commentaar', `${R}// zie 'src/a.ts'\nconst k = relative(W, p);`, 0],
    ['een relatief importpad is geen padliteraal', `${R}import x from './a/b.ts';\nconst k = relative(W, p);`, 0],
    ['relative( alleen in commentaar', `${R}${UIT}// const k = relative(W, p);`, 0],
  ])('ijking: %s', (_naam, inhoud, verwacht) => {
    expect(kaleRelative([{ naam: 'proef.test.ts', inhoud }])).toHaveLength(verwacht);
  });
});
