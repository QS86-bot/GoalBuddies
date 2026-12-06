import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { metSchuineStrepen } from '../../scripts/paden.mjs';

import { importsluiting, kopieeracties, lokaleImports } from './hulpscripts.js';

/**
 * De ijking van de gedeelde scriptsluiting — QS8-585.
 *
 * ⚠️⚠️ **De belofte is niet "hij vindt de imports" maar "een harnas hoeft niets
 *    over te typen".** Dat onderscheid is de hele reden dat dit bestand er is:
 *    de vijf lijsten die hier vervangen worden, wáren juist — op het moment dat
 *    ze getypt werden. Wat ze brak was een import die er later bij kwam. Een
 *    ijking die alleen de huidige sluiting natelt, toetst dezelfde momentopname
 *    nog een keer.
 *
 * ⚠️ **Daarom staat de must-allow-helft hier zwaar aangezet:** een sluiting die
 *    álles meeneemt is ook een sluiting die nooit iets mist, en dan is de kloon
 *    een kopie van `scripts/` en bewijst de harnas niets meer.
 */
describe('lokaleImports: wat telt als een lokale import', () => {
  it('vindt een gewone named import', () => {
    expect(lokaleImports("import { x } from './paden.mjs';")).toEqual(['paden.mjs']);
  });

  it('vindt een bijwerking-import zonder binding', () => {
    expect(lokaleImports("import './opstart.mjs';")).toEqual(['opstart.mjs']);
  });

  it('vindt een dynamische import', () => {
    expect(lokaleImports("const m = await import('./laat.mjs');")).toEqual(['laat.mjs']);
  });

  it('noemt een script één keer, ook bij twee imports eruit', () => {
    const bron = "import { a } from './paden.mjs';\nimport { b } from './paden.mjs';";
    expect(lokaleImports(bron)).toEqual(['paden.mjs']);
  });

  // ⚠️ **Must-allows.** Alles hieronder hoort níet in de kloon.
  it('laat een bare specifier liggen — die komt uit node of node_modules', () => {
    expect(lokaleImports("import { join } from 'node:path';\nimport z from 'zod';")).toEqual([]);
  });

  it('laat een import uit een andere map liggen', () => {
    expect(lokaleImports("import { x } from '../src/shared/tekst.ts';")).toEqual([]);
  });

  // ⚠️⚠️ **De scherpste van de reeks.** Een uitgecommentarieerde import volgen
  //    kost geen fout maar maakt de bewering *"dit is de sluiting"* onwaar, en
  //    dan zoekt de volgende lezer uit waarom er iets in de kloon staat dat
  //    niemand nodig heeft. De knip is de gedeelde uit `zonder-commentaar.mjs`.
  it('laat een uitgecommentarieerde import liggen', () => {
    const bron =
      "// vroeger: import { oud } from './weg.mjs';\n" +
      "/* import { ook } from './ookweg.mjs'; */\n" +
      "import { echt } from './paden.mjs';";
    expect(lokaleImports(bron)).toEqual(['paden.mjs']);
  });

  // ⚠️ **QS8-629: de dubbele quote.** Vóór die reparatie gaf dit `[]` — en dan
  //    kopieert het harnas het script niet mee zonder dat iets er rood van wordt.
  it('vindt een import met dubbele quotes', () => {
    expect(lokaleImports('import { x } from "./paden.mjs";')).toEqual(['paden.mjs']);
    expect(lokaleImports('import "./opstart.mjs";')).toEqual(['opstart.mjs']);
    expect(lokaleImports('const m = await import("./laat.mjs");')).toEqual(['laat.mjs']);
  });

  it('vindt een import met een backtick zonder interpolatie', () => {
    expect(lokaleImports('const m = await import(`./laat.mjs`);')).toEqual(['laat.mjs']);
  });

  it('noemt een script één keer, ook als het in twee quotevormen wordt geïmporteerd', () => {
    const bron = 'import { a } from "./paden.mjs";\nimport { b } from \'./paden.mjs\';';
    expect(lokaleImports(bron)).toEqual(['paden.mjs']);
  });

  // ⚠️ Must-allows van dezelfde reparatie: een te ruime quote-klasse is een
  //    detector die alles meeneemt, en dan bewijst de krappe kloon niets meer.
  it('laat een backtick met interpolatie liggen — dat pad is niet statisch te volgen', () => {
    expect(lokaleImports('const m = await import(`./${naam}.mjs`);')).toEqual([]);
  });

  it('laat een import met ongelijke quotes liggen — dat is geen geldige syntax', () => {
    expect(lokaleImports('import { x } from "./paden.mjs\';')).toEqual([]);
  });

  it('laat een dubbel-gequote bare specifier en een andere map liggen', () => {
    expect(
      lokaleImports('import { join } from "node:path";\nimport { x } from "../src/a.ts";'),
    ).toEqual([]);
  });

  it('laat een uitgecommentarieerde import met dubbele quotes liggen', () => {
    const bron = '// vroeger: import { oud } from "./weg.mjs";\nimport { echt } from "./paden.mjs";';
    expect(lokaleImports(bron)).toEqual(['paden.mjs']);
  });

  it('laat een pad in een gewone string liggen — dat is geen import', () => {
    expect(lokaleImports("const uitleg = 'zie ./paden.mjs voor de rest';")).toEqual([]);
  });
});

