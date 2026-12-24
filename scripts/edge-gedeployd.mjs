#!/usr/bin/env node
/**
 * Vergelijkt wat er in de Edge Functions **draait** met wat er in de repo staat.
 *
 * ⚠️ **Waarom dit bestaat.** Op 26-08-2026 bleek dat alle drie de functies
 *    gedeployd waren vanuit een lokale werkmap, en dat de gedeployde
 *    `notificaties` een module importeerde — `_shared/sentry/index.ts` — die op
 *    `main` niet bestond en op geen enkele remote branch stond. Er draaide dus
 *    productiecode die niemand kon uitchecken, en die bovendien de
 *    schoonmaaklaag miste waar QS8-24 criterium 3 om draait.
 *
 *    Dat was alleen te vinden door de gedeployde broncode met de hand op te
 *    vragen. Niets in dit project vergelijkt die twee, en daarom kon het weken
 *    zo staan zonder dat iets rood werd. Dezelfde vorm als het migratieregister
 *    vóór QS8-122: twee waarheden, en geen script dat er iets van zegt.
 *
 * ⚠️ **Wat dit script wél en niet bewijst.** Het vergelijkt de **modulelijst**:
 *    welke bestanden zitten er in de gedeployde bundel, en welke zou de repo
 *    er in stoppen. Dat vindt een verdwenen module, een module die de repo niet
 *    kent, en een functie die vanaf een andere boom is gedeployd.
 *
 *    ⚠️ **Sinds 27-08-2026 vergelijkt hij ook de inhoud.** Hier stond dat dat
 *       een bewuste grens was en dat een bundel met dezelfde namen maar andere
 *       inhoud er groen doorheen zou komen. Diezelfde dag bleek dat geen
 *       hypothese: alle drie de functies droegen een `edge-rapport.ts` van
 *       commit `a7beec5` terwijl de repo twee commits verder stond, en dit
 *       script meldde "gelijk aan de repo". Zie `inhoudsafwijkingen()`.
 *
 *       Er is géén ESZip-parser voor nodig: de bundel draagt zijn bronnen als
 *       tekst, dus de vraag is of de repo-inhoud er letterlijk in voorkomt.
 *       Draagt hij ze niet leesbaar, dan zegt het script dát en meldt het niets
 *       afwijkends — falen doet hij dicht, niet open.
 *
 * ⚠️⚠️ **Sinds 06-12-2026 meet hij ook `verify_jwt` per functie (QS8-831).**
 *    Drie functies lezen de rol uit het token zonder de handtekening te
 *    controleren; dat doet het platform, alleen als `verify_jwt` aan staat. Die
 *    instelling stond nergens in de repo en werd nergens gemeten. Nu moet hij
 *    `true` zijn in `supabase/config.toml` én op productie. Zie
 *    `verifyJwtAfwijking()`.
 *
 *    De lus staat in `meetVerifyJwt()` en is getoetst met een nagebootste API,
 *    ook voor een functie die wel in de repo staat en niet in `FUNCTIES`.
 *    📏 Grens: dat `main()` de rode functies daarvan overneemt, staat niet onder
 *    een test, want `main()` doet netwerkverkeer. Bij QS8-831 is dat met de hand
 *    geijkt met een nagebootste `fetch`: zonder die overname bleef de exitcode 0.
 *
 * ⚠️ **Kan de bundel niet gelezen worden, dan zegt hij dat** — en meldt hij
 *    níét dat alles afwijkt. Een controle die bij een onbekend formaat "alles
 *    stuk" roept, leer je binnen een week te negeren.
 *
 * ⚠️ Vraagt een personal access token, niet de service-role-key. Zelfde als
 *    `auth-urls.mjs`: de Management API is een ander systeem dan je project.
 *    Maak er een op https://supabase.com/dashboard/account/tokens en zet hem in
 *    `.env` als `SUPABASE_ACCESS_TOKEN`.
 *
 * ⚠️⚠️ **Zonder token slaat hij zichzelf over — zichtbaar — en dat is QS8-320
 *    criterium 2.** Tot 09-09-2026 eindigde hij dan met exitcode 1, en daarmee
 *    kón hij niet in de poort staan: op elke werkplek zonder token was hij rood
 *    om een reden die niets met de code te maken had. Dus draaide hij nergens
 *    automatisch, en werd de toestand die dit issue beschrijft **opgemerkt in
 *    plaats van gesignaleerd** — de edge-functies liepen dagen achter op
 *    migraties die er al op stonden.
 *
 *    De vorm is die van `register:controle` en `functies:controle`: de melding
 *    gaat naar **stderr** met `OVERGESLAGEN` erin, want op stdout leest
 *    "overgeslagen" als "gelukt". `npm run poort` telt hem dan als **ongemeten**
 *    en niet als groen — precies het onderscheid dat `scripts/psql.mjs` sinds
 *    QS8-268 maakt. Met `--streng` of `EDGE_GEDEPLOYD_STRENG=1` is een
 *    ontbrekend token wél een fout; gebruik dat waar de sleutel er hóórt te zijn.
 *
 * ⚠️ **De beslissing zelf staat in `beoordeelOmgeving()` en niet hier.** Dat is
 *    een zuivere functie met een eigen test, en dat is de reden dat hij daar
 *    staat: een controle die je niet kunt voeden, kun je niet ijken. Er is één
 *    plek die weet wanneer zwijgen mag, en die weet het voor alle drie de
 *    controles hetzelfde.
 *
 * Gebruik:
 *   npm run edge:gedeployd            los, met een token in de omgeving
 *   npm run edge:gedeployd:controle   dezelfde meting, mee in de poort
 */
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { gunzipSync, brotliDecompressSync, inflateSync } from 'node:zlib';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import process from 'node:process';

