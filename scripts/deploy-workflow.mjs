#!/usr/bin/env node
/**
 * De poort van `.github/workflows/deploy-web.yml` — QS8-718.
 *
 * Drie dingen, en alleen die drie:
 *
 *   1. de beslissingen die de workflow neemt vóór hij een geheim aanraakt
 *      (welke commit, staat hij op `main`, is `Alles groen` er geslaagd), als
 *      pure functies die los te voeden zijn;
 *   2. de bezwaren tegen de workflow zelf (`bezwaren()`), zodat een test hem kan
 *      inlezen en rood wordt als er een trigger of een lek bij komt;
 *   3. de rem van QS8-840 (`beoordeelRem()`): een echte deploy vraagt een
 *      bevestigde sha én het secret `DEPLOY_SLEUTEL`.
 *
 * ⚠️ **Waarom dit een script is en geen `run:`-blok in de YAML.** Een beslissing
 *    in een shellregel is niet te ijken: je kunt haar niet voeden met "een
 *    mislukte run naast een geslaagde" zonder GitHub aan te roepen. Hier is de
 *    uitslag een functie van een lijst, en `tests/scripts/deploy-workflow.test.ts`
 *    biedt hem elke vorm aan. Dezelfde reden als `scripts/ci-controles.mjs`.
 *
 * ⚠️ **Dit script leest geen enkel geheim behalve `GITHUB_TOKEN`** (alleen lezen,
 *    `checks: read`) en, in de stap `rem`, of `DEPLOY_SLEUTEL` gezet is. Het
 *    schrijft nooit een waarde uit de omgeving naar de uitvoer.
 *    De deploy zelf — Hostinger-token, Supabase-sleutels — blijft
 *    `scripts/deploy-web.mjs`; er is geen tweede deploypad.
 *
 * Gebruik (alleen in de workflow):
 *   INVOER_SHA=… node scripts/deploy-workflow.mjs sha      # schrijft sha=<40 hex>
 *   REPO=… SHA=… GITHUB_TOKEN=… node scripts/deploy-workflow.mjs groen
 *   MODUS=… BEVESTIGING=… SHA=… DEPLOY_SLEUTEL=… node scripts/deploy-workflow.mjs rem   # QS8-840
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

/** De naam van de samenvattende job in `ci.yml`. */
export const POORT_NAAM = 'Alles groen';

/** Wat een sha-invoer mag zijn: `main`, of een (afgekorte) commit-hash. */
const HASH = /^[0-9a-f]{7,40}$/i;

/**
 * Leest het invoerveld `sha`.
 *
 * ⚠️ **Strenger dan git zelf, met opzet.** `git rev-parse` neemt ook `HEAD~3`,
 *    een tagnaam of `origin/andere-branch`; de invoer komt van een telefoon, en
 *    "alleen wat op `main` staat" begint bij een vorm die niets anders toelaat.
 *
 * @param {string | undefined} invoer
 * @returns {{ok: true, soort: 'main' | 'hash', waarde: string} | {ok: false, reden: string}}
 */
export function beoordeelShaInvoer(invoer) {
  const kaal = (invoer ?? '').trim();

  if (kaal === '' || kaal === 'main') return { ok: true, soort: 'main', waarde: 'main' };
  if (HASH.test(kaal)) return { ok: true, soort: 'hash', waarde: kaal.toLowerCase() };

  return {
    ok: false,
    reden: 'De sha moet `main` zijn of een commit-hash van 7 tot 40 hexadecimale tekens.',
  };
}

/**
 * Of `Alles groen` op een commit geslaagd is.
 *
 * ⚠️ **Eén rode weegt zwaarder dan een groene ernaast.** PR #583 droeg op één
 *    commit twee `Alles groen`-checks met tegengestelde uitslag en is zo gemerged
 *    (zie de kop van `poort` in `ci.yml`). Hier is dat het geval waarin je niet
 *    wilt dat de groene wint: er moet minstens één geslaagd zijn én er mag er
 *    geen enkele rood, onvoltooid of onbekend zijn.
 *
 * ⚠️ **`cancelled` en `skipped` tellen niet mee, in geen van beide richtingen.**
 *    Een afgebroken run heeft niets gemeten; `ci.yml` breekt op `main` bovendien
 *    nooit af. Ze mogen dus geen groen afdwingen, maar ook niet rood maken.
 *
 * ⚠️ **Alleen runs van GitHub Actions.** Wie `checks: write` heeft kan een check
 *    met deze naam aanmaken; zonder de app te toetsen is "Alles groen" een
 *    naam en geen uitslag.
 *
 * @param {{name?: string, status?: string, conclusion?: string | null,
 *          app?: {slug?: string} | null}[]} runs
 * @returns {{ok: boolean, reden: string}}
 */