describe('importsluiting: de transitieve sluiting', () => {
  /** Een verzonnen graafje, zodat de vorm los van de echte map te toetsen is. */
  const NEP: Record<string, string> = {
    'a.mjs': "import { b } from './b.mjs';\nimport { c } from './c.mjs';",
    'b.mjs': "import { d } from './d.mjs';",
    'c.mjs': "import { d } from './d.mjs';",
    'd.mjs': "import { join } from 'node:path';",
    'los.mjs': '',
  };
  const lees = (naam: string) => NEP[naam] ?? '';

  it('neemt de entry zelf mee', () => {
    expect(importsluiting(['los.mjs'], lees)).toEqual(['los.mjs']);
  });

  it('volgt twee niveaus diep', () => {
    expect(importsluiting(['a.mjs'], lees)).toEqual(['a.mjs', 'b.mjs', 'c.mjs', 'd.mjs']);
  });

  it('noemt een gedeelde afhankelijkheid één keer', () => {
    expect(importsluiting(['b.mjs', 'c.mjs'], lees)).toEqual(['b.mjs', 'c.mjs', 'd.mjs']);
  });

  // ⚠️ Zonder deze loopt de lus voor altijd, en een harnas dat hangt is erger
  //    dan een harnas dat omvalt — die laatste zie je tenminste.
  it('blijft niet hangen op een kring', () => {
    const kring = (naam: string) =>
      naam === 'x.mjs' ? "import './y.mjs';" : "import './x.mjs';";
    expect(importsluiting(['x.mjs'], kring)).toEqual(['x.mjs', 'y.mjs']);
  });

  it('geeft twee keer hetzelfde antwoord, in dezelfde volgorde', () => {
    expect(importsluiting(['a.mjs'], lees)).toEqual(importsluiting(['a.mjs'], lees));
  });
});

/**
 * ⚠️⚠️ **De echte map — en hier stond eerst de vérkeerde toets, gevonden door de
 *    ijking van dit issue zelf.**
 *
 *    De eerste versie pinde de sluiting als een lijst van acht namen vast, om te
 *    bewijzen dat de omzetting niets verloor. Dat bewijs klopte — 📏 de afgeleide
 *    sluiting gaf op 22-09-2026 exact de vijf handgetypte lijsten terug (8, 7, 7,
 *    4 en 4 scripts) — maar als **staande** toets deed hij precies het verkeerde:
 *    mutatie 1 van de ijking voegde één import toe aan `scripts/paden.mjs`, alle
 *    zes de harnassen bleven groen zoals beloofd, en déze toets werd rood.
 *
 *    Dat is een toets die de volgende persoon dwingt een handgetypte lijst
 *    `.mjs`-namen bij te werken zodra hij een import toevoegt — het probleem dat
 *    dit hele bestand weghaalt, teruggezet in een assertie. De eenmalige meting
 *    hoort in het beslisdocument; wat hier hoort is de **eigenschap**.
 */
describe('de echte scriptmap', () => {
  const ENTRIES = ['migratie-nieuw.mjs', 'migraties-controle.mjs', 'migratie-hernummer.mjs'];

  it('bevat elke entry en elk van zijn directe imports', () => {
    for (const entry of ENTRIES) {
      const sluiting = importsluiting([entry]);
      expect(sluiting, entry).toContain(entry);
      const direct = lokaleImports(readFileSync(join(process.cwd(), 'scripts', entry), 'utf8'));
      for (const buur of direct) expect(sluiting, `${entry} → ${buur}`).toContain(buur);
    }
  });

  it('gaat dieper dan één niveau — de sluiting is transitief en niet alleen direct', () => {
    // ⚠️ `migraties-controle` importeert `migratie-hernummer`, en díe importeert
    //    `paden`. Staat `paden` er niet in, dan is de sluiting één niveau diep en
    //    is precies de fout van QS8-580 terug.
    expect(importsluiting(['migraties-controle.mjs'])).toContain('paden.mjs');
  });

  it('neemt niet de hele map mee — dan bewees de krappe kloon niets', () => {
    const alles = readdirSync(join(process.cwd(), 'scripts')).filter((n) => n.endsWith('.mjs'));
    expect(alles.length).toBeGreaterThan(50);
    expect(importsluiting(['migratie-hernummer.mjs']).length).toBeLessThan(alles.length / 2);
  });
});

