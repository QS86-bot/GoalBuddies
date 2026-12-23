#!/usr/bin/env node
/**
 * Bewaakt dat een bestand geen repo-pad noemt dat niet bestaat — QS8-412.
 *
 * ⚠️⚠️ **Waarom dit een eigen controle is en geen dode verwijzing.** De vorm die
 *    dit project geld kost, is een comment dat een grendel noemt die er niet is:
 *
 *      ⚠️ De belofte staat hier, bij de code, en tests/ui/foto.test.tsx
 *         toetst hem op deze plek.
 *
 *    Dat bestand bestond niet, en de belofte was onbewaakt. **Een ontbrekende
 *    test valt op; een test waarvan in de bron staat dát hij er is, valt niet
 *    op** — de zin is precies de reden dat de volgende lezer er geen schrijft.
 *
 *    ⚠️ Let op de aanhalingstekens die om dat voorbeeld níet staan: met
 *       backticks zou dit script zijn eigen uitleg melden. Zelfde reden als
 *       waarom de documenttest zijn commentaar wegknipt voordat hij op
 *       `Linking.openURL` toetst — een controle die de uitleg van een regel
 *       meldt in plaats van een schending ervan, leer je negeren.
 *
 * ⚠️ **De aanleiding is elke keer een verhuizing**, de beweging die CLAUDE.md
 *    twee keer de gevaarlijkste noemt. De belofte verhuist mee met de code, de
 *    verwijzing naar de toets blijft achter bij een naam die niemand meer
 *    gebruikt. 📏 Gemeten op 10-09-2026: 1314 verwijzingen in 973 bestanden,
 *    dertien kapot, waarvan negen naar een testbestand.
 *
 * ⚠️ **De drie bestaande sporten dekken dit niet.** `exports:controle`,
 *    `keten:controle` en `schermingang:controle` zoeken code zónder aanroeper;
 *    dit is een aanroeper die naar niets wijst. Andere kant van dezelfde naad.
 *
 * ⚠️ **De vorm is smal met opzet: backtick, repo-map, bestandsextensie.** Een
 *    pad zonder aanhalingstekens of zonder extensie is niet betrouwbaar van
 *    proza te scheiden, en een controle die proza meldt leer je uitzetten. Wat
 *    hier overblijft is geen verwijzing maar een **bewering over de repo**, en
 *    die is te toetsen.
 *
 * ⚠️⚠️ **`docs/decisions/` valt erbinnen vanaf zijn geboortedag, en dat is geen
 *    gemak — QS8-591.** Een beslisdocument is een gedateerd verslag van wat er
 *    tóen was: dat supabase/functions/_shared/sentry/index.ts op 26-08-2026
 *    gedeployd stond zonder ooit in een branch te staan, is waar, en het bestand
 *    hoort er vandaag juist níet te zijn. Zo'n zin repareren zou het verslag
 *    onwaar maken. Daarom tellen alleen documenten met een datum vanaf `VANAF`
 *    mee: die horen op hún dag naar bestaande bestanden te wijzen. Veroudert er
 *    later een pad, dan is dat een rij in `HISTORISCH_JUIST` en geen reparatie.
 *    `docs/DEPLOY.md`, `docs/ENGINEER-REVIEW.md` en `docs/WERKVOORRAAD.md`
 *    vallen er altijd onder: die beschrijven het heden.
 *
 * Draaien: `npm run padverwijzing:controle`. Hoort mee in de poort.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));

/** Waar gescand wordt. */
const MAPPEN = ['src', 'app', 'scripts', 'supabase', 'tests', 'docs'];

/**
 * Wat er binnen die mappen buiten valt — zie de kop.
 *
 * ⚠️ **Gemeten en niet aangenomen** (QS8-432). 📏 In `docs/decisions` staan 559
 *    backtick-paden (de wortelloze vorm meegeteld), waarvan er **10** naar een
 *    bestand wijzen dat er niet is. Alle tien met de hand nagelopen: vier in het
 *    document dát over ontbrekende testbestanden gáát, twee afgewezen opties,
 *    een gewiste sentry-module, een document dat toen bestond, en één die geen
 *    naam is maar een afkorting (`0166_...sql` — een beletselteken is niet van
 *    een bestandsnaam te onderscheiden).
 *
 * ⚠️⚠️ **Negen van de tien zijn terecht historisch, de tiende niet** — die is
 *    QS8-434. Dat is de prijs van deze uitsluiting en hij staat hier omdat hij
 *    gemeten is: negen keer ruis om de tiende te vinden is geen regel, en de
 *    tiende is bovendien handwerk gebleken.
 *
 * ⚠️ **De uitsluiting dekt de verleden tijd, niet de tegenwoordige.** Een
 *    beslisdocument dat in de tegenwoordige tijd zegt wáár iets staat, kan
 *    onwaar worden — en dat is deze week één keer gebeurd. Daar helpt geen
 *    padcontrole: zie de kop over wat deze controle structureel niet ziet.
 */
