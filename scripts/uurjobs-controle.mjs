#!/usr/bin/env node
/**
 * De uurjobs hebben een hartslag — QS8-637.
 *
 * ⚠️⚠️ **Waarom dit bestaat: *niet draaien* produceert geen fout.**
 *    `rollover.yml` en `notificaties.yml` vragen elk om een run per uur, en
 *    GitHub's `schedule:` is best-effort. 📏 Gemeten op 05-10-2026 over de laatste
 *    zeven dagen: **31 runs per workflow in plaats van ~168**, dus 18,5%, met een
 *    gemiddeld interval van 5,3 uur en een grootste gat van 9,0 uur (rollover) en
 *    7,4 uur (notificaties). Elke run die wél vuurde was `success`. Geen enkel
 *    signaal dat dit project had, kon daar rood van worden: een run die er niet
 *    is, is dezelfde klasse als de uitslag die er niet was
 *    (`docs/decisions/2026-09-07-de-uitslag-die-er-niet-was.md`).
 *
 * ⚠️ **De hartslag is de runlijst van GitHub zelf, en dat is met opzet.** Een
 *    workflow is alleen `success` als de Edge Function `200` én `"ok":true`
 *    teruggaf (zie de laatste stap van `rollover.yml`), dus een geslaagde run ís
 *    het bewijs dat de job gelopen heeft. Een eigen hartslag in de database
 *    vraagt een migratie, een wijziging in beide functies en een deploy — en
 *    deployen kan vanuit een bouwsessie niet. De afweging staat in
 *    `docs/decisions/2026-10-05-schedule-is-best-effort-en-de-hartslag-is-de-runlijst.md`.
 *
 * ⚠️ **De getolereerde vertraging is `GETOLEREERDE_VERTRAGING_UUR` en dat is een
 *    ander budget dan `GRACE_HOURS`.** De coulance (12 uur) is er voor de
 *    gebruiker die zijn week te laat afsluit; de rollover mag een cyclus pas
 *    afschrijven ná die 12 uur (`closableUserCycle()`), en een trage job schuift
 *    het afschrijven dus *later* maar nooit *eerder*. De twee tellen op: het
 *    laatste moment waarop een gemiste week is afgeschreven ligt hoogstens
 *    `GRACE_HOURS` + `GETOLEREERDE_VERTRAGING_UUR` na de cyclusgrens.
 *
 * Wat hij vindt: de lijst uurjobs leidt hij **af** uit `.github/workflows/` — een
 * workflow met een `schedule:` waarvan de cron elk uur vuurt — en niet uit een
 * opsomming. Een derde uurjob wordt zo vanzelf bewaakt.
 *
 * ⚠️ **Sinds QS8-810 ook de nachtjobs**: elke workflow met een dagelijkse cron,
 *    vandaag alleen `browsertest.yml`, met een eigen grens
 *    (`GETOLEREERDE_VERTRAGING_NACHTJOB_UUR`, drie dagen). De cron vaker laten
 *    vuren is afgewezen: dat kost minuten zodra de repo privé is (QS8-126), en
 *    een vaker gevraagde planning is net zo best-effort. Afweging in
 *    `docs/decisions/2026-12-06-de-nachtelijke-browsertest-krijgt-een-hartslag.md`.
 *
 * Wat hij niet kan, en dat staat erbij: hij meet alleen als iemand hem draait.
 * Daarom staat hij naast een eigen geplande workflow (`uurjobs.yml`), waarvan een
 * rode run door GitHub gemaild wordt — dat is het signaal. Die workflow is zelf
 * een `schedule:` en dus zelf best-effort; wie bewaakt de bewaker? Niemand, en
 * dat is een gemeten grens en geen vergeten stap.
 *
 * Zonder token, zonder netwerk, of met een afgewezen token meet hij niets: dan
 * gaat er een `OVERGESLAGEN` naar stderr en is de exitcode 0. De poort telt hem
 * dan als *ongemeten*, niet als groen. Is een andere job wél gemeten en te oud,
 * dan is de uitslag rood.
 *
 * Gebruik: `npm run uurjobs:controle` (`GITHUB_TOKEN` of `GH_TOKEN` nodig; in een
 * cloudsessie `NODE_USE_ENV_PROXY=1`, anders gaat Node niet langs de proxy).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));
const WORKFLOWS = join(WORTEL, '.github', 'workflows');

/**
 * Hoe lang een uurjob mag uitblijven voordat dat een bevinding is.
 *
 * 📏 Gemeten op 05-10-2026 over zeven dagen: grootste gat 9,0 uur. Twaalf laat
 * drie uur marge zonder dat een gat van een halve dag onopgemerkt blijft.
 */
