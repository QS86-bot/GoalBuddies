#!/usr/bin/env node
/**
 * poort — alles wat groen moet zijn vóór een push, in één commando.
 *
 * ⚠️ **Waarom dit bestaat.** Op 28-08-2026 ging PR #100 rood op
 *    `klokgrens:controle`, en niet omdat die controle iets nieuws vond: hij
 *    vond precies waar hij voor gemaakt is. De fout was dat er vóór de push
 *    **vier van de tweeëntwintig** controles gedraaid waren. Met tweeëntwintig
 *    losse commando's is "ik heb de poort gedraaid" geen uitspraak meer maar een
 *    inschatting, en een inschatting die je zelf maakt over je eigen werk.
 *
 * ⚠️ **Hij stopt niet bij de eerste rode.** Dat is met opzet: één ronde hoort je
 *    álles te vertellen wat er stuk is, niet het eerste dat toevallig vooraan
 *    staat. Drie keer pushen om drie fouten te vinden kost drie CI-rondes.
 *
 * ⚠️ **Een controle die geen database heeft, is niet groen.** Hij is
 *    *ongemeten*, en dat is iets anders. `klokgrens`, `functies`,
 *    `kolomrechten`, `pin` en `zichtbaarheid` lezen `pg_get_functiondef()` —
 *    zonder stack zeggen ze niets. Die staan apart in het overzicht, zodat
 *    "alles groen" zonder stack niet als bewijs telt. Start hem met
 *    `npm run rls:stack`.
 *
 * Draaien: `npm run poort`. Met `--snel` blijven de testsuites achterwege
 * — bedoeld om tussendoor te kijken, niet om op te pushen.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));

/**
 * De stappen, in de volgorde waarin ze het snelst iets zeggen.
 *
 * ⚠️ **`tests` is sinds QS8-702 alleen de `unit`-groep** (`npm test` =
 *    `vitest run --project unit`) en raakt nooit een database; de RLS-bestanden
 *    draaien uitsluitend in de stap `RLS-suite`, met `RLS_DOEL=lokaal`. Daarvóór
 *    draaide `tests` een kaal `vitest run` — beide groepen — en dus de RLS-suite
 *    tegen productie zodra `.env` de sleutels en `RLS_TEST_ALLOW_PROD=1` droeg.
 *    `tests/beloftes/rls-doel-raakt-productie-niet-vanzelf.test.ts` wordt rood
 *    als een van beide schakels terugschuift.
 */
export const STAPPEN = [
  { naam: 'typecheck', commando: 'typecheck', soort: 'basis' },
  { naam: 'lint', commando: 'lint', soort: 'basis' },
  { naam: 'tests', commando: 'test', soort: 'suite' },
  // ⚠️ **De browsergroep (QS8-809).** Sinds QS8-808 staat `tests/browser/` niet
  //    meer in `unit`, en draaide de poort de spatiebalktest van QS8-804 dus niet
  //    meer mee. Zonder Chromium is deze stap *ongemeten*, niet groen en niet
  //    rood: zie `geenBrowser()`.
  { naam: 'browser', commando: 'test:browser', soort: 'suite', browser: true },
  // ⚠️ **De database-vrije tests uit `tests/rls/`, ook zonder stack (QS8-918).** Zonder deze stap telde de poort de hele
  //    rls-groep als ongemeten en liet hij ook de tests lopen die alleen bronbestanden lezen: zo ging #934 lokaal groen
  //    en in CI rood. De stap kan nooit een database bereiken (zie `scripts/rls-zonder-stack.mjs`); hij is dus nooit
  //    `ongemeten`, en een test die stil gaat skippen maakt hem rood via een ondergrens.
  { naam: 'RLS zonder stack', commando: 'rls:zonderstack', soort: 'suite' },
  { naam: 'RLS-suite', commando: 'rls:lokaal', soort: 'suite', database: true },
];

/**
 * Elke `*:controle` uit `package.json` hoort hier automatisch bij.
 *
 * ⚠️ **Automatisch, en dat is het hele punt.** Een handmatige lijst raakt
 *    achter zodra iemand een controle toevoegt, en dan is die controle er wel
 *    maar draait hij niet mee. Dat is dezelfde fout als de vier van #100, alleen
 *    stiller.
 */