export function beoordeelAllesGroen(runs) {
  const van = (runs ?? []).filter(
    (r) => r.name === POORT_NAAM && r.app?.slug === 'github-actions',
  );

  if (van.length === 0) {
    return { ok: false, reden: `Geen \`${POORT_NAAM}\` van GitHub Actions op deze commit.` };
  }
  if (van.some((r) => r.status !== 'completed')) {
    return { ok: false, reden: `\`${POORT_NAAM}\` loopt nog op deze commit. Wacht tot hij klaar is.` };
  }

  const telt = van.filter((r) => r.conclusion !== 'cancelled' && r.conclusion !== 'skipped');
  const niet = telt.filter((r) => r.conclusion !== 'success');

  if (niet.length > 0) {
    const soorten = [...new Set(niet.map((r) => r.conclusion ?? 'onbekend'))].join(', ');
    return { ok: false, reden: `\`${POORT_NAAM}\` is niet groen op deze commit (${soorten}).` };
  }
  if (telt.length === 0) {
    return { ok: false, reden: `Alleen afgebroken of overgeslagen \`${POORT_NAAM}\`-runs: er is niets gemeten.` };
  }

  return { ok: true, reden: `\`${POORT_NAAM}\` is groen (${telt.length} run${telt.length === 1 ? '' : 's'}).` };
}

/** De naam van het tweede secret dat een echte deploy ontgrendelt (QS8-840, optie D). */
export const SLEUTEL_NAAM = 'DEPLOY_SLEUTEL';

/**
 * Mag deze run een echte deploy doen? De rem van QS8-840, optie D (B + C).
 *
 * ⚠️⚠️ **Waarom dit bestaat.** De rem van QS8-718 is de omgeving `productie` met
 *    Quinten als *required reviewer*. In een privé-repo zonder betaald plan is die
 *    regel er niet (aanname uit de GitHub-documentatie, nog niet gemeten), en dan
 *    kan iedereen met schrijfrechten modus `echt` starten. Deze rem werkt zonder
 *    betaald plan, en naast de reviewer-regel als die er wél is.
 *
 * Twee sleutels, en beide moeten kloppen:
 *   - **B, de bevestiging**: de invoer `bevestig` is (het begin van) de sha die
 *     de poort-job vaststelde, minstens 7 tekens. Wie start, moet weten wélke
 *     commit live gaat. ⚠️ **Een rem tegen vergissingen, niet tegen een
 *     aanvaller** (security-review QS8-840, punt 3): de sha staat in het log en op
 *     `main`, en *Re-run failed jobs* hergebruikt invoer en poortuitvoer.
 *     ⚠️ Getoetst tegen de **gedeployde** sha en niet tegen `github.sha`: met de
 *     invoer `sha` kan ook een oudere commit van `main` live, en de bevestiging
 *     hoort te gaan over wat er vertrekt.
 *   - **C, de sleutel**: het secret `DEPLOY_SLEUTEL` in de omgeving `productie` is
 *     gezet. Quinten zet het vlak voor een deploy en wist het daarna; zonder dat
 *     secret doet een run alleen droog werk. ⚠️ Dit leunt op omgevingsgeheimen die
 *     beperkt zijn tot `main`; of die in een privé-repo zonder betaald plan bestaan,
 *     is niet gemeten (docs/DEPLOY.md).
 *
 * ⚠️ **Wat deze rem níét tegenhoudt:** een re-run van een echte run van vóór
 *    deze rem (die draait de oude YAML), en een workflow op een andere branch als
 *    de omgeving daar de secrets niet afschermt. Zie docs/DEPLOY.md.
 *
 * ⚠️ Een droge run heeft geen rem nodig: hij krijgt geen enkel secret en zet
 *    niets live.
 *
 * @param {{modus?: string, bevestiging?: string, sha?: string, sleutel?: string}} invoer
 * @returns {{ok: boolean, redenen: string[]}}
 */