import { beoordeelOmgeving } from './migratieregister-omgeving.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.supabase.com';
const TIMEOUT_MS = 30_000;

/**
 * De functies die dit project deployt.
 *
 * ⚠️ `koppelen` staat erin sinds QS8-790: vanaf dan staat hij op productie en
 *    roept `pg_cron` hem elk uur aan. Elke map in `supabase/functions/` behalve
 *    `_shared` hoort hier te staan; `tests/scripts/edge-gedeployd.test.ts` wordt
 *    rood zodra een functie wel in de repo staat en hier niet.
 */
export const FUNCTIES = ['rollover', 'notificaties', 'doelcoach', 'koppelen', 'todo-voorstellen'];

/** Wat er ontbreekt, in de bewoording die de lezer naar het goede token stuurt. */
export const TOKEN_ONTBREEKT = [
  'geen SUPABASE_ACCESS_TOKEN in de omgeving.',
  '',
  '⚠️ Dit is niet de service-role-key. De Management API vraagt een personal',
  '   access token: https://supabase.com/dashboard/account/tokens',
  '',
  'Zet hem daarna in .env als SUPABASE_ACCESS_TOKEN.',
].join('\n');

/**
 * De regel die deze controle over zichzelf schrijft als hij niet kan meten.
 *
 * ⚠️ **Geëxporteerd omdat de belofte aan de naad hangt en niet aan de tekst.**
 *    `npm run poort` leest de uitvoer van elke controle en zoekt daarin de
 *    regelvorm `<naam>: OVERGESLAGEN`. Verandert die bewoording, dan blijft dit
 *    script netjes met exitcode 0 eindigen en telt de poort hem als **groen** —
 *    een gate die zegt gemeten te hebben wat niemand gemeten heeft. Dat is
 *    precies wat QS8-270 hier al een keer gekost heeft.
 *
 *    Daarom staat deze functie los en legt `tests/scripts/edge-gedeployd.test.ts`
 *    zijn uitkomst naast `beoordeel()` uit `poort.mjs`, in plaats van naast een
 *    letterlijke zin.
 *
 * @param {'draaien' | 'overslaan' | 'ontbreekt'} oordeel
 * @returns {{tekst: string, code: number} | null} `null` betekent: gewoon meten.
 */
export function tokenMelding(oordeel) {
  if (oordeel === 'ontbreekt') {
    return { tekst: `✗ edge-gedeployd kon niet draaien — ${TOKEN_ONTBREEKT}`, code: 1 };
  }
  if (oordeel === 'overslaan') {
    return { tekst: `⚠ edge-gedeployd: OVERGESLAGEN — ${TOKEN_ONTBREEKT}`, code: 0 };
  }
  return null;
}

// ---------------------------------------------------------------------------
// De pure kern — dit deel staat onder test
// ---------------------------------------------------------------------------