export function controlesUit(scripts) {
  return Object.keys(scripts)
    .filter((naam) => naam.endsWith(':controle'))
    .sort();
}

/** Welke controles een opgebouwde database nodig hebben om iets te bewijzen. */
export const HEEFT_DATABASE_NODIG = new Set([
  'klokgrens:controle',
  'tijdzones:controle',
  'functies:controle',
  'kolomrechten:controle',
  // ⚠️ Leest `pg_class`, `pg_policy` en `pg_proc`: welke tabellen `authenticated`
  //    DELETE geven en of daar iets tegenover staat. Zonder database meet hij niets.
  'deleterecht:controle',
  'pin:controle',
  'gedeelde-identiteit:controle',
  'logboek:controle',
  'zichtbaarheid:controle',
  'register:controle',
  // ⚠️ Leest `pg_proc`, niet de migratiebestanden — zonder database meet hij niets.
  'definers:controle',
  // ⚠️ Bouwt het schema van nul op en speelt elk bestand twee keer af (QS8-413).
  'idempotent:controle',
  // ⚠️ Leest `pg_proc`: welke functies zijn `immutable` met nul argumenten (QS8-433).
  'volatiliteit:controle',
  // ⚠️ Leest `pg_get_function_arguments()`: welke argumenten een `DEFAULT NULL`
  //    dragen (QS8-594). Zonder database meet hij niets — en het antwoord hangt
  //    af van het schema, niet van de migratiebestanden.
  'defaultnull:controle',
  // ⚠️ Leest `pg_get_functiondef()`: de vorm waarin een `app.`-sleutel
  //    vergeleken wordt (QS8-491). Zonder database meet hij niets.
  'sleutelvorm:controle',
  // ⚠️ Leest `pg_class.relacl` en `pg_attribute`: welke kolommen staan er op een
  //    tabel met een tabelbrede SELECT-grant (QS8-457).
  'groepskolommen:controle',
  // ⚠️ Leest `pg_trigger`, de kolomgrants en `pg_policy`: welke tabellen een
  //    client kan volschrijven en of daar een rem op staat (QS8-522).
  'rem:controle',
  // ⚠️ Leest `pg_proc` én de uitvoerrechten: welke functies een globale job zijn
  //    (QS8-577). De lijst komt met opzet niet uit de migratiebestanden — een
  //    lijst die je met de hand bijhoudt, handhaaf je op de vorm die je
  //    toevallig intypt.
  'jobbereik:controle',
  // ⚠️ Leest `pg_proc` en `pg_get_viewdef()`: welke functie of view buiten `net`
  //    `net.*` noemt en voor anon of authenticated bruikbaar is (QS8-893).
  'netaanroep:controle',
  // ⚠️ Speelt de migraties af op een eigen lege database en leest daarna `pg_proc`,
  //    `pg_aggregate`, `pg_depend` en `pg_class` (QS8-1096), en sinds QS8-1101 ook
  //    `pg_constraint` en `pg_policy` voor de foreign keys met een actie. Zonder server meet hij niets.
  'definercatalogus:controle',
]);

/**
 * Deelt een uitkomst in.
 *
 * ⚠️ Drie uitkomsten en niet twee. Een controle die zijn database niet vond, is
 *    níét geslaagd — hij heeft niets gemeten. Dat verschil verdwijnt zodra je
 *    hem als groen telt, en dan meldt de poort "alles groen" over een schema dat
 *    niemand heeft aangeraakt.
 */
