# De poort meet de browser, of zegt dat hij het niet deed (QS8-809)

Datum: 06-12-2026. Issue: QS8-809, vervolg op QS8-808 (V3a).

## Probleem

Sinds QS8-808 staat `tests/browser/` in een eigen vitest-groep `browser`. De poort
draaide alleen `unit`, dus de spatiebalktest van QS8-804 liep in een cloudsessie niet
meer vanzelf mee, terwijl Chromium daar wel staat.

## Besluit

`scripts/poort.mjs` krijgt een stap `browser` (`npm run test:browser`), met drie
uitkomsten:

| Uitkomst | Wanneer |
| --- | --- |
| groen | exitcode 0 |
| **ongemeten** | exitcode ≠ 0, en **elke** foutregel is een geen-browserregel |
| rood | al het andere |

Een geen-browserregel is een van deze twee, aan het begin van een regel:

* `Error: browserType.launch: Executable doesn't exist` (Playwright vindt de
  browserrevisie niet op schijf);
* `Error: BROWSER_TEST=1 maar \`playwright\` is niet te laden` (de eigen melding van
  de tests in `tests/browser/`).

Ongemeten telt in de poort als falen, net als elke andere ongemeten stap. De poort
noemt de reden erbij: `browser: geen Chromium op deze machine (...)`.

### Waarom elke foutregel en niet één

Een falende test die de melding in zijn diff citeert, heeft óók een foutregel van
zichzelf (`AssertionError: ...`). Dan is de stap rood. Dat is de les van `OVERGESLAGEN`
in dezelfde poort: een patroon dat de echte melding vindt, vindt ook een citaat ervan.

### Waarom een andere startfout rood is

`Executable doesn't exist` zegt dat er geen browser is. Een ontbrekende bibliotheek of
een crash bij `chromium.launch()` zegt dat er wél een browser is die niet werkt. Dat
is een echte fout.

### Waarom `beoordeelStap()` los staat

De vlag `heeftBrowserNodig` komt van de stap. Stond de koppeling alleen in `hoofd()`,
dan bleven alle tests van `beoordeel()` groen terwijl de poort zonder Chromium rood
werd. De naadtest draait de echte stap uit `STAPPEN` met `PLAYWRIGHT_BROWSERS_PATH`
naar een lege map, en deelt de echte uitvoer in.

### Waarom de kleurcodes eruit gaan

📏 De eerste CI-run van deze PR was rood op de naadtest, terwijl hij lokaal groen
was, ook met `CI` en `GITHUB_ACTIONS` gezet. In CI kleurt vitest zijn uitvoer ook
zonder terminal: de foutregel stond er als `\x1b[31m\x1b[1mError\x1b[22m: …`, en
begon dus niet met `Error:`. De stap zonder browser heette daar rood. `geenBrowser()`
haalt de ANSI-kleurcodes nu weg vóór het indelen. De naadtest toont bij een fout
voortaan de echte uitvoer; zonder die uitvoer was dit niet te vinden.

### Wat dit níet verandert

* CI. `scripts/ci-controles.mjs` leest alleen de `*:controle`-scripts, niet `STAPPEN`.
  De push-CI draait de browsergroep niet; dat blijft de nachtelijke workflow van 808.
* `--snel` laat de browserstap weg, zoals elke suite.

## Kosten

📏 06-12-2026, cloudsessie: `npm run test:browser` met Chromium 7,9 s wandklok, 15/15
groen. Zonder browser faalt de stap in ~1,3 s.

## IJking

Met de hand, 06-12-2026, één mutatie tegelijk in `scripts/poort.mjs`, telkens
`tests/scripts/poort.test.ts` gedraaid. De uitslag is wat werkelijk omviel.

| Mutatie | Grendel | Wat omviel |
| --- | --- | --- |
| `Executable doesn't exist` weg uit `GEEN_BROWSER` | zonder Chromium is ongemeten | 📏 *ongemeten zonder Chromium*, *noemt de reden*, de naadtest |
| `every` → `some` | elke foutregel, niet één | 📏 alleen *rood als een falende test de melding citeert* |
| `fouten.length === 0 \|\|` weg | zonder foutregel is rood | 📏 alleen *rood als de run faalt zonder foutregel* |
| `heeftBrowserNodig &&` weg | alleen de browserstap | 📏 alleen *kent de geen-browserregel alleen toe aan de browserstap* |
| de stap weg uit `STAPPEN` | de stap draait mee | 📏 *draait de suites én de basis*, *staat in de poort*, de naadtest |
| `heeftBrowserNodig` niet doorgegeven in `beoordeelStap()` | de naad stap → oordeel | 📏 alleen de naadtest |
| de redenregel niet geprint | de reden staat in de uitslag | 📏 alleen *noemt de reden in de uitslag* |
| `zonderKleur()` laat de kleurcodes staan | gekleurde uitvoer, zoals in CI | 📏 alleen *herkent de melding ook in gekleurde uitvoer* |
| `FOUTREGEL` niet aan het regelbegin | een citaat in een regel telt niet | 📏 alleen *ongemeten als playwright niet te laden is* (de regel `Caused by: Error: ...` telt dan mee) |

De drie echte uitvoeren waar de voorbeelden in de test uit komen, zijn op dezelfde dag
gemaakt: met `PLAYWRIGHT_BROWSERS_PATH` naar een lege map (exitcode 1, `Executable
doesn't exist`), met `node_modules/playwright` weg en een lege `NODE_PATH` (exitcode
1, `niet te laden`), en met de rooktest gebroken (`press('a')`, exitcode 1,
`AssertionError`).
