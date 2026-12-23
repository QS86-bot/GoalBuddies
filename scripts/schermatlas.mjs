#!/usr/bin/env node
/**
 * De schermatlas: elke route in `app/` afgedrukt, in elke variant, vanuit de echte webexport — QS8-1043.
 *
 *     npm run atlas                                   bouwt de export en drukt alles af
 *     npm run atlas -- --geen-bouw                    gebruikt de export in dist/ zoals hij is
 *     npm run atlas -- --alleen '^/groep' --snel      één route-patroon, één variant (B licht 390)
 *     npm run atlas -- --uit /pad/naar/map            waar de afdrukken en index.html heen gaan; staat daar al een
 *                                                     atlas, dan komt er wijzigingen.html bij (vorige run tegen deze)
 *     npm run atlas -- --geen-bouw --verzoeken /groep elk verzoek van één scherm en wat de nagebootste wereld gaf
 *
 * ⚠️ **Waarvoor dit is.** De expertronde van QS8-1043 beoordeelt beeld, gebruiksgemak, teksten en opmaak op
 *    afdrukken, en na elke merge moet dezelfde atlas opnieuw te maken zijn. Elke route komt in uiterlijk B en
 *    C-baai, licht en donker, op 390 en 1280 breed, met schaal 2; in vier standen (een actieve gebruiker, een
 *    nieuwe gebruiker of lege staat, laden, fout), met de eerste Toelichting en de eerste uitklaplijst open, en de
 *    onboarding van begin tot eind.
 *
 * ⚠️ **Er gaat geen verzoek de machine uit, en er is geen echt account.** De export wordt gebouwd met dezelfde
 *    neppe `EXPO_PUBLIC_*` als `.github/workflows/browsertest.yml`; elke Supabase-aanroep beantwoordt
 *    `scripts/schermatlas/nepserver.ts` uit een verzonnen wereld (`scripts/schermatlas/werelden.ts`). Wat die
 *    wereld niet kent, krijgt een lege lijst of `null`: een scherm dat daardoor leeg is, toont de atlas leeg, en
 *    dat is een eigenschap van de nagebootste wereld en niet per se van de app.
 *
 * ⚠️ **De klok staat vast op woensdag 23-12-2026 09:30 in Amsterdam** (`NU` in `scripts/schermatlas/afdrukken.ts`),
 *    zodat twee runs dezelfde dag tonen en het verschil tussen twee versies uit de app komt.
 *
 * ⚠️ **De afdrukken horen niet in de repo.** De standaardmap is `.schermatlas/` (in `.gitignore`); de index die
 *    erbij komt (`index.html` plus een pagina per scherm) is gemaakt om als geheel ergens neergezet te worden.
 *
 * ⚠️ **Geen controle en geen test.** Dit script faalt niet op een scherm dat omvalt: het legt vast wat er te zien
 *    is, ook het vangnet, en zet dat in `manifest.json` (`fouten`, `vangnet`, `landde`). Wie wil weten of een
 *    route rechtstreeks te openen is, heeft de browsertests in `tests/browser/`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';


const WORTEL = resolve(import.meta.dirname, '..');

/** De neppe configuratie van de export: dezelfde als de browsertest in CI, en nooit productie. */
export const DROGE_OMGEVING = Object.freeze({
  EXPO_PUBLIC_SUPABASE_URL: 'https://droog.invalid',
  EXPO_PUBLIC_SUPABASE_ANON_KEY: 'droog-anon-sleutel-geen-echte-waarde',
  EXPO_PUBLIC_APP_URL: 'https://droog.invalid',
  // ⚠️ Leeg, en dat wint van de standaard-DSN in `src/lib/env.ts`: een fout in een nagebootste wereld hoort niet
  //    in de Sentry van productie.
  EXPO_PUBLIC_SENTRY_DSN: '',
});

function leesOpties() {
  const { values } = parseArgs({
    options: {
      'geen-bouw': { type: 'boolean', default: false },
      alleen: { type: 'string' },
      uit: { type: 'string', default: resolve(WORTEL, '.schermatlas') },
      parallel: { type: 'string', default: '4' },
      snel: { type: 'boolean', default: false },
      verzoeken: { type: 'string' },
    },
  });
  return values;
}