export const GETOLEREERDE_VERTRAGING_UUR = 12;

/** De workflow die de anderen bewaakt; die bewaakt zichzelf niet. */
export const BEWAKER = 'uurjobs.yml';

const UUR = 3_600_000;

/**
 * Workflows die een uurjob zijn of worden, maar bewust niet op de planning staan.
 * De reden staat hier én in het bestand zelf.
 *
 * ⚠️ **Vandaag leeg, en dat is de stand en geen vergeten opruiming.** Tot QS8-790
 *    stond hier `koppelen.yml`: de Edge Function `koppelen` stond niet op
 *    productie en werd pas gedeployd ná de meldingstest van QS8-634 (besluit van
 *    Quinten, 17-11-2026, QS8-641). Sinds QS8-790 staat hij gedeployd en gepland,
 *    en vindt `uurjobsUit()` hem vanzelf, met de uurjobgrens van
 *    `GETOLEREERDE_VERTRAGING_UUR`. Zet je een uurjob bewust uit, zet hem dan hier
 *    terug mét reden — en met "planning staat UIT" in het workflowbestand zelf.
 *
 * @type {Record<string, string>}
 */
export const BEWUST_NIET_GEPLAND = {};

/**
 * De uurjobs in een map: elke workflow met een `cron:`-regel die elk uur vuurt
 * (`<minuut> * * * *`).
 *
 * ⚠️ **De regel is verankerd aan het begin, en dat is wat een uitgecommentarieerde
 *    cron buiten houdt** — `# - cron: '0 * * * *'` begint met een `#` en matcht dus
 *    niet. 📏 Een aparte knip van commentaarregels was hier dode code: met de
 *    knip eruit blijft elke toets groen (gemeten bij de ijking, QS8-637). Wat
 *    wél moet kunnen is een commentaar *achter* de cron: een uurjob met
 *    `- cron: '5 * * * *' # elk uur` is er een, en een anker op het regeleinde
 *    zou hem missen.
 */