export function beoordeelRem({ modus, bevestiging, sha, sleutel }) {
  if (modus === 'droog') return { ok: true, redenen: ['Droge run: geen rem nodig.'] };
  if (modus !== 'echt') return { ok: false, redenen: [`Onbekende modus ${JSON.stringify(modus ?? '')}.`] };

  const redenen = [];
  const b = (bevestiging ?? '').trim().toLowerCase();
  const doel = (sha ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(doel)) redenen.push('De gedeployde sha ontbreekt of is geen volledige commit-hash.');
  else if (!/^[0-9a-f]{7,40}$/.test(b)) {
    redenen.push('Vul bij `bevestig` de sha in die live gaat (minstens 7 tekens; de poort-job noemt hem).');
  } else if (!doel.startsWith(b)) {
    redenen.push(`\`bevestig\` (${b}) is niet de commit die live zou gaan (${doel.slice(0, 12)}…).`);
  }
  if ((sleutel ?? '').trim() === '') {
    redenen.push(`Het secret ${SLEUTEL_NAAM} staat niet in de omgeving \`productie\`. Zet het voor deze deploy en wis het daarna.`);
  }
  return redenen.length === 0
    ? { ok: true, redenen: ['Rem los: bevestiging klopt en de sleutel is gezet.'] }
    : { ok: false, redenen };
}

// ---------------------------------------------------------------------------
// De workflow inlezen
// ---------------------------------------------------------------------------

/**
 * Commentaarregels eraf, zodat een uitgelegd `push:` geen trigger lijkt.
 *
 * ⚠️ **Alleen hele regels.** Een ` #` midden in een regel kan in een run-blok
 *    bash zijn (`echo "tok #$GEHEIM"`), en een knip daar maakt het lek onzichtbaar.
 */
