#!/usr/bin/env node
/**
 * Knoppen in één blok staan in één `Knoppenrij` — QS8-1024, besluit van Quinten op 23-12-2026 (MC 1a, 3a).
 *
 * Drie vormen tellen. Een blok is een `View`, `Card` of `Sectie` met twee of meer knoppen als directe kinderen (`Button`, `Pictogramknop`,
 * `Deelknop`, `MeerKnop`). Zo'n blok hoort `<Knoppenrij>` te zijn, of een `View` met de gedeelde stijl `knoppenrij`
 * (`knoppen: knoppenrij` in de `StyleSheet` van het bestand). Elk ander blok is een eigen rij, en die telt. En een
 * `Field` met een losse knop eronder (alleen een `Caption` mag ertussen) telt ook: die knop hoort in `knoppen`, zodat
 * hij met de microfoon in één rij staat. En een fragment dat een component teruggeeft met twee of meer knoppen telt: die
 * knoppen komen los in het blok van de aanroeper terecht.
 *
 * ⚠️ **Een ratel, en geen verbod, zolang de schermen nog niet over zijn.** Het aantal mag alleen dalen, en het
 *    plafond zakt mee: rood bij één erbij én bij één eraf zonder dat `PLAFOND` omlaag gaat. Zelfde vorm als
 *    `regel15:controle`. Staat het plafond op nul, dan is dit gewoon de regel.
 *
 * ⚠️ **Wat als kind telt.** Een knop telt als hij rechtstreeks in het blok staat, of via een fragment, een
 *    `cond ? <A/> : <B/>` (de grootste tak, want er staat er maar één tegelijk) of een `cond && <A/>`. Een `.map()`
 *    die een knop teruggeeft telt als twee: een lijst van knoppen is een blok. Een knop dieper in een eigen `View`
 *    telt bij díé `View`, niet bij het blok erboven.
 *
 * ⚠️ **Wat hij niet ziet.** Een eigen component dat zelf twee knoppen tekent (bijvoorbeeld `Bevestiging`) telt in zijn
 *    eigen bestand, niet waar het gebruikt wordt. Een knop als prop (`acties={…}`, `knoppen={…}`) telt niet bij een
 *    blok: dat bepaalt het ontvangende component, en `Kopregel` en `Field` gebruiken de rij.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import ts from 'typescript';

import { metSchuineStrepen } from './paden.mjs';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));

export const KNOPPEN = Object.freeze(['Button', 'Pictogramknop', 'Deelknop', 'MeerKnop']);
export const BLOKKEN = Object.freeze(['View', 'Card', 'Sectie']);

/**
 * Blokken die met reden geen `Knoppenrij` zijn, als `pad#stijlnaam`. Smal bedoeld: een rij hier is een besluit, en
 * de reden staat erbij. Een sleutel die nergens meer voorkomt, laat de controle rood worden (zie `beoordeel`).
 */
export const UITZONDERINGEN = Object.freeze({
  'src/schermen/vragenlijst/vragen/Gevoel.tsx#gevoelen':
    'Een keuzelijst en geen actieblok: elke keuze is een zin en staat op volle breedte onder de vorige ("onder elkaar").',
  'src/schermen/vragenlijst/vragen/Held.tsx#heldkeuzes':
    'Een keuzelijst en geen actieblok: zes helden onder elkaar, elk op volle breedte, zoals Gevoel.',
  'src/shared/ui/DatumKeuze.tsx#maandrij':
    'Een bediening en geen knoppenblok: de maandnaam staat tussen vorige en volgende, en die twee horen aan de randen.',
  'src/schermen/groep/ToestemmingVraag.tsx#':
    'Een keuzelijst en geen actieblok: ja en nee staan onder elkaar op volle breedte, even zwaar (besluit Quinten 23-12-2026, QS8-925).',
  'src/shared/ui/ChatRegel.tsx#voet':
    'De voet van een chatbericht: de tijd staat erin, en bij je eigen bericht staat alles rechts, zoals de bel zelf.',
  'src/schermen/groep/ToestemmingVraag.tsx#':
    'Een keuzelijst en geen actieblok: ja en nee onder elkaar op volle breedte, even zwaar en niets voorgekozen (QS8-925).',
});