const BUITEN = [];

/**
 * De datum vanaf wanneer een beslisdocument wél meetelt — QS8-591.
 *
 * ⚠️⚠️ **`docs/decisions/` stond hier als harde uitsluiting, en die is nu een
 *    datumgrens.** De kop hierboven droeg daar de meting van QS8-432 bij: tien
 *    kapotte paden, negen terecht historisch, en de conclusie *"negen keer ruis
 *    om de tiende te vinden is geen regel"*. Die conclusie klopte en klopt nog.
 *
 * 📏 **Hermeten op 24-09-2026 over 250 documenten en 983 padverwijzingen: 19
 *    kapot, en alle negentien terecht.** Vijf bestonden wél op de dag dat het
 *    document geschreven werd en zijn later weg — de sentry-module van de Edge
 *    Functions, het backlogplan, de fotokiezer, de tijdzonekeuze en de
 *    uitsluitlijst-toets, alle vijf met `git log` nagelopen.
 *    ⚠️ Geen backticks om die vijf: dit bestand scant zichzelf, en een pad
 *    tussen backticks in een comment is hier een nieuwe bevinding — dezelfde
 *    conventie die de rijen in ZONDER_BESTAND al dragen. De andere veertien hebben **nooit** bestaan en staan er als
 *    cítaat van het probleem, in documenten die er juist over gaan: *"dat
 *    bestand heeft nooit bestaan"*, *"bestaat niet | juist"*, een afgewezen
 *    optie, en een verzonnen voorbeeldpad in een document over padverwijzingen.
 *
 * ⚠️ **Het issue nam aan dat de helft drift was. Dat is gemeten onwaar: nul.**
 *    Een register van negentien rijen zou dus geschiedenis beschrijven die
 *    niemand hoeft te bewaken — precies de inventaris waarvan dit project weet
 *    dat je hem leert overslaan.
 *
 * ⚠️⚠️ **Daarom de datumgrens en geen register.** Een beslisdocument beschrijft
 *    de toestand op de dag van schrijven; een padcontrole is een uitspraak in de
 *    tegenwoordige tijd. Die twee zijn niet te verzoenen voor de verleden tijd,
 *    en wél voor de toekomst: een document dat vandaag geschreven wordt, hoort
 *    op zijn geboortedag naar bestaande bestanden te wijzen. Dat is de klasse
 *    die QS8-412 opleverde — *een test waarvan in de bron staat dát hij er is,
 *    valt niet op* — en `HISTORISCH_JUIST` hieronder vangt het geval dat een
 *    document ín scope later terecht veroudert. Dat register begint leeg, en dat
 *    is het verschil met negentien rijen vooraf: één rij per échte vergrijzing,
 *    op het moment dat hij optreedt.
 *
 * ⚠️ Documenten zonder datum in hun naam (`001-datamodel.md` en de zes andere
 *    genummerde) vallen erbuiten: dat zijn de oudste en ze dragen geen
 *    geboortedag om aan te toetsen.
 */
const VANAF = '2026-09-24';

/**
 * Beslisdocumenten die op hun eigen datum klopten en intussen verouderd zijn.
 *
 * ⚠️ **Leeg, en dat is de bedoeling.** Komt hier ooit een rij, dan is dat een
 *    document dat ín scope geschreven is en waarvan een pad sindsdien verhuisd
 *    of verdwenen is. De rij hoort te zeggen wélk pad en wat ermee gebeurd is —
 *    niet "dit document mag kapotte paden hebben".
 *
 * ⚠️⚠️ **Dit register deed tot QS8-600 niets.** Hij stond hier als leeg object,
 *    `beoordeel()` las hem niet, en 📏 een rij erin voor een kapot pad liet de
 *    controle rood op precies dezelfde melding. De dossierrij en het
 *    beslisdocument van QS8-591 stuurden de lezer er wél naartoe.
 *
 * ⚠️ **Zelfde vorm als `ZONDER_BESTAND`, andere betekenis, en die betekenis is
 *    afgedwongen.** `ZONDER_BESTAND` is *met opzet kapot* — een verhuizing die
 *    zijn herkomst noemt, een voorstel. Dit is *klopte toen, veroudert nu*, en
 *    dat kan alleen een beslisdocument: een rij met een `in` buiten
 *    `docs/decisions/` dekt niets en wordt rood als ongebruikt.
 *
 * @type {{ pad: string, in: string, reden: string }[]}
 */
