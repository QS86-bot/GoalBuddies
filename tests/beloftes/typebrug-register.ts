/**
 * Register en zeef die bewaken dat een tijdelijke typebrug weggaat zodra de typen hem overbodig maken — QS8-782.
 *
 * ⚠️ **Waarom dit bestaat.** Na de uitrol van 0303 t/m 0336 gingen drie bruggen rood bij het
 *    regenereren van `src/lib/database.types.ts` (ze hadden een eigen toets die de naam van
 *    hun functie in dat bestand zocht). Zeven andere gingen niet rood: `NogNietInTypes` in
 *    twee modules, vijf modules met een cast, en een testbestand met een onware uitleg. Hun
 *    enige "wekker" was een zin in commentaar (*"zodra de migratie uitgerold is: `npm run
 *    types:db`"*), en een zin gaat niet af. Regel 18, vraag 3: een tijdelijke brug zonder
 *    wekker blijft staan nadat hij overbodig is.
 *
 * ⚠️ **De regel is niet "elke brug heeft een eigen toets".** Dat vergeet de volgende bouwer, en
 *    precies dat is de aanleiding. De regel is: *wie schrijft dat iets nog niet in de typen
 *    staat, staat in het register hieronder met een sleutel die de typen nog niet mogen
 *    kennen.* Dit script is de wekker voor alle bruggen tegelijk:
 *
 *      1. een bestand dat zo'n bewering of `NogNietInTypes` bevat en niet in `BRUGGEN` staat
 *         is rood (een nieuwe brug zonder wekker);
 *      2. een ingang waarvan de sleutel nu in de typen staat is rood (de brug is overbodig);
 *      3. een ingang waarvan het bestand de bewering niet meer draagt is rood (het register
 *         is verouderd; de ingang hoort weg).
 *
 * `BRUGGEN` was sinds 10-12-2026 weer leeg: de brug van de weekpas achteraf (QS8-827) verviel met de types na de
 * uitrol van 0344–0348 (de brug van QS8-784 verviel eerder, met de types na 0343). Sinds QS8-874 draagt hij de brug
 * van de route naar een adempauze achteraf, die wacht op de uitrol van 0357. Een ingang is
 * `{ pad, sleutel, reden }`, en de sleutel is een naam (functie, tabel of kolom) die de typen nog NIET kennen.
 * Bestaat de kolomnaam al op een andere tabel, schrijf dan `tabel.kolom` (QS8-990): dan telt alleen het blok van die tabel.
 *
 * Draait mee in `npm test` (`tests/beloftes/geen-verouderde-typebrug.test.ts`), en bewust niet
 * als eigen `*:controle`: die zou het poortstand-blok in `docs/WERKVOORRAAD.md` en het auditkop-blok
 * van `/audit` laten meegroeien voor een toets die in dezelfde run al draait. Geijkt in
 * `tests/beloftes/geen-verouderde-typebrug.test.ts`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { metSchuineStrepen } from '../../scripts/paden.mjs';

const WORTEL = fileURLToPath(new URL('../..', import.meta.url));
const MAPPEN = ['src', 'app', 'tests', 'scripts', 'supabase/functions'];
const TYPES = 'src/lib/database.types.ts';
/** Bestanden die de afspraak zelf beschrijven en dus de zin mogen noemen. */
const ZELF = new Set(['tests/beloftes/typebrug-register.ts', 'tests/beloftes/geen-verouderde-typebrug.test.ts']);

/**
 * ⚠️ **Elk pad gaat door `metSchuineStrepen()` vóór het vergeleken wordt (QS8-822).** `join()`
 *    geeft op Windows backslashes, en `ZELF`, `TYPES` en de paden in `BRUGGEN` zijn letterlijk
 *    met `/` geschreven. Zonder die stap meldden de twee bestanden hierboven zichzelf op Windows,
 *    terwijl CI op Linux groen bleef — deze tests draaien niet op de Windows-runner.
 */

