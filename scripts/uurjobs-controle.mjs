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
 *    vandaag `browsertest.yml` en `netproef.yml` (QS8-893), met een eigen grens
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
 * dan is de uitslag rood. ⚠️ Eén uitzondering (QS8-841): in `uurjobs.yml` is een
 * onleesbare hartslag van `pg_cron` ná de uitrol van 0345 rood, zie
 * `hartslagVerplicht()`.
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
 *    Quinten, 17-11-2026, QS8-641). Sinds QS8-790 staat hij gedeployd en gepland;
 *    sinds QS8-839 roept `pg_cron` hem elk uur aan en vindt `reservejobsUit()`
 *    `koppelen.yml` als reservenet (elke zes uur). Zet je een uurjob bewust uit, zet hem dan hier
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
 * Hoe oud de laatste geslaagde run van een reservejob mag zijn — QS8-835.
 *
 * ⚠️ **Een reservejob is de GitHub-planning die sinds QS8-835 achter `pg_cron`
 *    staat**: `rollover.yml`, `notificaties.yml` en sinds QS8-839 `koppelen.yml` vragen elke
 *    zes uur een run.
 *    📏 Bij het ritme dat GitHub deze repo geeft (~1 op 8, gemeten 06-12-2026) is
 *    dat gemiddeld één run per twee dagen. Drie dagen is de grens waarop het
 *    reservenet zelf als weg geldt; de echte hartslag is die van `pg_cron`
 *    hieronder.
 */
export const GETOLEREERDE_VERTRAGING_RESERVE_UUR = 72;

/**
 * De reservejobs in een map: elke workflow met een `cron:`-regel die elke N uur
 * vuurt: een vaste minuut en een stap in het uurveld (`*` gevolgd door `/6`) — QS8-835.
 * Afgeleid en niet opgesomd. (De cron zelf staat hier niet letterlijk: `*` en `/`
 * achter elkaar sluiten dit commentaar.)
 */
