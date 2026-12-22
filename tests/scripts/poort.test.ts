/**
 * IJking van `scripts/poort.mjs`.
 *
 * ⚠️ **De belofte is niet "de poort draait alles".** Dat is een eigenschap van
 *    de lijst. De belofte is: *een controle die niets gemeten heeft, telt niet
 *    als geslaagd*. Dat is precies waar #100 op viel — daar was het een mens die
 *    er vier draaide, maar een poort die een controle zonder database groen
 *    noemt, maakt dezelfde fout automatisch en stiller.
 *
 * ⚠️ **En de lijst mag niet met de hand bijgehouden worden.** Een vaste lijst
 *    raakt achter zodra iemand een `*:controle` toevoegt, en dan bestáát die
 *    controle wel maar draait hij niet mee. Daarom leest `controlesUit()` de
 *    scripts, en toetst deze suite dat hij een nieuwe zelf oppikt.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  beoordeel,
  beoordeelStap,
  controlesUit,
  draai,
  geenBrowser,
  HEEFT_DATABASE_NODIG,
  meldUitslag,
  STAPPEN,
} from '../../scripts/poort.mjs';

describe('controlesUit', () => {
  it('pikt élk script op dat op :controle eindigt', () => {
    const gevonden = controlesUit({
      'docs:controle': 'node x',
      'emoji:controle': 'node y',
      typecheck: 'tsc',
      lint: 'eslint',
      'edge:sync:controle': 'node z',
    });
    expect(gevonden).toEqual(['docs:controle', 'edge:sync:controle', 'emoji:controle']);
  });

  it('pikt een nieuwe controle vanzelf op — daar is het voor', () => {
    const zonder = controlesUit({ 'docs:controle': 'node x' });
    const met = controlesUit({ 'docs:controle': 'node x', 'nieuw:controle': 'node n' });
    expect(met.length).toBe(zonder.length + 1);
    expect(met).toContain('nieuw:controle');
  });

  it('laat alles met rust wat géén controle is', () => {
    expect(controlesUit({ typecheck: 'tsc', build: 'x', 'controle:iets': 'y' })).toEqual([]);
  });
});

describe('beoordeel', () => {
  it('noemt een geslaagde stap groen', () => {
    expect(beoordeel({ code: 0, uitvoer: 'alles goed', heeftDatabaseNodig: false })).toBe('groen');
  });

  it('noemt een gefaalde stap rood', () => {
    expect(beoordeel({ code: 1, uitvoer: '✗ twee regels kloppen niet', heeftDatabaseNodig: false })).toBe(
      'rood',
    );
  });

  // ⚠️ Dit is de assertie waar het script om bestaat. Zou dit "groen" of zelfs
  //    "rood" opleveren, dan is het verschil tussen *gemeten* en *niet gemeten*
  //    weg — en dat verschil is de hele reden dat een RLS-controle zonder stack
  //    geen bewijs is.
  it('noemt een controle zonder database ongemeten en niet groen', () => {
    expect(
      beoordeel({
        code: 1,
        uitvoer: '✗ Geen database om tegen te meten (goalbuddies_rls).',
        heeftDatabaseNodig: true,
      }),
    ).toBe('ongemeten');
  });

  it('herkent ook de kale psql-melding als ongemeten', () => {
    expect(
      beoordeel({
        code: 1,
        uitvoer: 'psql: error: connection to server on socket failed',
        heeftDatabaseNodig: true,
      }),
    ).toBe('ongemeten');
  });

  // De andere helft: een echte fout in een database-controle blijft rood.
  it('noemt een echte bevinding in een database-controle gewoon rood', () => {
    expect(
      beoordeel({
        code: 1,
        uitvoer: '✗ 2 regel(s) in het register bestaan niet meer',
        heeftDatabaseNodig: true,
      }),
    ).toBe('rood');
  });

  // ⚠️ **De belangrijkste van de suite.** Twee controles printen "OVERGESLAGEN"
  //    en geven daarna exitcode 0. Wie alleen naar de exitcode kijkt, telt ze
  //    als groen — en dan meldt de poort dat er iets bewezen is wat niemand
  //    gemeten heeft.
  it('noemt een controle die zichzelf overslaat ongemeten, óók bij exitcode 0', () => {
    expect(
      beoordeel({
        code: 0,
        uitvoer:
          '⚠ functies-controle: OVERGESLAGEN — geen EXPO_PUBLIC_SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY in de omgeving.',
        heeftDatabaseNodig: true,
      }),
    ).toBe('ongemeten');
  });

  // ⚠️ **De tegenhelft, en die is met een echte rode test gevonden.** Het
  //    patroon stond eerst op het kále woord OVERGESLAGEN. Een falende test
  //    toonde een diff van `poort.mjs`, daar stond het woord in het commentaar,
  //    en de poort noemde de hele testsuite "ongemeten" in plaats van rood. Een
  //    grendel die een fout stil omzet in een overslag is erger dan geen.
  it('trapt niet in het woord OVERGESLAGEN ergens in een lap uitvoer', () => {
    const testuitvoer = [
      'FAIL tests/scripts/padvormen.test.ts',
      "+   //    `functies:controle` en `register:controle` printen \"OVERGESLAGEN\" en",
      '      Tests  2 failed | 1278 passed',
    ].join('\n');
    expect(beoordeel({ code: 1, uitvoer: testuitvoer, heeftDatabaseNodig: false })).toBe('rood');
  });

  it('geldt ook voor een controle die geen database nodig heeft', () => {
    expect(beoordeel({ code: 0, uitvoer: 'vapid: OVERGESLAGEN', heeftDatabaseNodig: false })).toBe(
      'ongemeten',
    );
  });

  it('noemt een RLS-suite zonder stack ongemeten en niet rood', () => {
    expect(
      beoordeel({
        code: 1,
        uitvoer: 'Error: Testgebruiker aanmaken mislukte: TypeError: fetch failed. Draait scripts/lokale-stack.sh?',
        heeftDatabaseNodig: true,
      }),
    ).toBe('ongemeten');
  });

  it('laat een controle zonder database-eis niet ontsnappen op die tekst', () => {
    expect(
      beoordeel({ code: 1, uitvoer: 'geen database gevonden', heeftDatabaseNodig: false }),
    ).toBe('rood');
  });
});

/**
 * Een server die draait en jou weigert, is geen ontbrekende database — QS8-268.
 *
 * ⚠️ **Waarom dit een eigen naad is.** `GEEN_DATABASE` matcht op
 *    `connection to server`, en élke psql-mislukking begint met die zin — ook
 *    die waarbij de server prima draait en alleen de rol of het wachtwoord niet
 *    klopt. Zonder de `GEWEIGERD`-regel telt de poort zo'n kapotte instelling
 *    dus als "zonder database", en herhaalt hij precies de onwaarheid die de
 *    vijf controles zelf vertelden.
 *
 * ⚠️ **Met de hand rood gemaakt** door de `GEWEIGERD`-regel uit `beoordeel()` te
 *    halen: dan wordt het eerste geval hieronder `ongemeten`.
 */