export function uurjobsUit(bestanden) {
  const gevonden = [];
  for (const [naam, tekst] of Object.entries(bestanden)) {
    if (naam === BEWAKER) continue;
    const elkUur = tekst
      .split('\n')
      .some((r) => /^\s*-?\s*cron:\s*['"]?\S+\s+\*\s+\*\s+\*\s+\*['"]?\s*(#.*)?$/.test(r));
    if (elkUur) gevonden.push(naam);
  }
  return gevonden.sort();
}

/**
 * Hoe oud de laatste geslaagde run van een nachtjob mag zijn — QS8-810.
 *
 * 📏 Gemeten op 06-12-2026 over de geplande runs van `browsertest.yml` sinds
 * 24-11: elf runs, alle `success`, het grootste gat 31,5 uur (30-11 13:52 →
 * 01-12 21:19). De cron vraagt om 03:17 UTC en de runs vuren tussen 02:30 en
 * 21:19: GitHub schuift een dagelijkse planning soms een halve dag op. Drie
 * dagen laat ruim twee gemiste nachten toe. Een kortere grens maakt de bewaker
 * rood op een vertraging die geen gat is; een langere laat de belofte van
 * QS8-804 een werkweek ongemeten.
 */
export const GETOLEREERDE_VERTRAGING_NACHTJOB_UUR = 72;

/**
 * De nachtjobs in een map: elke workflow met een `cron:`-regel die één keer per
 * dag vuurt (`<minuut> <uur> * * *`, met een vast uur) — QS8-810.
 *
 * ⚠️ Afgeleid en niet opgesomd, net als `uurjobsUit()`. Een tweede dagelijkse
 *    workflow wordt zo vanzelf bewaakt. Een wekelijkse (`17 3 * * 1`) valt er
 *    met opzet buiten: drie dagen is daar geen grens maar een vals rood.
 */
export function nachtjobsUit(bestanden) {
  const gevonden = [];
  for (const [naam, tekst] of Object.entries(bestanden)) {
    if (naam === BEWAKER) continue;
    const dagelijks = tekst
      .split('\n')
      .some((r) => /^\s*-?\s*cron:\s*['"]?\d+\s+\d+\s+\*\s+\*\s+\*['"]?\s*(#.*)?$/.test(r));
    if (dagelijks) gevonden.push(naam);
  }
  return gevonden.sort();
}

/**
 * Wat er bewaakt wordt, met de grens en het verwachte ritme per job.
 *
 * ⚠️ **`alleenMain` geldt voor de nachtjob en niet voor de uurjob.** Een uurjob
 *    roept productie aan; een geslaagde run is bewijs dat de job gelopen heeft,
 *    vanaf welke tak hij ook gestart is. De browsertest toetst **code**: een
 *    `workflow_dispatch` op een featuretak bewijst iets over die tak en niets
 *    over `main`. Telde hij mee, dan kon een handmatige run op een tak een week
 *    lang een groene hartslag geven terwijl `main` niet gemeten werd.
 */
export function bewaakteJobsUit(bestanden) {
  return [
    ...uurjobsUit(bestanden).map((naam) => ({
      naam,
      soort: 'uurjob',
      drempelUur: GETOLEREERDE_VERTRAGING_UUR,
      verwacht7d: 168,
      alleenMain: false,
    })),
    ...nachtjobsUit(bestanden).map((naam) => ({
      naam,
      soort: 'nachtjob',
      drempelUur: GETOLEREERDE_VERTRAGING_NACHTJOB_UUR,
      verwacht7d: 7,
      alleenMain: true,
    })),
  ];
}

/**
 * Wat de runlijst van één workflow zegt.
 *
 * @param {{ event: string, created_at: string }[]} runs  alleen geslaagde runs
 * @param {number} nu  milliseconden
 */
export function beoordeelRuns(runs, nu, drempelUur = GETOLEREERDE_VERTRAGING_UUR) {
  const tijden = runs.map((r) => Date.parse(r.created_at)).sort((a, b) => b - a);
  if (tijden.length === 0) return { oordeel: 'geen', leeftijdUur: null };

  const leeftijdUur = (nu - tijden[0]) / UUR;
  const gepland = runs
    .filter((r) => r.event === 'schedule')
    .map((r) => Date.parse(r.created_at))
    .filter((t) => nu - t <= 7 * 24 * UUR)
    .sort((a, b) => a - b);
  const gaten = gepland.slice(1).map((t, i) => (t - gepland[i]) / UUR);
  const grootsteGatUur = gaten.length ? Math.max(...gaten) : null;

  return {
    oordeel: leeftijdUur > drempelUur ? 'te-oud' : 'ok',
    leeftijdUur,
    gepland7d: gepland.length,
    grootsteGatUur,
  };
}

/** Eén regel per workflow, in de vorm die de lezer nodig heeft om te besluiten. */
export function regelVoor(naam, b, drempelUur = GETOLEREERDE_VERTRAGING_UUR, verwacht7d = 168) {
  if (b.oordeel === 'geen') {
    return `✗ ${naam}: geen enkele geslaagde run gevonden — de job is nooit gelopen.`;
  }
  const leeftijd = b.leeftijdUur.toFixed(1);
  const ritme = `${b.gepland7d} geplande run(s) in 7 dagen (~${verwacht7d} verwacht)`;
  const gat = b.grootsteGatUur === null ? '' : `, grootste gat ${b.grootsteGatUur.toFixed(1)} u`;
  if (b.oordeel === 'te-oud') {
    return `✗ ${naam}: laatste geslaagde run is ${leeftijd} u geleden, getolereerd is ${drempelUur} u — ${ritme}${gat}.`;
  }
  return `  ${naam}: laatste geslaagde run ${leeftijd} u geleden (getolereerd ${drempelUur} u) — ${ritme}${gat}.`;
}

function leesWorkflows() {
  const uit = {};
  for (const naam of readdirSync(WORKFLOWS).filter((n) => /\.ya?ml$/.test(n))) {
    uit[naam] = readFileSync(join(WORKFLOWS, naam), 'utf8');
  }
  return uit;
}

/**
 * De drie vragen die we aan GitHub stellen over dezelfde workflow — QS8-644.
 *
 * ⚠️⚠️ **Eén vraag was te weinig, en dat is een waarneming en geen theorie.** 📏 De
 *    eerste run van `uurjobs.yml` (05-10-2026, `37288102981`) werd rood op een
 *    runlijst die de **nieuwste acht** runs van de rollover niet bevatte: *34,4 u
 *    geleden, 23 geplande runs*, terwijl de runs 360 t/m 367 er wél waren en
 *    allemaal `success`. 43 minuten later gaf dezelfde controle groen, en op afroep
 *    geven de drie vragen hieronder hetzelfde antwoord. De oorzaak is niet
 *    vastgesteld; zie `docs/decisions/2026-10-05-schedule-is-best-effort-en-de-hartslag-is-de-runlijst.md`.
 *
 * ⚠️ **De regel die dit wél kan afdwingen: een run die bestaat is bewijs, en een run
 *    die in één lijst ontbreekt is dat niet.** De drie vragen hebben elk een eigen
 *    filter en dus een eigen kans om achter te lopen. De controle neemt de
 *    **vereniging** van wat ze samen zien. Dat kan nooit een vals groen geven — een
 *    run die in een lijst staat, bestaat — en een vals rood vraagt dat alle drie
 *    tegelijk achterlopen. Loopt er één uiteen, dan staat dat in de uitvoer, zodat
 *    het patroon zich in de runlogs opbouwt in plaats van uit één waarneming.
 */
export const VARIANTEN = {
  'zonder filter': '',
  'status=success': '&status=success',
  'event=schedule': '&event=schedule',
};

const PAGINA = 100;

/** Welke runs een variant hoort te zien — waar zijn filter ze niet uitsluit. */
const ZIET = {
  'zonder filter': () => true,
  'status=success': (r) => r.conclusion === 'success',
  'event=schedule': (r) => r.event === 'schedule',
};

/**
 * De geslaagde runs van alle varianten samen, zonder dubbelen, en wat elke variant
 * miste.
 *
 * @param {Record<string, object[] | Error>} lijsten  per variant de runs, of de fout
 */
export function samenvoegen(lijsten) {
  const perId = new Map();
  for (const lijst of Object.values(lijsten)) {
    if (!Array.isArray(lijst)) continue;
    for (const r of lijst) if (r.conclusion === 'success') perId.set(r.id, r);
  }
  const successen = [...perId.values()];

  const mist = [];
  for (const [variant, lijst] of Object.entries(lijsten)) {
    if (!Array.isArray(lijst)) continue;
    // ⚠️ Een volle pagina is afgekapt: wat ouder is dan haar oudste run hoort er
    //    niet in te staan en telt dus niet als gemist.
    const afkap = lijst.length >= PAGINA ? Math.min(...lijst.map((r) => Date.parse(r.created_at))) : -Infinity;
    const gezien = new Set(lijst.map((r) => r.id));
    const gemist = successen.filter(
      (r) => ZIET[variant](r) && !gezien.has(r.id) && Date.parse(r.created_at) > afkap,
    );
    if (gemist.length) mist.push({ variant, aantal: gemist.length, nieuwste: gemist.map((r) => r.created_at).sort().at(-1) });
  }
  return { successen, mist };
}

/** De meldingen over varianten die uiteenliepen of niet op te halen waren. */
export function afwijkingsRegels(naam, lijsten, mist) {
  const regels = [];
  for (const m of mist) {
    regels.push(
      `⚠ ${naam}: de runlijst '${m.variant}' mist ${m.aantal} geslaagde run(s) die een andere lijst wél ziet ` +
        `(de nieuwste van ${m.nieuwste}). De uitslag leunt op de vereniging van de lijsten.`,
    );
  }
  for (const [variant, lijst] of Object.entries(lijsten)) {
    if (!Array.isArray(lijst)) regels.push(`⚠ ${naam}: de runlijst '${variant}' was niet op te halen (${lijst.message}).`);
  }
  return regels;
}

/**
 * De runs van één workflow in één variant, nieuwste eerst, alle uitslagen.
 *
 * ⚠️ Coderegel 14: elke externe call heeft een timeout. Een mislukte of
 *    afgewezen aanvraag wordt geen lege lijst maar een fout met de reden — een
 *    lege lijst is "de job is nooit gelopen", en dat is een bevinding die deze
 *    controle niet mag verzinnen.
 */
export const GEEN_TOKEN = 'geen GITHUB_TOKEN of GH_TOKEN in de omgeving';

/**
 * ⚠️ **Zonder token wordt er niet gevraagd, en dat is QS8-810.** Anoniem werkt
 *    het vandaag, maar alleen omdat de repo publiek is (QS8-126 maakt hem privé,
 *    en dan is het antwoord 404) en binnen de anonieme limiet van een gedeeld
 *    IP. Een uitslag die van die twee toevalligheden afhangt is geen meting; de
 *    controle zegt dan *ongemeten* met de reden erbij. CI heeft altijd een token.
 *
 * @param {string} naam
 * @param {string} variant
 * @param {Record<string, string | undefined>} omgeving
 * @param {typeof fetch} haalOp
 */
export async function haalRuns(naam, variant, omgeving = process.env, haalOp = fetch) {
  const token = omgeving.GITHUB_TOKEN || omgeving.GH_TOKEN;
  if (!token) throw new Error(GEEN_TOKEN);
  const repo = omgeving.GITHUB_REPOSITORY || 'QS86-bot/GoalBuddies';
  const url = `https://api.github.com/repos/${repo}/actions/workflows/${naam}/runs?per_page=${PAGINA}${VARIANTEN[variant]}`;
  const antwoord = await haalOp(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(30_000),
  });
  const json = await antwoord.json().catch(() => ({}));
  if (!antwoord.ok || !Array.isArray(json.workflow_runs)) {
    throw new Error(`HTTP ${antwoord.status}: ${json.message ?? 'geen runlijst in het antwoord'}`);
  }
  return json.workflow_runs;
}

/** Alle varianten voor één workflow; een mislukte variant wordt haar fout, geen uitzondering. */
async function haalAlle(naam, haal) {
  const namen = Object.keys(VARIANTEN);
  const uitslagen = await Promise.all(
    namen.map((v) => haal(naam, v).catch((fout) => (fout instanceof Error ? fout : new Error(String(fout))))),
  );
  return Object.fromEntries(namen.map((v, i) => [v, uitslagen[i]]));
}

function meldOverslag(ongemeten) {
  console.error(
    '⚠ uurjobs-controle: OVERGESLAGEN — de runlijst van GitHub was niet op te halen.\n' +
      ongemeten.map(({ naam, reden }) => `  ${naam}: ${reden}\n`).join('') +
      '  Zonder die lijst valt er niets te zeggen over de hartslag van die job(s). Dat is\n' +
      '  geen groene uitslag maar een ongemeten. Zet `GITHUB_TOKEN` of `GH_TOKEN` (een\n' +
      '  verlopen token geeft 401), en in een cloudsessie gaat Node alleen langs de\n' +
      '  proxy met `NODE_USE_ENV_PROXY=1`.',
  );
}

/** Eén job meten: `null` als geen enkele lijst op te halen was. */
async function meetJob(job, haal, nu) {
  const lijsten = await haalAlle(job.naam, haal);
  const gelukt = Object.values(lijsten).filter(Array.isArray);
  if (gelukt.length === 0) return { ongemeten: Object.values(lijsten)[0].message };
  const { successen, mist } = samenvoegen(lijsten);
  const telt = job.alleenMain ? successen.filter((r) => r.head_branch === 'main') : successen;
  const b = beoordeelRuns(telt, nu, job.drempelUur);
  return {
    b,
    regel: regelVoor(job.naam, b, job.drempelUur, job.verwacht7d),
    waarschuwingen: afwijkingsRegels(job.naam, lijsten, mist),
  };
}

/**
 * Drie uitkomsten, en rood weegt zwaarder dan ongemeten — QS8-810.
 *
 * ⚠️ Tot QS8-810 gaf de eerste job waarvan geen lijst op te halen was meteen
 *    OVERGESLAGEN terug, en dan viel een rode job die al gemeten was weg. Nu
 *    meet hij elke job: is er één te oud, dan is de uitslag rood (exitcode 1),
 *    ook als een andere ongemeten bleef. Alleen zonder rood en met een ongemeten
 *    job is het OVERGESLAGEN (exitcode 0, de poort telt dat als ongemeten).
 *
 * @param {() => Record<string, string>} leesBestanden  de workflows, naam → tekst
 * @param {(naam: string, variant: string) => Promise<object[]>} haal  de runs van één workflow in één variant
 */
export async function hoofd(leesBestanden = leesWorkflows, haal = haalRuns, nu = Date.now()) {
  const bestanden = leesBestanden();
  if (uurjobsUit(bestanden).length === 0) {
    console.error('✗ uurjobs-controle: er is geen enkele uurjob gevonden in .github/workflows/.');
    return 1;
  }
  const jobs = bewaakteJobsUit(bestanden);

  const regels = [];
  const waarschuwingen = [];
  const ongemeten = [];
  let rood = false;
  for (const job of jobs) {
    const m = await meetJob(job, haal, nu);
    if (m.ongemeten !== undefined) {
      ongemeten.push({ naam: job.naam, reden: m.ongemeten });
      continue;
    }
    waarschuwingen.push(...m.waarschuwingen);
    rood ||= m.b.oordeel !== 'ok';
    regels.push(m.regel);
  }

  for (const r of regels) (r.startsWith('✗') ? console.error : console.log)(r);
  for (const w of waarschuwingen) console.error(w);
  if (ongemeten.length > 0) meldOverslag(ongemeten);
  if (rood) return 1;
  if (ongemeten.length === 0) {
    const soorten = jobs.map((j) => `${j.naam} (${j.drempelUur} u)`).join(', ');
    console.log(`uurjobs-controle: ${jobs.length} geplande job(s) hebben binnen hun grens gelopen: ${soorten}.`);
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // ⚠️ `process.exitCode` en geen proces-exit: dit draait na een `await fetch`
  //    (de GitHub-API), en dat crasht op Windows (QS8-684, QS8-704).
  hoofd().then((code) => {
    process.exitCode = code;
  });
}