/** De naam van de eerste stijl van een blok: `styles.voet` en `[styles.voet, …]` geven allebei `voet`. */
export function stijlnaam(el) {
  const open = ts.isJsxElement(el) ? el.openingElement : el;
  const stijl = open.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText() === 'style');
  const waarde = stijl?.initializer;
  if (waarde === undefined || !ts.isJsxExpression(waarde) || waarde.expression === undefined) return null;
  const e = ts.isArrayLiteralExpression(waarde.expression) ? waarde.expression.elements[0] : waarde.expression;
  return e !== undefined && ts.isPropertyAccessExpression(e) ? e.name.text : null;
}

/**
 * Het aantal blokken met een eigen rij dat er nog mag staan. Alleen omlaag.
 *
 * 📏 Gemeten op 23-12-2026 (QS8-1024), na de overstap van dit issue.
 */
export const PLAFOND = 0;

function tagNaam(el) {
  const naam = ts.isJsxElement(el) ? el.openingElement.tagName : el.tagName;
  return naam.getText();
}

/** Hoeveel knoppen dit JSX-kind bijdraagt aan het blok waar het rechtstreeks in staat. */
export function knoppenIn(knoop) {
  if (knoop === undefined) return 0;
  if (ts.isParenthesizedExpression(knoop)) return knoppenIn(knoop.expression);
  if (ts.isJsxElement(knoop) || ts.isJsxSelfClosingElement(knoop)) return KNOPPEN.includes(tagNaam(knoop)) ? 1 : 0;
  if (ts.isJsxFragment(knoop)) return knoppenInBlok(knoop.children);
  if (ts.isJsxExpression(knoop)) return knoppenIn(knoop.expression);
  if (ts.isConditionalExpression(knoop)) return Math.max(knoppenIn(knoop.whenTrue), knoppenIn(knoop.whenFalse));
  if (ts.isBinaryExpression(knoop)) return knoppenIn(knoop.right);
  if (ts.isCallExpression(knoop)) return lijstVanKnoppen(knoop) ? 2 : 0;
  return 0;
}

/** Een `.map()` die een knop teruggeeft. */
function lijstVanKnoppen(aanroep) {
  if (!ts.isPropertyAccessExpression(aanroep.expression) || aanroep.expression.name.text !== 'map') return false;
  const terug = aanroep.arguments[0];
  if (terug === undefined || !(ts.isArrowFunction(terug) || ts.isFunctionExpression(terug))) return false;
  if (!ts.isBlock(terug.body)) return knoppenIn(terug.body) > 0;
  let gevonden = false;
  terug.body.forEachChild(function zoek(k) {
    if (ts.isReturnStatement(k) && knoppenIn(k.expression) > 0) gevonden = true;
    else if (!ts.isFunctionLike(k)) k.forEachChild(zoek);
  });
  return gevonden;
}

/**
 * De sleutel van een tak die een andere tak uitsluit: `{actie === 'deelnemen' ? <…/> : null}`. Twee zulke takken op
 * dezelfde linkerkant met elk een andere letterlijke waarde staan nooit tegelijk in beeld.
 */
export function uitsluitendeTak(kind) {
  if (!ts.isJsxExpression(kind) || kind.expression === undefined) return null;
  const e = kind.expression;
  if (!ts.isConditionalExpression(e) || e.whenFalse.kind !== ts.SyntaxKind.NullKeyword) return null;
  const c = e.condition;
  if (!ts.isBinaryExpression(c) || c.operatorToken.kind !== ts.SyntaxKind.EqualsEqualsEqualsToken) return null;
  return ts.isStringLiteral(c.right) ? c.left.getText() : null;
}

