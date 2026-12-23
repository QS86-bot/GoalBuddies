#!/usr/bin/env node
/**
 * kolomrechten-controle — vraagt of schrijft de app kolommen waar hij geen recht
 * op heeft, en ligt er ergens een recht dat niemand gebruikt?
 *
 * ⚠️ **Twee helften van één belofte, en de tweede is er pas sinds QS8-258.** De
 *    leeskant hieronder bestaat sinds de 0089-storing; de schrijfkant is
 *    toegevoegd nadat 0140 om precies de spiegelvorm omviel. Wat de twee
 *    gemeen hebben staat in de kop van de schrijfkant verderop.
 *
 * ⚠️ **Deze controle bestaat door een productiestoring die niemand zag, en die
 *    door twee verschillende reviewers op dezelfde dag gevonden werd.**
 *    Migratie 0089 trok de tabelbrede SELECT op `profiles` in — een groepsgenoot
 *    kon je dagritme uitlezen, en RLS kan geen kolommen beperken, dus het moest
 *    een kolomgrant worden. Correct, en getest: `policies.test.ts` toetst de
 *    lééskant uitgebreid.
 *
 *    Wat niemand toetste is dat `updateProfiel()` zijn rij terugvroeg met
 *    `.select('*')`. Een `returning *` vraagt leesrecht op élke kolom, dus vanaf
 *    0089 viel élke profielopslag om met 42501: tijdzone, week-startdag,
 *    herinneringen, taal — én `rondOnboardingAf()`, zodat niemand de onboarding
 *    kon afronden. Er was niets kapot aan de policy, niets kapot aan de grant en
 *    niets kapot aan de app. Alleen de combinatie deugde niet, en de combinatie
 *    was van niemand (onwrikbare regel 18).
 *
 * ⚠️ **De aanname die het in stand hield staat opgeschreven in een test.** Bij de
 *    0089-tests stond dat PostgREST bij `select=*` stilletjes de kolommen weglaat
 *    waar je geen recht op hebt. Dat doet hij niet: hij geeft 42501. Een
 *    aanname over gedrag van een ander systeem is geen bewijs — vandaar dat deze
 *    controle de échte grants leest en niet een verwachting.
 *
 * De regel: **elke kolom die `src/` of `app/` terugvraagt van een tabel of view,
 * moet in de SELECT-grant van `authenticated` zitten.** `select('*')` op een
 * tabel met een versmalde grant is per definitie fout.
 *
 * ⚠️ Draait tegen een opgebouwde database, want grants staan niet in de code.
 *    Zie `klokgrens-controle.mjs` voor hetzelfde patroon en dezelfde reden.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { psqlArgumenten, verbindingsmelding } from './psql.mjs';

import { metSchuineStrepen } from './paden.mjs';
import { zonderCommentaar } from './zonder-commentaar.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Het pad zoals de uitzonderingslijsten het opschrijven — altijd met `/`. */
export const bronnaam = (pad) => metSchuineStrepen(relative(WORTEL, pad));

/** De boom waar deze controle over gaat: `src/` en `app/`, zonder tests. */
export const BRONMAPPEN = ['src', 'app'];

/** Alle bronbestanden van die boom, als absolute paden. */
export const bronbestanden = () => BRONMAPPEN.flatMap((m) => bestanden(join(WORTEL, m)));

/**
 * Kolommen die wél in een `select()` staan maar geen kolom van de tabel zijn.
 *
 * PostgREST kent ingebedde bronnen (`goals(title)`) en aliassen (`naam:title`).
 * Die beoordeelt deze controle niet — ze lopen over een relatie, en dan gelden
 * de rechten van de ándere tabel. Wordt dat ooit een gat, dan is dat een eigen
 * bevinding en geen uitbreiding van deze regex.
 */
function isIngebed(kolom) {
  return kolom.includes('(') || kolom.includes(')');
}

/**
 * Splitst een selectielijst op de komma's van het bovenste niveau.
 *
 * ⚠️ **Niet `split(',')`.** Een ingebedde bron met méér dan één kolom, zoals
 *    `groups(name, zichtbaarheid, organization_id)`, viel daarmee uiteen in
 *    `groups(name`, `zichtbaarheid` en `organization_id)`: alleen de middelste
 *    leek een gewone kolom van de buitenste tabel, en dat gaf een valse melding
 *    ("geen leesrecht op `zichtbaarheid`") op een kolom van de ándere tabel. Bij
 *    twee kolommen viel dat niet op, want dan bevat elk stuk een haakje.
 */
export function splitOpBovensteNiveau(lijst) {
  const stukken = [];
  let diepte = 0;
  let begin = 0;
  for (let i = 0; i < lijst.length; i++) {
    const teken = lijst[i];
    if (teken === '(') diepte++;
    else if (teken === ')') diepte = Math.max(0, diepte - 1);
    else if (teken === ',' && diepte === 0) {
      stukken.push(lijst.slice(begin, i));
      begin = i + 1;
    }
  }
  stukken.push(lijst.slice(begin));
  return stukken;
}

/** `naam:title` → `title`; `title` → `title`. */
export function kolomNaam(stuk) {
  const schoon = stuk.trim();
  const dubbelePunt = schoon.indexOf(':');
  return dubbelePunt === -1 ? schoon : schoon.slice(dubbelePunt + 1).trim();
}

/**
 * Alle `.from('X') … .select('…')`-paren in één bestand.
 *
 * @param inhoud de bestandsinhoud — als parameter zodat deze controle te voeden
 *   is zonder de codebase te wijzigen.
 */
export function selectiesIn(pad, ruweInhoud) {
  // ⚠️⚠️ **Ook de leeskant knipt (QS8-567).** Dit is hier later bijgekomen, en
  //    de reden is een fout in mijn eigen reparatie: door de knip te importeren
  //    voor `velduitLokaal()` gold dit bestand voor de nieuwe helft van
  //    `knip:controle` als "knipt", terwijl déze helft ruw bleef lezen. Een pas
  //    op grond van een import is precies het neveneffect-in-plaats-van-
  //    eigenschap waar dat issue over gaat — nu in de reparatie zelf.
  //
  // 📏 Gemeten vóór de knip, en dit faalt **open**:
  //      "// vroeger: .from('goals')\nconst r = await q.select('secret');"
  //    gaf `{tabel: 'goals', kolommen: ['secret']}` — de tabelnaam kwam uit een
  //    comment, de kolom uit echte code, en de selectie werd tegen de grant van
  //    de verkeerde tabel gelegd.
  //
  // 📏 De reparatie kost niets: 71 selecties, oud en nieuw identiek.
  const inhoud = zonderCommentaar(ruweInhoud);
  const uit = [];
  const stukken = inhoud.split(".from('");

  for (let i = 1; i < stukken.length; i++) {
    const stuk = stukken[i];
    const eindeNaam = stuk.indexOf("'");
    if (eindeNaam === -1) continue;
    const tabel = stuk.slice(0, eindeNaam);

    // Alleen tot aan de volgende `.from(` kijken: daarna is het een andere keten.
    const venster = stuk.slice(eindeNaam);
    const select = /\.select\(\s*'([^']*)'/.exec(venster);
    if (select === null) continue;

    // ⚠️ `'*, goals!inner(owner_id)'` is een geldige selectie: een ster plús een
    //    ingebedde bron. De ster telt dan gewoon als "alle kolommen van déze
    //    tabel" — hem als kolomnaam behandelen leverde twee valse meldingen op,
    //    en een controle die valse meldingen geeft leer je te negeren.
    const delen = splitOpBovensteNiveau(select[1]).map(kolomNaam).filter((k) => k.length > 0);
    const alles = delen.includes('*');
    const kolommen = alles ? [] : delen.filter((k) => !isIngebed(k));

    uit.push({ pad, tabel, kolommen, alles });
  }

  return uit;
}

/**
 * Legt de gevraagde kolommen naast de rechten.
 *
 * @param rechten `{ [tabel]: { kolommen: string[], volledig: boolean } }`
 */