export interface Brug {
  readonly pad: string;
  readonly sleutel: string;
  readonly reden: string;
}
export interface Bron {
  readonly pad: string;
  readonly bron: string;
}
export interface Vondst {
  readonly pad: string;
  readonly soort: 'zonder-wekker' | 'overbodig' | 'verouderd-register';
  readonly tekst: string;
}

// Op 22-12-2026 geleegd (QS8-853): prompt E rolde 0357–0366 uit. Sindsdien alleen de brug van QS8-955.
export const BRUGGEN: readonly Brug[] = [
  {
    pad: 'src/modules/completions/delen.ts',
    sleutel: 'gedeeld_in_groep',
    reden: 'migratie 0423 (QS8-962) staat nog niet op productie; zelf een notitie of foto van een week delen',
  },
  {
    pad: 'src/modules/completions/statistiek.ts',
    sleutel: 'mijn_voltooiingsmomenten',
    reden: 'migratie 0420 (QS8-969) staat nog niet op productie; de eigen indienmomenten voor de statistiek',
  },
  {
    pad: 'tests/rls/quorumgat.test.ts',
    sleutel: 'mijn_weken_zonder_termijn',
    reden: 'migratie 0431 (QS8-1053) staat nog niet op productie; de JWT-toetsen van tekst A',
  },
  {
    pad: 'src/modules/completions/approvals.ts',
    sleutel: 'mijn_weken_zonder_termijn',
    reden: 'migratie 0431 (QS8-1053) staat nog niet op productie; tekst A op Vandaag. Stond met de hand in database.types.ts (QS8-569)',
  },
  {
    pad: 'src/modules/buddies/aanvragers.tijdelijk.ts',
    sleutel: 'aanvragers_van_groep',
    reden: 'migratie 0425 (QS8-1028) staat nog niet op productie; de naam van een onbekende aanvrager',
  },
  {
    pad: 'src/modules/buddies/porren.tijdelijk.ts',
    sleutel: 'porbare_leden',
    reden: 'de migratie van QS8-928 staat nog niet op productie; na de uitrol `npm run types:db` en de brug weg',
  },
  {
    pad: 'src/modules/goals/gevoeligheid.tijdelijk.ts',
    sleutel: 'doel_gevoeligheid',
    reden: 'migratie 0367 (QS8-955) staat nog niet op productie; het antwoord op de gevoeligheidsvraag',
  },
  {
    pad: 'src/modules/buddies/deelbevestiging.tijdelijk.ts',
    sleutel: 'doel_deelbevestiging',
    reden: 'migratie 0368 (QS8-977) staat nog niet op productie; de bevestiging per groep',
  },
  {
    pad: 'src/modules/commitments/strafvraag.tijdelijk.ts',
    sleutel: 'doel_strafvraag',
    reden: 'migratie 0369 (QS8-982) staat nog niet op productie; de vraag "zo houden of intrekken"',
  },
  {
    pad: 'src/modules/organisaties/teamdoelen.ts',
    // Niet `p_antwoord`: die naam komt al met `zet_gevoeligheid()` (0367) in de typen.
    sleutel: 'bevestig_delen',
    reden: 'migratie 0368 (QS8-977) staat nog niet op productie; `p_antwoord` van neem_aandeel gaat als `never` mee',
  },
  {
    pad: 'src/modules/completions/dagzet-groep.ts',
    sleutel: 'groep_dagzetten',
    reden: 'migratie 0372 (QS8-956) staat nog niet op productie; de Dagzet met een gekozen groep',
  },
  {
    pad: 'tests/rls/harness.ts',
    sleutel: 'doel_gevoeligheid',
    reden: 'migratie 0367 (QS8-955) staat nog niet op productie; `beantwoordMetNee()` schrijft met `as never`',
  },
  {
    pad: 'src/modules/auth/profile.ts',
    sleutel: 'notify_por',
    reden: 'de migratie van QS8-976 staat nog niet op productie; na de uitrol `npm run types:db` en `NogNietInTypes` weg',
  },
  {
    pad: 'src/modules/completions/applaus.tijdelijk.ts',
    sleutel: 'geef_applaus',
    reden: 'migratie 0382 (QS8-932) staat nog niet op productie; applaus geven',
  },
  {
    pad: 'src/modules/completions/applaus.tijdelijk.ts',
    sleutel: 'applaus_bij',
    reden: 'migratie 0382 (QS8-932) staat nog niet op productie; applaus lezen zonder geblokkeerde gevers',
  },
  {
    pad: 'src/modules/todos/taakvelden.ts',
    sleutel: 'todo_omschrijvingen',
    reden: 'de verzoeken van QS8-906 nemen een ongetypeerde client tot 0383 uitgerold is',
  },
  {
    pad: 'src/modules/ai/todo-voorstellen.ts',
    sleutel: 'neem_todo_voorstel',
    reden: 'de twee functies van QS8-902 lopen via een ongetypeerde client tot 0385 uitgerold is',
  },
  {
    pad: 'tests/rls/todo-voorstel.test.ts',
    sleutel: 'vraag_todo_voorstel',
    reden: 'dezelfde functies van QS8-902, in de toets die ze aanroept',
  },
  {
    pad: 'src/modules/todos/fotovelden.ts',
    sleutel: 'todo_fotos',
    reden: 'de verzoeken van QS8-901 nemen dezelfde ongetypeerde client tot 0386 uitgerold is',
  },
  {
    pad: 'src/modules/buddies/goedkeuring.tijdelijk.ts',
    sleutel: 'zet_groepsgoedkeuring',
    reden: 'migratie 0387 (QS8-926) staat nog niet op productie; de schakelaar "goedkeuring door een buddy"',
  },
  {
    pad: 'src/modules/buddies/goedkeuring-poort.ts',
    sleutel: 'goedkeuring_verplicht',
    reden: 'migratie 0387 (QS8-926) staat nog niet op productie; de kolom wordt ongetypeerd gelezen voor de schakelaar',
  },
  {
    pad: 'src/modules/completions/zelf-bevestigd.ts',
    sleutel: 'zelf_bevestigd',
    reden: 'migratie 0387 (QS8-926) staat nog niet op productie; de kolom wordt ongetypeerd gelezen voor het label "zelf bevestigd"',
  },
  {
    pad: 'src/modules/completions/api.ts',
    sleutel: 'zelf_bevestigd',
    reden: 'migratie 0387 (QS8-926) staat nog niet op productie; de insert vraagt de kolom terug voor "telt meteen" (batch ronde 2)',
  },
  {
    pad: 'src/modules/goals/weekplan.tijdelijk.ts',
    sleutel: 'weekly_plan_steps.ceiling_days',
    reden: 'QS8-990: wacht op de uitrol van 0390',
  },
  {
    pad: 'src/modules/goals/proefplan-mee.tijdelijk.ts',
    sleutel: 'bewaar_proefplan',
    reden: 'QS8-952: de drie proefplanfuncties staan pas na de uitrol van 0396 in de gegenereerde typen.',
  },
  {
    pad: 'src/modules/buddies/uitdaging.tijdelijk.ts',
    sleutel: 'groepsuitdaging',
    reden: 'migratie 0397 (QS8-935) staat nog niet op productie; na de uitrol `npm run types:db` en de brug weg',
  },
  {
    pad: 'src/modules/buddies/uitdaging.tijdelijk.ts',
    sleutel: 'start_groepsuitdaging',
    reden: 'migratie 0397 (QS8-935) staat nog niet op productie; na de uitrol `npm run types:db` en de brug weg',
  },
  {
    pad: 'src/modules/buddies/uitdaging.tijdelijk.ts',
    sleutel: 'meld_uitdaging',
    reden: 'migratie 0398 (QS8-948) staat nog niet op productie; na de uitrol `npm run types:db` en de brug weg',
  },
  {
    pad: 'src/modules/buddies/uitdaging.tijdelijk.ts',
    sleutel: 'stop_groepsuitdaging',
    reden: 'migratie 0397 (QS8-935) staat nog niet op productie; na de uitrol `npm run types:db` en de brug weg',
  },
];