/** Het aantal knoppen in de kinderen van één blok; uitsluitende takken tellen samen als de grootste. */
export function knoppenInBlok(kinderen) {
  let som = 0;
  const groepen = new Map();
  for (const kind of kinderen) {
    const sleutel = uitsluitendeTak(kind);
    if (sleutel === null) som += knoppenIn(kind);
    else groepen.set(sleutel, Math.max(groepen.get(sleutel) ?? 0, knoppenIn(kind)));
  }
  for (const n of groepen.values()) som += n;
  return som;
}

function heeftAttribuut(el, namen) {
  const open = ts.isJsxElement(el) ? el.openingElement : el;
  return open.attributes.properties.some((a) => ts.isJsxAttribute(a) && namen.includes(a.name.getText()));
}

/** Een `Knoppenrij`, of een `View` met de gedeelde stijl: een rij knoppen die na een veld in `knoppen` hoort. */
function isRij(kind, stijlen, bron) {
  if (!(ts.isJsxElement(kind) || ts.isJsxSelfClosingElement(kind))) return false;
  if (tagNaam(kind) === 'Knoppenrij') return true;
  return tagNaam(kind) === 'View' && heeftGedeeldeStijl(kind, stijlen, bron);
}

/** Een kind dat tussen een veld en zijn knop mag staan zonder dat het telt: witruimte, een `Caption` of een tak daarvan. */
function isBijschrift(kind) {
  if (ts.isJsxText(kind)) return kind.getText().trim() === '';
  if (ts.isJsxSelfClosingElement(kind) || ts.isJsxElement(kind)) return tagNaam(kind) === 'Caption';
  if (!ts.isJsxExpression(kind)) return false;
  if (kind.expression === undefined) return true;
  const e = kind.expression;
  if (ts.isConditionalExpression(e)) return [e.whenTrue, e.whenFalse].every((t) => t.kind === ts.SyntaxKind.NullKeyword || isBijschriftExpr(t));
  if (ts.isBinaryExpression(e)) return isBijschriftExpr(e.right);
  return false;
}

function isBijschriftExpr(e) {
  if (ts.isParenthesizedExpression(e)) return isBijschriftExpr(e.expression);
  return (ts.isJsxSelfClosingElement(e) || ts.isJsxElement(e)) && tagNaam(e) === 'Caption';
}

/**
 * De regel van een `Field` met een losse knop of een rij knoppen eronder (QS8-1024, MC 1a): de microfoon staat dan
 * in een eigen regel onder het veld en de knoppen in de volgende, en die staan nooit in één lijn. Ze horen in
 * `knoppen`.
 */
export function veldenMetLosseKnop(kinderen, bron, stijlen = new Set()) {
  const regels = [];
  const lijst = [...kinderen];
  lijst.forEach((kind, i) => {
    if (!(ts.isJsxSelfClosingElement(kind) || ts.isJsxElement(kind)) || tagNaam(kind) !== 'Field') return;
    // Een wachtwoordveld of een veld zonder spraak heeft geen microfoon, en dan is er niets om mee uit te lijnen.
    if (heeftAttribuut(kind, ['wachtwoord', 'zonderSpraak'])) return;
    let j = i + 1;
    while (j < lijst.length && isBijschrift(lijst[j])) j += 1;
    if (j < lijst.length && (knoppenIn(lijst[j]) > 0 || isRij(lijst[j], stijlen, bron))) regels.push(bron.getLineAndCharacterOfPosition(kind.getStart(bron)).line + 1);
  });
  return regels;
}

/** De namen in de `StyleSheet`s van dit bestand die de gedeelde stijl zijn (`knoppen: knoppenrij`). */
export function gedeeldeStijlen(bron) {
  const namen = new Set();
  bron.forEachChild(function zoek(k) {
    if (ts.isPropertyAssignment(k) && ts.isIdentifier(k.initializer) && k.initializer.text === 'knoppenrij') {
      namen.add(k.name.getText(bron));
    }
    k.forEachChild(zoek);
  });
  return namen;
}

