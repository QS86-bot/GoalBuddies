#!/usr/bin/env node
/**
 * Kopieert gedeelde regels naar `supabase/functions/_shared`.
 *
 * ⚠️ Waarom kopiëren en niet importeren. Edge Functions draaien op Deno en
 *    worden apart gedeployd; ze kunnen niet bij `src/`. Tegelijk verbiedt
 *    CLAUDE.md correctheidsregel 7 elke week- of tijdberekening buiten
 *    `shared/time` — dus de rollover-job mag zijn cyclusrekenwerk niet zelf
 *    overdoen, en al helemaal niet in SQL.
 *
 *    Kopiëren met een generator is het minst slechte van drie kwaden: de code
 *    blijft één bron van waarheid, de kopie is duidelijk gemarkeerd als
 *    gegenereerd, en `npm run edge:sync` maakt hem opnieuw.
 *
 *    Draai dit vóór elke deploy van een Edge Function.
 *
 * ⚠️ Sinds EPIC 11 gaat hier ook `modules/notifications/regels.ts` doorheen. Die
 *    regels bepalen wie er een melding krijgt en wie niet — inclusief "niets
 *    tijdens een adempauze" en "niets vanuit slapende groepen" — en ze staan
 *    onder test in `src/`. Een tweede versie in de Edge Function zou precies de
 *    kopie zijn die in dit project al een keer geruisloos uit elkaar liep.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

// ⚠️ `--check` (via `npm run edge:sync:controle`) schrijft niets: het rekent uit
//    wat `edge:sync` zóu wegschrijven en vergelijkt dat met wat er nu op schijf
//    staat. Zo kan de controle per definitie niet uit de pas lopen met de sync —
//    het is dezelfde generatorcode. Groen betekent dat de kopieën in
//    `_shared/` kloppen met `src/`; rood betekent: draai `npm run edge:sync` en
//    commit het verschil vóór je deployt.
//
// ⚠️ Dit is de tweede helft van wat `edge:gedeployd` doet. Die vergelijkt de
//    gedéployde bundel met de repo; deze vergelijkt de gegenereerde kopie met
//    zijn origineel. Een achtergebleven kopie is groen bij de eerste en rood bij
//    deze — en dat is precies het gat waardoor de app en de jobs op 26-08-2026
//    met verschillende regels konden gaan werken.
const CONTROLE = process.argv.includes('--check');

/** De afwijkingen die `--check` gevonden heeft. */
const afwijkingen = [];

/**
 * Meldt of de kopie op `doelpad` ontbreekt of achterloopt.
 *
 * ⚠️ Staat los omdat de `if/else if` in de lus anders vier niveaus diep zit
 *    (coderegel 15, QS8-291). De twee gevallen blijven apart: "ontbreekt" en
 *    "loopt achter" vragen een andere handeling van de lezer.
 */
function meldAfwijking(afwijkingen, doelpad, verwacht, bronpad) {
  const huidig = lees(doelpad);
  if (huidig === null) afwijkingen.push(`${doelpad} ontbreekt`);
  else if (huidig !== verwacht) afwijkingen.push(`${doelpad} loopt achter op ${bronpad}`);
}