export const HISTORISCH_JUIST = [
  {
    pad: 'src/modules/buddies/aanvragers.tijdelijk.ts',
    in: 'docs/decisions/2026-12-23-de-beheerder-ziet-de-naam-van-wie-aanklopt.md',
    reden:
      'De typebrug van 0425 en 0429 (QS8-1028) is weg sinds de uitrol van ronde 2 (23-12-2026 20:18 UTC): `types:db` ' +
      'maakte hem overbodig, precies zoals punt 7 van het document hem aankondigt.',
  },
  {
    pad: 'src/modules/buddies/goedkeuring.tijdelijk.ts',
    in: 'docs/decisions/2026-12-22-een-groep-kiest-of-een-voltooiing-goedkeuring-vraagt.md',
    reden:
      'De typebrug van 0387 (QS8-926) is weg sinds QS8-990 (23-12-2026): `types:db` na de uitrol van E2 maakte hem ' +
      'overbodig. Het document beschrijft de stand van 22-12.',
  },
  {
    pad: 'src/modules/goals/weekplan.tijdelijk.ts',
    in: 'docs/decisions/2026-12-22-een-planstap-draagt-zijn-eigen-dagen.md',
    reden:
      'De typebrug van 0390 is weg sinds de vervolgstap van QS8-990 (23-12-2026), precies zoals het document hem ' +
      'aankondigt. Het document beschrijft de stand van 22-12.',
  },
  {
    pad: 'tests/beloftes/organisatie-typebrug.test.ts',
    in: 'docs/decisions/2026-11-18-organisatieschermen.md',
    reden:
      'De wekker van de organisatie-typebrug (QS8-657) is weg sinds PR #787 (22-11-2026, besluit Quinten): ' +
      'de brug en zijn toets zijn samen opgeruimd nadat de types hergenereerd waren. Het document beschrijft de stand van 18-11.',
  },
  {
    pad: 'src/modules/commitments/teamtypes.tijdelijk.ts',
    in: 'docs/decisions/2026-11-20-tijdelijk-typebestand-voor-het-strafscherm.md',
    reden:
      'De typebrug van het strafscherm (QS8-698) is weg sinds PR #787 (22-11-2026, besluit Quinten); ' +
      'het document beschrijft de tijdelijke stand van 20-11.',
  },
  {
    pad: 'src/modules/buddies/useAutomatischToetreden.ts',
    in: 'docs/decisions/2026-11-18-een-effect-dat-niemand-rendert-is-een-effect-dat-niemand-bewaakt.md',
    reden:
      'De hook die vanzelf toetrad is weg sinds QS8-964 (22-12-2026): lid worden vraagt altijd een eigen tik. ' +
      'Het document beschrijft de stand van 18-11.',
  },
  {
    pad: 'tests/beloftes/teamtypes-typebrug.test.ts',
    in: 'docs/decisions/2026-11-20-tijdelijk-typebestand-voor-het-strafscherm.md',
    reden:
      'De wekker van die typebrug is samen met de brug weg sinds PR #787 (22-11-2026); ' +
      'het document beschrijft de stand van 20-11.',
  },
];

/** Is dit bestand een beslisdocument — de enige plek waar `HISTORISCH_JUIST` telt? */
const isBeslisdocument = (pad) => pad.startsWith('docs/decisions/');

/**
 * Het ene bestand dat deze controle **voedt** en er daarom buiten valt.
 *
 * ⚠️⚠️ **Niet "testbestanden tellen niet mee".** Die vrijstelling zou te breed
 *    zijn: 📏 één van de dertien bevindingen van 10-09-2026 stond juist in een
 *    test (`tests/rls/koppelbare-doelen.test.ts` wees naar een grendel die
 *    hernoemd was). Alleen de ijking valt erbuiten, en die noemt met opzet paden
 *    die niet bestaan — dat is precies zijn werk. Zou hij ze moeten vermijden,
 *    dan voert hij zijn geval langs de grendel heen en bewaakt hij niets, en dat
 *    is de fout waar CLAUDE.md bij regel 18 voor waarschuwt.
 */