export function zonderCommentaar(yml) {
  return yml
    .split(/\r?\n/)
    .filter((regel) => !/^\s*#/.test(regel))
    .join('\n');
}

const inspringing = (regel) => regel.length - regel.trimStart().length;

/**
 * Welke triggers de workflow heeft.
 *
 * ⚠️ **Alle drie de schrijfwijzen van YAML**, want de ijking hoort niet af te
 *    hangen van hoe iemand de regel toevallig typt: `on: push`,
 *    `on: [push, schedule]` en het blok eronder.
 *
 * @param {string} yml
 * @returns {string[]}
 */
export function triggersUit(yml) {
  const regels = zonderCommentaar(yml)
    .split('\n')
    .map((r) => r.replace(/\s+#.*$/, ''));
  const start = regels.findIndex((r) => /^["']?on["']?\s*:/.test(r));
  if (start === -1) return [];

  const rest = (regels[start] ?? '').replace(/^["']?on["']?\s*:/, '').trim();
  if (rest !== '') return rest.replace(/[[\]{}]/g, ' ').split(/[\s,]+/).filter(Boolean);

  const uit = [];
  let diepte = -1;
  for (const regel of regels.slice(start + 1)) {
    if (regel.trim() === '') continue;
    if (inspringing(regel) === 0) break;
    if (diepte === -1) diepte = inspringing(regel);
    if (inspringing(regel) !== diepte) continue;
    // ⚠️ Fail-closed: een sleutel in een vorm die we niet lezen (`"push":`) telt
    //    als trigger met een naam die nooit `workflow_dispatch` is.
    const sleutel = /^\s*([\w-]+)\s*:/.exec(regel);
    uit.push(sleutel?.[1] ?? `onleesbaar(${regel.trim()})`);
  }
  return uit;
}

/**
 * De inhoud van alle `run:`-blokken, per regel, met het regelnummer erbij.
 *
 * @param {string} yml
 * @returns {{nummer: number, tekst: string}[]}
 */
export function runRegels(yml) {
  const regels = zonderCommentaar(yml).split('\n');
  const uit = [];
  let blok = -1; // inspringing van de `run:`-sleutel zolang we in een blok zitten

  regels.forEach((regel, i) => {
    if (blok !== -1 && (regel.trim() === '' || inspringing(regel) > blok)) {
      uit.push({ nummer: i + 1, tekst: regel });
      return;
    }
    blok = -1;

    const m = /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(regel);
    if (!m) return;
    const kaal = (m[2] ?? '').trim();
    if (/^[|>][-+]?$/.test(kaal)) blok = (m[1] ?? '').length + (regel.includes('- run:') ? 2 : 0);
    else uit.push({ nummer: i + 1, tekst: kaal });
  });

  return uit;
}

/**
 * De namen van de omgevingsvariabelen die uit `secrets.*` komen.
 *
 * ⚠️ **Afgeleid uit de workflow en niet bijgehouden**, om dezelfde reden als
 *    `bewaakteNamen()` in `deploy-web.mjs`: een tweede lijst gaat afwijken van
 *    wat de YAML werkelijk doorgeeft.
 *
 * @param {string} yml
 * @returns {string[]}
 */
export function geheimeNamen(yml) {
  const namen = new Set();
  for (const regel of zonderCommentaar(yml).split('\n')) {
    const m = /^\s*([A-Z][A-Z0-9_]*)\s*:\s*\$\{\{\s*secrets\./.exec(regel);
    if (m?.[1]) namen.add(m[1]);
  }
  return [...namen];
}

// ---------------------------------------------------------------------------
// De bezwaren
// ---------------------------------------------------------------------------

/** Lekken van een geheim of van een invoerveld naar de shell. */
function lekBezwaren(yml) {
  const uit = [];
  const namen = geheimeNamen(yml);

  for (const { nummer, tekst } of runRegels(yml)) {
    const waar = `regel ${nummer}`;
    if (/\$\{\{\s*secrets\./.test(tekst)) uit.push(`${waar}: een secret staat in een run-blok; geef hem door via env:`);
    if (/\$\{\{\s*(github\.event\.)?inputs\./.test(tekst)) {
      uit.push(`${waar}: een invoerveld staat in een run-blok (scriptinjectie); geef hem door via env:`);
    }
    for (const naam of namen) {
      if (new RegExp(`\\$\\{?${naam}\\b|\\$env:${naam}\\b|%${naam}%`, 'i').test(tekst)) {
        uit.push(`${waar}: het geheim ${naam} wordt in een run-blok gelezen`);
      }
    }
    if (/\b(printenv|bash\s+-\w*x)\b|\bset\s+-\w*x|^\s*(env|set|export\s+-p|declare\s+-p)\s*($|\||>)|\/proc\/[^\s]*environ|process\.env|\bos\.environ/.test(tekst)) {
      uit.push(`${waar}: dit schrijft de omgeving of elke opdracht naar het log`);
    }
  }
  return uit;
}

/**
 * Waar een secret mag staan: als waarde direct onder `env:`, optioneel met een
 * nepwaarde als terugval. Nergens in `with:`, `name:`, `if:` of een actie van
 * een ander — daar is de waarde niet meer te volgen. Alleen `bash` als shell:
 * een andere shell leest `$env:NAAM` of `%NAAM%` en dat ziet de run-controle niet.
 */
function plaatsBezwaren(yml) {
  const uit = [];
  const toegestaan = /^\s*[A-Z][A-Z0-9_]*:\s*\$\{\{\s*secrets\.\w+(\s*\|\|\s*'[^']*')?\s*\}\}\s*$/;

  zonderCommentaar(yml)
    .split('\n')
    .forEach((regel, i) => {
      if (/secrets\./.test(regel) && !toegestaan.test(regel)) {
        uit.push(`regel ${i + 1}: een secret staat niet direct als waarde onder env:`);
      }
      const shell = /^\s*shell:\s*(.*)$/.exec(regel);
      if (shell && (shell[1] ?? '').trim() !== 'bash') uit.push(`regel ${i + 1}: shell is niet precies \`bash\``);
    });
  return uit;
}

/**
 * Vormen van YAML die deze controle niet leest — en dus afkeurt.
 *
 * ⚠️ **Fail-closed.** Een parser op regels ziet geen flow-mappings, gequote
 *    sleutels of een `run:` over meerdere regels; zulke vormen zijn geldig YAML
 *    en onzichtbaar voor de rest. Wie ze nodig heeft, past eerst de controle aan.
 */
function vormBezwaren(yml) {
  const uit = [];
  const regels = zonderCommentaar(yml).split('\n');

  regels.forEach((regel, i) => {
    const waar = `regel ${i + 1}`;
    if (/^\s*-\s*\{/.test(regel) || /^\s*[\w-]+:\s*\{.*\}\s*$/.test(regel) && !/:\s*\{\s*\}\s*$/.test(regel)) {
      uit.push(`${waar}: een flow-mapping ({ … }) wordt niet gelezen`);
    }
    if (/^\s*(-\s+)?["'][\w-]+["']\s*:/.test(regel) && !/^\s*["']?on["']?\s*:/.test(regel)) {
      uit.push(`${waar}: een gequote sleutel wordt niet gelezen`);
    }
    if (/^\s*(-\s+)?run:\s*[|>][-+]?\d/.test(regel)) uit.push(`${waar}: een block-indicator met inspringing wordt niet gelezen`);
    const inline = /^(\s*)(?:-\s+)?run:\s*([^|>\s].*)$/.exec(regel);
    if (inline && inspringing(regels[i + 1] ?? '') > (inline[1] ?? '').length && (regels[i + 1] ?? '').trim() !== '') {
      uit.push(`${waar}: een run over meerdere regels zonder | of > wordt niet gelezen`);
    }
    if (/\$\{!/.test(regel) && !/^\s*(if\s+)?\[\s+-[zn]\s+"\$\{![A-Za-z_]+\}"\s+\]/.test(regel)) {
      uit.push(`${waar}: een indirecte variabele buiten een -z/-n-toets kan een geheim schrijven`);
    }
  });
  return uit;
}

/** Wat nergens in de workflow mag staan, ook niet buiten een run-blok. */
function verbodenBezwaren(yml) {
  const kaal = zonderCommentaar(yml);
  const regels = [
    [/ACTIONS_(STEP|RUNNER)_DEBUG/, 'debuglogging zet geheimen en omgeving in het log'],
    [/upload-artifact/, 'een artefact is downloadbaar en kan een geheim dragen'],
    [/toJSON\(\s*(secrets|env)/, 'toJSON(secrets/env) schrijft alles in één keer weg'],
    [/\bsecrets\s*\[/, 'secrets op naam uit een variabele lezen omzeilt de lijst'],
    [/secrets:\s*inherit/, 'secrets: inherit geeft alles door'],
    [/:\s*write(-all)?\b/, 'een schrijfrecht; deze workflow leest alleen'],
    [/\b(curl|wget|scp|sftp|ftp|rsync)\b/, 'een tweede deploypad naast `npm run deploy`'],
  ];
  return regels.filter(([patroon]) => patroon.test(kaal)).map(([, reden]) => `verboden: ${reden}`);
}

/** De stap rond regel `index`, als tekst. */
function stapRond(regels, index) {
  const begin = (van, stap) => {
    let i = van;
    while (i > 0 && i < regels.length && !/^\s*-\s+(name|uses|id|run|if):/.test(regels[i] ?? '')) i += stap;
    return i;
  };
  let eind = index + 1;
  while (eind < regels.length && !/^\s*-\s+(name|uses|id|run|if):/.test(regels[eind] ?? '')) eind += 1;
  return regels.slice(begin(index, -1), eind).join('\n');
}

/** De vier bronnen van de rem-stap, exact (security-review QS8-840, punt 4). */
const REM_ENV = Object.freeze([
  /^\s*MODUS:\s*\$\{\{\s*inputs\.modus\s*\}\}\s*$/,
  /^\s*BEVESTIGING:\s*\$\{\{\s*inputs\.bevestig\s*\}\}\s*$/,
  /^\s*SHA:\s*\$\{\{\s*needs\.poort\.outputs\.sha\s*\}\}\s*$/,
  /^\s*DEPLOY_SLEUTEL:\s*\$\{\{\s*secrets\.DEPLOY_SLEUTEL\s*\}\}\s*$/,
]);

/**
 * De rem van QS8-840: aanwezig, op de goede plek, en niet uit te schakelen.
 *
 * ⚠️ **Elke vorm die "de rem overslaan" betekent, is een bezwaar** (security-review
 *    QS8-840, punt 4). Gemeten: `|| true`, `echo node …`, `continue-on-error`, een
 *    eigen job, `MODUS: droog` of een vaste sleutel lieten de eerste versie van deze
 *    toets groen. Dus: de run-regel exact, nergens `continue-on-error`, de stap in de
 *    job `deploy` vóór elke echte deploy, zonder `if:`, en precies deze vier
 *    `env:`-regels.
 */
function remBezwaren(regels, echte) {
  const uit = [];
  if (regels.some((r) => /^\s*continue-on-error:/.test(r))) {
    uit.push('`continue-on-error` staat in de workflow; een stap of job die mag falen, remt niets');
  }
  const rem = regels.findIndex((r) => /^\s*(-\s+)?run:\s*node scripts\/deploy-workflow\.mjs rem\s*$/.test(r));
  if (rem === -1) return [...uit, 'de workflow draait de rem niet exact als `run: node scripts/deploy-workflow.mjs rem`'];

  const deployJob = regels.findIndex((r) => /^  deploy:\s*$/.test(r));
  if (deployJob === -1 || rem < deployJob) uit.push('de rem staat niet in de job `deploy`');
  if (echte.some((i) => i < rem)) uit.push('de rem staat ná een echte deploy');
  const stap = stapRond(regels, rem);
  if (/^\s*(-\s+)?if:/m.test(stap)) uit.push('de rem staat achter een `if:` en kan dus overgeslagen worden');
  const envRegels = stap.split('\n').filter((r) => /^\s+[A-Z][A-Z0-9_]*:/.test(r));
  const exact = envRegels.length === REM_ENV.length && REM_ENV.every((p) => envRegels.some((r) => p.test(r)));
  if (!exact) uit.push('de rem krijgt niet precies MODUS, BEVESTIGING, SHA en DEPLOY_SLEUTEL uit hun eigen bron');
  return uit;
}

/** De volgorde en de grenzen van de deploy zelf. */
function deployBezwaren(yml) {
  const uit = [];
  const regels = zonderCommentaar(yml).split('\n');
  const droog = regels.findIndex((r) => /\bnpm run deploy:droog\b/.test(r));
  const echte = regels.flatMap((r, i) => (/\bnpm run deploy(?![:\w-])/.test(r) ? [i] : []));

  if (droog === -1) uit.push('de workflow draait `npm run deploy:droog` niet');
  if (echte.length === 0) uit.push('de workflow draait `npm run deploy` niet');
  if (droog !== -1 && echte.some((i) => i < droog)) uit.push('de droge run staat ná de echte deploy');
  uit.push(...remBezwaren(regels, echte));
  for (const i of echte) {
    // ⚠️ Elke aanroep, en de voorwaarde exact: `… || true` is geen voorwaarde.
    if (!/^\s*(-\s+)?if:\s*(\$\{\{\s*)?inputs\.modus\s*==\s*'echt'(\s*\}\})?\s*$/m.test(stapRond(regels, i))) {
      uit.push("een echte deploy staat niet achter exact `if: inputs.modus == 'echt'`");
    }
  }
  return uit;
}

/** Trigger, rechten, gelijktijdigheid en de grens met `main`. */
function kaderBezwaren(yml) {
  const uit = [];
  const kaal = zonderCommentaar(yml);
  const triggers = triggersUit(yml);

  if (triggers.length !== 1 || triggers[0] !== 'workflow_dispatch') {
    uit.push(`trigger(s) ${JSON.stringify(triggers)}; alleen workflow_dispatch is toegestaan`);
  }
  if (!/^permissions:\s*(\{\s*\}\s*)?$/m.test(kaal) && !/^permissions:\s*\n\s+contents:\s*read\s*$/m.test(kaal)) {
    uit.push('geen minimale `permissions:` op het hoogste niveau');
  }
  if (!/^concurrency:/m.test(kaal) || !/cancel-in-progress:\s*false/.test(kaal)) {
    uit.push('geen `concurrency:` met `cancel-in-progress: false`');
  }
  if (!/if \[ "\$REF" != "refs\/heads\/main" \]; then[\s\S]*?exit 1/.test(kaal)) {
    uit.push('de workflow weigert een andere ref dan main niet (stap met `exit 1`)');
  }
  const deploy = kaal.slice(kaal.search(/^  deploy:/m));
  if (!/^    environment:\s*\S+/m.test(deploy)) uit.push('de job `deploy` draait niet in een `environment:`');
  return uit;
}

/**
 * Alle bezwaren tegen de workflow, als zinnen. Leeg betekent: geen.
 *
 * ⚠️ Geëxporteerd en zonder bestandssysteem, zodat élke vorm los te ijken is —
 *    de vormen die hij moet vinden én de vormen die hij met rust moet laten.
 *
 * @param {string} yml
 * @returns {string[]}
 */
export function bezwaren(yml) {
  return [...kaderBezwaren(yml), ...lekBezwaren(yml), ...plaatsBezwaren(yml), ...vormBezwaren(yml), ...verbodenBezwaren(yml), ...deployBezwaren(yml)];
}

// ---------------------------------------------------------------------------
// De twee stappen die de workflow uitvoert
// ---------------------------------------------------------------------------

function git(...argumenten) {
  return execFileSync('git', argumenten, { encoding: 'utf8', timeout: 30_000 }).trim();
}

function stop(bericht) {
  console.error(`\n  ✗ ${bericht}\n`);
  return 1;
}

/**
 * Of een commit op de first-parent-keten van `origin/main` ligt.
 *
 * ⚠️ **Voorouder is te ruim.** Een PR landt met een merge-commit, dus álle
 *    tussencommits van die PR zijn voorouder van `main` — ook een commit waarin
 *    `ci.yml` zijn eigen groene `Alles groen` vervalste en die later is teruggedraaid.
 *    Alleen wat `main` zelf als stand heeft gehad, is een toestand die gereviewd is.
 */
function opHoofdlijn(sha) {
  const keten = execFileSync('git', ['rev-list', '--first-parent', 'refs/remotes/origin/main'], {
    encoding: 'utf8',
    timeout: 30_000,
    maxBuffer: 64 * 1024 * 1024,
  });
  return keten.split('\n').includes(sha);
}

/** Vertaalt de invoer naar één commit op `main` en schrijft hem als stap-uitvoer. */
function opSha() {
  const invoer = beoordeelShaInvoer(process.env.INVOER_SHA);
  if (!invoer.ok) return stop(invoer.reden);

  const doel = invoer.soort === 'main' ? 'refs/remotes/origin/main' : invoer.waarde;
  let sha;
  try {
    sha = git('rev-parse', '--verify', '--end-of-options', `${doel}^{commit}`);
  } catch (fout) {
    return stop(`${invoer.waarde} is geen commit (${fout instanceof Error ? fout.message.split('\n')[0] : 'git faalde'}).`);
  }
  if (!opHoofdlijn(sha)) {
    return stop(`${sha} staat niet op de hoofdlijn van main (alleen merge-commits en directe commits, geen tussencommits van een PR).`);
  }

  console.log(`Gedeployd wordt ${sha}.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `sha=${sha}\n`);
  return 0;
}

/** Vraagt GitHub om de check-runs van de commit en past `beoordeelAllesGroen` toe. */
async function opGroen() {
  const REPO = process.env.REPO;
  const SHA = process.env.SHA;
  const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
  if (!REPO || !SHA || !GITHUB_TOKEN) return stop('REPO, SHA of GITHUB_TOKEN ontbreekt.');

  const naam = encodeURIComponent(POORT_NAAM);
  const url = `https://api.github.com/repos/${REPO}/commits/${SHA}/check-runs?check_name=${naam}&per_page=100`;
  const antwoord = await fetch(url, {
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!antwoord.ok) return stop(`GitHub antwoordde ${antwoord.status} op de check-runs van ${SHA}.`);

  const { check_runs: runs, total_count: totaal } = await antwoord.json();
  if (totaal > runs.length) return stop(`Er zijn ${totaal} runs en alleen ${runs.length} gelezen; dat durf ik niet te beoordelen.`);

  const uitslag = beoordeelAllesGroen(runs);
  console.log(uitslag.reden);
  return uitslag.ok ? 0 : 1;
}

/**
 * Past `beoordeelRem` toe op de omgeving van de stap.
 *
 * ⚠️ De sleutel wordt alleen op aanwezigheid getoetst en nooit geprint; de
 *    meldingen noemen de naam, nooit een waarde.
 */
function opRem() {
  const uitslag = beoordeelRem({
    modus: process.env.MODUS,
    bevestiging: process.env.BEVESTIGING,
    sha: process.env.SHA,
    sleutel: process.env[SLEUTEL_NAAM],
  });
  for (const reden of uitslag.redenen) (uitslag.ok ? console.log : console.error)(`  ${uitslag.ok ? '✓' : '✗'} ${reden}`);
  return uitslag.ok ? 0 : 1;
}

async function hoofd() {
  const opdracht = process.argv[2];
  if (opdracht === 'sha') return opSha();
  if (opdracht === 'groen') return opGroen();
  if (opdracht === 'rem') return opRem();
  return stop('Gebruik: sha | groen | rem');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = await hoofd();
  } catch (fout) {
    console.error(`\n  ✗ ${fout instanceof Error ? fout.message : String(fout)}\n`);
    process.exitCode = 1;
  }
}