/**
 * De grendel tegen terugkomen — CLAUDE.md, QS8-417: *een reparatie die de
 * instanties opruimt en het mechanisme laat staan, groeit terug.*
 *
 * ⚠️⚠️ **Hij kijkt naar de hándeling en niet naar de lijst, en dat is een
 *    correctie op de eerste versie van deze toets.** Die zocht een array met
 *    twee of meer `.mjs`-namen erin, en meldde daarmee ook de `ENTRIES` van een
 *    harnas dat juist wél omgezet was — een lijst die daar hoort te staan. De
 *    regel is niet *typ geen lijst* maar **kopieer zelf geen scripts naar een
 *    kloon**; dat is dezelfde vorm als `psqlArgumenten()`, waar de regel ook
 *    niet *gebruik deze functie* luidt maar *bouw je eigen aanroep niet*.
 *
 * ⚠️⚠️ **En dat onderscheid vond meteen een zesde harnas.** 📏 Op 22-09-2026
 *    telden zowel de dossierrij van 21-09 als de eerste inventarisatie van deze
 *    ronde **vijf** harnassen. Het zijn er zes:
 *    `claim-gelande-geschiedenis.test.ts` draagt zijn lijst op **één regel**
 *    (`const HULPSCRIPTS = ['claim.mjs', 'migratiebranches.mjs'];`) en viel
 *    daardoor buiten een grep die op een meerregelige array zocht. Zijn lijst
 *    was toevallig compleet — `claim.mjs` importeert precies die ene — dus hij
 *    was niet stuk, alleen onzichtbaar. Woordelijk de les van QS8-414: *een
 *    regel die je met de hand handhaaft, handhaaf je op de vorm die je toevallig
 *    intypt.*
 */
const ZONDER_SLUITING: Record<string, string> = {
  // ⚠️ Dit bestand zélf. De `cpSync(… 'scripts' …)` die hier staan zijn de
  //    **voeding** van `kopieeracties()` — de must-find en de
  //    uitgecommentarieerde must-allow — en geen echte kopieeractie. 📏 Zonder
  //    deze rij meldt de grendel er twee, en dan is de enige uitweg om de
  //    controle niet meer te voeden. Dat is precies de ruil die CLAUDE.md
  //    afwijst: een controle die een lastig geval omzeilt in plaats van het te
  //    melden, bewaakt vanaf dat moment de omweg.
  'tests/scripts/hulpscripts.test.ts':
    'de kopieeracties hier zijn de voeding van de ijking, niet het echte werk',
  // ⚠️ **De enige implementatie, en dat is de bedoeling.** De grendel kijkt sinds
  //    QS8-629 naar elk `.ts`-bestand in `tests/` en niet alleen naar
  //    `*.test.ts`: een hulpbestand dat zelf scripts kopieert, was daarvoor
  //    onzichtbaar. 📏 Gemeten bij het verbreden: **één** treffer, en dat is dit.
  'tests/scripts/hulpscripts.ts': 'kopieerHulpscripts() zelf — de ene plek waar gekopieerd mag worden',
};

