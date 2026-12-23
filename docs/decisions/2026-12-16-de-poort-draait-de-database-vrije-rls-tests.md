# De poort draait de database-vrije tests uit `tests/rls/`, ook zonder stack

Datum: 16-12-2026. Issue: QS8-918. Gevonden bij #934 (QS8-917). Geen migratie.

## Wat er gebeurde

`tests/rls/bewijsbijschrift.test.ts` leest alleen bronbestanden, maar stond in de rls-groep. `npm run poort` draait `npm test`
(alleen de unit-groep) en de rls-groep uitsluitend met een lokale stack (`rls:lokaal`). Zonder stack telde de poort die hele
groep als **ongemeten**, en liet hij dus ook de tests lopen die geen database nodig hebben. Gevolg: #934 was lokaal niet rood
en in CI wel (job "RLS-policies"). Dit is de klasse *ongemeten is niet groen* uit CLAUDE.md, maar dan op het niveau van een
**bestand** in plaats van een controle.

## Gemeten (16-12-2026, `npx vitest run --project rls --reporter=json` zonder `RLS_DOEL` en zonder sleutels)

- **262** bestanden in `tests/rls/`. **256** slaan zich zonder stack volledig over.
- **6** bestanden draaien zonder stack tests, samen **31** tests:
  - volledig database-vrij: `harness.test.ts` (9), `jwt.test.ts` (12);
  - gedeeltelijk: `bewijsbijschrift.test.ts` (1 van 3, leest bronbestanden), `hero-key-draagt-de-trigger.test.ts` (3 van 6,
    een bijectie in de code), `naamnormalisatie.test.ts` (5 van 28), `organisatie-aanmaken.test.ts` (1 van 6, een constante).
- Alleen `bewijsbijschrift.test.ts` leest UI-bronbestanden. De andere vijf zijn pure code of een constante.

## De twee wegen

**(a) De database-vrije tests verhuizen naar `tests/beloftes/`**, met een grendel die een nieuw bronlezend bestand in
`tests/rls/` rood maakt. Twee bestanden verhuizen heel; **vier** moeten gesplitst worden, en twee daarvan zijn zwaar
gedocumenteerd (`naamnormalisatie` is 1288 regels, `hero-key` draagt een lange ijking). Splitsen kost context: de
ijkingscommentaren horen bij het hele bestand. En de grendel kan alleen een *vorm* herkennen (een pad naar `app/` of
`src/schermen/` in een rls-bestand); een database-vrije test die niets leest blijft er ongezien.

**(b) De poort draait de rls-groep zonder stack voor wat zonder database kan.** Eén stap, geen verhuizing, en hij dekt elke
toekomstige database-vrije test in die map, wat voor een bestand er ook in staat.

## Gekozen: (b)

- Het is de eenvoudigste: één script (`scripts/rls-zonder-stack.mjs`), één stap in `poort.mjs`, geen bestand dat verhuist of
  splitst.
- Het verhuist niets dat al onder een eigen ijking staat, en het dekt de klasse in plaats van het ene geval.
- **De omgeving is schoon**: `RLS_DOEL`, `RLS_TEST_ALLOW_PROD`, elke Supabase-sleutel en elke Postgres-variabele zijn weg, en
  `.env` wordt niet geladen (`GOALBUDDIES_DOTENV` wijst naar een bestand dat niet bestaat). De stap kan dus nooit een
  database bereiken, en past bij QS8-702 en QS8-703: productie is nooit een stille standaard. Zonder die schoonmaak zou
  `tests/rls/doel.ts` op een machine met `.env` weigeren ("sleutels zonder doel").
- **Een ondergrens** (`ONDERGRENS = 31`): zonder getal is "0 tests, 0 rood" groen, en een test die stil gaat skippen of een
  bestand dat verhuist laat de stap leeg draaien. Onder de ondergrens is hij rood. Er mogen er meer bij komen.
- De stap is nooit `ongemeten`: hij heeft geen database nodig. Een test die toch een database nodig heeft, slaat zich zonder
  stack over (`stackBeschikbaarOfFaal()` zwijgt zonder `RLS_DOEL`) en telt niet mee, wat hij ook moet.

## Wat dit niet doet

- Het verplaatst geen test naar een betere plek. Een bronlezende test hoort strikt genomen in `tests/beloftes/`; (b) zorgt dat
  hij er niet meer ongezien staat. Wil de engineer ze toch verhuizen, dan is (a) daarna nog open en goedkoper geworden,
  omdat de stap laat zien welke het zijn.
- Als de rls-groep met stack draait (`rls:lokaal`), draaien deze 31 tests twee keer. Dat is een paar seconden.
- Een nieuwe test in `tests/rls/` die per ongeluk **wel** zonder stack draait en rood is, maakt de poort rood. Dat is bedoeld.
- CI draait de rls-groep al met een database; daar verandert niets.

## IJking (met de hand, 16-12-2026)

- De zin `beheer.bewijs_wijzigen` uit `BeheerFormulier.tsx` halen: `npm run rls:zonderstack` geeft exitcode 1,
  "30 tests ... ROOD: 1 test(s) rood".
- `describe.skip` om de bronlezende test van `bewijsbijschrift`: "ROOD: er draaien 30 database-vrije tests en er zijn er 31
  gemeten".
- Beide teruggezet: 31 tests in 6 bestanden, groen.