const IJKING = 'tests/scripts/padverwijzing-controle.test.ts';

/** Welke bestandssoorten commentaar of proza kunnen dragen. */
const SOORTEN = /\.(ts|tsx|mjs|sql|md)$/;

/**
 * De extensies die een pad tot een pad maken.
 *
 * ⚠️ De lijst is ruimer dan `SOORTEN`: je mág naar een `.json` of een `.yml`
 *    verwijzen, ze worden alleen zelf niet gescand.
 *
 * ⚠️⚠️ **Eén lijst voor beide vormen, en dat is een besluit** (QS8-432). De
 *    wortelloze vorm hieronder had er eerst een eigen, smallere — zonder
 *    `.json` en `.yml`. 📏 Gemeten: die twee extensies leveren in de wortelloze
 *    vorm vandaag **nul** treffers op, dus de smalle lijst kocht niets en kostte
 *    een tweede plek waar een lezer een verschil moet verklaren dat er niet is.
 *    Twee lijsten die hetzelfde horen te zeggen, gaan uit elkaar lopen.
 */
const EXTENSIES = 'ts|tsx|mjs|sql|md|json|yml|yaml';

/** Een backtick-geciteerd pad dat op een repo-map begint en een extensie draagt. */
const VERWIJZING = new RegExp(
  '`((?:src|app|scripts|docs|supabase|tests)/[A-Za-z0-9._/[\\]()-]+\\.(?:' + EXTENSIES + '))`',
  'g',
);

/**
 * De verwijzingen die met opzet naar een bestand wijzen dat er niet is.
 *
 * ⚠️ **Een register met een reden per rij, en de reden is het punt.** Zonder
 *    reden groeit dit tot de plek waar een echte bevinding zich verstopt.
 *
 * ⚠️ **Sleutel is het paar (pad, in).** Dezelfde kapotte verwijzing in een ánder
 *    bestand is een nieuwe bevinding en geen erfenis.
 */
export const ZONDER_BESTAND = [
  {
    pad: 'src/shared/ui/kiesFoto.ts',
    in: 'src/shared/afbeelding/index.ts',
    reden:
      'De zin noemt de herkomst van een verhuizing en zet de nieuwe plek er ' +
      'direct naast ("toen nog … nu …"). Weghalen zou de meting eronder — ' +
      'waaróm die kiezer de datalaag importeerde — onleesbaar maken. QS8-423 ' +
      'verhuisde hem, QS8-432 vond hem: de eerste vangst van de wortelloze ' +
      'vorm, want zonder src/ ervoor zag de controle hem niet. ' +
      '⚠️ Geen backticks in deze reden: dit bestand scant zichzelf, en een pad ' +
      'tussen backticks in een registerrij is een nieuwe bevinding.',
  },
  {
    pad: 'tests/beloftes/uitsluitlijst-is-alleen-van-jezelf.test.ts',
    in: 'tests/rls/koppelbare-doelen.test.ts',
    reden:
      'De zin luidt "verhuisd uit …" en gaat over een test die met QS8-345 zijn ' +
      'onderwerp verloor. Het bestand hoort weg te zijn; de belofte staat nu op ' +
      'de regel eronder. Een verhuizing die zijn herkomst noemt, is precies wat ' +
      'regel 18 vraagt.',
  },
  {
    pad: 'tests/beloftes/lijstveld.test.ts',
    in: 'tests/beloftes/tekstinvoer.test.ts',
    reden:
      'De naam die dit bestand bijna twee dagen droeg in het beslisdocument van ' +
      'QS8-386, en die nooit bestaan heeft. De kop noemt hem met opzet: wie op ' +
      'die naam zoekt — of op het issue dat hem verzon — hoort bij de grendel ' +
      'zelf uit te komen. QS8-434. ' +
      'Dit is de spiegel van de twee rijen hierboven: die noemen een plek waar ' +
      'iets vandaan kwam, deze een naam waaronder iets gezocht werd. ' +
      '⚠️ Geen backticks in deze reden: dit bestand scant zichzelf.',
  },
  {
    pad: 'scripts/js-bron.mjs',
    in: 'docs/ENGINEER-REVIEW.md',
    reden:
      'Een voorstel en geen bewering: de rij van 01-09-2026 stelt vóór om de twee ' +
      'JS-literaalparsers naar één bestand te trekken. De agenda mag een bestand ' +
      'noemen dat er nog niet is — dat is waar een agenda voor dient.',
  },
];

