/**
 * De laatste uitslag van elke geplande workflow op `main` — QS8-966.
 *
 * ⚠️⚠️ **Waarom dit bestaat.** `hoofdrun:stand` keek naar `ci.yml` en
 *    `advisories.yml`. 📏 `uurjobs.yml` en `koppelen.yml` waren sinds half
 *    december dagen achter elkaar rood, en hij zei "groen" of "draait nog".
 *    Een rode geplande job is geen eigenschap van een commit, dus de CI-run op
 *    `main` kan hem nooit tonen.
 *
 * ⚠️ **De lijst is afgeleid uit `.github/workflows/`** (elke `cron:`-regel) en
 *    niet opgesomd: een nieuwe geplande workflow telt vanzelf mee. De grens voor
 *    "niet gedraaid" komt uit `uurjobs-controle.mjs`, zodat er geen tweede getal
 *    is dat ervan weg kan lopen.
 *
 * ⚠️ **Wat dit niet is:** `uurjobs:controle` vraagt of een job vaak genoeg
 *    liep en leest de hartslag van `pg_cron`. Dit vraagt alleen wat de laatste
 *    uitslag was.
 */
import {
  GETOLEREERDE_VERTRAGING_RESERVE_UUR,
  GETOLEREERDE_VERTRAGING_UUR,
} from './uurjobs-controle.mjs';

const UUR = 3_600_000;

/**
 * Rood dat bekend en terecht is. Elke regel heeft een reden en een einddatum
 * (`tot`, JJJJ-MM-DD in UTC, die dag telt nog mee). Daarna is het weer gewoon
 * rood. Een regel dekt alleen een rode run: een workflow die niet draait, blijft
 * gemeld.
 *
 * ⚠️ **Houd dit een paar regels lang** (QS8-966). Een lang register is een
 *    melding die iedereen leert overslaan, met een omweg.
 *
 * @type {Array<{ workflow: string, reden: string, tot: string }>}
 */
export const BEKEND_ROOD = [];

/** Het interval in uren van één cron-expressie; `null` voor een vorm die we niet kennen. */
function intervalVanCron(cron) {
  const [minuut, uur, ...rest] = cron.trim().split(/\s+/);
  if (rest.join(' ') !== '* * *' || !/^\d+$/.test(minuut ?? '')) return null;
  if (uur === '*') return 1;
  const [ster, stap] = (uur ?? '').split('/');
  if (ster === '*' && /^\d+$/.test(stap ?? '')) return Number(stap);
  return /^\d+$/.test(uur ?? '') ? 24 : null;
}

/**
 * De geplande workflows in een map, met hun kortste interval.
 *
 * ⚠️ Het patroon is verankerd aan het begin van de regel, zodat een
 *    uitgecommentarieerde `# - cron:` niet meetelt.
 *
 * @param {Record<string, string>} bestanden naam → inhoud
 * @returns {Array<{ naam: string, interval: number | null }>}
 */