describe('beoordeel — geweigerd is niet hetzelfde als geen database', () => {
  const geweigerd =
    '✗ definers-controle: GEWEIGERD — de server draait, maar deze gebruiker mag er niet in.\n\n' +
    'psql zei: psql: error: connection to server at "127.0.0.1", port 5432 failed: ' +
    'FATAL:  role "root" does not exist';

  it('noemt een geweigerde gebruiker rood, ook al staat er `connection to server` in', () => {
    expect(beoordeel({ code: 1, uitvoer: geweigerd, heeftDatabaseNodig: true })).toBe('rood');
  });

  it('laat een échte ontbrekende server gewoon ongemeten', () => {
    expect(
      beoordeel({
        code: 1,
        uitvoer:
          '⚠ definers-controle: OVERGESLAGEN — geen database om tegen te meten.\n\n' +
          'psql zei: psql: error: connection to server at "127.0.0.1", port 5499 failed: ' +
          'Connection refused',
        heeftDatabaseNodig: true,
      }),
    ).toBe('ongemeten');
  });

  it('maakt een geslaagde stap die de melding citeert niet alsnog rood', () => {
    // De regel staat ná `code === 0`, en dat is wat een citaat beschermt — geen
    // `soort`-grens zoals bij OVERGESLAGEN. Die zou hier niets veranderen, en
    // een grendel die niets verandert hoort er niet te staan.
    expect(beoordeel({ code: 0, uitvoer: geweigerd, heeftDatabaseNodig: true, soort: 'test' })).toBe(
      'groen',
    );
    expect(beoordeel({ code: 0, uitvoer: geweigerd, heeftDatabaseNodig: true })).toBe('groen');
  });
});