/**
 * Wortelloze paden: `shared/kiezers/kiesFoto.ts` zonder de `src/` ervoor.
 *
 * ⚠️⚠️ **Waarom alleen déze drie eerste segmenten en niet elk pad zonder
 *    wortel** (QS8-432). 📏 Gemeten: een algemene regel — "elke backtick met een
 *    schuine streep en een code-extensie die nergens oplost" — meldt er **139**,
 *    en ze zijn vrijwel allemaal terecht. `public/manifest.json` en
 *    `.github/workflows/ci.yml` bestáán, hun wortel staat alleen niet in
 *    `MAPPEN`; `_shared/sentry/index.ts` en `rollover/index.ts` zijn relatief
 *    aan `supabase/functions/`; er zit zelfs een URL tussen. **Een controle die
 *    139 dingen meldt, bewaakt niets.**
 *
 *    📏 Met de eerste segmenten beperkt tot de submappen van `src/`: **69 lossen
 *    op, 1 niet** — en die ene was precies de verwijzing waar dit issue om
 *    begon. Nul valse treffers.
 */
const SUBMAPPEN = ['shared', 'modules', 'lib'];
const ZONDER_WORTEL = new RegExp(
  '`((?:' + SUBMAPPEN.join('|') + ')/[A-Za-z0-9._/[\\]()-]+\\.(?:' + EXTENSIES + '))`',
  'g',
);

/**
 * De verwijzingen in één bestandstekst, met regelnummer.
 *
 * Een wortelloos pad krijgt `src/` ervoor: dat is de enige wortel waar
 * `shared/`, `modules/` en `lib/` onder bestaan, en zo is er verder in de
 * controle maar één soort pad.
 */
export function verwijzingenIn(tekst) {
  const gevonden = [];
  tekst.split('\n').forEach((regel, i) => {
    for (const m of regel.matchAll(VERWIJZING)) gevonden.push({ pad: m[1], regel: i + 1 });
    for (const m of regel.matchAll(ZONDER_WORTEL)) {
      gevonden.push({ pad: `src/${m[1]}`, regel: i + 1, wortelloos: m[1] });
    }
  });
  return gevonden;
}

/**
 * De kapotte verwijzingen, plus de registerrijen die niets meer dekken.
 *
 * ⚠️ **De ratel slaat twee kanten op**, zoals bij `levend:controle` en
 *    `regel15:controle`. Een registerrij die niemand meer nodig heeft is óók
 *    rood: anders blijft er een vrijbrief liggen voor een pad dat morgen om een
 *    heel andere reden weer opduikt.
 *
 * ⚠️ Geëxporteerd en zonder bestandssysteem: `bestaat` komt van de aanroeper.
 *    Een controle die je niet kunt voeden, kun je niet ijken.
 *
 * ⚠️ De twee registers komen apart terug (`ongebruikt` en
 *    `historischOngebruikt`), zodat de melding kan zeggen uit wélk register een
 *    rij weg moet. Eén lijst voor beide stuurt de lezer naar het verkeerde.
 */
export function beoordeel(bestanden, bestaat, register = ZONDER_BESTAND, historisch = HISTORISCH_JUIST) {
  const gebruikt = new Set();
  const kapot = [];
  const dekt = (bron, pad) => (r) => r.pad === pad && r.in === bron;

  for (const { pad: bron, tekst } of bestanden) {
    for (const { pad, regel } of verwijzingenIn(tekst)) {
      if (bestaat(pad)) continue;
      const rij =
        register.find(dekt(bron, pad)) ??
        (isBeslisdocument(bron) ? historisch.find(dekt(bron, pad)) : undefined);
      if (rij === undefined) kapot.push({ bron, regel, pad });
      else gebruikt.add(rij);
    }
  }

  const ongebruikt = register.filter((r) => !gebruikt.has(r));
  const historischOngebruikt = historisch.filter((r) => !gebruikt.has(r));
  return { kapot, ongebruikt, historischOngebruikt };
}

/**
 * Of een repo-relatief pad gescand wordt.
 *
 * ⚠️ Geëxporteerd omdat de scope zélf een besluit is en geen bijkomstigheid: dat
 *    een beslisdocument pas vanaf zijn geboortedag meetelt (QS8-591) en
 *    `docs/DEPLOY.md` altijd, is de kern van deze controle en hoort onder test
 *    te staan in plaats van in een `if` te verdwijnen.
 */