export function reservejobsUit(bestanden) {
  const gevonden = [];
  for (const [naam, tekst] of Object.entries(bestanden)) {
    if (naam === BEWAKER) continue;
    const elkeNUur = tekst
      .split('\n')
      .some((r) => /^\s*-?\s*cron:\s*['"]?\d+\s+[*][/]\d+\s+[*]\s+[*]\s+[*]['"]?\s*(#.*)?$/.test(r));
    if (elkeNUur) gevonden.push(naam);
  }
  return gevonden.sort();
}

/**
 * De jobs die `pg_cron` elk uur aanroept — QS8-835, migratie 0345.
 *
 * ⚠️ Een register, en de naad ernaast staat onder test: dezelfde namen staan in
 *    `cron.schedule('uurjob-<naam>', …)` en in de CHECK `uurjob_aanroepen_job_bekend`
 *    van de migratie. Komt er een job bij in de database en niet hier, dan wordt
 *    hij niet geteld; `tests/scripts/uurjobs-controle.test.ts` legt ze naast elkaar.
 *
 * ⚠️ `koppelen` staat erin sinds QS8-839 (migratie 0351), op :45 en met een
 *    minimumpauze van 50 minuten in het slot. Een overgeslagen run (`te_vroeg`)
 *    antwoordt `ok: true` en telt hier als geslaagd: de pas die al liep deed het werk.
 */
export const PG_CRON_JOBS = ['koppelen', 'notificaties', 'rollover'];

/**
 * Hoeveel geslaagde runs een `pg_cron`-job in 24 uur minstens moet hebben.
 *
 * ⚠️⚠️ **Dit is de frequentiegrens die QS8-835 vroeg, en niet alleen een leeftijd.**
 *    De oude controle keek alleen of de laatste run hooguit 12 uur oud was en bleef
 *    📏 groen bij gaten van 26,5 uur. Gevraagd zijn 24 runs per etmaal; twintig
 *    laat vier mislukte of trage uren toe zonder vals rood, en een planner die
 *    een kwart van de runs laat vallen is hier rood. GitHub haalde er 📏 twee.
 */
export const MIN_GESLAAGD_PER_24U = 20;

/** En de laatste geslaagde run mag niet ouder zijn dan dit: een gat van nu telt ook. */
export const MAX_LEEFTIJD_PG_CRON_UUR = 3;

/**
 * Hoeveel herkansingen een `pg_cron`-job in 24 uur mag hebben — QS8-847, migratie 0350.
 *
 * ⚠️⚠️ **Een geslaagde herkansing kan een kapotte hoofdrun verbergen.** Raakt elke
 *    hoofdrun afgekapt (`volledig: false`) en haalt de herkansing een kwartier later
 *    het werk wel, dan telt de hartslag 24 geslaagd en blijft de grens hierboven
 *    groen. Vóór 0350 was die dag rood. Een herkansing gaat alleen uit als het uur
 *    nog open is (`herkans_uurjob()`), dus elke herkansing is een uur waarin de
 *    hoofdrun het niet haalde. Meer dan drie per etmaal betekent dat de job zijn
 *    uur structureel niet haalt, en dat is werk, zoals `volledig: false` in de
 *    workflow rood is (QS8-688).
 *
 * ⚠️ Vóór 0350 kent de hartslag de kolom niet. Dan is het aantal onbekend en niet
 *    nul, en is deze grens niet gemeten.
 */
export const MAX_HERKANSINGEN_PER_24U = 3;

/**
 * `pg_cron`-jobs die bewust géén herkansing krijgen — QS8-839, migratie 0351.
 *
 * ⚠️ **Een register met een reden per rij, en de naad staat onder test.** De regel
 *    van QS8-847 is dat elke job een kwartier na zijn hoofdrun een herkansing heeft
 *    (`herkans_uurjob()`). Een job hier staat níet in de lijst van `herkans_uurjob()`
 *    en heeft geen `uurjob-<naam>-herkansing`; `tests/scripts/uurjobs-controle.test.ts`
 *    legt dat naast de migraties. Leeg maken mag; een rij erbij vraagt een reden die
 *    zegt waarom een gemist uur voor die job vanzelf wordt ingehaald.
 *
 * @type {Record<string, string>}
 */
export const ZONDER_HERKANSING = {
  koppelen:
    'de huur van 50 minuten maakt een herkansing een kwartier later een no-op, en de ' +
    'wachtrij haalt een gemist uur vanzelf in: vorm_buddygroepen() leest wat er wacht, ' +
    'niet wat er in dit uur bijkwam (beslisdocument QS8-839, §3)',
};

/**
 * De eerste verdachte als `pg_cron` wél aanroept maar niets meer slaagt — QS8-855.
 *
 * ⚠️ De hartslag kent geen statuscode, alleen geslaagd of mislukt. Een rij mislukte
 *    aanroepen zonder recente geslaagde is het beeld van een 401: het JWT-geheim is
 *    geroteerd en `uurjobs_anon_key` in Vault is nog de oude kopie, of
 *    `uurjobs_cron_geheim` loopt niet gelijk met `CRON_SECRET`. Het is een verdachte
 *    en geen diagnose: een functie die 500 geeft, ziet er hier hetzelfde uit. Daarom
 *    noemt de regel de meting (stap 7 van §2.10) en niet de conclusie.
 */
export const ROTATIEHINT =
  '    ↳ Mislukte aanroepen zonder recente geslaagde: kijk eerst of het JWT-geheim of het cron-geheim ' +
  'geroteerd is (een 401 op `uurjobs_anon_key` of `uurjobs_cron_geheim`). Meet met stap 7 van ' +
  'docs/DEPLOY.md §2.10 (`status_code` in `uurjob_aanroepen`).';

/**
 * De tweede verdachte, alleen voor `koppelen`: de matcher stopte op zijn
 * tijdsbudget — QS8-865.
 *
 * ⚠️⚠️ **Hoe `tijd_op` hier aankomt, zonder eigen kolom.** `koppelen` antwoordt dan
 *    `volledig: false`, en `oogst_uurjob_antwoorden()` (0345) telt zo'n antwoord als
 *    mislukt. `tests/beloftes/koppelen-tijd-op-blijft-zichtbaar.test.ts` toetst
 *    die naad tegen het patroon in de laatste definitie van de oogst.
 *
 * ⚠️ **De drempel is die van alle `pg_cron`-jobs, en dat is met opzet.** Rood bij
 *    minder dan `MIN_GESLAAGD_PER_24U` (20) geslaagde runs per 24 uur, dus bij
 *    meer dan vier keer `tijd_op` op een dag, of bij een laatste geslaagde run die
 *    ouder is dan `MAX_LEEFTIJD_PG_CRON_UUR` (3 uur), dus drie keer op rij. Een
 *    enkele trage run is geen verhongering: wat bleef liggen, komt het volgende uur
 *    aan bod. Verhongering achter onvormbare bakken is juist het beeld waarin elke
 *    run stopt, en dat is binnen drie uur rood. Een lagere drempel maakt een
 *    toevallige piek rood; een eigen teller vraagt een migratie voor een signaal
 *    dat de hartslag al draagt.
 */
export const TIJD_OP_HINT =
  '    ↳ koppelen: een mislukte run kan ook betekenen dat de matcher op zijn tijdsbudget stopte ' +
  '(`tijd_op`, QS8-865) en bakken liet liggen. Zoek in Sentry `koppelen_tijd_op`, of lees ' +
  '`net._http_response` (stap 4 van docs/DEPLOY.md §2.11).';

/**
 * De verdachte als er meer herkansingen zijn dan mislukte runs — QS8-1012.
 *
 * ⚠️⚠️ **Een herkansing betekent "het uur stond nog open", en niet "de hoofdrun
 *    mislukte".** Een afgekapte of mislukte hoofdrun telt als mislukt
 *    (`oogst_uurjob_antwoorden()`, 0345), dus elke herkansing daarna heeft een
 *    mislukte run naast zich. Zijn er méér herkansingen dan mislukte runs, dan volgde
 *    er een op een hoofdrun die slaagde en zijn venster niet sloot. (Aan de rand van
 *    de 24 uur kan de telling één schelen; het blijft een verdachte en geen diagnose.)
 *    📏 Op 22-12-2026 stonden 0349 en 0350 twaalf uur op productie vóór de functies
 *    die `sluit_uurjob_venster()` aanroepen: 13 herkansingen, 0 mislukt, geen uur
 *    gemist. De melding zei toen "de hoofdrun haalt zijn uur niet", en dat was onwaar.
 *
 * ⚠️ Het blijft rood: zolang het venster open blijft, draait de job elk uur dubbel.
 */
export const VENSTERHINT =
  '    ↳ Meer herkansingen dan mislukte runs: een geslaagde hoofdrun sluit zijn uurvenster niet, en de job ' +
  'draait dan dubbel. Kijk eerst of de Edge Function ouder is dan migratie 0349 (deploy na de migratie, ' +
  'docs/DEPLOY.md §2.10), en dan in Sentry naar `…_venster_fout`.';

/**
 * Wat de hartslag van `pg_cron` zegt, per job.
 *
 * @param {{ job: string, aangevraagd: number, geslaagd: number, mislukt: number, open: number, laatste_geslaagd: string | null, herkansingen?: number }[]} rijen
 * @param {number} nu  milliseconden
 * @param {boolean} herkansingenVerplicht  0350 staat op productie: een ontbrekende
 *   kolom `herkansingen` is dan rood en niet onbekend (security-review QS8-847, L1).
 */
export function beoordeelHartslag(rijen, nu, herkansingenVerplicht = false) {
  const regels = [];
  let rood = false;
  for (const job of PG_CRON_JOBS) {
    const r = rijen.find((x) => x.job === job);
    if (!r) {
      rood = true;
      regels.push(`✗ pg_cron/${job}: de hartslag kent deze job niet — staat hij in uurjob_hartslag()?`);
      continue;
    }
    const leeftijd = r.laatste_geslaagd === null ? null : (nu - Date.parse(r.laatste_geslaagd)) / UUR;
    const herkansingen = typeof r.herkansingen === 'number' ? r.herkansingen : null;
    const herkTekst = herkansingen === null ? 'herkansingen onbekend (vóór 0350)' : `${herkansingen} herkansing(en)`;
    const telling = `${r.geslaagd} geslaagd, ${r.mislukt} mislukt, ${r.open} open van ${r.aangevraagd} in 24 u, ${herkTekst}`;
    const teWeinig = r.geslaagd < MIN_GESLAAGD_PER_24U;
    const teOud = leeftijd === null || leeftijd > MAX_LEEFTIJD_PG_CRON_UUR;
    const teVaakHerkanst = herkansingen !== null && herkansingen > MAX_HERKANSINGEN_PER_24U;
    const herkansingenWeg = herkansingen === null && herkansingenVerplicht;
    if (teWeinig || teOud || teVaakHerkanst || herkansingenWeg) {
      rood = true;
      const waarom = [
        teWeinig ? `minder dan ${MIN_GESLAAGD_PER_24U} geslaagde runs` : null,
        teVaakHerkanst ? `meer dan ${MAX_HERKANSINGEN_PER_24U} herkansingen: het uur stond na de hoofdrun nog open` : null,
        herkansingenWeg ? `de hartslag mist de kolom herkansingen terwijl ${HERKANSING_MIGRATIE} uitgerold is` : null,
        teOud
          ? leeftijd === null
            ? 'geen enkele geslaagde run'
            : `laatste geslaagde run ${leeftijd.toFixed(1)} u geleden (grens ${MAX_LEEFTIJD_PG_CRON_UUR} u)`
          : null,
      ].filter(Boolean);
      regels.push(`✗ pg_cron/${job}: ${waarom.join(' en ')} — ${telling}.`);
      if (teVaakHerkanst && herkansingen > r.mislukt) regels.push(VENSTERHINT);
      if (teOud && r.mislukt > 0) regels.push(ROTATIEHINT);
      if (job === 'koppelen' && r.mislukt > 0) regels.push(TIJD_OP_HINT);
    } else {
      regels.push(`  pg_cron/${job}: ${telling}, laatste geslaagde run ${leeftijd.toFixed(1)} u geleden.`);
    }
  }
  return { rood, regels };
}

export const GEEN_HARTSLAG =
  'geen HARTSLAG_BESTAND en geen SUPABASE_URL met SUPABASE_SERVICE_ROLE_KEY in de omgeving';

/**
 * De hartslag van `pg_cron` ophalen: `uurjob_hartslag(24)`, alleen voor `service_role`.
 *
 * ⚠️⚠️ **In CI leest dit script de sleutel nooit.** `uurjobs.yml` haalt de hartslag
 *    op in een eigen curl-stap en zet het antwoord in `HARTSLAG_BESTAND`; de stap
 *    die repocode draait, krijgt alleen dat bestand. Zo blijft de belofte van de
 *    bewaker staan: de code uit de repo ziet geen geheim. Lokaal mag het ook met
 *    `SUPABASE_URL` en `SUPABASE_SERVICE_ROLE_KEY` in de omgeving.
 *
 * @param {Record<string, string | undefined>} omgeving
 * @param {typeof fetch} haalOp
 * @param {(pad: string, codering: 'utf8') => string} lees
 */
export async function haalHartslag(omgeving = process.env, haalOp = fetch, lees = (pad, codering) => readFileSync(pad, codering)) {
  const vraag = { bestand: 'HARTSLAG_BESTAND', rpc: 'uurjob_hartslag', body: { p_uren: 24 }, wat: 'hartslag' };
  const json = await haalRpc(vraag, omgeving, haalOp, lees);
  if (!Array.isArray(json)) throw new Error(`de hartslag is geen lijst: ${JSON.stringify(json).slice(0, 200)}`);
  return json;
}

/** Het antwoord van een RPC: uit het bestand van de curl-stap, of lokaal met de sleutel. */
async function haalRpc({ bestand, rpc, body, wat }, omgeving, haalOp, lees) {
  if (omgeving[bestand]) {
    const tekst = lees(omgeving[bestand], 'utf8');
    try {
      return JSON.parse(tekst);
    } catch {
      throw new Error(`${bestand} is geen JSON: ${tekst.slice(0, 200)}`);
    }
  }
  if (!omgeving.SUPABASE_URL || !omgeving.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(GEEN_HARTSLAG.replace('HARTSLAG_BESTAND', bestand));
  }
  const antwoord = await haalOp(`${omgeving.SUPABASE_URL}/rest/v1/rpc/${rpc}`, {
    method: 'POST',
    headers: {
      apikey: omgeving.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${omgeving.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await antwoord.json().catch(() => ({}));
  if (!antwoord.ok) throw new Error(`HTTP ${antwoord.status}: ${json?.message ?? `geen ${wat} in het antwoord`}`);
  return json;
}

/**
 * Hoeveel AI-aanvragen dragen langer tekst dan de bewaartermijn? — QS8-971, 0401.
 *
 * ⚠️⚠️ **Het resultaat en niet de run.** `wis-oude-ai-teksten` is een `pg_cron`-job
 *    in pure SQL: hij roept geen Edge Function aan en staat dus niet in
 *    `uurjob_hartslag()`. Een geslaagde run bewijst bovendien niet dat er gewist
 *    is. Deze telling is de belofte zelf: na 30 dagen (plus drie uur speling)
 *    staat er geen tekst meer. Alles boven nul is rood.
 *
 * @param {Record<string, string | undefined>} omgeving
 * @param {typeof fetch} haalOp
 * @param {(pad: string, codering: 'utf8') => string} lees
 */
export async function haalTekstenOverTermijn(omgeving = process.env, haalOp = fetch, lees = (pad, codering) => readFileSync(pad, codering)) {
  const vraag = { bestand: 'AI_TEKST_BESTAND', rpc: 'ai_teksten_over_termijn', body: {}, wat: 'telling' };
  const json = await haalRpc(vraag, omgeving, haalOp, lees);
  if (!Number.isInteger(json)) throw new Error(`de telling is geen getal: ${JSON.stringify(json).slice(0, 200)}`);
  return json;
}

/** De migratie die `ai_teksten_over_termijn()` neerzet. */
export const AI_TEKST_MIGRATIE = '0401';

/** De migratie die `uurjob_hartslag()` neerzet; vóór haar uitrol bestaat de RPC niet. */
export const HARTSLAG_MIGRATIE = '0345';

/**
 * De migratie die de kolom `herkansingen` aan de hartslag toevoegt (QS8-847).
 *
 * ⚠️ Staat ze op productie en ontbreekt de kolom toch (een rollback, een hotfix
 *    buiten de migratiemap), dan is dat rood en niet "onbekend". Anders bewaakt
 *    de grens op herkansingen stil niets meer (security-review QS8-847, L1).
 */
export const HERKANSING_MIGRATIE = '0350';

/** Staat 0350 volgens `supabase/uitgerold.json` op productie? Onleesbaar is nee: dan is er niets beweerd. */
export function herkansingenVerplicht(leesStand = leesUitrolstand) {
  try {
    return Number(leesStand()) >= Number(HERKANSING_MIGRATIE);
  } catch {
    return false;
  }
}

/** De uitrolstand van productie, als gegeven: `hoogste` uit `supabase/uitgerold.json`. */
function leesUitrolstand() {
  const ruw = JSON.parse(readFileSync(join(WORTEL, 'supabase', 'uitgerold.json'), 'utf8'));
  if (typeof ruw?.hoogste !== 'string') throw new Error('supabase/uitgerold.json mist `hoogste`');
  return ruw.hoogste;
}

/**
 * Is een onleesbare hartslag rood in plaats van ongemeten? — QS8-841.
 *
 * ⚠️⚠️ **In de poort is ongemeten een eigen uitslag; in een workflow niet.** Daar
 *    is exitcode 0 groen, en groen mailt niemand. Tot QS8-841 gaf `uurjobs.yml`
 *    daarom groen bij een verlopen sleutel of een verdwenen RPC, en dan ving
 *    alleen de reservedrempel van 72 uur een stilgevallen `pg_cron` op.
 *
 * Twee voorwaarden, en ze dragen elk een andere helft:
 * - **`HARTSLAG_VERPLICHT=1`**, en die zet alleen `uurjobs.yml`. Lokaal en in de
 *   poort ontbreekt de sleutel per ontwerp; daar blijft het ongemeten.
 * - **`hoogste` in `supabase/uitgerold.json` is minstens `HARTSLAG_MIGRATIE`.**
 *   Vóór de uitrol bestaat de RPC niet en is rood onterecht. Het bestand is de
 *   uitrolstand als gegeven (§2.2b van `docs/DEPLOY.md` commit hem mee), dus de
 *   overgang gebeurt vanzelf met de PR die de uitrol vastlegt, zonder een
 *   instelling in het dashboard die iemand moet onthouden.
 *
 * ⚠️ Is het bestand met de vlag aan niet te lezen, dan is het antwoord ja: wie de
 *    vlag zet, beweert te meten, en zwijgen mag alleen als niemand dat beweerde
 *    (zelfde vorm als `stackBeschikbaarOfFaal()`, QS8-270).
 *
 * @param {Record<string, string | undefined>} omgeving
 * @param {() => string} leesStand  geeft `hoogste` terug
 * @param {string} migratie  de migratie die de gevraagde RPC neerzet
 */
export function hartslagVerplicht(omgeving = process.env, leesStand = leesUitrolstand, migratie = HARTSLAG_MIGRATIE) {
  if (omgeving.HARTSLAG_VERPLICHT !== '1') return false;
  try {
    return Number(leesStand()) >= Number(migratie);
  } catch {
    return true;
  }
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
    ...reservejobsUit(bestanden).map((naam) => ({
      naam,
      soort: 'reservejob',
      drempelUur: GETOLEREERDE_VERTRAGING_RESERVE_UUR,
      verwacht7d: 28,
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
    '⚠ uurjobs-controle: OVERGESLAGEN — de runlijst van GitHub of de hartslag van pg_cron was niet op te halen.\n' +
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
 * De hartslag van `pg_cron` meten. Te weinig runs is rood. Niet op te halen is
 * ongemeten, en in `uurjobs.yml` ná de uitrol van 0345 rood (QS8-841,
 * `hartslagVerplicht()`).
 *
 * @returns {Promise<{ rood: boolean, regels: string[], ongemeten?: string }>}
 */
async function meetHartslag(hartslag, nu, verplicht, herkVerplicht) {
  try {
    return beoordeelHartslag(await hartslag(), nu, herkVerplicht());
  } catch (fout) {
    const reden = fout instanceof Error ? fout.message : String(fout);
    if (!verplicht()) return { rood: false, regels: [], ongemeten: reden };
    return {
      rood: true,
      regels: [
        `✗ pg_cron: de hartslag is niet te lezen (${reden}). ${HARTSLAG_MIGRATIE} staat in ` +
          'supabase/uitgerold.json en HARTSLAG_VERPLICHT=1, dus dit is rood en geen ongemeten.',
      ],
    };
  }
}

/**
 * De bewaartermijn van AI-tekst meten (QS8-971). Zelfde drie uitkomsten als de
 * hartslag: boven nul is rood, onleesbaar is ongemeten, en in `uurjobs.yml` ná de
 * uitrol van 0401 is onleesbaar rood.
 *
 * @returns {Promise<{ rood: boolean, regels: string[], ongemeten?: string }>}
 */
async function meetBewaartermijn({ haal, verplicht }) {
  try {
    const aantal = await haal();
    if (aantal === 0) return { rood: false, regels: ['  ai-tekst: geen aanvraag draagt tekst van voorbij de bewaartermijn.'] };
    return {
      rood: true,
      regels: [
        `✗ ai-tekst: ${aantal} AI-aanvraag/aanvragen dragen nog tekst na de bewaartermijn van 30 dagen. ` +
          'Kijk of `wis-oude-ai-teksten` loopt: docs/DEPLOY.md §2.12.',
      ],
    };
  } catch (fout) {
    const reden = fout instanceof Error ? fout.message : String(fout);
    if (!verplicht()) return { rood: false, regels: [], ongemeten: reden };
    return { rood: true, regels: [`✗ ai-tekst: de telling is niet te lezen (${reden}), en ${AI_TEKST_MIGRATIE} is uitgerold.`] };
  }
}

const BEWAARTERMIJN = {
  haal: haalTekstenOverTermijn,
  verplicht: () => hartslagVerplicht(process.env, leesUitrolstand, AI_TEKST_MIGRATIE),
};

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
export async function hoofd(
  leesBestanden = leesWorkflows,
  haal = haalRuns,
  nu = Date.now(),
  hartslag = haalHartslag,
  verplicht = hartslagVerplicht,
  herkVerplicht = herkansingenVerplicht,
  bewaartermijn = BEWAARTERMIJN,
) {
  const bestanden = leesBestanden();
  const jobs = bewaakteJobsUit(bestanden);
  if (jobs.length === 0) {
    console.error('✗ uurjobs-controle: er is geen enkele uurjob gevonden in .github/workflows/.');
    return 1;
  }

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

  // ⚠️ De hartslag van `pg_cron` (QS8-835): de bron die er sinds 0345 toe doet.
  const h = await meetHartslag(hartslag, nu, verplicht, herkVerplicht);
  const t = await meetBewaartermijn(bewaartermijn);
  rood ||= h.rood || t.rood;
  regels.push(...h.regels, ...t.regels);
  if (h.ongemeten !== undefined) ongemeten.push({ naam: 'pg_cron', reden: h.ongemeten });
  if (t.ongemeten !== undefined) ongemeten.push({ naam: 'ai-tekst', reden: t.ongemeten });

  for (const r of regels) (r.startsWith('✗') ? console.error : console.log)(r);
  for (const w of waarschuwingen) console.error(w);
  if (ongemeten.length > 0) meldOverslag(ongemeten);
  if (rood) return 1;
  if (ongemeten.length === 0) {
    const soorten = jobs.map((j) => `${j.naam} (${j.drempelUur} u)`).join(', ');
    console.log(
      `uurjobs-controle: ${jobs.length} geplande job(s) hebben binnen hun grens gelopen: ${soorten}; ` +
        `pg_cron: ${PG_CRON_JOBS.join(', ')} (≥ ${MIN_GESLAAGD_PER_24U} per 24 u).`,
    );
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