export function geplandeWorkflows(bestanden) {
  const uit = [];
  for (const [naam, tekst] of Object.entries(bestanden)) {
    const crons = tekst
      .split('\n')
      .map((r) => /^\s*-?\s*cron:\s*['"]?([^'"#]+?)['"]?\s*(#.*)?$/.exec(r)?.[1])
      .filter((c) => c !== undefined);
    if (crons.length === 0) continue;
    const intervallen = crons.map(intervalVanCron);
    const interval = intervallen.includes(null) ? null : Math.min(...intervallen);
    uit.push({ naam, interval });
  }
  return uit.sort((a, b) => a.naam.localeCompare(b.naam));
}

/** Hoe oud de laatste geplande run mag zijn voordat de workflow "niet gedraaid" heet. */
export function grensNietGedraaid(interval) {
  return interval === 1 ? GETOLEREERDE_VERTRAGING_UUR : GETOLEREERDE_VERTRAGING_RESERVE_UUR;
}

/** Alleen dit is een uitslag; `cancelled`, `skipped` en een lopende run zijn er geen. */
function isUitslag(run) {
  return (
    run?.status === 'completed' &&
    ['success', 'failure', 'timed_out'].includes(run?.conclusion ?? '')
  );
}

function tijd(run) {
  return Date.parse(run?.run_started_at ?? run?.created_at ?? '');
}

/** De oudste run van de rode reeks die nu loopt. */
function beginVanRood(uitslagen) {
  const groen = uitslagen.findIndex((r) => r.conclusion === 'success');
  const reeks = groen === -1 ? uitslagen : uitslagen.slice(0, groen);
  return reeks[reeks.length - 1];
}

/** Waarom er niets te zeggen valt over deze workflow, of `null`. */
function redenNietGedraaid(uitslagen, interval, nu) {
  const gepland = uitslagen.find((r) => r.event === 'schedule');
  if (gepland === undefined) return 'geen afgeronde geplande run tussen de laatste runs op main';
  const uren = (nu - tijd(gepland)) / UUR;
  if (!Number.isFinite(uren)) return 'de tijd van de laatste geplande run is onleesbaar';
  const grens = grensNietGedraaid(interval);
  if (uren <= grens) return null;
  return `de laatste geplande run is ${Math.floor(uren)} uur oud (grens ${grens})`;
}

/** Het oordeel over de laatste uitslag van een workflow die wel draait. */
function uitslagStand(uitslagen, interval, nu) {
  const laatste = uitslagen[0];
  const url = laatste.html_url ?? '';
  if (laatste.conclusion === 'success') return { stand: 'groen', url };
  const uren = (nu - tijd(beginVanRood(uitslagen))) / UUR;
  // ⚠️ Een onleesbare tijd maakt rood niet jonger: die telt als lang rood.
  const lang = !Number.isFinite(uren) || uren > interval;
  const reden = Number.isFinite(uren) ? `rood sinds ${Math.floor(uren)} uur` : 'rood';
  return { stand: lang ? 'rood' : 'vers-rood', reden, url };
}

/**
 * De stand van één geplande workflow.
 *
 * Standen: `groen`, `vers-rood` (korter dan het interval), `rood` (langer),
 * `niet-gedraaid` en `onleesbaar` (runlijst of cron niet te lezen).
 *
 * @param {Array<object>} runs nieuwste eerst, zoals de GitHub-API ze geeft
 * @param {number | null} interval uren
 * @param {number} nu milliseconden sinds epoch
 */
export function werkstroomStand(runs, interval, nu = Date.now()) {
  if (interval === null) return { stand: 'onleesbaar', reden: 'onbekende cron-vorm' };
  const uitslagen = (runs ?? []).filter(isUitslag);
  const stil = redenNietGedraaid(uitslagen, interval, nu);
  // ⚠️ Rood gaat vóór stil: een rode laatste run blijft het zwaarste signaal.
  if (uitslagen.length > 0 && uitslagen[0].conclusion !== 'success') {
    const uit = uitslagStand(uitslagen, interval, nu);
    return stil === null ? uit : { ...uit, reden: `${uit.reden}; ${stil}`, stil: true };
  }
  if (stil !== null) return { stand: 'niet-gedraaid', reden: stil };
  return uitslagStand(uitslagen, interval, nu);
}

/**
 * Leg het register van bekend rood over de standen.
 *
 * ⚠️ Een verlopen, onvolledige of loze regel wordt gemeld en telt niet: anders
 *    dekt een vergeten regel het volgende rood.
 *
 * @param {Array<{ naam: string, stand: string, stil?: boolean }>} standen
 * @param {Array<{ workflow: string, reden: string, tot: string }>} register
 */
export function pasRegisterToe(standen, register = BEKEND_ROOD, nu = Date.now()) {
  const vandaag = new Date(nu).toISOString().slice(0, 10);
  const meldingen = [];
  const uit = standen.map((s) => ({ ...s }));
  for (const regel of register) {
    const doel = uit.find((s) => s.naam === regel.workflow);
    const geldig = /^\d{4}-\d{2}-\d{2}$/.test(regel.tot ?? '') && (regel.reden ?? '').trim().length > 10;
    if (!geldig) meldingen.push(`register: de regel voor ${regel.workflow} mist een reden of een einddatum.`);
    else if (doel === undefined) meldingen.push(`register: ${regel.workflow} is geen geplande workflow.`);
    else if (regel.tot < vandaag) meldingen.push(`register: de regel voor ${regel.workflow} is verlopen (${regel.tot}).`);
    else if (doel.stand === 'groen') meldingen.push(`register: ${regel.workflow} is groen, de regel kan eruit.`);
    else if ((doel.stand === 'rood' || doel.stand === 'vers-rood') && !doel.stil) {
      doel.stand = 'bekend-rood';
      doel.reden = `${regel.reden} (tot en met ${regel.tot})`;
    }
  }
  return { standen: uit, meldingen };
}

const MERK = {
  groen: '  groen        ',
  'vers-rood': '✗ rood         ',
  rood: '✗ ROOD         ',
  'bekend-rood': '· bekend rood  ',
  'niet-gedraaid': '· NIET GEDRAAID',
  onleesbaar: '· ONGEMETEN    ',
};

/** Alleen groen en bekend rood laten de exitcode op nul. */
export function workflowsInOrde(standen) {
  return standen.every((s) => s.stand === 'groen' || s.stand === 'bekend-rood');
}

/** De regels over de geplande workflows, elke workflow één keer. */
export function workflowRegels({ standen, meldingen }) {
  const regels = ['', 'Geplande workflows op `main` (laatste uitslag):'];
  for (const { naam, stand, reden, url } of standen) {
    regels.push(`  ${MERK[stand]}  ${naam}${reden ? `: ${reden}` : ''}`);
    if (url && stand !== 'groen') regels.push(`      ${url}`);
  }
  for (const m of meldingen) regels.push(`  · ${m}`);
  return regels;
}