/**
 * Wat `supabase/config.toml` per functie over `verify_jwt` zegt — QS8-831.
 *
 * ⚠️ Een smalle lezer en geen TOML-parser: hij kent precies de vorm die dat
 *    bestand heeft (`[functions.<naam>]` met `verify_jwt = true|false` eronder).
 *    Elke andere waarde — `"true"` als tekst, een tikfout — wordt `null`, en
 *    `null` is nooit goed. Falen doet hij dicht.
 *
 * @param {string} tekst  de inhoud van `supabase/config.toml`
 * @returns {Record<string, boolean | null>}
 */
export function verifyJwtUitConfig(tekst) {
  /** @type {Record<string, boolean | null>} */
  const uit = {};
  let functie = null;
  for (const ruw of tekst.split('\n')) {
    const regel = ruw.replace(/#.*$/, '').trim();
    const kop = /^\[(.+)\]$/.exec(regel);
    if (kop) {
      const m = /^functions\.([A-Za-z0-9_-]+)$/.exec(kop[1].trim());
      functie = m ? m[1] : null;
      if (functie !== null && !(functie in uit)) uit[functie] = null;
      continue;
    }
    const waarde = /^verify_jwt\s*=\s*(.*)$/.exec(regel);
    if (functie !== null && waarde) {
      uit[functie] = waarde[1] === 'true' ? true : waarde[1] === 'false' ? false : null;
    }
  }
  return uit;
}

/**
 * Welke functies op `verify_jwt` gemeten worden: de vereniging van `FUNCTIES`,
 * de mappen in `supabase/functions/` en de `[functions.*]`-blokken in
 * `config.toml` — QS8-831.
 *
 * ⚠️ **Niet alleen `FUNCTIES`.** De security-review van QS8-831 vond dat
 *    `koppelen` op deze manier buiten de meting viel: hij staat in de repo en in
 *    `config.toml`, maar (nog) niet in de lijst waarvan de bundel vergeleken
 *    wordt. Juist een functie die net nieuw is, is de functie waarvan niemand
 *    weet hoe hij gedeployd is.
 *
 * @param {readonly string[]} functies
 * @param {readonly string[]} mappen
 * @param {readonly string[]} configSleutels
 * @returns {string[]}
 */
export function teMetenOpJwt(functies, mappen, configSleutels) {
  return [...new Set([...functies, ...mappen, ...configSleutels])].sort();
}

/**
 * Meet `verify_jwt` voor elke functie uit `teMetenOpJwt()` — QS8-831.
 *
 * ⚠️ **Het netwerk komt binnen als `haal`, en dat is de reden dat deze lus niet
 *    in `main()` staat.** De security-review vond dat de meting `koppelen`
 *    oversloeg omdat hij over `FUNCTIES` liep. Stond de lus in `main()`, dan
 *    bleef de suite groen als iemand hem terugzette; zo toetst
 *    `tests/scripts/edge-gedeployd.test.ts` hem met een nagebootste API.
 *
 * ⚠️ Een functie in `FUNCTIES` die niet gedeployd is, is rood: die hoort er te
 *    staan. Een andere die er niet staat, is nergens open en dus niet rood.
 *
 * @param {{
 *   functies: readonly string[],
 *   mappen: readonly string[],
 *   config: Record<string, boolean | null>,
 *   haal: (slug: string) => Promise<{ gedeployd: false } | { gedeployd: true, verifyJwt: unknown }>,
 * }} invoer
 * @returns {Promise<{ regels: string[], rood: string[] }>}
 */
export async function meetVerifyJwt({ functies, mappen, config, haal }) {
  const regels = [];
  const rood = [];
  for (const slug of teMetenOpJwt(functies, mappen, Object.keys(config))) {
    const meting = await haal(slug);
    if (!meting.gedeployd) {
      regels.push(`  · ${slug} — niet gedeployd; verify_jwt niets te meten`);
      if (functies.includes(slug)) rood.push(slug);
      continue;
    }
    const afwijking = verifyJwtAfwijking(slug, config[slug], meting.verifyJwt);
    if (afwijking !== null) {
      rood.push(slug);
      regels.push(`  ✗ verify_jwt: ${afwijking}`);
    } else {
      regels.push(`  ✓ ${slug} — verify_jwt true, in config.toml én gedeployd`);
    }
  }
  return { regels, rood };
}

/**
 * Wat er mis is aan `verify_jwt` van één functie, of `null` als het klopt.
 *
 * ⚠️ **De eis is `true`, aan beide kanten, en niet "gelijk aan elkaar".** Alle
 *    functies in `FUNCTIES` leunen erop (zie `supabase/config.toml`). Een
 *    vergelijking tussen repo en productie zou groen zijn als iemand allebei op
 *    `false` zet, en dat is precies de fout waar deze controle voor bestaat.
 *
 * @param {string} slug
 * @param {boolean | null | undefined} inConfig   wat `config.toml` zegt
 * @param {unknown} gedeployd                     `verify_jwt` uit de Management API
 * @returns {string | null}
 */
export function verifyJwtAfwijking(slug, inConfig, gedeployd) {
  if (inConfig !== true) {
    return `${slug} — supabase/config.toml zet verify_jwt niet op true (${String(inConfig)})`;
  }
  if (gedeployd !== true) {
    return `${slug} — gedeployd met verify_jwt ${JSON.stringify(gedeployd) ?? 'undefined'}; de functie leunt erop`;
  }
  return null;
}

/**
 * Haalt commentaar weg vóór er naar imports gezocht wordt.
 *
 * ⚠️ Alleen blokcommentaar en regels die volledig commentaar zijn. Een `//`
 *    midden op een regel blijft staan, want dat zit ook in `https://` — en een
 *    URL doormidden knippen zou nieuwe rommel opleveren in plaats van minder.
 *
 * ⚠️ Dit bestaat omdat de bestanden in dit project veel commentaar dragen waarin
 *    het woord `import` gewoon voorkomt. Zonder deze stap telt een zin over een
 *    import mee als een import.
 */
export function zonderCommentaar(inhoud) {
  return inhoud
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((regel) => !/^\s*\/\//.test(regel))
    .join('\n');
}

/** Is dit een import die bij het bundelen helemaal verdwijnt? */
function isTypeOnly(clausule) {
  const c = clausule.trim();

  // `import type { X } from …` en `export type { X } from …`
  if (/^type\b/.test(c)) return true;

  // `import { type A, type B } from …` — alle specifiers type-only, dus ook weg.
  const accolades = /^\{([\s\S]*)\}$/.exec(c);
  if (!accolades) return false;

  const specifiers = accolades[1]
    .split(',')
    .map((stuk) => stuk.trim())
    .filter((stuk) => stuk !== '');

  return specifiers.length > 0 && specifiers.every((stuk) => /^type\s/.test(stuk));
}

/**
 * De relatieve modules die een bestand **in de bundel** trekt.
 *
 * ⚠️ **`import type` telt niet mee, en dat was een fout in de eerste versie.**
 *    Een type-only import wordt bij het bundelen volledig geëlimineerd; er
 *    blijft geen runtime-module van over. De eerste versie van deze controle
 *    matchte hem wél, en meldde daardoor dat `doelcoach` `_shared/time/types.ts`
 *    miste — terwijl die deploy gewoon klopte.
 *
 *    Waarom `rollover` en `notificaties` daar niet op stukliepen: die bereiken
 *    `types.ts` óók via `cycle.ts`, en dat bestand doet
 *    `import { GRACE_HOURS } from './types.ts'`. Eén waarde-import is genoeg om
 *    de module in de bundel te houden.
 *
 *    Dat verschil is precies waarom deze functie de hele graaf op wáárde-imports
 *    moet lopen en niet op tekstuele treffers. Gevonden op 26-08-2026, bij de
 *    eerste echte run van deze controle.
 *
 * ⚠️ Een side-effect-import (`import './x.ts';`) telt wél mee: die heeft geen
 *    specifiers maar blijft in de bundel staan. Vandaag komt hij in deze boom
 *    niet voor; hem overslaan zou later een module opleveren die de bundel wél
 *    draagt en de repo niet lijkt te kennen — een alarm zonder oorzaak.
 *
 * ⚠️ Kale specifiers (`jsr:@supabase/supabase-js`) blijven buiten beeld. De
 *    vraag die deze controle stelt is of ónze bestanden kloppen.
 */
export function waardeImports(inhoud) {
  const schoon = zonderCommentaar(inhoud);
  const uit = [];

  // `import … from '…'` en `export … from '…'`, ook over meerdere regels. De
  // clausule ertussen bevat nooit een quote of puntkomma.
  for (const treffer of schoon.matchAll(/\b(?:import|export)\b([^'";]*?)\bfrom\s*'(\.[^']+)'/g)) {
    if (!isTypeOnly(treffer[1])) uit.push(treffer[2]);
  }

  // `import '…';` — alleen voor het effect, geen specifiers.
  for (const treffer of schoon.matchAll(/\bimport\s*'(\.[^']+)'/g)) {
    uit.push(treffer[1]);
  }

  return uit;
}

/**
 * Alle modules die één functie nodig heeft, transitief — en alleen de modules
 * die het bundelen overleven.
 *
 * ⚠️ Neemt een `lees`-functie in plaats van zelf de schijf op te gaan, zodat de
 *    test hem elke vorm kan voeren zonder bestanden aan te maken. Dat is
 *    dezelfde reden als bij `migratieregister-plan.mjs`.
 */
export function modulesVoor(lees, start) {
  const gezien = new Set();
  const wachtrij = [start];

  while (wachtrij.length > 0) {
    const pad = wachtrij.shift();
    if (gezien.has(pad)) continue;

    gezien.add(pad);

    const inhoud = lees(pad);
    if (inhoud === null) {
      // Een import die nergens heen wijst. Hier niet stilzwijgend overslaan:
      // dat is precies het soort gat dat deze controle moet vinden.
      continue;
    }

    for (const specifier of waardeImports(inhoud)) {
      wachtrij.push(normalize(join(dirname(pad), specifier)).replace(/\\/g, '/'));
    }
  }

  return [...gezien].sort();
}

/**
 * De modulepaden die in een gedeployde bundel voorkomen.
 *
 * ⚠️ Zoekt naar paden onder `functions/`, want zo staan ze in de bundel: als
 *    `file:///…/source/supabase/functions/notificaties/index.ts`. Het stuk vóór
 *    `functions/` verschilt per deploy (er zit een tijdelijke map in) en is
 *    daarom geen onderdeel van de vergelijking.
 */
export function modulesInBundel(tekst) {
  const gevonden = new Set();

  for (const treffer of tekst.matchAll(/functions\/[A-Za-z0-9_.\-/]+\.ts/g)) {
    // `normalize` haalt een eventuele `./` of dubbele slash weg.
    gevonden.add(normalize(treffer[0]).replace(/\\/g, '/'));
  }

  return [...gevonden].sort();
}

/**
 * Draagt de bundel dezelfde inhoud als de repo, of alleen dezelfde namen?
 *
 * ⚠️ **Waarom dit erbij moest, en waarom "bewuste grens" niet meer opging.** De
 *    kop hierboven zei dat alleen de modulelijst vergeleken wordt en dat een
 *    bundel met dezelfde namen maar andere inhoud er groen doorheen komt. Op
 *    27-08-2026 is dat geen hypothese meer: alle drie de functies droegen een
 *    `_shared/observability/edge-rapport.ts` van commit `a7beec5` (26-08 11:33)
 *    terwijl de repo twee commits verder stond, en `notificaties` bovendien een
 *    `notificaties/regels.ts` van `0fd2add`. De modulelijsten klopten exact, dus
 *    dit script meldde **"gelijk aan de repo"** over code die dat niet was.
 *
 * ⚠️ **Dat is precies de vorm uit regel 18:** de controle toetste een eigenschap
 *    van de ónderdelen (welke bestanden) terwijl de belofte over het gehéél gaat
 *    (welke code draait). En de melding was sterker dan wat er gemeten werd —
 *    dat is erger dan geen melding, want je gelooft hem.
 *
 * ⚠️ **Faalt dicht bij een onbekend formaat, niet open.** Vindt hij van géén
 *    enkele module de inhoud terug, dan is dat geen bundel die overal van
 *    afwijkt maar een bundel waar de bronnen niet leesbaar in staan — een ESZip
 *    kan zijn bronnen comprimeren. Dan geeft hij `onleesbaar` en meldt hij niets
 *    afwijkends. Zelfde reden als bij `leesbaar()`: een controle die bij een
 *    onbekend formaat "alles stuk" roept, leer je binnen een week te negeren.
 *
 * @param bundel de tekst van de gedeployde bundel
 * @param bronnen `[{ pad, inhoud }]` — wat de repo voor deze functie meestuurt
 */
export function inhoudsafwijkingen(bundel, bronnen) {
  if (bronnen.length === 0) return { gelijk: [], afwijkend: [], onleesbaar: false };

  const gelijk = [];
  const afwijkend = [];

  for (const bron of bronnen) {
    // ⚠️ Verbatim en niet genormaliseerd. Een ESZip draagt de bron zoals hij op
    //    schijf stond; gaan we hier witruimte of regeleindes gladstrijken, dan
    //    verbergen we precies het soort verschil dat een hand-bewerkte deploy
    //    oplevert.
    if (bundel.includes(bron.inhoud.trim())) gelijk.push(bron.pad);
    else afwijkend.push(bron.pad);
  }

  // Geen énkele treffer: de bronnen staan niet leesbaar in deze bundel.
  if (gelijk.length === 0) return { gelijk: [], afwijkend: [], onleesbaar: true };

  return { gelijk, afwijkend, onleesbaar: false };
}

/**
 * Wat er tussen de twee lijsten scheelt.
 *
 * `ontbreekt` — de repo verwacht hem, de bundel heeft hem niet.
 * `onbekend`  — de bundel draagt hem, de repo kent hem niet. **Dit is de rij die
 *                op 26-08 gevonden had moeten worden.**
 */
export function vergelijk(verwacht, gevonden) {
  const inBundel = new Set(gevonden);
  const inRepo = new Set(verwacht);

  return {
    ontbreekt: verwacht.filter((p) => !inBundel.has(p)),
    onbekend: gevonden.filter((p) => !inRepo.has(p)),
  };
}

/**
 * Is deze bundel überhaupt te lezen?
 *
 * ⚠️ Los van `vergelijk()` en met opzet. Een bundel waar geen énkel modulepad in
 *    te vinden is, is geen bundel die overal van afwijkt — het is een bundel die
 *    we niet begrijpen. Die twee moeten verschillende meldingen geven, anders
 *    kost het eerste onbekende formaat je het vertrouwen in de hele controle.
 */
export function leesbaar(gevonden) {
  return gevonden.length > 0;
}

/**
 * Wat er te zeggen valt over een werkboom die niet schoon is.
 *
 * ⚠️ **Dit is de belangrijkste waarschuwing van het hele script, en hij ontbrak
 *    in de eerste versie.** De controle vergelijkt de deploy met de bestanden
 *    zoals ze op schijf liggen — niet met een commit. Ligt er ongecommit werk
 *    onder `supabase/functions/`, dan betekent groen alleen "gelijk aan wat er
 *    bij mij op schijf staat" en niet "gelijk aan wat er in de repo staat".
 *
 *    Dat is geen theoretisch geval. De drift van 26-08-2026 ontstond doordat er
 *    vanuit een werkboom gedeployd werd, en bij de eerste echte run van deze
 *    controle was diezelfde werkboom nog steeds niet schoon — dus stond er
 *    groen bij twee functies die code draaiden die op `main` niet bestond.
 *    Groen zonder deze regel eronder is precies het verkeerde antwoord.
 *
 * Geeft `null` als er niets aan de hand is.
 */
export function werkboomWaarschuwing(gitStatus) {
  const regels = gitStatus
    .split('\n')
    .map((regel) => regel.trim())
    .filter((regel) => regel !== '');

  if (regels.length === 0) return null;

  return [
    `⚠️ ${regels.length} ongecommitte wijziging(en) onder supabase/functions/.`,
    '   Groen betekent hieronder alleen: gelijk aan wat er bij jou op schijf',
    '   staat. Niet: gelijk aan wat er in de repo staat. Commit eerst, en',
    '   deploy nooit vanaf een werkboom — dat was de fout van 26-08-2026.',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// De laag eromheen — netwerk en schijf
// ---------------------------------------------------------------------------

/** Leest `.env` zonder dependency; bestaande omgevingsvariabelen winnen. */
function leesEnv() {
  const uit = { ...process.env };
  try {
    for (const regel of readFileSync(join(WORTEL, '.env'), 'utf8').split('\n')) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(regel);
      if (m && !uit[m[1]]) uit[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  } catch {
    // Geen .env is prima zolang de variabelen in de omgeving staan.
  }
  return uit;
}

/**
 * Maakt er tekst van, ook als de bundel ingepakt is.
 *
 * ⚠️ Drie pogingen en dan opgeven. ESZip zelf is niet ingepakt, maar de API mag
 *    dat onderweg wel doen en `fetch` pakt niet alles uit. Lukt geen van
 *    drieën, dan zegt `leesbaar()` dat het formaat onbekend is.
 */
function naarTekst(buffer) {
  const pogingen = [
    () => buffer,
    () => gunzipSync(buffer),
    () => brotliDecompressSync(buffer),
    () => inflateSync(buffer),
  ];

  for (const poging of pogingen) {
    try {
      const tekst = poging().toString('utf8');
      if (modulesInBundel(tekst).length > 0) return tekst;
    } catch {
      // Volgende poging.
    }
  }

  return buffer.toString('utf8');
}

async function haalBundel(ref, token, slug) {
  const antwoord = await fetch(`${API}/v1/projects/${ref}/functions/${slug}/body`, {
    headers: { Authorization: `Bearer ${token}` },
    // CLAUDE.md coderegel 14: elke externe call heeft een timeout.
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!antwoord.ok) {
    throw new Error(
      `GET functions/${slug}/body gaf HTTP ${antwoord.status}: ${(await antwoord.text()).slice(0, 300)}`,
    );
  }

  return naarTekst(Buffer.from(await antwoord.arrayBuffer()));
}

/**
 * De ongecommitte wijzigingen onder `supabase/functions/`, of een lege string.
 *
 * ⚠️ Geeft leeg terug als git er niet is of dit geen repo is. Dat is de
 *    conservatieve kant op: liever geen waarschuwing dan een script dat omvalt
 *    op een machine zonder git.
 */
/**
 * `verify_jwt` van één gedeployde functie, uit de Management API — QS8-831.
 *
 * ⚠️ Geeft terug wat de API zegt, ook als dat geen boolean is: de beslissing
 *    staat in `verifyJwtAfwijking()`, en die keurt alles behalve `true` af.
 *
 * @returns {Promise<{ gedeployd: false } | { gedeployd: true, verifyJwt: unknown }>}
 */
async function haalVerifyJwt(ref, token, slug) {
  const antwoord = await fetch(`${API}/v1/projects/${ref}/functions/${slug}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  // ⚠️ Een 404 is "niet gedeployd", en dat is iets anders dan "open": een
  //    functie die er niet is, kan niemand aanroepen. Elke andere fout werpt.
  if (antwoord.status === 404) return { gedeployd: false };

  if (!antwoord.ok) {
    throw new Error(
      `GET functions/${slug} gaf HTTP ${antwoord.status}: ${(await antwoord.text()).slice(0, 300)}`,
    );
  }

  /** @type {{ verify_jwt?: unknown }} */
  const functie = await antwoord.json();
  return { gedeployd: true, verifyJwt: functie.verify_jwt };
}

function gitStatusVanFuncties() {
  try {
    return execFileSync('git', ['status', '--porcelain', '--', 'supabase/functions'], {
      cwd: WORTEL,
      encoding: 'utf8',
      timeout: 10_000,
    });
  } catch {
    return '';
  }
}

function leesUitRepo(pad) {
  try {
    return readFileSync(join(WORTEL, 'supabase', pad), 'utf8');
  } catch {
    return null;
  }
}

async function main() {
  const env = leesEnv();
  const token = env['SUPABASE_ACCESS_TOKEN'];
  const ref = env['SUPABASE_PROJECT_REF'] ?? 'wehgocadxehottiiyvsc';

  const streng =
    process.argv.includes('--streng') || process.env['EDGE_GEDEPLOYD_STRENG'] === '1';

  const melding = tokenMelding(beoordeelOmgeving({ url: ref, sleutel: token, streng }));

  if (melding !== null) {
    console.error(melding.tekst);
    return melding.code;
  }

  console.log(`  · project    ${ref}`);

  // ⚠️ Vóór de vergelijking en niet erna. Wie de uitkomst leest zonder deze
  //    regel gezien te hebben, leest hem verkeerd.
  const waarschuwing = werkboomWaarschuwing(gitStatusVanFuncties());
  console.log(waarschuwing === null ? '  · werkboom   schoon\n' : `\n${waarschuwing}\n`);

  /** @type {Set<string>} */
  const rood = new Set();
  let onleesbaar = 0;
  const config = verifyJwtUitConfig(leesUitRepo('config.toml') ?? '');
  const mappen = readdirSync(join(WORTEL, 'supabase', 'functions'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== '_shared')
    .map((d) => d.name);

  // ⚠️ Vóór de bundels en los ervan: een functie met de goede code en
  //    `verify_jwt` uit is open voor een ongetekend token (QS8-831). Dat is
  //    erger dan een verouderde module, en het mag niet wegvallen achter een
  //    bundel die niet te lezen is.
  const jwt = await meetVerifyJwt({
    functies: FUNCTIES,
    mappen,
    config,
    haal: (slug) => haalVerifyJwt(ref, token, slug),
  });
  for (const regel of jwt.regels) console.log(regel);
  for (const slug of jwt.rood) rood.add(slug);
  console.log('');

  for (const slug of FUNCTIES) {
    const verwacht = modulesVoor(leesUitRepo, `functions/${slug}/index.ts`);
    const tekst = await haalBundel(ref, token, slug);
    const gevonden = modulesInBundel(tekst);

    if (!leesbaar(gevonden)) {
      console.log(`  ? ${slug} — de bundel is niet te lezen; formaat onbekend`);
      onleesbaar += 1;
      continue;
    }

    const { ontbreekt, onbekend } = vergelijk(verwacht, gevonden);

    // ⚠️ De inhoud erbij, en niet alleen de namen. Tot 27-08-2026 stopte de
    //    vergelijking hier en meldde dit script "gelijk aan de repo" over een
    //    bundel waarvan twee modules van een oudere commit waren. Zie
    //    `inhoudsafwijkingen()`.
    const bronnen = verwacht
      .map((pad) => ({ pad, inhoud: leesUitRepo(pad) }))
      .filter((b) => b.inhoud !== null);

    const inhoud = inhoudsafwijkingen(tekst, bronnen);

    if (ontbreekt.length === 0 && onbekend.length === 0 && inhoud.afwijkend.length === 0) {
      // ⚠️ De melding zegt precies wat er gemeten is en niet meer. Kon de inhoud
      //    niet gelezen worden, dan is "gelijk aan de repo" een bewering die dit
      //    script niet waar kan maken — en een melding die sterker is dan de
      //    meting is erger dan geen melding, want je gelooft hem.
      console.log(
        inhoud.onleesbaar
          ? `  ✓ ${slug} — ${verwacht.length} modules; namen gelijk, inhoud niet leesbaar in deze bundel`
          : `  ✓ ${slug} — ${verwacht.length} modules, naam én inhoud gelijk aan de repo`,
      );
      continue;
    }

    rood.add(slug);
    console.log(`  ✗ ${slug}`);
    for (const p of ontbreekt) console.log(`      ontbreekt in de deploy : ${p}`);
    for (const p of onbekend) console.log(`      kent de repo niet      : ${p}`);
    for (const p of inhoud.afwijkend) console.log(`      andere inhoud dan repo : ${p}`);
  }

  console.log('');

  if (onleesbaar === FUNCTIES.length) {
    console.error(
      [
        'Geen enkele bundel was te lezen. Dat is geen afwijking maar een onbekend',
        'formaat — waarschijnlijk is de ESZip-vorm veranderd. Deze controle zegt',
        'dan niets; repareer hem voordat je hem vertrouwt.',
      ].join('\n'),
    );
    return 1;
  }

  if (rood.size > 0) {
    console.error(
      [
        `edge-gedeployd: ${rood.size} van de ${FUNCTIES.length} functies draait iets anders dan de repo.`,
        '',
        'Deploy vanaf een gecommitte tak: `npm run edge:sync && npx supabase',
        'functions deploy ' + FUNCTIES.join(' ') + '`.',
      ].join('\n'),
    );
    return 1;
  }

  console.log('edge-gedeployd: wat er draait komt overeen met wat er in de repo staat.');
  return 0;
}

// ⚠️ Alleen draaien als dit bestand het startpunt is. Wordt hij geïmporteerd —
//    door de test — dan mag er geen netwerkaanroep gebeuren.
//
// ⚠️ Via `pathToFileURL` en niet met `endsWith`, want dat is het huispatroon in
//    vijf andere controlescripts. Een naamvergelijking zou bovendien ook aanslaan
//    op een bestand dat toevallig zo eindigt.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // ⚠️ `process.exitCode` en geen proces-exit: `main()` doet `await fetch` naar
  //    de Management API, en daarna crasht een exit op Windows (QS8-684, QS8-704).
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (fout) => {
      console.error(`  ✗ ${fout instanceof Error ? fout.message : 'onbekende fout'}`);
      process.exitCode = 1;
    },
  );
}