/** Draagt dit blok de gedeelde stijl: `style={knoppenrij}` of `style={styles.X}` met `X: knoppenrij`. */
function heeftGedeeldeStijl(el, stijlen, bron) {
  const open = ts.isJsxElement(el) ? el.openingElement : el;
  const stijl = open.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText(bron) === 'style');
  const waarde = stijl?.initializer;
  if (waarde === undefined || !ts.isJsxExpression(waarde) || waarde.expression === undefined) return false;
  const e = waarde.expression;
  if (ts.isIdentifier(e)) return e.text === 'knoppenrij';
  return ts.isPropertyAccessExpression(e) && stijlen.has(e.name.text);
}

/**
 * Elk blok met twee of meer knoppen buiten de gedeelde rij, als `{ pad, regel, tag, knoppen }`.
 *
 * @param {string} tekst
 * @param {string} pad
 * @param {ReadonlySet<string>} [geimporteerd]
 */
export function vindEigenRijen(tekst, pad, geimporteerd = new Set()) {
  const bron = ts.createSourceFile(pad, tekst, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const stijlen = new Set([...gedeeldeStijlen(bron), ...geimporteerd]);
  const vondsten = [];
  bron.forEachChild(function zoek(k) {
    if (ts.isJsxElement(k) && BLOKKEN.includes(tagNaam(k))) {
      const aantal = knoppenInBlok(k.children);
      if (aantal >= 2 && !heeftGedeeldeStijl(k, stijlen, bron)) {
        const regel = bron.getLineAndCharacterOfPosition(k.getStart(bron)).line + 1;
        vondsten.push({ pad, regel, tag: tagNaam(k), knoppen: aantal, sleutel: `${pad}#${stijlnaam(k) ?? ''}` });
      }
    }
    if (ts.isJsxFragment(k) && isTerugGegeven(k) && knoppenInBlok(k.children) >= 2) {
      const regel = bron.getLineAndCharacterOfPosition(k.getStart(bron)).line + 1;
      vondsten.push({ pad, regel, tag: 'fragment', knoppen: knoppenInBlok(k.children), sleutel: `${pad}#fragment:${regel}` });
    }
    if (ts.isJsxElement(k) || ts.isJsxFragment(k)) {
      for (const regel of veldenMetLosseKnop(k.children, bron, stijlen)) {
        vondsten.push({ pad, regel, tag: 'Field', knoppen: 1, sleutel: `${pad}#Field:${regel}` });
      }
    }
    k.forEachChild(zoek);
  });
  return vondsten;
}

/**
 * De gedeelde stijlen uit een stijlbestand naast het scherm (`import { styles } from './stijlen'`). Alleen relatieve
 * imports (`./stijlen`, `../stijlen`): daar wonen ze in dit project, zoals `src/schermen/vandaag/stijlen.ts`.
 */
export function stijlenUitImports(tekst, map, lees) {
  const namen = new Set();
  for (const [, doel] of tekst.matchAll(/from '(\.{1,2}\/[^']+)'/g)) {
    for (const ext of ['.ts', '.tsx']) {
      const inhoud = lees(join(map, doel + ext));
      if (inhoud === null) continue;
      const bron = ts.createSourceFile(doel + ext, inhoud, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      for (const n of gedeeldeStijlen(bron)) namen.add(n);
    }
  }
  return namen;
}

function leesOfNull(pad) {
  try {
    return readFileSync(pad, 'utf8');
  } catch {
    return null;
  }
}

/**
 * Een fragment dat een component teruggeeft: zijn knoppen komen los in het blok van de aanroeper terecht. Een fragment
 * in een prop (`knoppen={<>…</>}`) of in een ander element telt hier niet; daar beslist de ontvanger of de houder.
 */
export function isTerugGegeven(fragment) {
  let p = fragment.parent;
  while (p !== undefined && ts.isParenthesizedExpression(p)) p = p.parent;
  return p !== undefined && (ts.isReturnStatement(p) || ts.isArrowFunction(p));
}

/** Telt dit pad mee? Schermen en componenten, geen tests en niet het component zelf. */
export function teltMee(pad) {
  const schoon = metSchuineStrepen(pad);
  if (!/^(app|src)\/.*\.tsx$/.test(schoon)) return false;
  if (/\.test\.tsx$/.test(schoon)) return false;
  return schoon !== 'src/shared/ui/Knoppenrij.tsx';
}

/**
 * Rood bij meer dan het plafond, én bij minder: dan hoort het plafond mee omlaag. Rood ook bij een uitzondering die
 * niets meer uitzondert, anders blijft er een vrijbrief staan voor het volgende blok met die naam.
 *
 * @param {ReadonlyArray<{ pad: string, regel: number, tag: string, knoppen: number, sleutel: string }>} alle
 * @param {number} [plafond]
 * @param {Readonly<Record<string, string>>} [uitzonderingen]
 */
export function beoordeel(alle, plafond = PLAFOND, uitzonderingen = UITZONDERINGEN) {
  const vondsten = alle.filter((v) => !(v.sleutel in uitzonderingen));
  const gebruikt = new Set(alle.map((v) => v.sleutel));
  const loos = Object.keys(uitzonderingen).filter((k) => !gebruikt.has(k));
  const aantal = vondsten.length;
  if (loos.length > 0) return { ok: false, reden: 'loos', aantal, vondsten, loos };
  if (aantal > plafond) return { ok: false, reden: 'teveel', aantal, vondsten, loos };
  if (aantal < plafond) return { ok: false, reden: 'teruim', aantal, vondsten, loos };
  return { ok: true, reden: null, aantal, vondsten, loos };
}

function* bestanden(map) {
  for (const naam of readdirSync(map)) {
    if (naam === 'node_modules' || naam.startsWith('.')) continue;
    const vol = join(map, naam);
    if (statSync(vol).isDirectory()) yield* bestanden(vol);
    else yield vol;
  }
}

export function meet(wortel = WORTEL) {
  const vondsten = [];
  for (const deel of ['app', 'src']) {
    for (const vol of bestanden(join(wortel, deel))) {
      const pad = metSchuineStrepen(relative(wortel, vol));
      if (!teltMee(pad)) continue;
      const tekst = readFileSync(vol, 'utf8');
      vondsten.push(...vindEigenRijen(tekst, pad, stijlenUitImports(tekst, dirname(vol), leesOfNull)));
    }
  }
  return vondsten;
}

function hoofd() {
  const vondsten = meet();
  const uitslag = beoordeel(vondsten);
  if (uitslag.ok) {
    console.log(`✓ knoppenrij: ${uitslag.aantal} blokken met een eigen rij, gelijk aan het plafond (${PLAFOND}).`);
    return;
  }
  for (const v of uitslag.vondsten) {
    const wat = v.tag === 'Field' ? 'een veld met een losse knop eronder (gebruik `knoppen`)' : `<${v.tag}> met ${v.knoppen} knoppen`;
    console.error(`  ${v.pad}:${v.regel}  ${wat}`);
  }
  if (uitslag.reden === 'loos') {
    console.error(`\n✗ knoppenrij: deze uitzonderingen zonder blok: ${uitslag.loos.join(', ')}.`);
    console.error('  Haal ze uit UITZONDERINGEN in scripts/knoppenrij-controle.mjs.');
  } else if (uitslag.reden === 'teveel') {
    console.error(`\n✗ knoppenrij: ${uitslag.aantal} blokken met een eigen rij, het plafond is ${PLAFOND}.`);
    console.error('  Zet de knoppen in <Knoppenrij> uit @/shared/ui, of geef de View de stijl `knoppenrij` (QS8-1024).');
  } else {
    console.error(`\n✗ knoppenrij: ${uitslag.aantal} blokken, onder het plafond van ${PLAFOND}.`);
    console.error('  Mooi, maar zet PLAFOND in scripts/knoppenrij-controle.mjs mee omlaag, anders groeit het terug.');
  }
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) hoofd();