/** Wat er gekopieerd wordt, en waarheen. */
const SETS = [
  { bron: join('src', 'shared', 'time'), doel: join('supabase', 'functions', '_shared', 'time') },
  // ⚠️ Sinds QS8-206. `paginas()` is de lus waarmee de rollover zijn profielen
  //    afloopt; hij staat in `src/` omdat daar vitest draait, en hier omdat de
  //    Edge Function hem aanroept. Zelfde reden als `webpush-crypto.ts`.
  {
    bron: join('src', 'shared', 'bladeren'),
    doel: join('supabase', 'functions', '_shared', 'bladeren'),
    alleen: ['index.ts'],
  },
  // ⚠️ Sinds QS8-965: of de zin van een doelplan naar de AI-provider mag. Het scherm
  //    vraagt het, `doelcoach` weigert zonder antwoord; één regel voor allebei.
  {
    bron: join('src', 'shared', 'aitoestemming'),
    doel: join('supabase', 'functions', '_shared', 'aitoestemming'),
    alleen: ['index.ts'],
  },
  // ⚠️ Sinds QS8-902: wat er van een AI-antwoord een to-do-voorstel mag worden. `todo-voorstellen` past het toe, en
  //    vitest toetst het in `src/`. `tekst` gaat mee omdat het voorstel door dezelfde schoonmaak moet als een taak.
  {
    bron: join('src', 'shared', 'todovoorstel'),
    doel: join('supabase', 'functions', '_shared', 'todovoorstel'),
    alleen: ['index.ts'],
  },
  {
    bron: join('src', 'shared', 'tekst'),
    doel: join('supabase', 'functions', '_shared', 'tekst'),
    alleen: ['index.ts'],
  },
  // ⚠️ Sinds QS8-835. Wie een geplande job mag starten (service-role-JWT of het
  //    cron-geheim van `pg_cron`), in constante tijd vergeleken. Eén bron voor de
  //    drie jobs, en hier omdat vitest hem in `src/` toetst.
  // ⚠️ Sinds QS8-871: de ene termijnfunctie, voor de aanroeper en het uurvenster.
  {
    bron: join('src', 'shared', 'termijn'),
    doel: join('supabase', 'functions', '_shared', 'termijn'),
    alleen: ['index.ts'],
  },
  {
    bron: join('src', 'shared', 'aanroeper'),
    doel: join('supabase', 'functions', '_shared', 'aanroeper'),
    alleen: ['index.ts'],
  },
  // ⚠️ Sinds QS8-846 (0349). Het uurvenster sluiten na een volledige run; los van
  //    `aanroeper` zodat het naast QS8-842 kan landen zonder dat bestand te raken.
  {
    bron: join('src', 'shared', 'uurvenster'),
    doel: join('supabase', 'functions', '_shared', 'uurvenster'),
    alleen: ['index.ts'],
  },
  {
    bron: join('src', 'modules', 'notifications'),
    doel: join('supabase', 'functions', '_shared', 'notificaties'),
    // ⚠️ Alleen de pure bestanden. `tokens.ts` en `index.ts` trekken de
    //    Supabase-client mee, en die maakt de Edge Function zelf al aan.
    //
    // ⚠️ `webpush-crypto.ts` staat hier sinds 23-08-2026. De kop van dat bestand
    //    beweerde dat `edge:sync` hem meenam terwijl deze lijst hem niet kende —
    //    en juist die belofte is de hele motivering om hem in `src/` te zetten in
    //    plaats van in `supabase/functions/`. Hij heeft nul imports en gebruikt
    //    alleen WebCrypto, dus hij kán mee; dit maakt de belofte waar in plaats
    //    van hem te schrappen. Gevonden in de security-review van 23-08.
    // ⚠️ `webpush-verzenden.ts` staat hier sinds 25-08-2026 — het verzendpad dat
    //    er nooit was. Zelfde reden als hierboven: hij hoort in `src/` te staan
    //    omdat daar vitest draait, en hier omdat de Edge Function hem aanroept.
    // ⚠️ `nudge-besluit.ts` staat hier sinds 07-09-2026 (QS8-341). Hij bevat de
    //    beslissing mét de gratis poort ervoor; hij staat in `src/` omdat de
    //    belofte — *een profiel dat de poort niet haalt, stelt nul
    //    databasevragen* — alleen te toetsen is door hem uit te vóeren, en daar
    //    draait vitest.
    alleen: ['regels.ts', 'nudge-besluit.ts', 'webpush-crypto.ts', 'webpush-verzenden.ts'],
  },
  // ⚠️ Sinds QS8-475. De meldingenjob kiest daar welke held spreekt en met welke
  //    zin. `helden.ts` is het register, `stem.ts` de prioriteitsregel en de
  //    dagregel, `stemteksten.ts` de slotregels per held.
  //
  // ⚠️ **`heldteksten.ts` staat hier met opzet niet.** Dat bestand leidt
  //    catalogussleutels af, en de Edge Function heeft de app-catalogus niet.
  //    Het is afgesplitst van `helden.ts` juist om die grens te kunnen trekken;
  //    zet het hier niet alsnog bij.
  {
    bron: join('src', 'modules', 'helden'),
    doel: join('supabase', 'functions', '_shared', 'helden'),
    alleen: ['helden.ts', 'stem.ts', 'stemteksten.ts'],
  },
  // ⚠️ Alleen `types.ts`, en niet de catalogi. `Taal` is een type dat
  //    `stemteksten.ts` nodig heeft; `nl.ts` en `en.ts` zijn de app-teksten en
  //    horen niet in een job die zijn eigen teksten draagt.
  {
    bron: join('src', 'shared', 'i18n'),
    doel: join('supabase', 'functions', '_shared', 'i18n'),
    alleen: ['types.ts'],
  },
  {
    bron: join('src', 'lib', 'observability'),
    doel: join('supabase', 'functions', '_shared', 'observability'),
    // ⚠️ `index.ts` blijft hier bewust buiten: die trekt `../env` mee, en dat is
    //    de clientomgeving. De Edge Function leest zijn DSN uit `Deno.env`.
    //
    // ⚠️ `scrub.ts` gaat mee en wordt niet overgeschreven. Een tweede versie van
    //    de schoonmaakregels is precies de kopie die in dit project al een keer
    //    geruisloos uit elkaar liep — en hier zou dat betekenen dat de app en de
    //    jobs een verschillende opvatting hebben van wat een persoonsgegeven is.
    alleen: ['scrub.ts', 'edge-rapport.ts'],
  },
];