/**
 * Kennen de typen deze sleutel?
 *
 * ⚠️ `tabel.kolom` zoekt alleen in het blok van die tabel: van de accolade tot de sluitende accolade op dezelfde
 *    inspringing. `ceiling_days` staat ook op `weekly_goals`, en een kale naam zou de brug meteen overbodig noemen.
 */
function kentSleutel(types: string, sleutel: string): boolean {
  const [tabel, kolom] = sleutel.split('.');
  if (kolom === undefined) return new RegExp(`\\b${sleutel}\\b`).test(types);
  const blok = new RegExp(`^( *)${tabel}: \\{\\n([\\s\\S]*?)^\\1\\}`, 'm').exec(types)?.[2];
  return blok !== undefined && new RegExp(`\\b${kolom}\\b`).test(blok);
}

const BEWERINGEN = [
  /\bNogNietInTypes\b/,
  /\bnog niet in (?:de )?(?:gegenereerde typen|gegenereerde types|`?(?:src\/lib\/)?database\.types(?:\.ts)?`?)/i,
  /\b(?:staat|staan|zit|zitten|is|zijn|ontbreekt|ontbreken)\b[^.\n]{0,40}\bniet in `?(?:src\/lib\/)?database\.types/i,
  /\bnog niet in (?:de )?typen\b/i,
];

export function bevatBewering(bron: string): boolean {
  return BEWERINGEN.some((re) => re.test(bron));
}

export function vindBruggen(invoer: {
  bronnen: readonly Bron[];
  types: string;
  register?: readonly Brug[];
}): Vondst[] {
  const { bronnen, types, register = BRUGGEN } = invoer;
  const vondsten: Vondst[] = [];
  const geregistreerd = new Map(register.map((r) => [metSchuineStrepen(r.pad), r]));
  for (const { pad: ruw, bron } of bronnen) {
    const pad = metSchuineStrepen(ruw);
    if (ZELF.has(pad)) continue;
    const draagt = bevatBewering(bron);
    const ingang = geregistreerd.get(pad);
    if (draagt && !ingang) {
      vondsten.push({ pad, soort: 'zonder-wekker', tekst: 'beweert dat iets nog niet in de typen staat, maar staat niet in BRUGGEN' });
    }
    if (!draagt && ingang) {
      vondsten.push({ pad, soort: 'verouderd-register', tekst: `staat in BRUGGEN maar draagt de bewering niet meer: haal de ingang weg` });
    }
  }
  for (const ingang of register) {
    if (kentSleutel(types, ingang.sleutel)) {
      vondsten.push({
        pad: ingang.pad,
        soort: 'overbodig',
        tekst: `de typen kennen \`${ingang.sleutel}\` nu zelf: haal de brug weg (${ingang.reden})`,
      });
    }
  }
  return vondsten;
}

function bestanden(map: string): string[] {
  const pad = join(WORTEL, map);
  try {
    statSync(pad);
  } catch {
    return [];
  }
  return readdirSync(pad, { withFileTypes: true }).flatMap((e) => {
    const rel = metSchuineStrepen(join(map, e.name));
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : bestanden(rel);
    return /\.(ts|tsx|mjs)$/.test(e.name) ? [rel] : [];
  });
}

export function leesRepo(): { bronnen: Bron[]; types: string } {
  const bronnen = MAPPEN.flatMap(bestanden)
    .filter((pad) => pad !== TYPES)
    .map((pad) => ({ pad, bron: readFileSync(join(WORTEL, pad), 'utf8') }));
  return { bronnen, types: readFileSync(join(WORTEL, TYPES), 'utf8') };
}