export function beoordeel({
  code,
  uitvoer,
  heeftDatabaseNodig,
  heeftBrowserNodig = false,
  soort = 'controle',
}) {
  // ⚠️ **Eerst de overslag, en die staat bewust vóór de exitcode.**
  //    `functies:controle` en `register:controle` printen "OVERGESLAGEN" en
  //    geven daarna **exitcode 0**. Voor elke poort die alleen naar de exitcode
  //    kijkt, zijn ze dus groen terwijl ze niets gemeten hebben — precies de
  //    vorm die deze codebase al drie keer duur betaald heeft. CI draait ze niet
  //    (zie `.github/workflows/ci.yml`), dus daar loog niets; lokaal wél.
  //
  // ⚠️ **Alleen een controle mag zichzelf overslaan, en dat is de reparatie van
  //    31-08.** Een testsuite kan niet "geen sleutel" hebben; als daar
  //    `OVERGESLAGEN` in de uitvoer staat, is dat de ínhoud van een test — een
  //    diff, een fixture, een verwachting — en geen mededeling van de stap zelf.
  //
  //    Dit is de derde ronde op dezelfde val. Eerst stond het patroon op het
  //    kale woord en maskeerde het een rode suite. Toen is het verankerd op de
  //    regelvorm die een controle schrijft. Op 31-08 bleek dat nog steeds niet
  //    genoeg: `tests/scripts/adviseur-controle.test.ts` viel om, de diff toonde
  //    de regel `⚠ adviseur-controle: OVERGESLAGEN — ...` uit het script zelf,
  //    en die past exact op het verankerde patroon. De poort noemde een rode
  //    suite "ongemeten".
  //
  //    Een tekstpatroon kan dit niet oplossen: elk patroon dat de échte melding
  //    vindt, vindt ook een citaat ervan. De grens moet dus om de stapsoort
  //    liggen en niet om de tekst.
  if (soort === 'controle' && OVERGESLAGEN.test(uitvoer)) return 'ongemeten';

  if (code === 0) return 'groen';

  // ⚠️ **Een geweigerde gebruiker is rood en niet ongemeten, en dat is QS8-268.**
  //    `GEEN_DATABASE` hieronder matcht op `connection to server`, en élke
  //    psql-mislukking begint met die zin — ook die waarbij de server prima
  //    draait en alleen de rol of het wachtwoord niet klopt. Zonder deze regel
  //    heet zo'n kapotte instelling dus "zonder database", en dan herhaalt de
  //    poort precies de onwaarheid die de vijf controles zelf vertelden.
  //
  // ⚠️ **Hier staat géén `soort`-grens, en dat is nagemeten en niet vergeten.**
  //    `OVERGESLAGEN` hierboven heeft er wel een, omdat die regel een geslaagde
  //    stap alsnog kan omkatten en dus een citaat kan treffen. Deze staat ná
  //    `code === 0`, dus een suite die de melding alleen cíteert is dan al
  //    groen; en een suite die zelf faalt, is met of zonder deze regel rood.
  //    Een grens die geen enkel geval verandert, is geen grendel maar een
  //    geruststelling — de ijking van QS8-268 vond hem groen onder mutatie.
  if (GEWEIGERD.test(uitvoer)) return 'rood';

  if (heeftDatabaseNodig && GEEN_DATABASE.test(uitvoer)) return 'ongemeten';

  if (heeftBrowserNodig && geenBrowser(uitvoer) !== null) return 'ongemeten';

  return 'rood';
}

/**
 * De twee foutregels die zeggen dat er hier geen browser te starten valt.
 *
 * ⚠️ **`Executable doesn't exist` en niet elke fout bij het starten.** Dat is de
 *    melding van Playwright als de browserrevisie niet op schijf staat: de
 *    push-CI, een laptop zonder `npx playwright install`, of een cloudimage met
 *    een andere revisie. Valt `chromium.launch()` om een andere reden om — een
 *    ontbrekende bibliotheek, een crash — dan ís er een browser en is dat rood.
 *    De tweede regel is de eigen melding van de tests in `tests/browser/` als
 *    `playwright` zelf niet te laden is.
 */