export function beoordeel(selecties, rechten) {
  const fouten = [];

  for (const s of selecties) {
    const recht = rechten[s.tabel];
    if (recht === undefined) {
      fouten.push({ ...s, reden: `\`authenticated\` heeft geen enkel leesrecht op \`${s.tabel}\`` });
      continue;
    }

    if (s.alles) {
      if (!recht.volledig) {
        fouten.push({
          ...s,
          reden:
            `\`select('*')\` op \`${s.tabel}\`, maar \`authenticated\` mag maar ` +
            `${recht.kolommen.length} van de ${recht.totaal} kolommen lezen`,
        });
      }
      continue;
    }

    const missend = s.kolommen.filter((k) => !recht.kolommen.includes(k));
    if (missend.length > 0) {
      fouten.push({ ...s, reden: `geen leesrecht op ${missend.map((k) => `\`${k}\``).join(', ')}` });
    }
  }

  return fouten;
}

// ⚠️ **`has_column_privilege()` en geen filter op `grantee` — QS8-334.**
//    Hier stond een join op `information_schema.column_privileges` met
//    `p.grantee = 'authenticated'`, en die had een gat: een recht dat via
//    `grant … to public` is uitgedeeld geldt voor élke rol, `authenticated`
//    incluis, maar staat in die view op de rij `grantee = 'PUBLIC'`. 📏 Gemeten
//    op de lokale stack: `grant update (goal_id) on public.commitments to public`
//    liet deze controle groen terwijl `has_column_privilege` `t` gaf.
//
//    Spiegelbeeld van onwrikbare regel 4: daar leest `revoke … from public, anon`
//    als "van iedereen" en houdt precies `authenticated` over; hier leest
//    `grant … to public` als onschuldig en is hij onzichtbaar. **Het effectieve
//    recht is de waarheid, niet de boekhouding erover** — en `has_column_privilege`
//    vouwt PUBLIC, rolovererving en directe grants vanzelf samen.
//
// ⚠️ De join is daarmee ook wég, en dat is geen bijzaak: zonder de
//    grantee-filter zou hij meer dan één rij per kolom kunnen opleveren en dan
//    tellen `count(*)` en `string_agg` dubbel.
export const VRAAG = `
select c.table_name,
       count(*) filter (where has_column_privilege('authenticated', format('%I.%I', c.table_schema, c.table_name)::regclass, c.column_name, 'SELECT')),
       count(*),
       coalesce(string_agg(c.column_name, ',') filter (where has_column_privilege('authenticated', format('%I.%I', c.table_schema, c.table_name)::regclass, c.column_name, 'SELECT')), '')
from information_schema.columns c
where c.table_schema = 'public'
group by c.table_name
order by c.table_name;
`;

/**
 * Zet de uitvoer van `psql -At -F'|'` om in een rechtentabel.
 *
 * ⚠️ **Splitsen op `\r?\n` en niet op `\n`, en dat is een reparatie die alleen
 *    op Windows omviel.** psql schrijft daar `\r\n` als regeleinde; een split op
 *    `\n` laat de `\r` aan het láátste veld van elke regel plakken. Dat veld is
 *    de kolomlijst, dus de laatste kolom van elke tabel werd `id\r` in plaats
 *    van `id` — en dan meldt de controle "geen leesrecht op `id`" voor élke
 *    `.select('id')` die precies die laatste kolom terugvraagt. Twaalf valse
 *    meldingen op een schema waar niets aan mankeerde. Op Linux/CI bestond het
 *    probleem niet, dus het bleef verborgen tot de stack lokaal op Windows liep.
 */
export function ontleedRechten(uitvoer) {
  const rechten = {};
  for (const regel of uitvoer.split(/\r?\n/)) {
    if (regel.trim().length === 0) continue;
    const [tabel, mag, totaal, kolommen] = regel.split('|');
    if (Number(mag) === 0) continue;
    rechten[tabel] = {
      kolommen: kolommen.split(',').filter((k) => k.length > 0),
      totaal: Number(totaal),
      volledig: Number(mag) === Number(totaal),
    };
  }
  return rechten;
}

function bestanden(dir, uit = []) {
  for (const naam of readdirSync(dir)) {
    if (naam === 'node_modules' || naam === '.git') continue;
    const pad = join(dir, naam);
    if (statSync(pad).isDirectory()) bestanden(pad, uit);
    else if (/\.tsx?$/.test(naam) && !/\.test\.tsx?$/.test(naam)) uit.push(pad);
  }
  return uit;
}


// ---------------------------------------------------------------------------
// De schrijfkant — QS8-258
// ---------------------------------------------------------------------------
//
// ⚠️ **Dit is de andere helft van dezelfde belofte, en die ontbrak.** De leeskant
//    hierboven bewaakt "vraag niets terug wat je niet mag lezen". Het spiegelbeeld
//    is "stuur niets mee wat je niet mag schrijven", en dat had geen enkele
//    controle. Migratie 0140 voegde `goals.ritme`, `weekly_goals.floor_days` en
//    `weekly_goals.ceiling_days` toe zonder ze in de INSERT-kolomgrant te zetten.
//    Omdat `doelSchema` `ritme` een default geeft, stuurt de client hem áltijd
//    mee: niet een ritme-doel brak, maar élk doel aanmaken, met 42501.
//
//    `kolomrechten:controle` bleef groen en dat was terecht — hij bewaakte de
//    ene helft. Onwrikbare regel 18 in zuivere vorm: elk onderdeel klopte, en de
//    naad was van niemand.
//
// ⚠️ **En de tweede richting hoort er gratis bij.** Een kolom die wél een grant
//    heeft en door niets geschreven wordt, is het dode hout van QS8-113 — daar
//    lag een kolom met een grant en een policy die niemand ooit kon vullen, en
//    geen enkele test kón dat zien omdat er niets kapot was (regel 18 vraag 5).
//    De controle die de ene richting kent, kent de andere er bijna gratis bij.

/**
 * Het eerste argument dat op `start` begint, met de haakjes meegeteld.
 *
 * ⚠️ **Waarom een tellertje en geen regex.** `.upsert({ … }, { onConflict: … })`
 *    heeft twee argumenten, en een objectliteraal kan zelf komma's, haakjes en
 *    strings bevatten. Een regex die op de eerste `}` of `,` stopt, knipt
 *    `{ a: f(x, y) }` doormidden en geeft dan stilzwijgend een hálve kolomlijst
 *    terug — een controle die te weinig ziet en groen blijft.
 *
 * @returns de tekst van het argument, of `null` als het niet afgesloten wordt.
 */
export function argumentNa(inhoud, start) {
  let diepte = 0;
  let aanhaling = null;

  for (let i = start; i < inhoud.length; i++) {
    const c = inhoud[i];

    if (aanhaling !== null) {
      if (c === '\\') i++;
      else if (c === aanhaling) aanhaling = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      aanhaling = c;
      continue;
    }

    if (c === '(' || c === '{' || c === '[') diepte++;
    else if (c === ')' || c === '}' || c === ']') {
      if (diepte === 0) return inhoud.slice(start, i);
      diepte--;
    } else if (c === ',' && diepte === 0) return inhoud.slice(start, i);
  }

  return null;
}

/**
 * De sleutels op het bovenste niveau van een objectliteraal, plus zijn spreads.
 *
 * Werkt net zo goed op een `z.object({ … })` als op het argument van een
 * `insert()`: allebei zijn het een accolade met `sleutel:` op diepte 1.
 *
 * @returns `{ sleutels, spreads, onbekend }`. `spreads` zijn de `...expr` die er
 *   nog ongelezen in staan; die lost `losSpreadOp()` op, of niemand. `onbekend`
 *   is alles op diepte 1 dat deze lezer níet thuis kon brengen.
 *
 * ⚠️ **`onbekend` is de belangrijkste van de drie, en hij is er pas sinds de
 *    review op PR #140.** Deze lezer gaf tot dan toe stilzwijgend mínder
 *    kolommen terug als hij een vorm niet kende, en dat is dodelijker dan geen
 *    controle: bij "dit kan ik niet lezen" word je rood en kijk je zelf, bij
 *    "minder kolommen" ben je groen en denk je dat het nagekeken is.
 *
 *    Nagespeeld met de grants van commit `693149e`:
 *    `.insert({ owner_id: u, title: t, ritme })` — een gewone ES6-verkorting —
 *    leverde `['owner_id', 'title']` op. De kolom zonder INSERT-recht was weg,
 *    de controle meldde niets, en PostgREST geeft daar 42501 op élke rij. Dat is
 *    woordelijk de storing waarvoor deze controle bestaat.
 */
export function objectSleutels(tekst) {
  const begin = tekst.indexOf('{');
  if (begin === -1) return { sleutels: [], spreads: [], onbekend: [] };

  const sleutels = [];
  const spreads = [];
  const onbekend = [];
  let diepte = 0;
  let aanhaling = null;
  let inRegel = false;
  let inBlok = false;
  let inWaarde = false;

  for (let i = begin; i < tekst.length; i++) {
    const c = tekst[i];

    if (inRegel) {
      if (c === '\n') inRegel = false;
      continue;
    }
    if (inBlok) {
      if (c === '*' && tekst[i + 1] === '/') {
        inBlok = false;
        i++;
      }
      continue;
    }
    if (aanhaling !== null) {
      if (c === '\\') i++;
      else if (c === aanhaling) aanhaling = null;
      continue;
    }

    // ⚠️ Commentaar eerst: in dit project staat er een halve alinea uitleg
    //    tússen de velden van een `z.object()`, met dubbele punten in de tekst.
    if (c === '/' && tekst[i + 1] === '/') {
      inRegel = true;
      i++;
      continue;
    }
    if (c === '/' && tekst[i + 1] === '*') {
      inBlok = true;
      i++;
      continue;
    }

    const opDiepte1 = diepte === 1 && !inWaarde;

    if (c === "'" || c === '"' || c === '`') {
      // ⚠️ **Een sleutel tussen aanhalingstekens is geen string.** Wie hier meteen
      //    de aanhalingsmodus inschakelt, slikt `'goal_id':` in zijn geheel op en
      //    ziet die kolom nooit. Dat is een controle die stilletjes minder ziet,
      //    en de rode test die dit vond stond er eerder dan de reparatie.
      if (!opDiepte1 || !/^(['"])[A-Za-z0-9_]+\1\s*:/.test(tekst.slice(i))) {
        aanhaling = c;
        continue;
      }
    }

    if (c === '{' || c === '(' || c === '[') {
      diepte++;
      continue;
    }
    if (c === '}' || c === ')' || c === ']') {
      diepte--;
      if (diepte === 0) break;
      continue;
    }

    if (diepte !== 1) continue;

    // ⚠️ **Na een sleutel niet meer kijken tot de komma.** Anders leest
    //    `note: notitie === '' ? null : notitie` óók `null` als sleutel — de
    //    tweede helft van een ternaire staat op precies dezelfde diepte. Dat gaf
    //    bij het bouwen twee kolommen die niet bestaan, en een controle die
    //    verzonnen kolommen meldt leer je uit te zetten.
    if (inWaarde) {
      if (c === ',') inWaarde = false;
      continue;
    }

    if (c === ',' || /\s/.test(c)) continue;

    const rest = tekst.slice(i);

    // `...gevalideerd.data` — een spread die hier nog ongelezen is.
    const spread = /^\.\.\.([A-Za-z0-9_.]+)/.exec(rest);
    if (spread !== null) {
      spreads.push(spread[1]);
      i += spread[0].length - 1;
      inWaarde = true;
      continue;
    }

    // `naam:`, `'naam':` of `"naam":` — een sleutel met een waarde erachter.
    const sleutel = /^(?:(['"])([A-Za-z0-9_]+)\1|([A-Za-z_][A-Za-z0-9_]*))\s*:/.exec(rest);
    if (sleutel !== null) {
      sleutels.push(sleutel[2] ?? sleutel[3]);
      i += sleutel[0].length - 1;
      inWaarde = true;
      continue;
    }

    // ⚠️ `{ owner_id, title }` — de ES6-verkorting. De naam ís hier de kolom, en
    //    hem overslaan was het gat dat de 0140-storing groen liet passeren.
    const kort = /^([A-Za-z_][A-Za-z0-9_]*)\s*(?=[,}])/.exec(rest);
    if (kort !== null) {
      sleutels.push(kort[1]);
      i += kort[0].length - 1;
      inWaarde = true;
      continue;
    }

    // ⚠️ **Alles wat hier overblijft is ongemeten, en ongemeten is niet groen.**
    //    Een berekende sleutel (`[kolom]: waarde`), een methode, een vorm die
    //    deze lezer niet kent — hem overslaan betekent een kolom minder zonder
    //    dat iemand het ziet. Hij gaat luid naar buiten en `schrijfIn()` maakt de
    //    hele schrijfactie er onleesbaar van.
    const stuk = /^[^,]{1,40}/.exec(rest);
    onbekend.push((stuk === null ? c : stuk[0]).trim());
    inWaarde = true;
  }

  return { sleutels, spreads, onbekend };
}

/**
 * De velden van elk `z.object({ … })` dat aan een `…Schema` hangt.
 *
 * ⚠️ **De Zod-schema's zijn per tabel de facto de schrijfvorm**, en dát is waarom
 *    ze meetellen: `.default()` maakt een veld verplicht *aanwezig* in de uitvoer,
 *    ook als de gebruiker het niet invulde. Precies dat maakte `ritme` een kolom
 *    die de client altijd meestuurt, en daarmee élk doel aanmaken kapot.
 *
 * ⚠️ Afgeleide schema's (`doelSchema.omit({…}).partial()`) staan er bewust niet
 *    in. Ze worden in dit project via een opgebouwd `update`-object geschreven, en
 *    dát pad leest `velduitLokaal()` al. Zou er ooit een afgeleid schema
 *    rechtstreeks in een `insert()` gespreid worden, dan is dat hier een
 *    onleesbare spread en dus een bevinding — geen stilte.
 */
export function zodSchemas(inhoud) {
  const uit = {};
  const patroon = /export const ([A-Za-z0-9_]*[Ss]chema) = z\.object\(/g;

  for (let m = patroon.exec(inhoud); m !== null; m = patroon.exec(inhoud)) {
    const arg = argumentNa(inhoud, m.index + m[0].length);
    if (arg === null) continue;

    const { sleutels, spreads, onbekend } = objectSleutels(arg);

    // ⚠️ **Een half gelezen schema is gevaarlijker dan geen schema.** Staat er
    //    `z.object({ ...basisvelden, … })` of een `.extend()` achter, dan is deze
    //    lijst te kort — en `losSpreadOp()` geeft hem dan als volledig antwoord
    //    terug, waarna `schrijfIn()` hem als volledig gelezen telt. De kolommen
    //    die de client wél meestuurt zijn dan onzichtbaar, en dat is precies de
    //    storing van 0140 opnieuw. Niet registreren is hier het luide antwoord:
    //    `losSpreadOp()` geeft dan `null` en de schrijfactie wordt onleesbaar.
    const staart = inhoud.slice(m.index + m[0].length + arg.length, m.index + m[0].length + arg.length + 40);
    if (spreads.length > 0 || onbekend.length > 0 || /^\s*\)\s*\.(extend|merge|and)\b/.test(staart)) {
      continue;
    }

    // ⚠️ Twee bestanden met dezelfde schemanaam — `afrondSchema` staat vandaag in
    //    `weekly-schemas.ts` én in `completion-schemas.ts`. De laatste in de
    //    mapvolgorde zou anders stil winnen, en dan lost een spread op naar het
    //    verkeerde schema. Botsen ze, dan bestaat de naam voor deze lezer niet.
    if (m[1] in uit) uit[m[1]] = null;
    else uit[m[1]] = sleutels;
  }

  return uit;
}

/**
 * Wat een lokale variabele als kolommen draagt.
 *
 * Twee vormen, en allebei staan ze meermaals in deze codebase:
 *
 *     const update: TablesUpdate<'goals'> = {};
 *     if (velden.title !== undefined) update.title = velden.title;
 *
 *     const rijen = gevalideerd.data.map((stap, i) => ({ goal_id: goalId, … }));
 *
 * ⚠️⚠️ **Eerst knippen, en dat is een gerepareerde valse groene (QS8-567).** De
 *    match is niet-globaal: hij pakt de **eerste** `const <naam> =` in het
 *    bestand. 📏 Gemeten met `/* voorbeeld: const velden = { onschuldig: 1 } *\/`
 *    bóven de echte declaratie — `velduitLokaal` gaf `['onschuldig']` in plaats
 *    van `['titel','notitie']`.
 *
 *    ⚠️⚠️ **Wat dit wél en níet raakt, en die grens is met opzet scherp.**
 *    `velduitLokaal()` wordt alleen vanuit `schrijfIn()` aangeroepen: dit is de
 *    **schrijf**kant. `selectiesIn()` — de leeskant — leest nog steeds ruw en is
 *    door QS8-567 niet aangeraakt.
 *
 *    En de faalvorm is in beide helften een **42501 in productie** (de
 *    0089/0140-klasse), geen stil datalek: de kolomgrant zelf is de grendel,
 *    deze controle is de pre-flight-check erop. PostgREST laat geen kolommen
 *    stilletjes weg — zie de kop van dit bestand. Een gemiste kolom is dus duur,
 *    maar het is geen gemiste privacygrens.
 *
 *    Dat staat hier omdat de eerste versie van deze kop domeinregel 7 aanhaalde
 *    (*"RLS kan geen kolommen beperken"*) en die grond aan de verkeerde helft
 *    hing. **Een reden die het verkeerde mechanisme noemt, is in dit project de
 *    dure vorm** — de volgende lezer neemt hem over.
 *
 * @returns de kolomnamen, of `null` als de variabele hier niet te lezen is.
 */
export function velduitLokaal(ruweInhoud, naam) {
  const inhoud = zonderCommentaar(ruweInhoud);
  const m = new RegExp(`\\bconst ${naam}\\b[^=\\n]*=`).exec(inhoud);
  if (m === null) return null;

  const rest = inhoud.slice(m.index + m[0].length);

  // Vorm 2: een `.map()` die een objectliteraal teruggeeft.
  const pijl = /^[^;]*?=>\s*\(\s*\{/.exec(rest);
  if (pijl !== null) {
    const { sleutels, spreads, onbekend } = objectSleutels(rest.slice(pijl[0].length - 1));
    return spreads.length > 0 || onbekend.length > 0 ? null : sleutels;
  }

  // Vorm 1: een (meestal leeg) beginobject plus losse toewijzingen.
  if (!/^\s*\{/.test(rest)) return null;

  const uit = new Set(objectSleutels(rest).sleutels);
  const toewijzing = new RegExp(`\\b${naam}\\.([A-Za-z0-9_]+)\\s*=(?!=)`, 'g');
  for (let a = toewijzing.exec(inhoud); a !== null; a = toewijzing.exec(inhoud)) uit.add(a[1]);

  return [...uit];
}

/**
 * Waar een spread vandaan komt, als dat te zeggen is.
 *
 * `...gevalideerd.data`, waar `const gevalideerd = doelSchema.safeParse(…)` staat,
 * is de velden van `doelSchema`. `...m` in een `map()` is dat niet, en dan is het
 * antwoord `null` — ongemeten, en dat is iets anders dan leeg.
 */
export function losSpreadOp(inhoud, spread, schemas) {
  const punt = spread.indexOf('.');
  if (punt === -1 || spread.slice(punt) !== '.data') return null;

  const naam = spread.slice(0, punt);
  const m = new RegExp(`\\bconst ${naam}\\b[^=\\n]*=\\s*([A-Za-z0-9_]+)\\.safeParse\\b`).exec(inhoud);
  if (m === null) return null;

  return schemas[m[1]] ?? null;
}

/**
 * Welke rechten een schrijfactie nodig heeft.
 *
 * ⚠️ **Een upsert is niet altijd INSERT plús UPDATE, en dat is hier geen
 *    haarkloverij.** `on conflict do update` eist het UPDATE-recht al bij het
 *    plannen, óók als er geen conflict is; `do nothing` heeft het niet nodig.
 *    PostgREST kiest daartussen op `ignoreDuplicates`. Migratie 0118 leunt op
 *    precies dat verschil — zolang `koppelDoelAanGroep()` een gewone upsert was,
 *    hield een inert UPDATE-recht een werkende knop overeind. Zou deze functie
 *    dat onderscheid niet kennen, dan meldt ze daar een gat dat er niet is, en
 *    een controle met vals alarm zet je uit.
 */
export function rechtenVoor(soort, opties) {
  if (soort === 'insert') return ['INSERT'];
  if (soort === 'update') return ['UPDATE'];
  return /ignoreDuplicates\s*:\s*true/.test(opties ?? '') ? ['INSERT'] : ['INSERT', 'UPDATE'];
}

/**
 * Alle `.from('X') … .insert(/.update(/.upsert(`-paren in één bestand.
 *
 * @param schemas de uitkomst van `zodSchemas()` over het hele project — een
 *   schema staat vrijwel nooit in het bestand dat het gebruikt.
 */
export function schrijfIn(pad, inhoud, schemas = {}) {
  const uit = [];
  const stukken = inhoud.split(".from('");

  for (let i = 1; i < stukken.length; i++) {
    const stuk = stukken[i];
    const eindeNaam = stuk.indexOf("'");
    if (eindeNaam === -1) continue;
    const tabel = stuk.slice(0, eindeNaam);

    // Alleen tot aan de volgende `.from(` kijken: daarna is het een andere keten.
    const venster = stuk.slice(eindeNaam);
    const aanroep = /\.(insert|update|upsert)\(/.exec(venster);
    if (aanroep === null) continue;

    const soort = aanroep[1];
    const na = aanroep.index + aanroep[0].length;
    const arg = argumentNa(venster, na);

    // ⚠️ **Alleen een tweede argument lezen als er daadwerkelijk een komma stond.**
    //    Eindigde het eerste argument op `)`, dan begint het lezen ánders ná de
    //    sluithaak en loopt het door tot de volgende keten — en vindt daar
    //    misschien een `ignoreDuplicates: true` die bij een héél andere aanroep
    //    hoort. `rechtenVoor()` laat dan het UPDATE-recht vallen en een
    //    ontbrekende kolomgrant blijft onbesproken.
    const opties =
      arg !== null && venster[na + arg.length] === ','
        ? argumentNa(venster, na + arg.length + 1)
        : null;
    const gemeen = { pad, tabel, soort, rechten: rechtenVoor(soort, opties) };

    if (arg === null) {
      uit.push({ ...gemeen, kolommen: null, reden: 'het argument is niet af te lezen' });
      continue;
    }

    // ⚠️ `insert([{ … }, { … }])` — een bulk-insert. `objectSleutels()` leest
    //    alleen het eerste object en zou de rest stil laten vallen. Vandaag komt
    //    deze vorm niet voor (alles loopt via `.map()`); komt hij er, dan is dit
    //    een luide melding en geen halve kolomlijst.
    if (/^\s*\[/.test(arg)) {
      uit.push({ ...gemeen, kolommen: null, reden: 'een lijst van objecten is hier niet te lezen' });
      continue;
    }

    // Een kale naam: een variabele die elders in het bestand opgebouwd wordt.
    const kaal = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(arg);
    if (kaal !== null) {
      const kolommen = velduitLokaal(inhoud, kaal[1]);
      uit.push(
        kolommen === null
          ? { ...gemeen, kolommen: null, reden: `\`${kaal[1]}\` is hier niet te lezen` }
          : { ...gemeen, kolommen },
      );
      continue;
    }

    const { sleutels, spreads, onbekend } = objectSleutels(arg);

    if (onbekend.length > 0) {
      uit.push({
        ...gemeen,
        kolommen: null,
        reden: `\`${onbekend[0]}\` is een vorm die deze lezer niet kent`,
      });
      continue;
    }
    if (sleutels.length === 0 && spreads.length === 0) {
      uit.push({ ...gemeen, kolommen: null, reden: 'geen objectliteraal' });
      continue;
    }

    const kolommen = [...sleutels];
    let onleesbaar = null;
    for (const spread of spreads) {
      const velden = losSpreadOp(inhoud, spread, schemas);
      if (velden === null) onleesbaar = spread;
      else kolommen.push(...velden);
    }

    uit.push(
      onleesbaar === null
        ? { ...gemeen, kolommen: [...new Set(kolommen)] }
        : { ...gemeen, kolommen: null, reden: `\`...${onleesbaar}\` is hier niet te lezen` },
    );
  }

  return uit;
}

// ⚠️ Zelfde omzetting als bij `VRAAG` hierboven, en om dezelfde reden (QS8-334).
export const SCHRIJFVRAAG = `
select c.table_name,
       pr.privilege_type,
       count(*),
       count(*) filter (where has_column_privilege('authenticated', format('%I.%I', c.table_schema, c.table_name)::regclass, c.column_name, pr.privilege_type)),
       coalesce(string_agg(c.column_name, ',') filter (where has_column_privilege('authenticated', format('%I.%I', c.table_schema, c.table_name)::regclass, c.column_name, pr.privilege_type)), '')
from information_schema.columns c
cross join (values ('INSERT'), ('UPDATE')) as pr(privilege_type)
where c.table_schema = 'public'
group by c.table_name, pr.privilege_type
order by c.table_name, pr.privilege_type;
`;

/**
 * Zet de uitvoer van `psql -At` om in `{ tabel: { INSERT: …, UPDATE: … } }`.
 *
 * ⚠️ **Een tabel zonder enige grant staat er wél in, met een lege kolomlijst.**
 *    Dat is het verschil tussen "hier mag niemand schrijven" (dan is een
 *    schrijfactie een bevinding) en "deze tabel bestaat niet" (ook een
 *    bevinding, maar een andere: een typefout in de tabelnaam). De leeskant
 *    hierboven gooit lege rechten juist weg — die heeft dat onderscheid niet
 *    nodig, want daar is "geen enkel recht" al de melding.
 */
export function ontleedSchrijfrechten(uitvoer) {
  const uit = {};
  for (const regel of uitvoer.split('\n')) {
    if (regel.trim().length === 0) continue;
    const [tabel, soort, totaal, mag, kolommen] = regel.split('|');

    // ⚠️ **Een halve regel is een fout en geen lege grant.** Zonder deze worp
    //    valt `kolommen.split()` om met een TypeError, en die wordt in `hoofd()`
    //    opgevangen door de tak die "geen database" meldt — dan noemt de poort
    //    een kapotte uitlezing *ongemeten* in plaats van rood. Dezelfde val als
    //    waar `beoordeel()` in `poort.mjs` voor gebouwd is.
    if (kolommen === undefined) {
      throw new Error(`onleesbare regel uit information_schema: ${JSON.stringify(regel)}`);
    }

    uit[tabel] ??= {};
    uit[tabel][soort] = {
      kolommen: kolommen.split(',').filter((k) => k.length > 0),
      totaal: Number(totaal),
      // Een tabelbrede grant: élke kolom mag, dus ook elke kolom die er morgen
      // bij komt. Daar is een nieuwe kolom vanzelf schrijfbaar en valt er niets
      // te bewaken — dat is de grens die deze controle bruikbaar houdt.
      breed: Number(mag) === Number(totaal),
    };
  }
  return uit;
}

/**
 * De databasefuncties die naar een tabel schrijven, per `tabel|soort` — QS8-573.
 *
 * ⚠️⚠️ **Waarom deze vraag bestaat.** De schrijfkant hierboven leest `src/` en
 *    `app/`, en dat is de clienthelft van een systeem waarvan de andere helft in
 *    de database zit. Zonder deze vraag zegt de controle *"niets schrijft naar
 *    deze tabel"* en maakt de lezer daarvan *"niemand gebruikt dit"*. 📏 Bij
 *    `group_members` UPDATE klopte die melding en was die conclusie tóch fout:
 *    het intrekken van de grant maakte 21 tests in zeven bestanden rood, omdat
 *    0102, 0187 en de audittrigger juist vóór dat pad gebouwd zijn.
 *
 * ⚠️⚠️ **`code_zonder_commentaar()` eromheen, en dat is de grendel en geen
 *    nettigheid.** `prosrc` bevat het commentaar, en dit project schrijft veel
 *    commentaar. Een regel als *"we schrijven hier bewust NIET naar
 *    `group_members`"* zou zonder die knip als schrijver tellen — en dan zegt
 *    deze vraag "de database schrijft hier" waar dat niet zo is, en praat hij
 *    de lezer van een échte dode grant af. Dezelfde klasse die
 *    `dagplafondvenster_bewaking()` op zijn eigen invoer trof (QS8-558, 0292),
 *    en die functie komt uit diezelfde reparatie.
 *
 * ⚠️ **`as materialized` is niet cosmetisch.** Zonder dat woord voert Postgres
 *    de CTE per join-poging opnieuw uit, en `code_zonder_commentaar()` is een
 *    plpgsql-scanner die per teken loopt. 📏 Gemeten: mét `materialized` **11 s**
 *    voor alle tabellen; zonder liep dezelfde vraag na twee minuten nog.
 *
 * ⚠️ **`\M` sluit de tabelnaam af**, anders telt `update groups` ook als
 *    schrijver van `group_members`. De `(public\.)?` ervoor dekt beide
 *    schrijfwijzen, en `(only\s+)?` de vorm die een `update only` gebruikt.
 */
export const SCHRIJVERVRAAG = String.raw`
with schoon as materialized (
  select p.proname, public.code_zonder_commentaar(p.prosrc) as code
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
),
paren as (
  select c.relname as tabel, s.soort
    from pg_class c
   cross join (values ('INSERT'), ('UPDATE')) as s(soort)
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
)
select p.tabel, p.soort,
       coalesce(string_agg(distinct f.proname, ',' order by f.proname), '')
  from paren p
  left join schoon f on f.code ~* (
    case p.soort
      when 'INSERT' then 'insert\s+into\s+(public\.)?' || p.tabel || '\M'
      else 'update\s+(only\s+)?(public\.)?' || p.tabel || '\M'
    end)
 group by p.tabel, p.soort
 order by p.tabel, p.soort;
`;

/**
 * Zet de uitvoer van `SCHRIJVERVRAAG` om in `{ 'tabel|soort': ['fn', …] }`.
 *
 * ⚠️ Een paar zonder schrijvers krijgt een **lege lijst** en ontbreekt niet. Dat
 *    is hetzelfde onderscheid dat `ontleedSchrijfrechten()` maakt: "hier schrijft
 *    niemand" is een antwoord, "deze tabel kennen we niet" is er geen. De tak in
 *    `beoordeelSchrijven()` leunt erop — een ontbrekende sleutel betekent daar
 *    *niet gemeten* en een lege lijst *gemeten en niemand*.
 */
export function ontleedSchrijvers(uitvoer) {
  /** @type {Record<string, string[] | undefined>} */
  const uit = {};
  for (const regel of uitvoer.split('\n')) {
    if (regel.trim().length === 0) continue;
    const [tabel, soort, functies] = regel.split('|');
    if (functies === undefined) {
      throw new Error(`onleesbare regel uit SCHRIJVERVRAAG: ${JSON.stringify(regel)}`);
    }
    uit[`${tabel}|${soort}`] = functies.split(',').filter((f) => f.length > 0);
  }
  return uit;
}

/**
 * De melding voor een paar waar geen enkel pad in `src/` of `app/` naar schrijft.
 *
 * ⚠️ Drie uitkomsten en niet twee, en die derde is het verschil tussen *gemeten*
 *    en *ongemeten*: zonder database is er geen antwoord op de tegenvraag, en
 *    dan hoort de melding dat te zeggen in plaats van te doen alsof er niemand
 *    schrijft.
 */
export function geenClientSchrijver(schrijvers, sleutel) {
  const fns = schrijvers[sleutel];
  if (fns === undefined) {
    return {
      reden: 'niets in `src/` of `app/` schrijft naar deze tabel (de database is niet bevraagd)',
      dbSchrijvers: null,
    };
  }
  if (fns.length === 0) {
    return {
      reden: 'niets in `src/` of `app/` schrijft naar deze tabel, en geen enkele databasefunctie ook',
      dbSchrijvers: [],
    };
  }
  return {
    reden:
      'niets in `src/` of `app/` schrijft naar deze tabel, maar ' +
      `${fns.length} databasefunctie(s) wél`,
    dbSchrijvers: fns,
  };
}

/**
 * Boekt wat één actie schrijft, per `tabel|recht`.
 *
 * ⚠️ Staat los omdat de lus over de kolommen anders vier niveaus diep zit
 *    (coderegel 15, QS8-291). `kolommen === null` betekent "we weten niet
 *    welke", en dan is de boeking voor dat recht niet meer volledig.
 */
function boekActie(geschreven, a) {
  for (const recht of a.rechten) {
    const sleutel = `${a.tabel}|${recht}`;
    geschreven[sleutel] ??= { kolommen: new Set(), volledig: true, blinde: [] };
    if (a.kolommen === null) {
      geschreven[sleutel].volledig = false;
      // ⚠️ **Wélk pad onleesbaar is, hoort hier bewaard te worden — QS8-483.**
      //    Zonder deze regel weet de tak verderop alleen *dát* er een blind pad
      //    is en kan hij zijn melding niet onderbouwen. Een melding die zegt
      //    "deze kolom is niet beoordeeld" zonder te zeggen waardoor, stuurt de
      //    lezer naar de grant in plaats van naar het pad.
      geschreven[sleutel].blinde.push({ pad: a.pad, reden: a.reden });
    } else for (const k of a.kolommen) geschreven[sleutel].kolommen.add(k);
  }
}

/**
 * Boekt de kolommen van één paar die geen léésbaar schrijfpad zetten — QS8-483.
 *
 * ⚠️ Staat los om dezelfde reden als `boekActie()`: de `if` erin zou de lus in
 *    `beoordeelSchrijven()` op vier niveaus brengen (coderegel 15, `max-depth`).
 */
function boekOnbeoordeeld(onbeoordeeld, { tabel, soort, r, g }) {
  const kolommen = r.kolommen.filter((k) => !g.kolommen.has(k));
  if (kolommen.length > 0) onbeoordeeld.push({ tabel, soort, kolommen, paden: g.blinde });
}

/**
 * Legt de geschreven kolommen naast de schrijfrechten, in beide richtingen.
 *
 * @returns `{ ontbrekend, ongeschreven, onleesbaar, ongemeten }` — een kolom die
 *   geschreven wordt zonder recht (de storing van 0140), een kolom met een recht
 *   dat niemand gebruikt (het dode hout van QS8-113), een schrijfactie die hier
 *   niet te lezen was, en de `tabel|recht`-paren waarover niets te zeggen viel.
 *
 * ⚠️ **Die vierde is er sinds de review op PR #140 en hij is niet cosmetisch.**
 *    `ongeschreven` zwijgt om drie verschillende redenen: de grant is tabelbreed,
 *    er is geen grant, of één schrijfpad is onleesbaar. Zonder `ongemeten` leest
 *    `verlopenRegels()` alle drie als "wordt geschreven — haal de uitzondering
 *    weg". Nagespeeld: één onleesbare insert op `chat_messages` was genoeg om
 *    élke uitzondering als verlopen te melden, inclusief de opdracht de rij voor
 *    `chat_messages.system_event` te verwijderen — de kolom die CLAUDE.md met
 *    drie sloten bewaakt. **Een rode grendel die je vertelt een grendel te
 *    slopen, is erger dan geen grendel.**
 */
export function beoordeelSchrijven({ acties, rechten, schrijvers = {} }) {
  const ontbrekend = [];
  const onleesbaar = [];

  /** Per `tabel|recht`: wat er ergens geschreven wordt, en of dat compleet is. */
  const geschreven = {};

  for (const a of acties) {
    boekActie(geschreven, a);

    if (a.kolommen === null) {
      onleesbaar.push({ pad: a.pad, tabel: a.tabel, soort: a.soort, reden: a.reden });
      continue;
    }

    const per = rechten[a.tabel];
    if (per === undefined) {
      ontbrekend.push({ ...a, reden: `\`${a.tabel}\` bestaat niet in \`public\`` });
      continue;
    }

    for (const soort of a.rechten) {
      const r = per[soort];
      if (r === undefined || r.kolommen.length === 0) {
        ontbrekend.push({
          ...a,
          reden: `\`authenticated\` heeft geen enkel ${soort}-recht op \`${a.tabel}\``,
        });
        continue;
      }
      if (r.breed) continue;

      const missend = a.kolommen.filter((k) => !r.kolommen.includes(k));
      if (missend.length > 0) {
        ontbrekend.push({
          ...a,
          reden:
            `geen ${soort}-recht op ${missend.map((k) => `\`${k}\``).join(', ')} van ` +
            `\`${a.tabel}\` — PostgREST geeft hier 42501`,
        });
      }
    }
  }

  // ⚠️ **De andere richting: een grant die niemand gebruikt.** Alleen op een
  //    versmalde grant, want daar ís elke kolom een besluit geweest. Op een
  //    tabelbrede grant zou dit `id`, `created_at` en elke triggerkolom melden,
  //    en een controle die alles meldt leer je te negeren.
  const ongeschreven = [];
  /**
   * ⚠️ De annotatie is er voor `tsc`: zonder haar leidt hij uit `{}` een type af
   *    waarop géén sleutel bestaat, en elke toets die `ongemeten['tabel|soort']`
   *    leest wordt `TS7053`. Dezelfde reparatie als bij `REDENEN` in
   *    `proefcode-controle.mjs` (QS8-542).
   *
   * @type {Record<string, string | undefined>}
   */
  const ongemeten = {};
  const zonderAanroeper = [];

  /** Élk `tabel|soort`-paar met een tabelbrede grant — QS8-592. */
  const tabelbreed = [];

  /**
   * Kolommen met een grant die géén leesbaar schrijfpad zet, op een paar waar
   * één pad onleesbaar is — QS8-483.
   *
   * ⚠️ **Dit is nadrukkelijk iets anders dan `ongeschreven`.** Daar is gemeten
   *    dat niets de kolom schrijft; hier is gemeten dat niets wat te lézen is
   *    hem schrijft. Het blinde pad kan hem wél zetten. "Dood hout" beweren
   *    over een kolom die je niet gemeten hebt, is de fout waar QS8-349 al eens
   *    op viel — vandaar een eigen lijst met een eigen, gedempte melding.
   */
  const onbeoordeeld = [];

  for (const [tabel, per] of Object.entries(rechten)) {
    for (const [soort, r] of Object.entries(per)) {
      const sleutel = `${tabel}|${soort}`;

      // ⚠️⚠️ **Élke tabelbrede grant, en niet alleen die zonder schrijfpad —
      //    QS8-592.** Hier stond `r.breed && geschreven[sleutel] === undefined`,
      //    en dat is de omgekeerde volgorde van het risico: de controle meldde
      //    een tabelbrede grant alléén op een tabel die de app niet gebruikt, en
      //    zweeg zodra er wél naartoe geschreven werd.
      //
      //    📏 Gemeten op 22-09-2026 door deze functie te voeden met één
      //    tabelbrede INSERT-grant op `points_ledger`: mét een schrijver in
      //    `src/` gaf hij **nul** bevindingen, zonder schrijver één.
      if (r.breed) {
        tabelbreed.push({ tabel, soort, geschreven: geschreven[sleutel] !== undefined });
        ongemeten[sleutel] = 'de grant is tabelbreed';

        // ⚠️ **Een tabelbrede grant is niet per kolom te beoordelen en dus ook
        //    niet per kolom te registreren:** hij dekt élke kolom die de tabel
        //    ooit krijgt. Een registerrij kan hem daarom niet afdekken, en de
        //    bevinding wordt met opzet ook gemeld als het paar geregistreerd is.
        //    📏 De controle zweeg hier ooit het hardst bij de ergste fout:
        //    `grant insert on points_ledger to authenticated` gaf geen melding.
        //
        // ⚠️ En hierna wordt de kolomvergelijking voor dit paar overgeslagen
        //    (`if (r.breed) continue;` in de lus hierboven), dus er is geen
        //    tweede net: meldt deze tak niets, dan meldt niets iets.
        continue;
      }
      if (r.kolommen.length === 0) {
        ongemeten[sleutel] = 'er is geen kolomgrant';
        continue;
      }

      const g = geschreven[sleutel];
      if (g === undefined) {
        // ⚠️⚠️ **Dit is een bevinding en niet een overslag, en dat is de
        //    reparatie van QS8-349.** Hier stond alleen
        //    `ongemeten[sleutel] = 'niets schrijft naar deze tabel'`, en
        //    `ongemeten` wordt niet gemeld. Deze controle bestaat om een grant te
        //    vinden die niemand gebruikt, en zweeg dus precies over de zuiverste
        //    vorm ervan: er ís een kolomgrant, en er is helemaal geen schrijfpad.
        //
        //    📏 Gemeten toen `chat_messages_update` nog bestond: de tien
        //    UPDATE-kolomgrants terug, `meldingen()` gaf `[]`. Dat recht heeft
        //    vier maanden gestaan zonder aanroeper en is uiteindelijk door een
        //    mens gevonden die het schema las (QS8-327).
        //
        // ⚠️ `ongemeten` houdt zijn regel, want `verlopenRegels()` leest hem: een
        //    uitzondering op een tabel zonder schrijfpad is níét verlopen maar
        //    ongemeten, en de opdracht blijft "herzie hem" in plaats van "haal
        //    hem weg". Dat onderscheid is de reparatie van de review op PR #140
        //    en die blijft staan.
        // ⚠️⚠️ **De tegenvraag, en niet alleen de constatering — QS8-573.**
        //    Tot hier stond er één zin: *niets in `src/` of `app/` schrijft naar
        //    deze tabel*. Die klopt, en de lezer maakt er *"niemand gebruikt
        //    dit"* van. 📏 Gemeten op stand 0294: van de **13** paren die deze
        //    tak bereiken hebben er **9** wél een schrijver in de database. Voor
        //    die negen was de oude melding waar en de conclusie onjuist.
        const tegen = geenClientSchrijver(schrijvers, sleutel);
        ongemeten[sleutel] = tegen.reden;
        zonderAanroeper.push({ tabel, soort, kolommen: r.kolommen, dbSchrijvers: tegen.dbSchrijvers });
        continue;
      }
      if (!g.volledig) {
        // ⚠️ `ongemeten` blijft staan, en dat is geen restant — QS8-483.
        //    `verlopenRegels()` leest hem: een uitzondering op een paar met een
        //    blind pad is **niet verlopen** maar ongemeten, en de opdracht
        //    blijft "herzie hem". Dat is de reparatie van de review op PR #140.
        ongemeten[sleutel] = 'één schrijfpad naar deze tabel is niet te lezen';
        boekOnbeoordeeld(onbeoordeeld, { tabel, soort, r, g });
        continue;
      }

      const dood = r.kolommen.filter((k) => !g.kolommen.has(k));
      if (dood.length > 0) ongeschreven.push({ tabel, soort, kolommen: dood });
    }
  }

  return {
    ontbrekend, ongeschreven, onleesbaar, ongemeten, zonderAanroeper, onbeoordeeld, tabelbreed,
  };
}

// ---------------------------------------------------------------------------
// Wat er vandaag bewust anders is
// ---------------------------------------------------------------------------
//
// ⚠️ **Twee lijsten, en allebei kloppen ze in twee richtingen.** Een uitzondering
//    die er niet meer toe doet is een leugen in een grendel: hij zegt "dit is
//    beoordeeld" over een toestand die niet meer bestaat. Daarom is een regel die
//    geen bevinding meer is óók rood — dezelfde vorm als `NOG_NIET_AANGESLOTEN`
//    in `catalogus-controle.mjs`.

/**
 * Kolommen met een grant die geen enkel schrijfpad in `src/` of `app/` gebruikt.
 *
 * Elke regel draagt de reden waarom dat vandaag klopt. Staat er geen reden, dan
 * is het dode hout van QS8-113 en hoort de grant weg of het scherm erbij.
 */
export const GEEN_SCHRIJFPAD = [
  {
    tabel: 'daily_moves',
    soort: 'INSERT',
    kolom: 'visibility',
    reden:
      'sinds 0372 (QS8-956) leidt `bewaak_dagzet_groep()` de waarde af en stuurt de app haar niet meer mee. De grant ' +
      'blijft zolang een oude, nog openstaande versie van de app haar wel stuurt; zonder grant weigert die hele rij.',
  },
  {
    tabel: 'chat_messages',
    soort: 'INSERT',
    kolom: 'system_event',
    reden:
      'de grant is inert: `chat_messages_insert` weigert sinds 0071 elke rij van ' +
      'een client met een `system_event`. Systeemberichten komen uitsluitend uit ' +
      '`plaats_systeembericht()`. Opruimen hoort bij een 0118-achtige ronde.',
  },
  {
    tabel: 'commitments',
    soort: 'UPDATE',
    kolom: 'body',
    reden:
      '0057 geeft de eigenaar met zoveel woorden het recht zijn tekst bij te ' +
      'werken zolang de status `set` is; het scherm dat dat doet bestaat nog niet.',
  },
  {
    tabel: 'commitments',
    soort: 'UPDATE',
    kolom: 'image_url',
    reden: 'idem — zelfde grant, zelfde zin in 0057.',
  },
  {
    tabel: 'profiles',
    soort: 'UPDATE',
    kolom: 'notify_group_digest',
    reden:
      'QS8-755: de opt-in voor de groepsdagmelding. De schakelaar in het scherm komt in een ' +
      'vervolgissue, samen met het moment waarop Quinten `groepsdigest_aan()` aanzet; de functie ' +
      'staat tot dan uit, dus een schakelaar zou liegen. `meldingsoortVelden()` is de ene ' +
      'schrijver die dan komt.',
  },
  {
    tabel: 'groups',
    soort: 'UPDATE',
    kolom: 'icon',
    reden: '0019 geeft het recht; het groepsinstellingenscherm raakt het icoon nog niet aan.',
  },
  /*
   * ⚠️⚠️ **Hier stond `groups.tz`, en die rij hield een gat open** (QS8-355). De
   *    reden luidde: *"0123 wijst erop dat een beheerder via deze grant de
   *    tijdzone van de groep kan verzetten. Zolang geen scherm hem gebruikt, is
   *    het een recht zonder pad."*
   *
   *    Het gevolg stond er dus al in — alleen de conclusie ontbrak. "Zolang geen
   *    scherm hem gebruikt" beschrijft wat de client vandaag dóet en niet wat hem
   *    tegenhoudt, en dat is precies de vorm die QS8-352 duur maakte. 📏 Eén
   *    PATCH van een beheerder zette `tz` op `Pacific/Kiritimati` en
   *    `groepsdatum()` sprong een dag vooruit — de weekgrens van élk lid.
   *
   *    Migratie 0202 haalt het recht weg en pint de kolom in
   *    `guard_group_update()`. De rij hoeft hier dus niet herschreven te worden;
   *    hij hoort weg, want er is geen recht meer om uit te leggen.
   */
  {
    tabel: 'weekly_goals',
    soort: 'INSERT',
    kolom: 'ai_generated',
    reden:
      'herkomst wordt bij een weekdoel niet door de client gezet — zie de kop van ' +
      '`mijlpalen.ts`. Bij `weekly_plan_steps` wél, en daar staat het recht dus terecht.',
  },
  /*
   * ⚠️⚠️ **Hier stonden `points_floor` en `points_ceiling`, en die twee rijen
   *    hielden een gat open** (QS8-352). De reden luidde: *"de puntenwaarden
   *    komen uit domeinregel 10 en staan als default op de kolom. Dat de client
   *    ze mág overschrijven is een oud recht en geen pad."*
   *
   *    Dat is precies de vorm waar `GEEN_AANROEPER` hierboven voor waarschuwt:
   *    **de reden noemde de gewoonte en niet de grendel.** Er wás geen grendel.
   *    📏 Gemeten met echte JWT's: een weekdoel met `points_ceiling=5`, een
   *    voltooiing, een goedkeuring door een buddy — en `points_ledger` boekte
   *    `delta=5` waar domeinregel 10 er twee voorschrijft.
   *
   *    QS8-349 herschreef de twee rijen tot een expliciete niet-grendel, met de
   *    zin *"blijft hier alleen staan zodat de controle groen is tot QS8-352 de
   *    grant intrekt"*. Migratie 0195 heeft dat gedaan, dus de rijen zijn weg —
   *    er is geen recht meer om uit te zonderen.
   *
   *    ⚠️⚠️ En de herkomst is niet "een default die erin sloop". 📏 `0001`
   *    deelt geen enkel recht uit; `0043` schreef de drie puntenkolommen met
   *    naam in een kolomgrant, en `0044` — zelf de nakomer op een
   *    security-review van 0043 — haalde alleen `points_miss` eruit met als
   *    motivering dat "0 t/m 5 begrensde variatie in je eigen nadeel" is. Dat
   *    is omgekeerd. Deze uitzonderingsregel van 01-09-2026 was een afgeleide
   *    van díe zin, drie weken later.
   *
   *    Dezelfde formulering hield eerder `chat_messages_update` overeind
   *    (QS8-327) — wie hier een rij toevoegt, schrijve op wat het schrijven
   *    tégenhoudt en niet wie het vandaag laat.
   */
];

/**
 * Schrijfacties waarvan de kolommen hier niet te lezen zijn.
 *
 * ⚠️ **Ongemeten is niet groen, en dat is de hele reden dat deze lijst bestaat.**
 *    Een schrijfactie die deze controle niet kan lezen, telt niet mee in béide
 *    richtingen: hij kan een ontbrekend recht verbergen, en hij zet de
 *    dode-hout-melding voor die tabel uit. Dat mag, maar het moet opgeschreven
 *    staan — anders groeit het stil door tot de controle nog maar over de helft
 *    van de codebase iets zegt.
 */
/**
 * Tabellen waar `authenticated` een kolomgrant heeft en niets in `src/` of `app/`
 * naartoe schrijft — QS8-349.
 *
 * ⚠️ **Waarom deze lijst bestaat.** Tot 08-09-2026 zweeg deze controle over
 *    precies deze klasse: geen schrijfpad ⇒ `ongemeten` ⇒ geen melding. Dat is
 *    het mechanisme waardoor `chat_messages_update` vier maanden bleef staan met
 *    tien kolomgrants en nul aanroepers (QS8-327). Een grant die niemand gebruikt
 *    is de bevinding waar dit script voor bestaat, en de vorm zonder énig
 *    schrijfpad was er onzichtbaar in.
 *
 * ⚠️ **De reden noemt de grendel en niet de gewoonte.** "Dat doet een RPC" is
 *    geen reden; "de policy weigert élke rij van een client, het schrijven
 *    gebeurt in `meld()`" wel. Het verschil is of het recht dicht is of alleen
 *    ongebruikt — en dat is precies wat QS8-327 duur maakte.
 *
 * ⚠️ **Elf van deze achttien zijn inert** omdat hun policy `false` draagt. De
 *    overige zeven staan wél open voor een rechtstreeks verzoek en zijn dus
 *    dezelfde klasse als QS8-327; die staan als **QS8-351** en dragen dat hier
 *    per rij. Deze lijst maakt ze zichtbaar; hij lost ze niet op.
 */
export const GEEN_AANROEPER = [
  {
    tabel: 'approval_withdrawals',
    soort: 'INSERT',
    kolommen: ['approval_id', 'approver_id', 'completion_id', 'id'],
    reden:
      'de policy weigert élke rij van een client (`with check false`); het schrijven gebeurt in `trek_goedkeuring_in()`. De grant is daarmee inert. ⚠️ Wordt hij dat niet meer zodra iemand die `false` versoepelt — dan ligt het recht er al.',
  },
  {
    tabel: 'approval_withdrawals',
    soort: 'UPDATE',
    kolommen: ['approval_id', 'approver_id', 'completion_id', 'id'],
    reden:
      'de policy is `using false` én `with check false`: aan een ingetrokken goedkeuring valt niets bij te werken. Er is ook geen RPC die het doet. De grant is puur restant.',
  },
  {
    tabel: 'deadline_requests',
    soort: 'INSERT',
    kolommen: ['decided_at', 'decided_by', 'decision_note', 'goal_id', 'group_id', 'id', 'new_date', 'old_date', 'reason', 'requester_id', 'status'],
    reden:
      'de policy weigert élke rij van een client (`with check false`); het schrijven gebeurt in `vraag_deadline_verschuiving()`. De grant is daarmee inert. ⚠️ Wordt hij dat niet meer zodra iemand die `false` versoepelt — dan ligt het recht er al.',
  },
  {
    tabel: 'deadline_requests',
    soort: 'UPDATE',
    kolommen: ['decided_at', 'decided_by', 'decision_note', 'goal_id', 'group_id', 'id', 'new_date', 'old_date', 'reason', 'requester_id', 'status'],
    reden:
      'de policy weigert élke rij van een client (`with check false`); het schrijven gebeurt in `beslis_deadline_verzoek()`, `trek_deadline_verzoek_in()`, `verlaat_groep()` en `verwijder_lid()`. De grant is daarmee inert. ⚠️ Wordt hij dat niet meer zodra iemand die `false` versoepelt — dan ligt het recht er al.',
  },
  {
    tabel: 'group_join_requests',
    soort: 'INSERT',
    kolommen: ['bericht', 'decided_at', 'decided_by', 'group_id', 'id', 'status', 'user_id'],
    reden:
      'de policy weigert élke rij van een client (`with check false`); het schrijven gebeurt in `vraag_lidmaatschap_aan()`. De grant is daarmee inert. ⚠️ Wordt hij dat niet meer zodra iemand die `false` versoepelt — dan ligt het recht er al.',
  },
  {
    tabel: 'group_join_requests',
    soort: 'UPDATE',
    kolommen: ['bericht', 'decided_at', 'decided_by', 'group_id', 'id', 'status', 'user_id'],
    reden:
      'de policy is `using false` (en `with check` is NULL, niet `false` — het effect is hetzelfde: er is geen rij zichtbaar om bij te werken). Het schrijven gebeurt in `beslis_lidmaatschapsverzoek()`. ⚠️ Wordt hij niet meer inert zodra iemand die `false` versoepelt — dan ligt het recht er al.',
  },
  {
    tabel: 'groups',
    soort: 'INSERT',
    kolommen: ['approval_quorum', 'approval_rule', 'categorie', 'created_by', 'evidence_policy', 'huddle_day', 'icon', 'id', 'invite_code', 'invite_revoked', 'name', 'omschrijving', 'ontdekbaar', 'season_cadence', 'status', 'tz', 'voertaal', 'zichtbaarheid'],
    reden:
      'de policy weigert élke rij van een client (`with check false`); het schrijven gebeurt in `create_group()`. De grant is daarmee inert. ⚠️ Wordt hij dat niet meer zodra iemand die `false` versoepelt — dan ligt het recht er al.',
  },
  {
    tabel: 'reports',
    soort: 'INSERT',
    kolommen: ['bericht_kopie', 'group_id', 'id', 'message_id', 'reden', 'reporter_id', 'status', 'subject_id', 'toelichting'],
    reden:
      'de policy weigert élke rij van een client (`with check false`); het schrijven gebeurt in `meld()`. De grant is daarmee inert. ⚠️ Wordt hij dat niet meer zodra iemand die `false` versoepelt — dan ligt het recht er al.',
  },
  {
    tabel: 'reports',
    soort: 'UPDATE',
    kolommen: ['bericht_kopie', 'group_id', 'id', 'message_id', 'reden', 'reporter_id', 'status', 'subject_id', 'toelichting'],
    reden:
      'de policy is `using false`: een melding is niet bij te werken, ook niet door de melder. Geen RPC doet het. De grant is puur restant.',
  },
  {
    tabel: 'user_blocks',
    soort: 'UPDATE',
    kolommen: ['blocked_id', 'blocker_id'],
    reden:
      'de policy is `using false`: een blokkade zet je of hef je op, je werkt hem niet bij. Geen RPC doet het. De grant is puur restant.',
  },
  {
    tabel: 'week_review_replies',
    soort: 'UPDATE',
    kolommen: ['author_id', 'body', 'id', 'week_review_id'],
    reden:
      'de policy is `using false` én `with check false`: een reactie op een weekafsluiting ligt vast zodra hij staat. Geen RPC doet het. De grant is puur restant.',
  },
  {
    tabel: 'weekly_goals',
    soort: 'UPDATE',
    kolommen: ['ceiling_text', 'floor_text', 'milestone_id', 'title'],
    reden:
      'het schrijven loopt via `sluit_weekdoel_af()`, `plan_adempauze()`, ' +
      '`mark_weekly_goal_pending()` en `schuif_weekdoel_door()`; de policy staat de eigenaar toe. ' +
      '⚠️ **Blijft bewust staan — QS8-351, en dat is een besluit en geen restant.** De vier ' +
      'kolommen zijn inhoud en geen besluit. 📏 De grendel is de kolomlijst zelf: `status` zit er ' +
      'níét in, dus een client die `status: \'approved\'` PATCHt krijgt `42501` en kan de ' +
      'puntenlogica van `sluit_weekdoel_af()` niet omzeilen — gemeten in ' +
      '`tests/rls/rechten-zonder-aanroeper.test.ts`. Het ergste geval is dat je je eigen week ' +
      'hernoemt, en een bewerkscherm is aannemelijk (`app/doel/bewerk/` bestaat al voor doelen). ' +
      '⚠️ Deze regel is pas een grendel doordat déze controle een kolom meldt die er later bij ' +
      'komt; zonder dat zou hij een gewoonte beschrijven — de vorm die QS8-352 duur maakte.',
  },
  /*
   * ⚠️⚠️ **Hier stonden twee rijen voor `todo_items`, en ze zijn precies zoals
   *    beloofd verlopen** (QS8-379 → QS8-380). Ze droegen als reden dat er géén
   *    grendel was maar een ontbrekend scherm, met erbij: *"dit is een uitstel
   *    en geen besluit, en het hoort binnen één milestone weg te zijn."*
   *
   *    Het scherm is er (`app/(tabs)/lijst.tsx`), dus `verlopenRegels()` meldde
   *    ze allebei — de tak die QS8-349 daarvoor bouwde. Dat is de ratel die
   *    werkt: een uitzondering met een houdbaarheidsdatum die zichzelf opruimt
   *    in plaats van te blijven staan tot niemand meer weet waarom.
   */
  {
    tabel: 'group_members',
    soort: 'UPDATE',
    kolommen: ['group_id', 'role', 'status', 'user_id'],
    reden:
      '⚠️⚠️ **Blijft staan, en dat is een omgekeerd besluit — QS8-351.** Deze rij stond in de ' +
      'eerste opzet van 0197 op de intreklijst, met de gebruikelijke redenering: het schrijven ' +
      'loopt via `verlaat_groep()`, `verwijder_lid()`, `beslis_lidmaatschapsverzoek()` en ' +
      '`join_group_with_code()`, allemaal `SECURITY DEFINER`. 📏 Die revoke maakte **21 bestaande ' +
      'tests in zeven bestanden** rood, en alleen deze ene grant teruggeven maakte alle 100 weer ' +
      'groen. **Dit pad heeft wél een doel:** 0102 en 0187 zijn er juist voor gebouwd — ' +
      '`guard_group_member_update()` politieert het, en de audittrigger schrijft een spoor "ook ' +
      'bij een uitzetting buiten de RPC om". Intrekken maakt die guard onbereikbaar vanaf een ' +
      'client en heel QS8-314 inhoudsloos. ' +
      '⚠️ **De grendel is dus de guard en niet de grant**, en dat is wat deze reden noemt. Voor ' +
      'een gewoon lid werpt hij `geen_groepsbeheerder`; voor een uitgezet lid weegt Postgres bij ' +
      'een `UPDATE … WHERE` ook de SELECT-policy mee, en dat lid ziet zijn eigen rij niet. ' +
      '⚠️⚠️ **Ná die vroege `return new` toetst hij niets meer, en dat is breder dan één ' +
      'geval.** 📏 Gemeten als beheerder, elk in een teruggedraaide transactie: een ánder lid tot ' +
      '`admin` promoveren, een mede-beheerder — óók de oprichter — naar `member` degraderen, ' +
      'iemand anders op `paused` zetten (📏 die stand bestaat sinds 0204 niet meer — QS8-325 — ' +
      'en een onbekende stand ketst nu af op `onbekende_lidstatus`), en een uitgezet lid terug ' +
      'op `active`. Van die vier ' +
      'schrijft alleen de laatste een spoor: `meld_uitzetting` vuurt op `status → inactive` en ' +
      '`meld_nieuw_lid` op `inactive → active`; **een rolwijziging laat niets achter**. En er is ' +
      'geen weg terug: 📏 één treffer op `set role` in alle functiedefinities, en die zit in de ' +
      'overdracht van `verlaat_groep()`. ' +
      '⚠️ Wat er bij het terugzetten níét gebeurt, en dat is nagemeten in plaats van aangenomen: ' +
      'de gedeelde doelen komen niet mee. `verwijder_lid()` heeft `goal_group_links` al ' +
      'opgeruimd (📏 `na-rpc links 0`), dus die overleven alléén als óók de uitzetting een ' +
      'rechtstreekse PATCH was. Dat is een gat in de guard en geen losse grant; het staat als ' +
      'QS8-356 en ligt vast in `tests/rls/rechten-zonder-aanroeper.test.ts`.',
  },
  /*
   * ⚠️⚠️ **Hier stonden vijf rijen, en die zijn met migratie 0197 vervallen**
   *    (QS8-351): `group_members` INSERT, `profiles` INSERT, `user_blocks`
   *    INSERT, `daily_moves` UPDATE en `goal_interviews` UPDATE. De rechten zijn
   *    ingetrokken, dus er valt niets meer uit te zonderen — `verlopenRegels()`
   *    meldde ze alle vijf zodra de migratie was toegepast, en dat is precies
   *    waarvoor die tak in QS8-349 gebouwd is.
   *
   *    ⚠️ Twee van de vijf stonden hier met een reden die een **gevolg**
   *    beschreef en geen slot: "de primaire sleutel botst", "de EXISTS wordt
   *    zelf gefilterd". Allebei waar, allebei geen besluit, en allebei weg zodra
   *    er elders iets verandert. Dát is waarom ze weg zijn en niet herschreven.
   */
];

export const NIET_TE_LEZEN = [
  {
    pad: 'src/modules/ai/plan-toepassen.ts',
    tabel: 'milestones',
    reden:
      '`rijen.mijlpalen.map((m) => ({ ...m, goal_id }))` spreidt een rij die in ' +
      '`rijenUitPlan()` is opgebouwd, dus de kolommen zijn hier niet te lezen. ' +
      '⚠️⚠️ **De reden hieronder stond hier tot 08-09-2026 en was feitelijk ' +
      'onjuist — QS8-353.** Er stond: "`milestones` heeft een tabelbrede ' +
      'INSERT-grant, dus er valt hier niets te missen zolang dat zo blijft." 📏 ' +
      'Gemeten: de tabel-ACL van `authenticated` op `milestones` is ' +
      '`SELECT,DELETE,REFERENCES` — er ís geen tabelbrede INSERT-grant, hij is ' +
      'kolomgescopet. Er viel dus wél iets te missen, en dat is precies wat er ' +
      'gebeurde: `id`, `status` en `completed_at` stonden in de grant zonder dat ' +
      'enig pad ze schreef, en een client kon een mijlpaal aanmaken die al `done` ' +
      'was met een teruggedateerde datum. 0195 heeft die drie ingetrokken. ' +
      '⚠️ Wat blijft staan is de echte beperking: zolang dit pad onleesbaar is, ' +
      'valt `milestones|INSERT` in de tak `!g.volledig`. ⚠️ **Die tak zweeg tot ' +
      '14-09-2026 over álle kolommen van dat paar; sinds QS8-483 doet hij dat ' +
      'niet meer** — hij meldt de kolommen die géén leesbaar pad zet, gedempt en ' +
      'met dit pad erbij. Wat er van de beperking overblijft is precies dat: of ' +
      'dít pad zo\'n kolom schrijft, blijft onbekend. 📏 Vandaag dekken de ' +
      'leesbare paden élke gegunde kolom van dit paar, dus de tak is stil omdat ' +
      'er niets te melden is en niet omdat hij niet kijkt.',
  },
  {
    pad: 'src/modules/goals/interview.ts',
    tabel: 'goals',
    reden:
      '`update(patch)` waar `patch` uit `spiegelpatch()` komt — een functie en ' +
      'geen literaal. De velden die zij zet zijn een deelverzameling van wat ' +
      '`wijzigDoel()` schrijft, en die staat hier wél onder de controle. ' +
      '⚠️⚠️ **Die laatste zin is een premisse, en sinds QS8-610 wordt hij ' +
      'getoetst in plaats van beweerd:** `npm run spiegeling:controle` wordt ' +
      'rood zodra een doelkolom in `SPIEGELING` buiten wat `wijzigDoel()` ' +
      'schrijft valt. 📏 Gemeten waarom dat nodig is: met een spiegeling naar ' +
      '`goals.status` erbij blijven `tsc`, `lint` én deze controle groen — deze ' +
      'laatste omdat hij de hele combinatie vrijstelt — en is die nieuwe ' +
      'controle het enige dat het ziet. Zie ' +
      '`docs/decisions/2026-09-24-een-vrijstelling-met-een-toetsbare-premisse.md`.',
  },
];

/**
 * De schrijfacties van een hele boom, met de schema's van diezelfde boom.
 *
 * ⚠️ **Geëxporteerd omdat de test hem anders nabouwt**, en dan toetst hij een
 *    kopie in plaats van wat er draait. Nagespeeld tijdens de review op PR #140:
 *    het `schemas`-argument hier weghalen laat de échte controle `goals.ritme`
 *    missen — de bevinding waar dit issue voor bestaat — en álle tests bleven
 *    groen, want het testblok bouwde zijn eigen schema-map. Regel 18 vraag 3.
 *
 * ⚠️ **`metSchuineStrepen` en niet `relative()` alleen.** Op Windows levert
 *    `relative()` `src\\modules\\…` en is `NIET_TE_LEZEN` met schuine strepen
 *    geschreven; dan matcht geen enkele uitzondering, worden beide paden als
 *    bevinding gemeld én beide regels als verlopen. Dat is vier valse meldingen
 *    en een rode poort op Quintens eigen machine. Exact de fout van 26-08-2026
 *    waarvoor `scripts/paden.mjs` gemaakt is — zie de kop daarvan.
 */
export function schrijfacties(paden, lees) {
  const schemas = {};
  for (const pad of paden) Object.assign(schemas, zodSchemas(lees(pad)));
  return paden.flatMap((pad) => schrijfIn(bronnaam(pad), lees(pad), schemas));
}

const dodeSleutel = (tabel, soort, kolom) => `${tabel}|${soort}|${kolom}`;
const leesSleutel = (pad, tabel) => `${pad}|${tabel}`;
const paarSleutel = (tabel, soort) => `${tabel}|${soort}`;

/**
 * De lege standaard voor `zonderAanroeper` — QS8-349.
 *
 * ⚠️ **Een getypeerde constante en niet `= []` in de destructuring.** Dat laatste
 *    laat TypeScript `never[]` afleiden, en dan weigert hij élke echte
 *    bevindingenlijst die je erin stopt. Met een geannoteerde constante is de
 *    sleutel optioneel én bruikbaar.
 *
 * ⚠️ Optioneel, terwijl `geenAanroeper` in `LIJSTEN` juist verplicht is. Dat
 *    verschil is opzet: een vergeten **register** dekt stilzwijgend niets af, en
 *    dat is de faalvorm die dit project blijft betalen. Een vergeten sleutel in
 *    een handgemaakte bevindingenlijst betekent alleen dat díe ijking deze klasse
 *    niet aanraakt — en dat is precies wat de oudere ijkingen bedoelen.
 *
 * @type {{tabel: string, soort: string, kolommen: string[]}[]}
 */
const GEEN_ZONDER_AANROEPER = [];

/** De lijsten waartegen `meldingen()` en `verlopenRegels()` afwegen. */
const LIJSTEN = {
  geenSchrijfpad: GEEN_SCHRIJFPAD,
  nietTeLezen: NIET_TE_LEZEN,
  geenAanroeper: GEEN_AANROEPER,
};

/**
 * De bevindingen die niet op een uitzonderingslijst staan, als tekst.
 *
 * ⚠️ **Bewust los van `verlopenRegels()` hieronder.** Die twee kijken de
 *    tegenovergestelde kant op, en samengevoegd is deze functie niet te voeden:
 *    elk verzonnen voorbeeld heeft per definitie een lege bevindingenlijst, en
 *    dan is élke uitzondering "verlopen". Een controle die je niet kunt voeden,
 *    kun je niet ijken (QS8-115).
 *
 * ⚠️ **En de lijsten komen als argument binnen en niet uit de module**, om
 *    dezelfde reden. Lazen ze `GEEN_SCHRIJFPAD` rechtstreeks, dan hangt elke
 *    ijking aan productiegegevens: zodra het groepsinstellingenscherm `icon`
 *    gaat schrijven — wat de reden bij die rij zelf aankondigt — breken tests om
 *    iets dat niets met hun onderwerp te maken heeft, en is de goedkoopste
 *    reparatie een andere willekeurige rij invullen.
 */
/**
 * De meldingen over een grant waar niets naartoe schrijft — QS8-349.
 *
 * ⚠️ **Apart van `meldingen()` omdat het een eigen klasse met een eigen register
 *    is**, en omdat die functie er anders over de vijftig regels heen gaat
 *    (onwrikbare regel 15). De drie takken hieronder vragen elk iets anders van
 *    de lezer, en dat is de reden dat ze niet één melding zijn.
 *
 * @param {{tabel: string, soort: string, kolommen: string[], breed?: boolean}[]} zonderAanroeper
 * @param {{tabel: string, soort: string, kolommen?: string[], reden: string}[]} register
 * @returns {string[]}
 */
/**
 * De zin die zegt wát er in de database naar deze tabel schrijft — QS8-573.
 *
 * ⚠️⚠️ **Dit is de hele reparatie van rij 634, en hij zit in de woorden en niet
 *    in de selectie.** De melding wees altijd al het juiste paar aan; wat eraan
 *    ontbrak was dat *"niets in `src/` of `app/`"* iets anders is dan *"niemand
 *    gebruikt dit"*. 📏 Gemeten op stand 0294: van de 13 paren die hier komen
 *    hebben er **9** een schrijver in de database, `group_members\|UPDATE` —
 *    het geval dat 21 tests kostte — incluis.
 *
 * ⚠️ Zonder database is de uitkomst `null`, en dan zegt de zin dat er niets
 *    gevraagd is. Dat is geen detail: de andere twee vormen zijn een **meting**,
 *    en een melding die niet zegt dat hij niet gemeten heeft, leest als een die
 *    wél gemeten heeft.
 */
function databasezin(z) {
  if (z.dbSchrijvers === null || z.dbSchrijvers === undefined) {
    return 'Of er in de database naar geschreven wordt is hier **niet gevraagd**.';
  }
  if (z.dbSchrijvers.length === 0) {
    return 'Geen enkele databasefunctie schrijft er ook naartoe — dit is dood hout.';
  }
  return (
    `⚠️ Maar ${z.dbSchrijvers.length} databasefunctie(s) schrijven er wél naartoe: ` +
    `${z.dbSchrijvers.join(', ')}. "Niemand gebruikt dit" is hier dus onwaar — kijk eerst ` +
    'wat die functies met deze kolommen doen voordat je iets intrekt.'
  );
}

function zonderAanroeperMeldingen(zonderAanroeper, register) {
  const beoordeeld = new Map(
    register.map((r) => [paarSleutel(r.tabel, r.soort), new Set(r.kolommen ?? [])]),
  );
  const uit = [];

  // ⚠️ **De tabelbrede grant wordt hier niet meer gemeld — QS8-592.** Die staat
  //    sinds dat issue in zijn eigen lijst en wordt onvoorwaardelijk gemeld, ook
  //    als er wél een schrijfpad is. Hier stond hij achter dezelfde voorwaarde
  //    als de rest van deze functie (*niets schrijft naar deze tabel*), en dat is
  //    precies de omgekeerde volgorde van het risico.
  for (const z of zonderAanroeper) {
    // ⚠️⚠️ **Per kolom en niet per paar.** Eerst stond hier alleen "staat dit
    //    paar in het register?". Dan dekt één rij élke kolom die er later bij
    //    komt. 📏 Gemeten met precies de gevaarlijke kolom — `grant update
    //    (status) on weekly_goals` — en de controle bleef groen, terwijl een
    //    client daarmee zijn weekdoel op `approved` zou kunnen zetten.
    const gedekt = beoordeeld.get(paarSleutel(z.tabel, z.soort));
    const nieuweKolommen = z.kolommen.filter((k) => !(gedekt?.has(k) ?? false));
    if (gedekt !== undefined && nieuweKolommen.length === 0) continue;

    uit.push(
      gedekt === undefined
        ? `\`${z.tabel}\` heeft ${z.kolommen.length} ${z.soort}-kolomgrant(s) en niets in ` +
            '`src/` of `app/` schrijft naar deze tabel. ' + databasezin(z) +
            ' Trek de grant in, of zet het paar met een reden in `GEEN_AANROEPER`. Noem daarin ' +
            'de grendel (weigert de policy het?) en niet de gewoonte ("dat doet een RPC"): zie ' +
            'QS8-327.'
        : `\`${z.tabel}\` (${z.soort}) staat in \`GEEN_AANROEPER\`, maar heeft kolommen die ` +
            `daar niet beoordeeld zijn: ${nieuweKolommen.join(', ')}. Er schrijft nog steeds ` +
            'niets uit `src/` of `app/` naar deze tabel — beoordeel de nieuwe kolommen en vul ' +
            'ze aan, of trek de grant in.',
    );
  }

  return uit;
}

/**
 * De lege standaard voor `tabelbreed` — zelfde reden als `GEEN_ZONDER_AANROEPER`.
 *
 * @type {{tabel: string, soort: string, geschreven: boolean}[]}
 */
const GEEN_TABELBREED = [];

/**
 * Meldingen over tabelbrede INSERT- of UPDATE-grants — QS8-592.
 *
 * ⚠️⚠️ **Onvoorwaardelijk, en dat is de hele reparatie.** Deze bevinding zat
 *    hiervóór in `zonderAanroeperMeldingen()` en dus achter de voorwaarde *niets
 *    in `src/` of `app/` schrijft naar deze tabel*. Daarmee meldde de controle een
 *    tabelbrede grant alléén op een tabel die de app níet gebruikt, en zweeg hij
 *    zodra de client er actief naartoe schreef — precies andersom dan het risico
 *    loopt.
 *
 * ⚠️ **Twee gevallen, twee teksten, en dat is geen opmaak.** Zonder schrijfpad is
 *    dit dood hout en is de opdracht "trek hem in". Mét schrijfpad is de grant in
 *    gebruik, en dan is het probleem dat hij élke kolom voor deze controle
 *    onzichtbaar maakt — ook de kolommen die de server hoort te zetten. Eén tekst
 *    voor allebei stuurt de helft van de lezers de verkeerde kant op, en dat is
 *    de klasse van QS8-268.
 *
 * ⚠️ Een registerrij kan zo'n bevinding niet afdekken: een tabelbrede grant dekt
 *    élke kolom die de tabel óóit krijgt, dus er valt per kolom niets te
 *    beoordelen. Daarom kent deze functie geen register.
 */
export function tabelbredeMeldingen(tabelbreed) {
  return tabelbreed.map(({ tabel, soort, geschreven }) =>
    geschreven
      ? `\`${tabel}\` heeft een **tabelbrede** ${soort}-grant en \`src/\` of \`app/\` schrijft ` +
        'er ook naartoe. Daarmee is élke kolom van deze tabel onzichtbaar voor deze controle — ' +
        'ook de kolommen die de server hoort te zetten, en ook de kolommen die er later ' +
        'bijkomen. Maak er kolomgrants van; een registerrij kan dit niet afdekken.'
      : `\`${tabel}\` heeft een **tabelbrede** ${soort}-grant en niets in \`src/\` of ` +
        '`app/` schrijft naar deze tabel. Een tabelbrede grant dekt élke kolom die de tabel ' +
        'ooit krijgt en is daarom niet per kolom te beoordelen — een registerrij kan hem niet ' +
        'afdekken. Maak er kolomgrants van, of trek hem in.',
  );
}

export function meldingen(
  {
    ontbrekend,
    ongeschreven,
    onleesbaar,
    zonderAanroeper = GEEN_ZONDER_AANROEPER,
    onbeoordeeld = GEEN_ONBEOORDEELD,
    tabelbreed = GEEN_TABELBREED,
  },
  lijsten = LIJSTEN,
) {
  const uit = [];

  for (const f of ontbrekend) uit.push(`${f.pad}  —  ${f.reden}`);

  const bekend = new Set(lijsten.geenSchrijfpad.map((r) => dodeSleutel(r.tabel, r.soort, r.kolom)));
  for (const o of ongeschreven) {
    for (const kolom of o.kolommen) {
      if (bekend.has(dodeSleutel(o.tabel, o.soort, kolom))) continue;
      uit.push(
        `\`${o.tabel}.${kolom}\` heeft een ${o.soort}-grant die niets gebruikt — zet het ` +
          'schrijfpad erbij, trek de grant in, of zet hem met een reden in `GEEN_SCHRIJFPAD`',
      );
    }
  }

  // ⚠️ **Een tabel zonder énig schrijfpad — QS8-349.** Per `tabel|soort` en niet
  //    per kolom: er is geen schrijfpad, dus élke gegunde kolom is dood en ze
  //    dragen allemaal dezelfde reden. Eén melding met het aantal erbij is
  //    bruikbaar; achttien losse regels over dezelfde tabel leer je overslaan.
  // ⚠️ `?? []` en niet `lijsten.geenAanroeper` kaal: de ijkingen geven bewust hun
  //    eigen lijsten mee, en die hoeven niet elke sleutel te dragen. Een
  //    ontbrekende lijst is "niets geregistreerd", niet een crash.
  uit.push(...tabelbredeMeldingen(tabelbreed));
  uit.push(...zonderAanroeperMeldingen(zonderAanroeper, lijsten.geenAanroeper ?? []));

  const gelezen = new Set(lijsten.nietTeLezen.map((r) => leesSleutel(r.pad, r.tabel)));
  for (const o of onleesbaar) {
    if (gelezen.has(leesSleutel(o.pad, o.tabel))) continue;
    uit.push(
      `${o.pad} schrijft naar \`${o.tabel}\` en ${o.reden} — ongemeten is niet groen; maak ` +
        'er een objectliteraal van of zet hem met een reden in `NIET_TE_LEZEN`',
    );
  }

  uit.push(...onbeoordeeldeMeldingen(onbeoordeeld));

  return uit;
}

/** Lege standaard, zodat een ijking die deze sleutel weglaat niet omvalt. */
const GEEN_ONBEOORDEELD = [];

/**
 * De gedempte melding voor een kolom die geen léésbaar schrijfpad heeft.
 *
 * ⚠️⚠️ **De toon is het punt, niet de vondst — QS8-483.** `ongeschreven` mag
 *    zeggen "die grant gebruikt niets"; hier mag dat niet, want het blinde pad
 *    kan de kolom wél zetten. Deze melding beweert daarom precies één ding: dit
 *    is **niet beoordeeld**. En ze noemt het pad dat dat veroorzaakt, zodat de
 *    lezer naar het pad loopt en niet naar de grant.
 *
 * ⚠️ **Er staat met opzet geen register tegenover.** Een rij die zegt "dit is
 *    beoordeeld en het mag" zou hier een bewering zijn over iets dat per
 *    definitie ongemeten is — dezelfde leugen-in-een-grendel als een verlopen
 *    uitzondering. De weg eruit is het pad leesbaar maken of de grant intrekken;
 *    allebei maken de melding wáár in plaats van stil.
 *
 * ⚠️ Per `tabel|soort` één regel met de kolommen erin, om dezelfde reden als bij
 *    `zonderAanroeperMeldingen()`: vijf losse regels over hetzelfde blinde pad
 *    leer je overslaan.
 */
function onbeoordeeldeMeldingen(onbeoordeeld) {
  return onbeoordeeld.map((o) => {
    const kolommen = o.kolommen.map((k) => `\`${k}\``).join(', ');
    const paden = o.paden.map((b) => `${b.pad} (${b.reden})`).join(', ');
    return (
      `\`${o.tabel}\` ${o.soort}: ${kolommen} heeft een grant die geen enkel ` +
      `léésbaar schrijfpad zet, en ${paden} is niet te lezen — dus onbeoordeeld, ` +
      'en onbeoordeeld is niet groen; maak dat pad leesbaar of trek de grant in'
    );
  });
}

/**
 * Uitzonderingen die geen bevinding meer zijn, en dus weg horen.
 *
 * ⚠️ **Een verlopen uitzondering is een leugen in een grendel**: hij zegt "dit is
 *    beoordeeld" over een toestand die niet meer bestaat, en dekt daarna de
 *    volgende bevinding op diezelfde plek stilletjes af. Dezelfde regel als bij
 *    `NOG_NIET_AANGESLOTEN` in `catalogus-controle.mjs`.
 *
 * ⚠️ **Maar "geen bevinding meer" is niet hetzelfde als "opgelost", en dat
 *    onderscheid is de reparatie na de review op PR #140.** Zwijgt de controle
 *    over een tabel omdat de grant tabelbreed werd of omdat één schrijfpad niet
 *    te lezen is, dan is de uitzondering niet verlopen maar **ongemeten** — en
 *    dan is de opdracht "herzie deze regel" en niet "haal hem weg". Zonder dat
 *    onderscheid gaf één onleesbare insert op `chat_messages` de opdracht om de
 *    rij voor `system_event` te verwijderen, de kolom met drie sloten.
 */
export function verlopenRegels(
  { ongeschreven, onleesbaar, ongemeten = {}, zonderAanroeper = GEEN_ZONDER_AANROEPER },
  lijsten = LIJSTEN,
) {
  const dood = new Set();
  for (const o of ongeschreven) {
    for (const kolom of o.kolommen) dood.add(dodeSleutel(o.tabel, o.soort, kolom));
  }
  const paden = new Set(onleesbaar.map((o) => leesSleutel(o.pad, o.tabel)));
  const uit = [];

  for (const r of lijsten.geenSchrijfpad) {
    if (dood.has(dodeSleutel(r.tabel, r.soort, r.kolom))) continue;

    const reden = ongemeten[`${r.tabel}|${r.soort}`];
    uit.push(
      reden === undefined
        ? `\`${r.tabel}.${r.kolom}\` (${r.soort}) staat in \`GEEN_SCHRIJFPAD\` maar wórdt ` +
            'geschreven — haal de regel weg'
        : `\`${r.tabel}.${r.kolom}\` (${r.soort}) staat in \`GEEN_SCHRIJFPAD\`, maar ${reden} — ` +
            'de uitzondering is niet verlopen maar ongemeten; herzie hem, haal hem niet weg',
    );
  }

  // ⚠️ **De ratel slaat ook hier twee kanten op — QS8-349.** Een rij in
  //    `GEEN_AANROEPER` die geen bevinding meer is, is een leugen in een grendel:
  //    hij zegt "dit is beoordeeld" over een toestand die niet meer bestaat, en
  //    dekt daarna de volgende bevinding op diezelfde plek af. Zonder deze lus
  //    was registreren een deur die maar één kant op gaat.
  //
  // ⚠️ Twee redenen waarom een rij vervalt, en ze vragen het tegenovergestelde:
  //    er is een schrijfpad bijgekomen (dan is het paar gewoon gedekt en mag de
  //    rij weg), of de grant is ingetrokken (dan is er niets meer te dekken).
  //    Beide zijn "haal hem weg", maar de tekst moet zeggen wélke — anders gaat
  //    de lezer de verkeerde kant op zoeken.
  const zonder = new Set(zonderAanroeper.map((z) => paarSleutel(z.tabel, z.soort)));
  for (const r of lijsten.geenAanroeper ?? []) {
    if (zonder.has(paarSleutel(r.tabel, r.soort))) continue;

    const reden = ongemeten[paarSleutel(r.tabel, r.soort)];
    uit.push(
      reden === undefined
        ? `\`${r.tabel}\` (${r.soort}) staat in \`GEEN_AANROEPER\` maar is geen bevinding meer — ` +
            'er is een schrijfpad bijgekomen, of `zonderAanroeper` bereikt deze functie niet. ' +
            'Controleer eerst welke van die twee het is: bij het tweede is de regel niet verlopen ' +
            'maar de meting stuk.'
        : `\`${r.tabel}\` (${r.soort}) staat in \`GEEN_AANROEPER\`, maar ${reden} — er valt ` +
            'niets meer te dekken; haal de regel weg',
    );
  }

  for (const r of lijsten.nietTeLezen) {
    if (paden.has(leesSleutel(r.pad, r.tabel))) continue;
    uit.push(
      `${r.pad} → \`${r.tabel}\` staat in \`NIET_TE_LEZEN\` maar is gewoon te lezen — ` +
        'haal de regel weg',
    );
  }

  return uit;
}

function hoofd() {
  const vraag = (sql) => execFileSync('psql', psqlArgumenten(sql), { encoding: 'utf8' });

  // ⚠️ **De `try` dekt alléén de aanroep en niet het ontleden.** Anders wordt een
  //    kapotte uitlezing — een half afgekapte regel, een kolom die verdwijnt —
  //    gemeld als "geen database", en dan noemt de poort hem *ongemeten* in
  //    plaats van rood. Een grendel die een fout in stilte omzet in een overslag
  //    is erger dan geen grendel; die zin staat in `poort.mjs` en geldt hier net
  //    zo goed.
  let uitLezen;
  let uitSchrijven;
  let uitSchrijvers;
  try {
    uitLezen = vraag(VRAAG);
    uitSchrijven = vraag(SCHRIJFVRAAG);
    // ⚠️ **In dezelfde `try`, en dat is met opzet.** `SCHRIJVERVRAAG` leunt op
    //    `code_zonder_commentaar()` uit 0292. Staat die er niet, dan is dit geen
    //    database van dit project en hoort de hele controle *ongemeten* te zijn
    //    — met de psql-fout die de functienaam noemt. Een eigen `try` eromheen
    //    zou hem stil laten terugvallen op "de database is niet bevraagd", en
    //    dan meldt de controle groen wat hij niet gemeten heeft.
    uitSchrijvers = vraag(SCHRIJVERVRAAG);
  } catch (fout) {
    // ⚠️ **`OVERGESLAGEN` én exitcode 1, en dat is met opzet allebei.** De poort
    //    herkent de overslag aan deze regel; wie alleen naar de exitcode kijkt,
    //    ziet geen nul en telt hem dus niet als bewijs. Zie de uitleg boven
    //    `beoordeel()` in `poort.mjs`: een controle die zich overslaat en
    //    daarna 0 teruggeeft, is voor de helft van zijn lezers groen.
    console.error(
      verbindingsmelding({
        naam: 'kolomrechten-controle',
        leest:
          'Deze controle leest `information_schema.column_privileges` en niet de\n' +
          'migratiebestanden.',
        melding: fout instanceof Error ? fout.message : String(fout),
      }),
    );
    return 1;
  }

  const rechten = ontleedRechten(uitLezen);
  const schrijfrechten = ontleedSchrijfrechten(uitSchrijven);

  const paden = bronbestanden();
  const lees = (pad) => readFileSync(pad, 'utf8');

  const selecties = paden.flatMap((pad) => selectiesIn(bronnaam(pad), lees(pad)));
  const leesfouten = beoordeel(selecties, rechten);

  const acties = schrijfacties(paden, lees);
  const oordeel = beoordeelSchrijven({
    acties,
    rechten: schrijfrechten,
    schrijvers: ontleedSchrijvers(uitSchrijvers),
  });
  const schrijffouten = [...meldingen(oordeel), ...verlopenRegels(oordeel)];

  if (leesfouten.length > 0) {
    console.error(`✗ ${leesfouten.length} plek(ken) vragen kolommen terug die niet gelezen mogen worden:\n`);
    for (const f of leesfouten) console.error(`    ${f.pad}  —  ${f.reden}`);
    console.error(
      '\nPostgREST geeft hier 42501 en niet stilzwijgend minder kolommen. Vraag alleen\n' +
        'terug wat je mag lezen, en lees de rest desnoods via een view die met de rechten\n' +
        'van zijn eigenaar draait (zoals `mijn_profiel`).',
    );
  }

  if (schrijffouten.length > 0) {
    console.error(`\n✗ ${schrijffouten.length} bevinding(en) op de schrijfkant:\n`);
    for (const regel of schrijffouten) console.error(`    ✗ ${regel}`);
    console.error(
      '\nEen kolom die de client meestuurt zonder INSERT- of UPDATE-recht geeft 42501 op\n' +
        'de héle rij, ook als de rest van de kolommen wel mag. Zie migratie 0140.',
    );
  }

  if (leesfouten.length > 0 || schrijffouten.length > 0) return 1;

  console.log(
    `kolomrechten-controle: ${selecties.length} selecties en ${acties.length} schrijfacties, ` +
      'allemaal binnen de rechten.',
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(hoofd());