export function binnenScope(pad, vanaf = VANAF) {
  if (!SOORTEN.test(pad)) return false;
  if (pad === IJKING) return false;
  if (pad.split('/').some((deel) => deel === 'node_modules' || deel.startsWith('.'))) return false;
  if (BUITEN.some((uit) => pad === uit || pad.startsWith(`${uit}/`))) return false;
  if (pad.startsWith('docs/decisions/')) return geborenVanaf(pad, vanaf);
  return MAPPEN.some((map) => pad === map || pad.startsWith(`${map}/`));
}

/**
 * Draagt dit beslisdocument een datum in zijn naam, en is die niet ouder dan
 * `vanaf`?
 *
 * ⚠️ De datum staat vooraan in de bestandsnaam (`2026-09-24-…md`) en is als
 *    tekst te vergelijken: `YYYY-MM-DD` sorteert lexicografisch gelijk aan
 *    chronologisch. Geen `Date`, geen tijdzone — en dus ook geen tijdberekening
 *    buiten `shared/time` (correctheidsregel 7).
 */
export function geborenVanaf(pad, vanaf = VANAF) {
  const m = /(?:^|\/)(\d{4}-\d{2}-\d{2})-[^/]*\.md$/.exec(pad);
  return m !== null && m[1] >= vanaf;
}

/** Alle scanbare bestanden onder `MAPPEN`, als repo-relatieve paden. */
function bronbestanden() {
  const gevonden = [];
  const loop = (map) => {
    for (const naam of readdirSync(join(WORTEL, map))) {
      const pad = `${map}/${naam}`;
      if (naam === 'node_modules' || naam.startsWith('.')) continue;
      if (statSync(join(WORTEL, pad)).isDirectory()) {
        if (!BUITEN.includes(pad)) loop(pad);
      } else if (binnenScope(pad)) gevonden.push(pad);
    }
  };
  for (const map of MAPPEN) if (existsSync(join(WORTEL, map))) loop(map);
  return gevonden;
}

function hoofd() {
  const bestanden = bronbestanden().map((pad) => ({
    pad,
    tekst: readFileSync(join(WORTEL, pad), 'utf8'),
  }));
  const { kapot, ongebruikt, historischOngebruikt } = beoordeel(bestanden, (p) =>
    existsSync(join(WORTEL, p)),
  );

  if (kapot.length === 0 && ongebruikt.length === 0 && historischOngebruikt.length === 0) {
    console.log(
      `padverwijzing-controle: elk genoemd pad bestaat (${bestanden.length} bestanden).`,
    );
    process.exit(0);
  }

  if (kapot.length > 0) meldKapot(kapot);
  meldOngebruikt(ongebruikt, 'ZONDER_BESTAND');
  meldOngebruikt(historischOngebruikt, 'HISTORISCH_JUIST');
  process.exit(1);
}

function meldKapot(kapot) {
  console.error(`padverwijzing-controle: ${kapot.length} verwijzing(en) naar een bestand dat`);
  console.error('er niet is.\n');
  for (const k of kapot) console.error(`  ${k.bron}:${k.regel}  →  ${k.pad}`);
  console.error(
    '\nNoemt de zin een grendel, ga dan éérst na of die grendel bestaat onder een\n' +
      'andere naam. Bestaat hij niet, dan is de belofte onbewaakt en is de zin het\n' +
      'probleem, niet de verwijzing. Is de verwijzing met opzet kapot — een\n' +
      'verhuizing die zijn herkomst noemt, of een voorstel — zet hem dan mét reden\n' +
      'in ZONDER_BESTAND in dit script. Staat hij in een beslisdocument dat op zijn\n' +
      'eigen dag klopte en is het pad sindsdien verhuisd of verdwenen, dan hoort\n' +
      'hij mét reden in HISTORISCH_JUIST — en alleen dan.',
  );
}

/** Registerrijen die niets meer dekken, met het register bij naam. */
function meldOngebruikt(rijen, register) {
  if (rijen.length === 0) return;
  console.error(`\npadverwijzing-controle: ${rijen.length} rij(en) in ${register} dekken niets`);
  console.error('meer.\n');
  for (const r of rijen) console.error(`  ${r.in}  →  ${r.pad}`);
  console.error(
    `\nHet bestand is er weer, of de zin is weg. Haal de rij uit ${register}:\n` +
      'een vrijbrief die niemand nodig heeft, dekt straks iets anders af.' +
      (register === 'HISTORISCH_JUIST'
        ? '\nStaat de rij in een bestand buiten docs/decisions/, dan telt hij nooit:\n' +
          'daar is ZONDER_BESTAND het register.'
        : ''),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  hoofd();
}