describe('de opstelling zelf', () => {
  it('draait de suites én de basis', () => {
    expect(STAPPEN.map((s: { commando: string }) => s.commando)).toEqual([
      'typecheck',
      'lint',
      'test',
      'test:browser',
      'rls:zonderstack',
      'rls:lokaal',
    ]);
  });

  it('kent de database-afhankelijke controles bij naam', () => {
    expect(HEEFT_DATABASE_NODIG.has('klokgrens:controle')).toBe(true);
    expect(HEEFT_DATABASE_NODIG.has('emoji:controle')).toBe(false);
  });
});


/**
 * De naad tussen `draai()` en `beoordeel()` — QS8-239.
 *
 * ⚠️ **Beide helften waren af, en samen logen ze.** `beoordeel()` staat hierboven
 *    uitgebreid onder test en deelde altijd correct in: uitvoer met
 *    `OVERGESLAGEN` erin is *ongemeten*. Maar `draai()` gaf hem die uitvoer niet.
 *    `execFileSync` levert bij een geslaagde afloop alléén stdout; stderr komt er
 *    pas uit via de foutafhandeling. En juist de twee controles waarvoor de
 *    drieverdeling geschreven ís — `functies:controle` en `register:controle` —
 *    schrijven hun `OVERGESLAGEN` naar stderr en eindigen met exitcode 0.
 *
 * ⚠️ **Er was geen test die dit kón zien**, want er was geen test die `draai()`
 *    raakte. Regel 18 vraag 1: waar knopen twee correcte onderdelen aan elkaar?
 *    Daar hoort een test, en niet alleen op weerszijden ervan.
 *
 * ⚠️ Deze tests draaien een écht subproces via een npm-script, want dat is de
 *    naad. Een `spawnSync` die hier gemockt wordt, toetst niets: de bug zát in
 *    welke stromen het echte subproces teruggeeft.
 */
describe('draai geeft stderr óók terug als de stap slaagt', () => {
  it('vangt een OVERGESLAGEN op stderr bij exitcode 0', () => {
    const { code, uitvoer } = draai('poort:proef:overgeslagen');

    expect(code).toBe(0);
    expect(uitvoer).toContain('OVERGESLAGEN');

    // Dit is de belofte, en niet dat de string er staat: de poort moet hem
    // hierna als ongemeten indelen en niet als groen.
    expect(beoordeel({ code, uitvoer, heeftDatabaseNodig: false })).toBe('ongemeten');
  });

  it('geeft stdout en stderr allebei terug bij een rode stap', () => {
    const { code, uitvoer } = draai('poort:proef:rood');

    expect(code).not.toBe(0);
    expect(uitvoer).toContain('op stdout');
    expect(uitvoer).toContain('op stderr');
  });

  it('noemt een stap die niet bestaat rood en niet overgeslagen', () => {
    // ⚠️ Een niet-bestaand script mag nooit als overslag tellen. Dat is hoe een
    //    hernoemde controle stil uit de poort verdwijnt.
    const { code, uitvoer } = draai('poort:proef:bestaat-niet');
    expect(beoordeel({ code, uitvoer, heeftDatabaseNodig: false })).toBe('rood');
  });
});


/**
 * Een rode suite mag nooit "ongemeten" heten — QS8-239, derde ronde.
 *
 * ⚠️ **Dit is dezelfde val voor de derde keer, en de eerste twee reparaties
 *    waren allebei tekstpatronen.** Eerst stond de heuristiek op het kale woord
 *    `OVERGESLAGEN`; een falende test toonde een diff waar dat woord in stond en
 *    de poort noemde de suite ongemeten in plaats van rood. Toen is het patroon
 *    verankerd op de regelvorm die een controle zélf schrijft.
 *
 *    Op 31-08-2026 viel `tests/scripts/adviseur-controle.test.ts` om en toonde
 *    vitest een diff met de regel `⚠ adviseur-controle: OVERGESLAGEN — geen
 *    SUPABASE_ACCESS_TOKEN` — de bróncode van het script, en dus exact de
 *    verankerde vorm. Rood werd weer ongemeten.
 *
 * ⚠️ **Geen enkel tekstpatroon kan dit oplossen**, en dat is de les: elk patroon
 *    dat de échte melding vindt, vindt ook een citaat ervan. Een testsuite kan
 *    geen sleutel missen — alleen een controle kan zichzelf overslaan. De grens
 *    ligt dus om de stapsoort en niet om de tekst.
 */