function bouw() {
  process.stdout.write('schermatlas: export bouwen met een neppe configuratie\n');
  // ⚠️ `--clear`, en daarom niet `npm run build`: Metro bakt `EXPO_PUBLIC_*` in zijn cache, en een export die
  //    eerder met een andere (of geen) configuratie gebouwd is, levert anders stil die oude waarden. 📏 Zonder
  //    `--clear` viel elk scherm hier om op "Configuratie klopt niet" na een eerste bouw zonder `.env`.
  const env = { ...process.env, ...DROGE_OMGEVING };
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--clear'], { cwd: WORTEL, stdio: 'inherit', env });
  execFileSync('node', ['scripts/sw-lijst.mjs', 'dist'], { cwd: WORTEL, stdio: 'inherit', env });
}

async function main() {
  const opties = leesOpties();
  if (!opties['geen-bouw']) bouw();
  // Pas hier en niet bovenin: vite laden bij import is niet stil (`tests/scripts/hoofdwacht.test.ts`).
  const { runnerImport } = await import('vite');
  const laad = (pad) => runnerImport(resolve(WORTEL, pad), { configFile: false, logLevel: 'error', resolve: { alias: { '@': resolve(WORTEL, 'src') } } }).then((m) => m.module);
  const lus = await laad('scripts/schermatlas/lus.ts');
  const index = await laad('scripts/schermatlas/index-html.ts');
  const { chromium } = createRequire(import.meta.url)('playwright');
  // ⚠️ Elke host behalve de eigen server bestaat niet voor deze browser. Wat de app naar buiten stuurt, beantwoordt
  //    de nagebootste Supabase al vóór de DNS; deze regel is het vangnet eronder. 📏 Zonder hem probeerde de pagina
  //    foutmeldingen naar de echte Sentry te sturen: de DSN zit in de export.
  const args = ['--font-render-hinting=none', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'];
  const browser = await chromium.launch({ args });
  const begin = Date.now();
  // Staat er al een atlas in de uitvoermap, dan is dat de vorige: `wijzigingen.html` zet de twee naast elkaar. De
  // oude beelden blijven staan, want ze heten naar hun inhoud en een ongewijzigd scherm hergebruikt ze.
  const vorigManifest = resolve(opties.uit, 'manifest.json');
  const vorige = existsSync(vorigManifest) ? JSON.parse(readFileSync(vorigManifest, 'utf8')) : null;
  try {
    if (opties.verzoeken !== undefined) {
      await lus.toonVerzoeken(browser, { export: resolve(WORTEL, 'dist'), varianten: lus.alleVarianten() }, opties.verzoeken);
      return;
    }
    const varianten = opties.snel ? lus.alleVarianten().slice(0, 1) : lus.alleVarianten();
    const afdrukken = await lus.draaiAtlas(browser, WORTEL, {
      export: resolve(WORTEL, 'dist'),
      uit: opties.uit,
      alleen: opties.alleen === undefined ? null : new RegExp(opties.alleen),
      parallel: Number(opties.parallel),
      varianten,
    });
    const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: WORTEL, encoding: 'utf8' }).trim();
    const extra = { commit, vorige_commit: vorige?.commit ?? null, gemaakt: new Date().toISOString(), duur_s: Math.round((Date.now() - begin) / 1000) };
    lus.schrijfManifest(opties.uit, afdrukken, extra);
    index.schrijfIndex(opties.uit, afdrukken, extra);
    if (vorige !== null) {
      const v = index.schrijfWijzigingen(opties.uit, vorige.afdrukken, afdrukken, extra);
      process.stdout.write(`schermatlas: sinds ${vorige.commit}: ${v.gewijzigd.length} gewijzigd, ${v.nieuw.length} nieuw, ${v.verdwenen.length} verdwenen (wijzigingen.html)\n`);
    }
    process.stdout.write(`schermatlas: ${afdrukken.length} afdrukken in ${opties.uit} (${extra.duur_s} s)\n`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