describe('geen enkel harnas kopieert zijn scripts nog zelf', () => {
  it('vindt geen kopieeractie uit scripts/ in de testboom', () => {
    const bevindingen = [];
    for (const pad of testbestanden(join(process.cwd(), 'tests'))) {
      // ⚠️ `join()` geeft op Windows backslashes; ZONDER_SLUITING is met `/` geschreven (QS8-822).
      const kort = metSchuineStrepen(pad.slice(process.cwd().length + 1));
      if (kort in ZONDER_SLUITING) continue;
      for (const aanroep of kopieeracties(readFileSync(pad, 'utf8'))) {
        bevindingen.push(`${kort}: ${aanroep}`);
      }
    }
    expect(bevindingen, 'gebruik kopieerHulpscripts() uit tests/scripts/hulpscripts.ts').toEqual(
      [],
    );
  });

  // ⚠️ **De ratel naar de andere kant, en hij is er om de verbreding vast te
  //    houden (QS8-629).** De scan kijkt naar élk `.ts`-bestand in `tests/`;
  //    zonder deze toets kan iemand hem stilletjes weer op `*.test.ts` zetten en
  //    blijft alles groen, want de enige treffer buiten die bestanden staat als
  //    vrijstelling. 📏 Gemeten met precies die mutatie: vóór deze toets **0**
  //    rood. Een vrijstelling die niets meer vrijstelt, is rood.
  it('elke vrijstelling dekt nog een kopieeractie die de scan zou vinden', () => {
    const gevonden = new Set(
      testbestanden(join(process.cwd(), 'tests'))
        .filter((pad) => kopieeracties(readFileSync(pad, 'utf8')).length > 0)
        .map((pad) => metSchuineStrepen(pad.slice(process.cwd().length + 1))),
    );
    const verweesd = Object.keys(ZONDER_SLUITING).filter((rij) => !gevonden.has(rij));
    expect(verweesd, 'haal de rij weg, of de scan ziet het bestand niet meer').toEqual([]);
  });

  it('vindt een kopieeractie uit scripts/ als je hem er een voert', () => {
    const bron = "cpSync(join(process.cwd(), 'scripts', naam), join(kloon, 'scripts', naam));";
    expect(kopieeracties(bron)).toHaveLength(1);
  });

  // ⚠️ **QS8-629: de dubbele quote en de backtick.** Vóór die reparatie bleef de
  //    grendel groen op een harnas dat zijn scripts met `"scripts"` kopieerde.
  it('vindt een kopieeractie uit scripts/ met dubbele quotes', () => {
    const bron = 'cpSync(join(process.cwd(), "scripts", naam), join(kloon, "scripts", naam));';
    expect(kopieeracties(bron)).toHaveLength(1);
  });

  it('vindt een kopieeractie uit scripts/ met een backtick', () => {
    const bron = 'copyFileSync(join(process.cwd(), `scripts`, naam), join(kloon, naam));';
    expect(kopieeracties(bron)).toHaveLength(1);
  });

  it('laat een kopie van iets anders met dubbele quotes met rust', () => {
    const bron = 'cpSync(join(process.cwd(), "package.json"), join(kloon, "package.json"));';
    expect(kopieeracties(bron)).toEqual([]);
  });

  it('laat een kopie met ongelijke quotes rond scripts met rust', () => {
    expect(kopieeracties('cpSync(a, "scripts\', b);')).toEqual([]);
  });

  it('laat een uitgecommentarieerde kopieeractie met dubbele quotes liggen', () => {
    const bron = '// vroeger: cpSync(a, "scripts", b);\nkopieerHulpscripts(kloon, ENTRIES);';
    expect(kopieeracties(bron)).toEqual([]);
  });

  // ⚠️ Must-allow. Een harnas dat `package.json` meekopieert doet iets anders —
  //    dat is geen script en heeft geen importsluiting.
  it('laat een kopie van iets anders dan een script met rust', () => {
    const bron = "cpSync(join(process.cwd(), 'package.json'), join(kloon, 'package.json'));";
    expect(kopieeracties(bron)).toEqual([]);
  });

  // ⚠️⚠️ **De grendel op de grendel, en hij is met een mutatie verdiend.** 📏 In
  //    de ijking van dit issue gaf "de knip eruit" **nul** rode toetsen: de
  //    grendel kon een uitgecommentarieerde kopieeractie niet van een echte
  //    onderscheiden. Zonder deze toets is de knip een aanname.
  it('laat een uitgecommentarieerde kopieeractie liggen', () => {
    const bron =
      "// vroeger: cpSync(join(process.cwd(), 'scripts', naam), join(k, 'scripts', naam));\n" +
      "/* cpSync(join(process.cwd(), 'scripts', 'x.mjs'), join(k, 'scripts', 'x.mjs')); */\n" +
      'kopieerHulpscripts(kloon, ENTRIES);';
    expect(kopieeracties(bron)).toEqual([]);
  });
});

function testbestanden(map: string): string[] {
  const uit: string[] = [];
  for (const item of readdirSync(map, { withFileTypes: true })) {
    const pad = join(map, item.name);
    if (item.isDirectory()) uit.push(...testbestanden(pad));
    else if (/\.tsx?$/.test(item.name)) uit.push(pad);
  }
  return uit;
}