describe('alleen een controle mag zichzelf overslaan', () => {
  const alsofControleGeslaagd = 'adviseur-controle: OVERGESLAGEN — geen SUPABASE_ACCESS_TOKEN';

  it('noemt een controle die dat zegt ongemeten', () => {
    expect(
      beoordeel({ code: 0, uitvoer: alsofControleGeslaagd, heeftDatabaseNodig: false, soort: 'controle' }),
    ).toBe('ongemeten');
  });

  it('noemt een rode suite die dat woord in zijn uitvoer heeft gewoon rood', () => {
    // De uitvoer van een vitest-run die een diff van het script toont.
    const rodeSuite = [
      'FAIL tests/scripts/adviseur-controle.test.ts',
      '- verwacht',
      `+ ${alsofControleGeslaagd}`,
      'Tests  1 failed | 17 passed (18)',
    ].join('\n');

    expect(
      beoordeel({ code: 1, uitvoer: rodeSuite, heeftDatabaseNodig: false, soort: 'suite' }),
    ).toBe('rood');
  });

  it('noemt een groene suite met dat woord erin gewoon groen', () => {
    expect(
      beoordeel({ code: 0, uitvoer: alsofControleGeslaagd, heeftDatabaseNodig: false, soort: 'suite' }),
    ).toBe('groen');
  });

  it('laat een suite zonder database wél ongemeten heten', () => {
    // ⚠️ Die route loopt via GEEN_DATABASE en niet via de overslag, en moet
    //    blijven werken: een RLS-suite zonder stack heeft niets bewezen.
    expect(
      beoordeel({
        code: 1,
        uitvoer: 'Error: fetch failed',
        heeftDatabaseNodig: true,
        soort: 'suite',
      }),
    ).toBe('ongemeten');
  });
});

/**
 * `meldUitslag` — losgetrokken uit `hoofd()` op 07-09-2026.
 *
 * ⚠️ **De belofte is de exitcode, niet de tekst.** Een poort die groen afsluit
 *    terwijl er iets ongemeten is, is precies de fout waar QS8-270 over ging —
 *    en die kan niemand zien zolang deze code alleen bereikbaar is door de
 *    hele poort te draaien.
 */
describe('meldUitslag', () => {
  const stil = <T>(werk: () => T): [T, string] => {
    let uit = '';
    const o = process.stdout.write.bind(process.stdout);
    const e = process.stderr.write.bind(process.stderr);
    process.stdout.write = ((m: string) => ((uit += m), true)) as typeof process.stdout.write;
    process.stderr.write = ((m: string) => ((uit += m), true)) as typeof process.stderr.write;
    try {
      return [werk(), uit];
    } finally {
      process.stdout.write = o;
      process.stderr.write = e;
    }
  };

  it('geeft 0 als alles groen en gemeten is', () => {
    const [code] = stil(() => meldUitslag([{ naam: 'a', oordeel: 'groen', uitvoer: '' }], 1));
    expect(code).toBe(0);
  });

  it('geeft 1 als er iets rood is', () => {
    const [code] = stil(() => meldUitslag([{ naam: 'a', oordeel: 'rood', uitvoer: '✗ mis' }], 1));
    expect(code).toBe(1);
  });

  it('geeft 1 als er niets rood is maar wel iets ongemeten', () => {
    // ⚠️ De hele reden dat deze functie een code teruggeeft in plaats van
    //    alleen te printen: ongemeten is geen groen.
    const [code] = stil(() => meldUitslag([{ naam: 'a', oordeel: 'ongemeten', uitvoer: '' }], 1));
    expect(code).toBe(1);
  });

  it('stuurt bij een ongemeten controle niet naar één oorzaak', () => {
    // 📏 De melding zei tot 07-09 "zonder database" en adviseerde
    //    `npm run rls:stack` — ook voor `adviseur:controle` (een
    //    productiesleutel) en `audit:controle` (het npm-register).
    const [, uit] = stil(() =>
      meldUitslag([{ naam: 'audit:controle', oordeel: 'ongemeten', uitvoer: '' }], 1),
    );
    expect(uit).toContain('hebben niets gemeten');
    expect(uit).not.toContain('controle(s) zonder database');
  });
});