function kop(bron) {
  return [
    '// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.',
    '//',
    `// Kopie van ${bron.replace(/\\/g, '/')}, gemaakt door \`npm run edge:sync\`.`,
    '// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat',
    '// verloren en, erger, laat de app en de jobs met verschillende regels werken.',
    '',
    '',
  ].join('\n');
}

function lees(pad) {
  try {
    return readFileSync(pad, 'utf8');
  } catch {
    return null;
  }
}

function bestaat(pad) {
  try {
    return statSync(pad).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Schrijft of toetst één gedeelde kopie.
 *
 * ⚠️ Staat los omdat het blok achter de main-guard (QS8-608) een
 *    nestingniveau toevoegt, en de `if (CONTROLE)` hieronder dan vier diep
 *    zou staan — coderegel 15. Zelfde reden als `meldAfwijking` ernaast.
 */
function kopieerBestand(set, naam, afwijkingen) {
  const inhoud = readFileSync(join(set.bron, naam), 'utf8');

  // Deno wil expliciete extensies in relatieve imports.
  const metExtensies = inhoud
    .replace(/from '\.\/([a-zA-Z0-9_-]+)'/g, (_treffer, module) => `from './${module}.ts'`)
    // ⚠️⚠️ **En een import naar een buurmap moet van diepte veranderen** —
    //    sinds QS8-475. In `src/` staat `modules/helden/` twee niveaus onder
    //    `shared/`, dus daar leest een import `../../shared/time`. In
    //    `_shared/` liggen `helden/` en `time/` naast elkaar, dus daar moet
    //    hetzelfde bestand `../time/index.ts` zeggen. Zonder deze regel
    //    verwijst de kopie naar `functions/shared/time`, dat niet bestaat, en
    //    valt `edge:types:controle` erop om — luid, en dat is de goede kant.
    //
    // ⚠️ **Map of bestand wordt van schijf gelezen en niet geraden.** De voor
    //    de hand liggende heuristiek — "een schuine streep erin betekent een
    //    bestand" — klopt vandaag toevallig voor `i18n/types` en `time`, en
    //    breekt op de eerste geneste map. `statSync` weet het gewoon.
    // ⚠️ **Een buurmap binnen `src/shared` heeft in `_shared` dezelfde diepte** —
    //    sinds QS8-871 (`aanroeper` en `uurvenster` importeren `../termijn`). Alleen
    //    voor sets uit `src/shared`: daar ligt `../x` in `_shared` ook naast, maar
    //    als map moet hij `/index.ts` krijgen. Map of bestand komt van schijf.
    .replace(/from '\.\.\/([a-zA-Z0-9_-]+)'/g, (treffer, module) => {
      if (!set.bron.startsWith(join('src', 'shared'))) return treffer;
      const isMap = statSync(join(set.bron, '..', module), { throwIfNoEntry: false })?.isDirectory() ?? false;
      return `from '../${module}${isMap ? '/index.ts' : '.ts'}'`;
    })
    .replace(/from '\.\.\/\.\.\/shared\/([a-zA-Z0-9_/-]+)'/g, (_treffer, pad) => {
      const bron = join('src', 'shared', pad);
      const isMap = statSync(bron, { throwIfNoEntry: false })?.isDirectory() ?? false;
      return `from '../${pad}${isMap ? '/index.ts' : '.ts'}'`;
    });

  const doelpad = join(set.doel, naam);
  const verwacht = kop(set.bron) + metExtensies;

  if (CONTROLE) meldAfwijking(afwijkingen, doelpad, verwacht, join(set.bron, naam));
  else writeFileSync(doelpad, verwacht);
}

/**
 * De uitslag van `--check`.
 *
 * ⚠️ Los om dezelfde reden als `kopieerBestand`: binnen het guard-blok zou
 *    de `for` hieronder vier niveaus diep staan.
 */
function meldControleUitslag(afwijkingen, totaal) {
  if (afwijkingen.length > 0) {
    console.error(`  ✗ ${afwijkingen.length} kopie(ën) lopen niet gelijk met src/:`);
    for (const regel of afwijkingen) console.error(`    - ${regel}`);
    console.error('  → Draai `npm run edge:sync` en commit het verschil vóór je deployt.');
    process.exit(1);
  }

  console.log(`  ✓ alle ${totaal} gedeelde kopieën lopen gelijk met src/`);
  process.exit(0);
}

// ⚠️ Het werk staat in een blok achter de main-guard, en niet in een
//    `hoofd()`: zo doet importeren niets (QS8-608) zonder dat er een lange
//    functie bijkomt die coderegel 15 zou breken. Top-level `await` mag
//    binnen dit blok — gemeten, niet aangenomen.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let totaal = 0;

  for (const set of SETS) {
    if (!bestaat(set.bron)) {
      console.error(`  ✗ Bron ontbreekt: ${set.bron}`);
      process.exit(1);
    }

    if (!CONTROLE) mkdirSync(set.doel, { recursive: true });

    const bestanden = readdirSync(set.bron).filter((naam) => {
      if (!naam.endsWith('.ts') || naam.endsWith('.test.ts')) return false;
      return set.alleen === undefined || set.alleen.includes(naam);
    });

    if (set.alleen !== undefined && bestanden.length !== set.alleen.length) {
      // ⚠️ Luid falen en niet stil minder kopiëren. Een hernoemd bestand zou
      //    anders een Edge Function opleveren die een oude kopie blijft gebruiken.
      console.error(
        `  ✗ Verwacht ${set.alleen.join(', ')} in ${set.bron}, gevonden: ${bestanden.join(', ') || 'niets'}`,
      );
      process.exit(1);
    }

    for (const naam of bestanden) {
      kopieerBestand(set, naam, afwijkingen);
      totaal += 1;
    }

    if (!CONTROLE) console.log(`  ✓ ${bestanden.length} bestanden gekopieerd naar ${set.doel}`);
  }

  if (CONTROLE) meldControleUitslag(afwijkingen, totaal);


  console.log(`  ✓ ${totaal} bestanden in totaal`);
  process.exit(0);
}
