# De CLI van types:db staat vast

Datum: 06-12-2026. Issue: QS8-824. Bouwt voort op
`docs/decisions/2026-12-06-de-generator-schrijft-lege-velden-en-het-script-haalt-ze-weg.md`.

## Probleem

`scripts/db-types.mjs` riep `npx supabase gen types` aan zonder versie. npx pakt dan de CLI die
er die dag op npm staat. 📏 Op 06-12-2026 was dat een nieuwere versie dan op 22-11, en die schreef
`ComputedFields: never` in elke tabel. Daardoor werd `groepsrij()` in
`tests/beloftes/geen-stille-eerste-groep.test.ts` rood.

Het probleem was niet die ene regel. Het was dat de generator mee kon schuiven zonder dat iemand
dat besloot.

`scripts/typesdrift-controle.mjs` deed dezelfde kale aanroep. De nieuwe controle vond die meteen
bij de eerste run.

## Wat de pin wél en niet doet

- **`ComputedFields` lost de pin niet op.** 📏 Volgens de uitrol van 06-12 schrijft elke geteste
  versie die regel (2.122.1 t/m 3.2.0), en de MCP-tool ook. Dat lost `nabewerk()` op. De premisse
  van het issue, dat een oudere CLI de regel voorkomt, klopte dus niet. Zie de correctie op QS8-824.
- **De pin beschermt tegen de vólgende opmaakwijziging.** Een nieuwe vorm die de nabewerking nog
  niet kent, komt alleen nog binnen als iemand de versie bewust ophoogt.

## Besluit

1. `SUPABASE_CLI_VERSIE` in `scripts/db-types.mjs` is de enige plek waar de versie staat.
   `cliArgumenten()` bouwt de aanroep (`npx --yes supabase@<versie> gen types …`).
   `typesdrift-controle.mjs` gebruikt dezelfde functie en dezelfde `nabewerk()`, zodat die
   controle vergelijkt met wat `types:db` zou schrijven.
2. `npm run cliversie:controle` (`scripts/cliversie-controle.mjs`) heeft drie grendels:
   - de versie is exact (`x.y.z`);
   - `cliArgumenten()` noemt `supabase@<die versie>`;
   - nergens in `scripts/*.mjs` of in de scripts van `package.json` staat een kale `supabase gen`
     (in lijstvorm of shellvorm) of een versie die meeschuift (`@latest`, `@^…`).

   Hij heeft geen database nodig, dus CI draait hem mee via `scripts/ci-controles.mjs`.

## Aanname: 3.2.0

⚠️ **Gekozen op aanname, niet op een meting.** Van de uitrol is niet bekend welke CLI-versie
Quinten lokaal draaide. De gecommitte types kwamen uit de MCP-tool, via
`npm run types:db -- --invoer`. 3.2.0 is de nieuwste versie die bij de uitrol geprobeerd is.
Gekozen met Orchestrator B en U (optie A).

📏 Gemeten: `npx --yes supabase@3.2.0 --version` geeft `3.2.0`.

Niet gemeten: of de uitvoer van 3.2.0, na `nabewerk()`, precies het gecommitte bestand is. Daar is
`SUPABASE_ACCESS_TOKEN` voor nodig, en dat is er in een cloudsessie niet.

**Daarom de eerste stap bij de volgende `npm run types:db` via de CLI:** genereren op een stand
waar het schema niet veranderd is, en `git diff src/lib/database.types.ts` moet leeg zijn. Is hij
niet leeg, dan is dit een ophoogmoment (zie hieronder), geen schemawijziging.

## Hoe je de pin ophoogt

1. Zet de nieuwe versie in `SUPABASE_CLI_VERSIE`. Het moet een exacte versie zijn: de controle
   weigert een bereik of een tag.
2. Draai `npm run types:db` op een stand waar het schema niet veranderd is.
3. Lees de diff van `src/lib/database.types.ts`. Elke regel daarin is opmaak, want het schema is
   gelijk.
   - Leeg: klaar.
   - Een vorm die over het schema niets zegt (zoals `ComputedFields: never`): voeg een stap toe aan
     `NABEWERKINGEN`, met de vormtoetsen in `tests/scripts/db-types.test.ts`.
   - Een vorm die een guard breekt die op de opmaak leunt, zoals `groepsrij()`: werk de guard bij
     en breek hem met de hand om te zien dat hij nog rood wordt.
4. Draai `npm run poort`. Hoog nooit op in dezelfde commit als een schemawijziging, want dan zijn
   opmaak en schema niet meer uit elkaar te halen.

## Grenzen

- 📏 Ijking per grendel, met de hand in de echte bestanden:
  - versie `latest` en `^3.2.0` geven grendel 1;
  - `'supabase'` zonder versie in `cliArgumenten()` geeft grendel 2;
  - een eigen lijst `['supabase', 'gen', …]` in `genereer()` geeft grendel 3, en daarnaast twee
    tests in `tests/scripts/cliversie-controle.test.ts`;
  - `npx supabase gen …` als `types:db` in `package.json` geeft grendel 3;
  - de constante helemaal weghalen geeft exitcode 1, omdat de import faalt.
- Hij ziet geen aanroep die `'supabase'` en `'gen'` uit losse variabelen samenstelt. Grendel 3 leest
  alleen de vormen die je intypt.
- De MCP-route (`--invoer`) heeft geen versie die wij kunnen pinnen. De nabewerking en de guard
  zijn daar de enige rem.

**Wordt anders als:** er een tweede plek bijkomt die types genereert buiten `scripts/`, zoals een
CI-workflow. Die ziet deze controle niet.