/**
 * De browserstap — QS8-809.
 *
 * ⚠️ **Drie uitkomsten, en de gevaarlijke is de middelste.** Zonder Chromium
 *    heeft de stap niets gemeten. Dat is geen groen (dan meldt de poort de
 *    spatiebalktest van QS8-804 als bewezen op een machine waar hij nooit
 *    draaide) en geen rood (dan wordt de poort rood op elke laptop zonder
 *    `npx playwright install`, en leer je hem negeren).
 *
 * ⚠️ De voorbeelden zijn ingekort uit echte uitvoer van `npm run test:browser`,
 *    6-12-2026: met `PLAYWRIGHT_BROWSERS_PATH` naar een lege map, met
 *    `node_modules/playwright` weg en een lege `NODE_PATH`, en met de rooktest
 *    gebroken (`press('a')`).
 */
describe('de browserstap', () => {
  const geenChromium = [
    ' FAIL  |browser| tests/browser/rook.test.ts > de browserbaan',
    "Error: browserType.launch: Executable doesn't exist at /leeg/chromium_headless_shell-1243/chrome-headless-shell",
    ' FAIL  |browser| tests/browser/spatiebalk.test.ts > spatiebalk in een echte browser (QS8-804)',
    "Error: browserType.launch: Executable doesn't exist at /leeg/chromium_headless_shell-1243/chrome-headless-shell",
    '      Tests  15 skipped (15)',
  ].join('\n');

  const geenPlaywright = [
    ' FAIL  |browser| tests/browser/rook.test.ts [ tests/browser/rook.test.ts ]',
    'Error: BROWSER_TEST=1 maar `playwright` is niet te laden',
    "Caused by: Error: Cannot find module 'playwright'",
    ' Test Files  2 failed (2)',
    '      Tests  no tests',
  ].join('\n');

  const rodeTest = [
    ' FAIL  |browser| tests/browser/rook.test.ts > de browserbaan > een spatie op een gefocuste knop is in Chromium een klik',
    'AssertionError: expected +0 to be 1 // Object.is equality',
    '      Tests  1 failed | 14 passed (15)',
  ].join('\n');

  const browserstap = (code: number, uitvoer: string) =>
    beoordeel({ code, uitvoer, heeftDatabaseNodig: false, heeftBrowserNodig: true, soort: 'suite' });

  it('staat in de poort, als suite die een browser nodig heeft', () => {
    const stap = STAPPEN.find((s: { commando: string }) => s.commando === 'test:browser');
    expect(stap).toMatchObject({ naam: 'browser', soort: 'suite', browser: true });
  });

  it('is groen als de tests slagen', () => {
    expect(browserstap(0, ' Test Files  2 passed (2)\n      Tests  15 passed (15)')).toBe('groen');
  });

  it('is ongemeten zonder Chromium, met die reden', () => {
    expect(browserstap(1, geenChromium)).toBe('ongemeten');
    expect(geenBrowser(geenChromium)).toContain("Executable doesn't exist");
  });

  it('is ongemeten als playwright niet te laden is, met die reden', () => {
    expect(browserstap(1, geenPlaywright)).toBe('ongemeten');
    expect(geenBrowser(geenPlaywright)).toContain('niet te laden');
  });

  it('herkent de melding ook in gekleurde uitvoer, zoals in CI', () => {
    // 📏 Zo stond het in de CI-log van 06-12-2026: vitest kleurt daar ook
    //    zonder terminal, en de regel begint dan niet met `Error:`.
    const gekleurd = [
      '\x1b[41m\x1b[1m FAIL \x1b[22m\x1b[49m browser tests/browser/rook.test.ts > de browserbaan',
      "\x1b[31m\x1b[1mError\x1b[22m: browserType.launch: Executable doesn't exist at /tmp/x/chrome-headless-shell",
    ].join('\n');
    expect(browserstap(1, gekleurd)).toBe('ongemeten');
    const rood = '\x1b[31m\x1b[1mAssertionError\x1b[22m: expected +0 to be 1';
    expect(browserstap(1, `${gekleurd}\n${rood}`)).toBe('rood');
  });

  it('is rood als een test faalt', () => {
    expect(browserstap(1, rodeTest)).toBe('rood');
    expect(geenBrowser(rodeTest)).toBeNull();
  });

  it('is rood als de browser er is maar niet start', () => {
    // ⚠️ Er ís een browser; hij valt om een andere reden om. Dat is een echte
    //    fout en geen ontbrekende machine-eigenschap.
    const kapot = [
      ' FAIL  |browser| tests/browser/rook.test.ts > de browserbaan',
      'Error: browserType.launch: Target page, context or browser has been closed',
      'error while loading shared libraries: libnss3.so',
    ].join('\n');
    expect(browserstap(1, kapot)).toBe('rood');
  });

  it('is rood als een falende test de melding alleen citeert', () => {
    // ⚠️ De les van OVERGESLAGEN: een patroon dat de melding vindt, vindt ook een
    //    citaat ervan. Daarom moet élke foutregel een geen-browserregel zijn.
    const citaat = `${rodeTest}\n${geenChromium}`;
    expect(browserstap(1, citaat)).toBe('rood');
  });

  it('is rood als de run faalt zonder foutregel', () => {
    expect(browserstap(1, ' Test Files  1 failed (1)')).toBe('rood');
  });

  it('kent de geen-browserregel alleen toe aan de browserstap', () => {
    // De gewone unit-suite met dezelfde uitvoer is rood: daar hoort geen browser.
    expect(beoordeel({ code: 1, uitvoer: geenChromium, heeftDatabaseNodig: false, soort: 'suite' })).toBe(
      'rood',
    );
  });

  it('noemt de reden in de uitslag', () => {
    let uit = '';
    const o = process.stdout.write.bind(process.stdout);
    const e = process.stderr.write.bind(process.stderr);
    process.stdout.write = ((m: string) => ((uit += m), true)) as typeof process.stdout.write;
    process.stderr.write = ((m: string) => ((uit += m), true)) as typeof process.stderr.write;
    try {
      meldUitslag(
        [{ naam: 'browser', oordeel: 'ongemeten', uitvoer: geenChromium, reden: geenBrowser(geenChromium) }],
        1,
      );
    } finally {
      process.stdout.write = o;
      process.stderr.write = e;
    }
    expect(uit).toContain("browser: geen Chromium op deze machine (`Executable doesn't exist`)");
  });

  /**
   * ⚠️ **De naad: de échte uitvoer van `npm run test:browser` zonder browser.**
   *    De voorbeelden hierboven zijn ingekort met de hand; wijzigt vitest of
   *    Playwright zijn melding, dan blijven die groen en is de poort rood op
   *    elke machine zonder Chromium. Deze test draait de stap zelf, met
   *    `PLAYWRIGHT_BROWSERS_PATH` naar een lege map. In de push-CI is dat ook de
   *    werkelijkheid: `playwright` staat er, de browser niet.
   */
  it('deelt de echte uitvoer zonder browser in als ongemeten', () => {
    const leeg = mkdtempSync(join(tmpdir(), 'geen-browser-'));
    const was = process.env.PLAYWRIGHT_BROWSERS_PATH;
    process.env.PLAYWRIGHT_BROWSERS_PATH = leeg;
    try {
      // De stap zoals de poort hem draait, niet een nagebouwde kopie.
      const stap = STAPPEN.find((s: { naam: string }) => s.naam === 'browser');
      if (!stap) throw new Error('de browserstap staat niet in STAPPEN');
      const { code, uitvoer } = draai(stap.commando);
      // De uitvoer gaat mee als melding: valt deze test om, dan is de vraag
      // altijd wélke regel de indeling deed omslaan, en die staat alleen hier.
      expect(code, uitvoer).not.toBe(0);
      expect(beoordeelStap(stap, { code, uitvoer }), uitvoer).toEqual({
        oordeel: 'ongemeten',
        reden: "geen Chromium op deze machine (`Executable doesn't exist`)",
      });
    } finally {
      if (was === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
      else process.env.PLAYWRIGHT_BROWSERS_PATH = was;
      rmSync(leeg, { recursive: true, force: true });
    }
  }, 120_000);
});
