import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings; TypeScript leest de JSDoc ernaast. Zelfde
//    vorm als `migratieregister-plan.test.ts`, met opzet.
import {
  FUNCTIES,
  TOKEN_ONTBREEKT,
  inhoudsafwijkingen,
  leesbaar,
  meetVerifyJwt,
  modulesInBundel,
  modulesVoor,
  teMetenOpJwt,
  tokenMelding,
  verifyJwtAfwijking,
  verifyJwtUitConfig,
  vergelijk,
  waardeImports,
  werkboomWaarschuwing,
  zonderCommentaar,
} from '../../scripts/edge-gedeployd.mjs';
import { beoordeel, controlesUit } from '../../scripts/poort.mjs';

/**
 * De controle die op 26-08-2026 ontbrak.
 *
 * ⚠️ **Wat er die dag misging.** Alle drie de Edge Functions waren gedeployd
 *    vanuit een lokale werkmap. De gedeployde `notificaties` importeerde
 *    `_shared/sentry/index.ts` — een module die op `main` niet bestond en op
 *    geen enkele remote branch stond. Er draaide productiecode die niemand kon
 *    uitchecken, en die de schoonmaaklaag miste waar QS8-24 criterium 3 om
 *    draait. Gevonden door de bundel met de hand op te vragen; niets werd rood.
 *
 * ⚠️ **De belangrijkste test hieronder is `vindt het geval van 26-08-2026`.**
 *    Dat is geen bedacht scenario maar de echte modulelijst van die deploy,
 *    naast de echte lijst van `main`. Een controle die dát niet vindt, bewaakt
 *    niets.
 *
 * ⚠️ **En de tweede helft is even belangrijk: de vormen die hij met rust moet
 *    laten.** Een controle die alles meldt, leer je binnen een week te negeren.
 *    Vandaar de gevallen met een `jsr:`-import, met een diamant en met een lus.
 */

/** Een `lees` die uit een gewoon object leest in plaats van van schijf. */
function uitMap(map: Readonly<Record<string, string>>): (pad: string) => string | null {
  return (pad) => map[pad] ?? null;
}

describe('FUNCTIES — elke functie in de repo wordt vergeleken', () => {
  // ⚠️ De naad van QS8-790: `koppelen` stond sinds QS8-233 in de repo en niet in
  //    deze lijst, dus deze controle keek nooit naar wat er van hem op productie
  //    staat. Dat was juist zolang hij niet gedeployd was; zodra hij dat is, is
  //    een functie buiten de lijst een functie waarvan niemand meet of de
  //    productiebundel bij de repo hoort.
  it('noemt precies de mappen in supabase/functions, behalve _shared', () => {
    const map = join(__dirname, '..', '..', 'supabase', 'functions');
    const mappen = readdirSync(map, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== '_shared')
      .map((d) => d.name)
      .sort();
    expect([...FUNCTIES].sort()).toEqual(mappen);
  });
});