const GEEN_BROWSER =
  /^Error: (?:browserType\.launch: Executable doesn't exist|BROWSER_TEST=1 maar `playwright` is niet te laden)/;

/** Een foutregel zoals vitest hem schrijft: aan het begin van de regel. */
const FOUTREGEL = /^\w*Error: /;

/**
 * Haalt de ANSI-kleurcodes uit de uitvoer.
 *
 * ⚠️ **In CI kleurt vitest zijn uitvoer, ook zonder terminal.** Daar staat de
 *    foutregel als `\x1b[31m\x1b[1mError\x1b[22m: …`, en dan begint hij niet
 *    met `Error:`. 📏 Zo viel de naadtest op 06-12-2026 in CI om, terwijl hij
 *    lokaal groen was: de stap zonder browser heette daar rood.
 */
const KLEURCODE = /\x1b\[[0-9;]*m/g;
function zonderKleur(tekst) {
  return tekst.replace(KLEURCODE, '');
}

/**
 * Zegt waarom de browserstap niets gemeten heeft, of `null` als hij wél iets mat.
 *
 * ⚠️⚠️ **Elke foutregel moet een geen-browserregel zijn, niet één ervan.** Een
 *    test die faalt en in zijn diff de melding citeert, heeft óók een
 *    `AssertionError:` aan het begin van een regel, en is dus rood. Dat is de les
 *    van `OVERGESLAGEN` hierboven: een patroon dat de echte melding vindt, vindt
 *    ook een citaat ervan, tenzij je eist dat er niets anders mis is.
 *
 * ⚠️ **Zonder foutregel is het rood.** Een run die faalt zonder te zeggen
 *    waarom, heeft niet bewezen dat er geen browser was.
 */
export function geenBrowser(uitvoer) {
  const fouten = zonderKleur(uitvoer)
    .split('\n')
    .filter((regel) => FOUTREGEL.test(regel));
  if (fouten.length === 0 || !fouten.every((regel) => GEEN_BROWSER.test(regel))) return null;
  return fouten.some((regel) => regel.includes('playwright'))
    ? '`playwright` is hier niet te laden'
    : 'geen Chromium op deze machine (`Executable doesn\'t exist`)';
}

/**
 * Hoe een stap eruitziet die zijn database niet vond.
 *
 * ⚠️ `fetch failed` en `lokale-stack` horen erbij omdat de RLS-suite zonder
 *    stack daarop afknapt en niet op een psql-melding. Zonder die twee is een
 *    suite die niets kon draaien "rood", en dan verdwijnt hij tussen de echte
 *    fouten in plaats van te zeggen dat er niets gemeten is.
 */
const GEEN_DATABASE =
  /geen database|kon niet verbinden|connection to server|fetch failed|lokale-stack/i;

/**
 * De eigen regel van een controle die wél verbond en werd geweigerd.
 *
 * ⚠️ **Het anker is de regelvorm die het script schrijft, niet de psql-tekst.**
 *    `verbindingsmelding()` in `scripts/psql.mjs` schrijft hem; wie hem hier
 *    verandert, verandert hem daar mee. Zie QS8-268.
 */
const GEWEIGERD = /^[^\n]*\b[\w-]+(?:-controle|:controle)?:\s*GEWEIGERD\b/m;

/**
 * De eigen overslag-regel van een controle, en niet het woord ergens in een lap
 * uitvoer.
 *
 * ⚠️ **Dit patroon stond eerst op het kale woord, en dat was fout op een manier
 *    die deze codebase kent: het maskeerde een échte rode test.** Een falende
 *    test toonde een diff van dít bestand, daar stond het woord in, en de poort
 *    noemde de hele suite "ongemeten" in plaats van rood. Een grendel die een
 *    fout in stilte omzet in een overslag is erger dan geen grendel. Daarom
 *    ankert hij nu op de regel die een controle zelf schrijft.
 */
const OVERGESLAGEN = /^[^\n]*\b[\w-]+(?:-controle|:controle)?:\s*OVERGESLAGEN\b/m;

/**
 * Draait één stap en geeft zijn exitcode én álle uitvoer terug.
 *
 * ⚠️ **`spawnSync` en niet `execFileSync`, en dat is een reparatie waar deze
 *    poort zijn eigen bestaansreden op verloor.** `execFileSync` geeft bij een
 *    geslaagde afloop alléén stdout terug; stderr komt er pas uit via de
 *    foutafhandeling, dus alleen als de stap rood is.
 *
 *    Precies de twee controles waarvoor `beoordeel()` hierboven geschreven is —
 *    `functies:controle` en `register:controle` — schrijven hun `OVERGESLAGEN`
 *    naar **stderr** en eindigen daarna met **exitcode 0**. Die regel werd dus
 *    weggegooid vóórdat `beoordeel()` hem kon zien, en de poort meldde ze als
 *    groen terwijl ze niets gemeten hadden. De drieverdeling stond er wel en
 *    kwam voor die twee gevallen nooit aan.
 *
 *    Nagemeten op 31-08-2026: `execFileSync` op een proces dat naar stderr
 *    schrijft en met 0 eindigt, geeft `""` terug; `spawnSync` geeft de regel.
 *    Zie QS8-239.
 */
export function draai(commando) {
  // ⚠️ **`shell: true` met de opdracht als één string, en dat is een reparatie
  //    waar de héle poort op Windows op omviel.** `npm` is daar `npm.cmd`, en
  //    Node weigert sinds de mitigatie van CVE-2024-27980 (24.x) een `.cmd` te
  //    spawnen zonder shell: `spawnSync('npm', …)` geeft ENOENT, `npm.cmd` geeft
  //    EINVAL. Elke stap viel dus om met "kon niet starten" — niet rood om wat
  //    hij mat, maar omdat hij nooit draaide. Op Linux/CI werkte het, dus het
  //    bleef verborgen.
  //
  //    De opdracht gaat als één string en niet als (commando, args): met een
  //    args-array plús `shell: true` waarschuwt Node (DEP0190) dat argumenten
  //    niet ge-escaped worden, en die waarschuwing zou 33 keer door de uitvoer
  //    lopen. `commando` is een vaste scriptnaam uit `package.json` (hooguit met
  //    een `:` erin), geen gebruikersinvoer, dus er valt niets te injecteren.
  const uitkomst = spawnSync(`npm run --silent ${commando}`, {
    cwd: WORTEL,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });

  // ⚠️ Ging het spawnen zelf mis (npm niet gevonden), dan is er geen exitcode.
  //    Dat is rood en geen overslag: er is niets gedraaid en dus niets gemeten,
  //    maar het is ook geen bewuste overslag van de stap zelf.
  if (uitkomst.error) {
    return { code: 1, uitvoer: `poort: ${commando} kon niet starten — ${uitkomst.error.message}` };
  }

  return {
    code: uitkomst.status ?? 1,
    uitvoer: `${uitkomst.stdout ?? ''}${uitkomst.stderr ?? ''}`,
  };
}

/**
 * De uitslag naar het scherm, en de exitcode die erbij hoort.
 *
 * ⚠️ **Losgetrokken uit `hoofd()` en niet omdat de vijftig knelde.** Deze functie
 *    beantwoordt één vraag — *wat zeg je tegen de lezer* — en `hoofd()` de
 *    andere: *wat draai je*. Ze veranderen ook om verschillende redenen: de
 *    ene als er een stap bijkomt, de andere als een melding de lezer naar de
 *    verkeerde oorzaak stuurt. Dat laatste is op 07-09-2026 twee keer gebeurd.
 *
 * @returns de exitcode: 0 alleen als alles groen én gemeten is.
 */
export function meldUitslag(uitkomsten, aantalStappen) {
  const rood = uitkomsten.filter((u) => u.oordeel === 'rood');
  const ongemeten = uitkomsten.filter((u) => u.oordeel === 'ongemeten');

  for (const u of rood) {
    process.stderr.write(`\n──── ${u.naam} ────\n${u.uitvoer.trimEnd()}\n`);
  }

  process.stdout.write('\n');
  if (ongemeten.length > 0) {
    // ⚠️ **Niet "zonder database".** Dat was één advies voor vier oorzaken, en
    //    het stuurde de lezer naar `npm run rls:stack` terwijl `adviseur:` en
    //    `register:controle` een productiesleutel missen, `audit:controle` het
    //    npm-register, en `pgversie:controle` de database juist wél bereikt —
    //    die meldt zich ongemeten omdat de lokale major een andere is dan die
    //    van productie. Zelfde klasse als QS8-268: een melding die stelliger is
    //    dan wat er gemeten is.
    //
    //    ⚠️⚠️ **Twee sessies vonden dit op dezelfde dag los van elkaar**, via
    //    QS8-191 en QS8-177, en allebei omdat ze een controle toevoegden die
    //    niet in het ene verhaal paste. Een zin die maar één oorzaak kent,
    //    wordt onwaar zodra de tweede erbij komt — en er komt er altijd een.
    process.stdout.write(
      `· ${ongemeten.length} controle(s) hebben niets gemeten: ${ongemeten.map((u) => u.naam).join(', ')}.\n` +
        '  Lees per controle de reden die hij zelf noemt — een database, een\n' +
        '  productiesleutel, het npm-register, of een Postgres-major die niet die\n' +
        '  van productie is. Niet elke ongemeten controle wacht op\n' +
        '  `npm run rls:stack`, en één advies voor alle gevallen stuurt de lezer\n' +
        '  naar de verkeerde oorzaak.\n\n',
    );
    for (const u of ongemeten.filter((x) => x.reden)) {
      process.stdout.write(`  ${u.naam}: ${u.reden}.\n`);
    }
  }

  if (rood.length > 0) {
    process.stderr.write(`✗ ${rood.length} van de ${aantalStappen} staan rood.\n`);
    return 1;
  }

  if (ongemeten.length > 0) {
    process.stderr.write(
      `✗ Niets staat rood, maar ${ongemeten.length} controle(s) hebben niets gemeten.\n` +
        '  Dat is geen groene poort. Zie hierboven.\n',
    );
    return 1;
  }

  process.stdout.write(`poort: ${aantalStappen} stappen, allemaal groen en allemaal gemeten.\n`);
  return 0;
}

/**
 * Het oordeel over één stap uit de lijst, met de reden als hij niets mat.
 *
 * ⚠️ **Losgetrokken uit `hoofd()` voor QS8-809, en om de naad.** `beoordeel()`
 *    kent de browserregel alleen als iemand hem `heeftBrowserNodig` meegeeft;
 *    die vlag komt van de stap. Stond deze koppeling alleen in `hoofd()`, dan
 *    kon geen test zien dat hij ontbrak, en was de stap zonder Chromium rood
 *    terwijl elke test van `beoordeel()` groen bleef.
 */
export function beoordeelStap(stap, { code, uitvoer }) {
  const oordeel = beoordeel({
    code,
    uitvoer,
    heeftDatabaseNodig: stap.database === true,
    heeftBrowserNodig: stap.browser === true,
    soort: stap.soort,
  });
  const reden = oordeel === 'ongemeten' && stap.browser ? geenBrowser(uitvoer) : null;
  return { oordeel, reden };
}

async function hoofd() {
  const snel = process.argv.includes('--snel');
  // ⚠️ Met `readFileSync` en niet met een import-attribuut: die syntax slikt de
  //    ESLint-parser van dit project niet, en een script dat de poort bewaakt
  //    hoort zelf door de poort te komen.
  const pakket = JSON.parse(readFileSync(join(WORTEL, 'package.json'), 'utf8'));

  const stappen = [
    ...STAPPEN.filter((s) => !(snel && s.soort === 'suite')),
    ...controlesUit(pakket.scripts).map((naam) => ({
      naam,
      commando: naam,
      soort: 'controle',
      database: HEEFT_DATABASE_NODIG.has(naam),
    })),
  ];

  const uitkomsten = [];
  for (const stap of stappen) {
    const { code, uitvoer } = draai(stap.commando);
    const { oordeel, reden } = beoordeelStap(stap, { code, uitvoer });
    uitkomsten.push({ ...stap, oordeel, uitvoer, reden });
    const teken = oordeel === 'groen' ? '✓' : oordeel === 'ongemeten' ? '·' : '✗';
    process.stdout.write(`${teken} ${stap.naam}\n`);
  }

  process.exit(meldUitslag(uitkomsten, stappen.length));
}

// ⚠️ `pathToFileURL` en geen sjabloonstring: op Windows levert `file://${...}`
//    een pad met backslashes op en start het script zichzelf nooit. De CI-job
//    "Scripts op Windows" bewaakt dat, en hij ving deze fout hier ook echt.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await hoofd();
}