describe('verify_jwt — QS8-831', () => {
  const WORTEL = join(__dirname, '..', '..', 'supabase');
  const mappen = readdirSync(join(WORTEL, 'functions'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== '_shared')
    .map((d) => d.name)
    .sort();

  // ⚠️ De naad die het issue beschrijft: `rolUit()` leunt op een
  //    platforminstelling. Een functie in de repo zonder `verify_jwt = true` in
  //    `config.toml` wordt door de CLI gedeployd met wat het platform als
  //    standaard kiest, en dat is precies de stand die niemand besloot.
  it('zet in config.toml verify_jwt op true voor elke functie in de repo', () => {
    const config = verifyJwtUitConfig(readFileSync(join(WORTEL, 'config.toml'), 'utf8'));
    for (const slug of mappen) expect(config[slug], slug).toBe(true);
    for (const slug of FUNCTIES) expect(verifyJwtAfwijking(slug, config[slug], true), slug).toBeNull();
  });

  // ⚠️ De naad die de security-review van QS8-831 vond: de meting liep over
  //    `FUNCTIES`, en `koppelen` stond daar niet in. Nu loopt hij over de
  //    vereniging; deze toets eist bovendien dat config.toml en de mappen
  //    dezelfde functies noemen, zodat een vijfde functie niet tussen wal en
  //    schip valt.
  it('noemt in config.toml precies de functies in de repo', () => {
    const config = verifyJwtUitConfig(readFileSync(join(WORTEL, 'config.toml'), 'utf8'));
    expect(Object.keys(config).sort()).toEqual(mappen);
  });

  it('meet de vereniging van FUNCTIES, de mappen en config.toml', () => {
    expect(teMetenOpJwt(['a', 'b'], ['b', 'c'], ['d', 'a'])).toEqual(['a', 'b', 'c', 'd']);
    expect(teMetenOpJwt(FUNCTIES, mappen, [])).toContain('koppelen');
    for (const slug of mappen) expect(teMetenOpJwt(FUNCTIES, mappen, []), slug).toContain(slug);
  });

  describe('meetVerifyJwt — de lus, met een nagebootste API', () => {
    const config = { rollover: true, koppelen: true } as const;
    const api =
      (stand: Record<string, unknown>) =>
      async (slug: string) =>
        stand[slug] === 404
          ? ({ gedeployd: false } as const)
          : ({ gedeployd: true, verifyJwt: slug in stand ? stand[slug] : true } as const);

    // K1 van de review: `koppelen` stond niet in FUNCTIES en werd daarom nooit
    // gemeten. Hier staat hij alleen in de mappen en in config.toml.
    it('meet een functie die alleen in de repo en config.toml staat', async () => {
      const uit = await meetVerifyJwt({
        functies: ['rollover'],
        mappen: ['rollover', 'koppelen'],
        config: { ...config },
        haal: api({ koppelen: false }),
      });
      expect(uit.rood).toEqual(['koppelen']);
      expect(uit.regels.join('\n')).toContain('koppelen — gedeployd met verify_jwt false');
    });

    it('is rood voor een functie uit FUNCTIES die niet gedeployd is, en niet voor een andere', async () => {
      const uit = await meetVerifyJwt({
        functies: ['rollover'],
        mappen: ['rollover', 'koppelen'],
        config: { ...config },
        haal: api({ rollover: 404, koppelen: 404 }),
      });
      expect(uit.rood).toEqual(['rollover']);
    });

    it('is groen als alles true is', async () => {
      const uit = await meetVerifyJwt({
        functies: ['rollover'],
        mappen: ['rollover', 'koppelen'],
        config: { ...config },
        haal: api({}),
      });
      expect(uit.rood).toEqual([]);
    });
  });

  it('leest true, false en alles daarbuiten als null', () => {
    const tekst = [
      'project_id = "x"',
      '# [functions.commentaar]',
      '[functions.aan]',
      'verify_jwt = true # met commentaar erachter',
      '',
      '[functions.uit]',
      'verify_jwt = false',
      '[functions.tekst]',
      'verify_jwt = "true"',
      '[functions.zonder]',
      'entrypoint = "index.ts"',
      '[api]',
      'verify_jwt = true',
    ].join('\n');
    expect(verifyJwtUitConfig(tekst)).toEqual({ aan: true, uit: false, tekst: null, zonder: null });
  });

  it('keurt alleen true aan beide kanten goed', () => {
    expect(verifyJwtAfwijking('f', true, true)).toBeNull();
    expect(verifyJwtAfwijking('f', true, false)).toContain('gedeployd met verify_jwt false');
    expect(verifyJwtAfwijking('f', true, undefined)).toContain('gedeployd met verify_jwt undefined');
    expect(verifyJwtAfwijking('f', true, 'true')).toContain('gedeployd met verify_jwt "true"');
    // Repo en productie allebei uit is gelijk, en toch fout.
    expect(verifyJwtAfwijking('f', false, false)).toContain('config.toml');
    expect(verifyJwtAfwijking('f', undefined, true)).toContain('config.toml');
    expect(verifyJwtAfwijking('f', null, true)).toContain('config.toml');
  });
});

describe('waardeImports — wat het bundelen overleeft', () => {
  /**
   * ⚠️ **Dit is de false positive van de eerste run, 26-08-2026.** De controle
   *    meldde dat `doelcoach` `_shared/time/types.ts` miste. Dat klopte niet:
   *    doelcoach bereikt die module alleen via `zoned.ts`, en die doet
   *    `import type { … } from './types.ts'`. Een type-only import wordt bij het
   *    bundelen volledig geëlimineerd, dus de deploy was correct en de controle
   *    zat ernaast.
   *
   *    `rollover` en `notificaties` liepen er niet op stuk omdat zij `types.ts`
   *    óók via `cycle.ts` bereiken, en dát bestand doet
   *    `import { GRACE_HOURS } from './types.ts'`.
   */
  it('laat een type-only import vallen', () => {
    expect(waardeImports("import type { IsoDate } from './types.ts';")).toEqual([]);
  });

  it('houdt een gewone waarde-import', () => {
    expect(waardeImports("import { GRACE_HOURS } from './types.ts';")).toEqual(['./types.ts']);
  });

  /** Eén waarde-specifier is genoeg om de module in de bundel te houden. */
  it('houdt een import met een type-specifier ernaast', () => {
    expect(waardeImports("import { meld, type Uitkomst } from './melden.ts';")).toEqual([
      './melden.ts',
    ]);
  });

  it('laat een import vallen waarvan élke specifier type-only is', () => {
    expect(waardeImports("import { type A, type B } from './x.ts';")).toEqual([]);
  });

  /**
   * ⚠️ Een side-effect-import heeft geen specifiers maar blijft wél in de
   *    bundel. Hem overslaan zou een module opleveren die de bundel draagt en de
   *    repo niet lijkt te kennen — een alarm zonder oorzaak.
   */
  it('houdt een side-effect-import', () => {
    expect(waardeImports("import './registreer.ts';")).toEqual(['./registreer.ts']);
  });

  it('houdt een re-export en laat een type-re-export vallen', () => {
    expect(waardeImports("export { GRACE_HOURS } from './types.ts';")).toEqual(['./types.ts']);
    expect(waardeImports("export type { Cycle } from './types.ts';")).toEqual([]);
  });

  it('laat kale specifiers met rust', () => {
    expect(waardeImports("import { createClient } from 'jsr:@supabase/supabase-js@2';")).toEqual([]);
  });

  it('leest over meerdere regels', () => {
    const bron = ['import {', '  berichtVoor,', '  magNudgen,', "} from './regels.ts';'"].join('\n');
    expect(waardeImports(bron)).toEqual(['./regels.ts']);
  });
});

describe('zonderCommentaar', () => {
  /**
   * ⚠️ De bestanden in dit project dragen veel commentaar waarin het woord
   *    `import` gewoon voorkomt. Zonder deze stap telt een zín over een import
   *    mee als import.
   */
  it('telt een import in commentaar niet mee', () => {
    expect(waardeImports("// import { x } from './nep.ts';")).toEqual([]);
    expect(waardeImports("/* import { x } from './nep.ts'; */")).toEqual([]);
  });

  /** ⚠️ `//` zit ook in `https://`. Een regel doormidden knippen mag niet. */
  it('laat een URL midden op een regel heel', () => {
    const bron = "const u = 'https://voorbeeld.nl/pad';";
    expect(zonderCommentaar(bron)).toContain('https://voorbeeld.nl/pad');
  });
});

describe('werkboomWaarschuwing', () => {
  it('zegt niets over een schone werkboom', () => {
    expect(werkboomWaarschuwing('')).toBeNull();
    expect(werkboomWaarschuwing('\n  \n')).toBeNull();
  });

  /**
   * ⚠️ **De belangrijkste waarschuwing van het script.** De controle vergelijkt
   *    de deploy met de bestanden op schijf, niet met een commit. Ligt er
   *    ongecommit werk, dan betekent groen alleen "gelijk aan wat er bij mij op
   *    schijf staat" — en dat is precies hoe de drift van 26-08 kon ontstaan én
   *    hoe hij bij de eerste run groen leek.
   */
  it('waarschuwt bij ongecommit werk en noemt het aantal', () => {
    const uit = werkboomWaarschuwing(
      [' M supabase/functions/doelcoach/index.ts', '?? supabase/functions/_shared/sentry/index.ts'].join(
        '\n',
      ),
    );

    expect(uit).not.toBeNull();
    expect(uit).toContain('2 ongecommitte');
    expect(uit).toContain('deploy nooit vanaf een werkboom');
  });
});

describe('modulesVoor — wat de repo in een functie zou stoppen', () => {
  it('volgt relatieve imports transitief', () => {
    const lees = uitMap({
      'functions/rollover/index.ts': "import { meld } from '../_shared/melden.ts';",
      'functions/_shared/melden.ts': "import { x } from './observability/edge-rapport.ts';",
      'functions/_shared/observability/edge-rapport.ts': "import { y } from './scrub.ts';",
      'functions/_shared/observability/scrub.ts': 'export const REDACTED = 1;',
    });

    expect(modulesVoor(lees, 'functions/rollover/index.ts')).toEqual([
      'functions/_shared/melden.ts',
      'functions/_shared/observability/edge-rapport.ts',
      'functions/_shared/observability/scrub.ts',
      'functions/rollover/index.ts',
    ]);
  });

  /**
   * ⚠️ `jsr:@supabase/supabase-js` komt uit het netwerk. De vraag die deze
   *    controle stelt is of ónze bestanden kloppen, niet of Deno zijn eigen
   *    cache goed vult.
   */
  it('laat kale specifiers met rust', () => {
    const lees = uitMap({
      'functions/doelcoach/index.ts': [
        "import { createClient } from 'jsr:@supabase/supabase-js@2';",
        "import { meld } from '../_shared/melden.ts';",
      ].join('\n'),
      'functions/_shared/melden.ts': 'export const meld = 1;',
    });

    expect(modulesVoor(lees, 'functions/doelcoach/index.ts')).toEqual([
      'functions/_shared/melden.ts',
      'functions/doelcoach/index.ts',
    ]);
  });

  it('telt een module die twee keer geïmporteerd wordt één keer', () => {
    const lees = uitMap({
      'functions/notificaties/index.ts': [
        "import { a } from '../_shared/melden.ts';",
        "import { b } from '../_shared/notificaties/regels.ts';",
      ].join('\n'),
      'functions/_shared/melden.ts': "import { c } from './observability/scrub.ts';",
      'functions/_shared/notificaties/regels.ts': "import { d } from '../observability/scrub.ts';",
      'functions/_shared/observability/scrub.ts': 'export const x = 1;',
    });

    const uit = modulesVoor(lees, 'functions/notificaties/index.ts');
    expect(uit.filter((p: string) => p === 'functions/_shared/observability/scrub.ts')).toHaveLength(
      1,
    );
    expect(uit).toHaveLength(4);
  });

  /**
   * ⚠️ **De echte vorm van 26-08-2026, in het klein.** `doelcoach` bereikt
   *    `types.ts` alleen via `zoned.ts`, en die importeert hem type-only — dus
   *    hij hoort er níét bij. `rollover` bereikt hem óók via `cycle.ts`, die
   *    `GRACE_HOURS` als waarde haalt — dus daar hoort hij er wél bij.
   *
   *    Eén graaf, twee antwoorden, en dat is precies waarom deze functie op
   *    waarde-imports moet lopen en niet op tekstuele treffers.
   */
  it('scheidt de twee routes naar dezelfde module', () => {
    const bestanden = {
      'functions/doelcoach/index.ts': "import { daysBetween } from '../_shared/time/zoned.ts';",
      'functions/rollover/index.ts': [
        "import { userCycle } from '../_shared/time/cycle.ts';",
        "import type { Weekday } from '../_shared/time/types.ts';",
      ].join('\n'),
      'functions/_shared/time/zoned.ts': "import type { IsoDate } from './types.ts';",
      'functions/_shared/time/cycle.ts': [
        "import type { Cycle } from './types.ts';",
        "import { GRACE_HOURS } from './types.ts';",
        "import { addDays } from './zoned.ts';",
      ].join('\n'),
      'functions/_shared/time/types.ts': 'export const GRACE_HOURS = 12;',
    };

    expect(modulesVoor(uitMap(bestanden), 'functions/doelcoach/index.ts')).toEqual([
      'functions/_shared/time/zoned.ts',
      'functions/doelcoach/index.ts',
    ]);

    expect(modulesVoor(uitMap(bestanden), 'functions/rollover/index.ts')).toContain(
      'functions/_shared/time/types.ts',
    );
  });

  /** ⚠️ Zonder de `gezien`-set draait dit voor altijd door. */
  it('loopt niet vast op een lus', () => {
    const lees = uitMap({
      'functions/a/index.ts': "import { b } from '../b/index.ts';",
      'functions/b/index.ts': "import { a } from '../a/index.ts';",
    });

    expect(modulesVoor(lees, 'functions/a/index.ts')).toEqual([
      'functions/a/index.ts',
      'functions/b/index.ts',
    ]);
  });

  /**
   * ⚠️ Een import die nergens heen wijst blijft in de lijst staan en verdwijnt
   *    niet stilzwijgend. Zou hij weggelaten worden, dan meldt de controle dat
   *    de deploy klopt terwijl de repo zelf een gat heeft.
   */
  it('houdt een import die nergens heen wijst in de lijst', () => {
    const lees = uitMap({
      'functions/rollover/index.ts': "import { weg } from '../_shared/bestaat-niet.ts';",
    });

    expect(modulesVoor(lees, 'functions/rollover/index.ts')).toContain(
      'functions/_shared/bestaat-niet.ts',
    );
  });
});

describe('modulesInBundel — wat er in de gedeployde bundel zit', () => {
  it('haalt de paden uit de file-URLs van een deploy', () => {
    const bundel = [
      'file:///tmp/user_fn_abc_12/source/supabase/functions/notificaties/index.ts',
      'file:///tmp/user_fn_abc_12/source/supabase/functions/_shared/time/zoned.ts',
    ].join(' ');

    expect(modulesInBundel(bundel)).toEqual([
      'functions/_shared/time/zoned.ts',
      'functions/notificaties/index.ts',
    ]);
  });

  it('telt hetzelfde pad één keer, ook als het vaker voorkomt', () => {
    const bundel = 'functions/a/index.ts x functions/a/index.ts y functions/a/index.ts';
    expect(modulesInBundel(bundel)).toEqual(['functions/a/index.ts']);
  });

  /**
   * ⚠️ Dit onderscheidt "de bundel wijkt overal van af" van "ik begrijp deze
   *    bundel niet". Zie `leesbaar()`.
   */
  it('vindt niets in bytes die geen bundel zijn', () => {
    expect(modulesInBundel('rommel zonder paden')).toEqual([]);
  });
});

describe('vergelijk', () => {
  it('zegt niets als de twee lijsten gelijk zijn', () => {
    const lijst = ['functions/_shared/melden.ts', 'functions/rollover/index.ts'];
    expect(vergelijk(lijst, lijst)).toEqual({ ontbreekt: [], onbekend: [] });
  });

  /**
   * ⚠️ **Het geval van 26-08-2026, met de echte lijsten.** De deploy droeg
   *    `_shared/sentry/index.ts` — die op geen enkele branch stond — en miste
   *    `_shared/melden.ts` en de hele `_shared/observability/`, de laag die de
   *    persoonsgegevens uit een foutmelding haalt.
   */
  it('vindt het geval van 26-08-2026', () => {
    const repo = [
      'functions/_shared/melden.ts',
      'functions/_shared/notificaties/regels.ts',
      'functions/_shared/observability/edge-rapport.ts',
      'functions/_shared/observability/scrub.ts',
      'functions/notificaties/index.ts',
    ];
    const gedeployd = [
      'functions/_shared/notificaties/regels.ts',
      'functions/_shared/sentry/index.ts',
      'functions/notificaties/index.ts',
    ];

    const uit = vergelijk(repo, gedeployd);

    expect(uit.onbekend).toEqual(['functions/_shared/sentry/index.ts']);
    expect(uit.ontbreekt).toEqual([
      'functions/_shared/melden.ts',
      'functions/_shared/observability/edge-rapport.ts',
      'functions/_shared/observability/scrub.ts',
    ]);
  });

  it('meldt een module die de deploy mist', () => {
    const uit = vergelijk(['a.ts', 'b.ts'], ['a.ts']);
    expect(uit).toEqual({ ontbreekt: ['b.ts'], onbekend: [] });
  });

  it('meldt een module die de repo niet kent', () => {
    const uit = vergelijk(['a.ts'], ['a.ts', 'vreemd.ts']);
    expect(uit).toEqual({ ontbreekt: [], onbekend: ['vreemd.ts'] });
  });
});

describe('leesbaar', () => {
  /**
   * ⚠️ Een bundel zonder herkenbare paden is geen bundel die overal van afwijkt
   *    maar een bundel die we niet begrijpen. Die twee moeten verschillende
   *    meldingen geven — anders kost het eerste onbekende ESZip-formaat je het
   *    vertrouwen in de hele controle, en dan staat hij binnen een maand uit.
   */
  it('zegt nee bij een bundel zonder herkenbare paden', () => {
    expect(leesbaar([])).toBe(false);
  });

  it('zegt ja zodra er één pad in zit', () => {
    expect(leesbaar(['functions/a/index.ts'])).toBe(true);
  });
});

/**
 * De inhoud, niet alleen de namen — 27-08-2026.
 *
 * ⚠️ **Deze tests bestaan omdat de vorige versie een bewering deed die ze niet
 *    kon waarmaken.** `edge-gedeployd` vergeleek alleen de modulelijst en
 *    meldde daarna "gelijk aan de repo". Op 27-08 droegen alle drie de
 *    gedeployde functies een `_shared/observability/edge-rapport.ts` van commit
 *    `a7beec5` terwijl de repo twee commits verder stond, en `notificaties`
 *    bovendien een `notificaties/regels.ts` van `0fd2add`. De modulelijsten
 *    klopten exact — dus het script stond op groen over code die niet meer in
 *    de repo stond.
 *
 *    Dat is de vorm uit regel 18: de controle toetste een eigenschap van de
 *    ónderdelen terwijl de belofte over het gehéél gaat. En een melding die
 *    sterker is dan de meting is erger dan geen melding, want je gelooft hem.
 *
 * ⚠️ De belangrijkste test is de laatste: bij een bundel zonder leesbare bronnen
 *    hoort hij `onleesbaar` te geven en níéts afwijkends te melden. Een controle
 *    die bij een onbekend formaat "alles stuk" roept, leer je binnen een week te
 *    negeren — zelfde reden als bij `leesbaar()`.
 */
describe('inhoudsafwijkingen', () => {
  const A = { pad: 'functions/a.ts', inhoud: 'export const a = 1;\n' };
  const B = { pad: 'functions/b.ts', inhoud: 'export const b = 2;\n' };

  it('ziet een bundel die beide bronnen letterlijk draagt als gelijk', () => {
    const bundel = `voorloop ${A.inhoud} tussenin ${B.inhoud} staart`;

    const uit = inhoudsafwijkingen(bundel, [A, B]);

    expect(uit.afwijkend).toEqual([]);
    expect(uit.gelijk).toEqual([A.pad, B.pad]);
    expect(uit.onleesbaar).toBe(false);
  });

  it('vindt de module waarvan de inhoud verouderd is', () => {
    // Precies het geval van 27-08: dezelfde naam, oudere inhoud.
    const bundel = `voorloop ${A.inhoud} tussenin export const b = 1; staart`;

    const uit = inhoudsafwijkingen(bundel, [A, B]);

    expect(uit.afwijkend).toEqual([B.pad]);
    expect(uit.gelijk).toEqual([A.pad]);
    expect(uit.onleesbaar).toBe(false);
  });

  it('trekt omringende witruimte niet mee', () => {
    // De repo-inhoud eindigt op een newline; de bundel hoeft dat niet te doen.
    const uit = inhoudsafwijkingen(`x ${A.inhoud.trim()} y`, [A]);

    expect(uit.afwijkend).toEqual([]);
  });

  it('meldt niets afwijkends als de bundel géén enkele bron leesbaar draagt', () => {
    // ⚠️ Faalt dicht en niet open. Een ESZip mag zijn bronnen comprimeren; dan
    //    is dit een bundel die we niet lezen kunnen en niet een bundel waarin
    //    alles kapot is.
    const uit = inhoudsafwijkingen('\u0000\u0001 gecomprimeerde onzin \u0002', [A, B]);

    expect(uit.onleesbaar).toBe(true);
    expect(uit.afwijkend).toEqual([]);
    expect(uit.gelijk).toEqual([]);
  });

  it('doet niets bij een lege bronnenlijst', () => {
    const uit = inhoudsafwijkingen('wat dan ook', []);

    expect(uit.onleesbaar).toBe(false);
    expect(uit.afwijkend).toEqual([]);
  });
});

/**
 * Deze controle draait mee in de poort — QS8-320, criterium 2.
 *
 * ⚠️ **De belofte is niet "het script eindigt netjes".** Die is: *een werkplek
 *    zonder token telt hier als ongemeten en niet als groen*. Tot 09-09-2026
 *    eindigde `edge-gedeployd` zonder token met exitcode 1, en daarom stónd hij
 *    niet in de poort — waardoor de toestand die QS8-320 beschrijft (de
 *    edge-functies dagen achter op migraties die al toegepast zijn) alleen
 *    gevonden werd doordat iemand ernaar keek.
 *
 * ⚠️⚠️ **Daarom toetsen deze gevallen de náád en niet de tekst.** De poort
 *    herkent een overgeslagen controle aan de regelvorm die de controle zélf
 *    schrijft. Zou hier `expect(...).toContain('OVERGESLAGEN')` staan, dan blijft
 *    die groen terwijl iemand de bewoording verandert op een manier die de poort
 *    niet meer herkent — en dan telt de poort deze controle als **groen**: een
 *    gate die zegt gemeten te hebben wat niemand gemeten heeft. Dat is de fout
 *    van QS8-270, en de reden dat `beoordeel()` hier meedoet in plaats van een
 *    letterlijke zin.
 *
 * IJKING — met de hand gedraaid op 09-09-2026, één mutatie per grendel:
 *
 *   A  `⚠ edge-gedeployd: OVERGESLAGEN — …` → `⚠ geen token, sla over`  → 1 rood
 *   B  `code: 0` bij 'overslaan' → `code: 1`                            → 1 rood
 *   C  `tokenMelding('ontbreekt')` → `code: 0`                          → 2 rood
 *   D  `tokenMelding('draaien')` → een melding in plaats van `null`     → 1 rood
 *   E  `edge:gedeployd:controle` uit `package.json`                     → 1 rood
 *
 * ⚠️ A geeft er precies één, en dat is de bedoeling: alleen de grendel die de
 *    poort náádoet valt om, terwijl de strenge tak groen blijft. C geeft er twee
 *    omdat exitcode 1 daar door twee gevallen gedragen wordt — de rechtstreekse
 *    en die langs `beoordeel()`.
 */
describe('tokenMelding — zonder token ongemeten en niet groen', () => {
  it('laat de meting gewoon doorgaan als het token er is', () => {
    expect(tokenMelding('draaien')).toBeNull();
  });

  it('slaat over met exitcode 0, zodat een werkplek zonder token niet rood staat', () => {
    const melding = tokenMelding('overslaan');

    expect(melding).not.toBeNull();
    expect(melding?.code).toBe(0);
  });

  it('is streng een fout, met exitcode 1', () => {
    const melding = tokenMelding('ontbreekt');

    expect(melding).not.toBeNull();
    expect(melding?.code).toBe(1);
  });

  it('noemt het juiste token — niet de service-role-key', () => {
    // ⚠️ De enige tekstassertie hier, en hij toetst een verwarring die echt
    //    gemaakt is: de Management API vraagt een personal access token.
    expect(TOKEN_ONTBREEKT).toContain('SUPABASE_ACCESS_TOKEN');
    expect(TOKEN_ONTBREEKT).toContain('service-role-key');
  });

  /**
   * ⚠️ **De grendel die de belofte draagt.** `beoordeel()` is de functie waarmee
   *    de poort zijn eigen samenvatting maakt; komt hier `groen` uit, dan telt
   *    een werkplek zonder token deze controle mee als bewijs.
   */
  it('wordt door de poort als ongemeten geteld en niet als groen', () => {
    const melding = tokenMelding('overslaan');

    expect(
      beoordeel({
        code: melding?.code ?? 0,
        uitvoer: melding?.tekst ?? '',
        heeftDatabaseNodig: false,
        soort: 'controle',
      }),
      'de poort herkent de overslagregel niet meer — dan telt hij deze controle als groen',
    ).toBe('ongemeten');
  });

  it('wordt door de poort als rood geteld zodra hij streng draait', () => {
    const melding = tokenMelding('ontbreekt');

    expect(
      beoordeel({
        code: melding?.code ?? 0,
        uitvoer: melding?.tekst ?? '',
        heeftDatabaseNodig: false,
        soort: 'controle',
      }),
    ).toBe('rood');
  });

  /**
   * ⚠️ **Schakel 5 van regel 18: kan een gebruiker hier daadwerkelijk bij?** De
   *    twee gevallen hierboven bewijzen dat de poort de regel zou herkennen —
   *    niet dat de poort deze controle ooit draait. Die staat of valt met één
   *    regel in `package.json`, want `controlesUit()` bouwt de lijst daaruit.
   */
  it('staat als controle in package.json, anders draait hij nergens', () => {
    const pakket: { scripts: Record<string, string> } = JSON.parse(
      readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8'),
    );

    expect(
      controlesUit(pakket.scripts),
      'zonder deze regel draait edge:gedeployd nergens automatisch — QS8-320 criterium 2',
    ).toContain('edge:gedeployd:controle');
  });
});
