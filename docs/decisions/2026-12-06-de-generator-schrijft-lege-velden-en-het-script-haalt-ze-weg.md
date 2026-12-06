# De generator schrijft lege velden, en het script haalt ze weg

Datum: 06-12-2026. Aanleiding: de uitrol van 0338–0343 op productie. Besluit van Quinten: optie A.

## Probleem

De types na 0343 waren niet te maken zonder een vorm die het gecommitte bestand niet had.
📏 Elke CLI-versie die geprobeerd is (2.122.1 t/m 3.2.0) en de MCP-tool
`generate_typescript_types` gaven:

- `ComputedFields: never`, 60 keer, één per tabel. Dat breekt `groepsrij()` in
  `tests/beloftes/geen-stille-eerste-groep.test.ts`;
- `Args: Record<PropertyKey, never>` op 84 plekken waar het bestand `Args: never` had.
  Dat is opmaakdrift over het hele bestand.

Geen van beide zegt iets over het schema. Een `never`-veld draagt geen informatie, en beide
`Args`-vormen betekenen "geen argumenten".

## Besluit

`scripts/db-types.mjs` krijgt een vaste nabewerking (`NABEWERKINGEN`, `nabewerk()`) waar
beide routes doorheen gaan. De MCP-uitvoer gaat erin met `npm run types:db -- --invoer <bestand>`.
De stappen zijn:

1. een lege `ComputedFields: never`-regel weghalen;
2. `Args: Record<PropertyKey, never>` schrijven als `Args: never`;
3. een blok met alleen `Args: never` en een eenregelig `Returns` op één regel zetten als dat
   binnen 80 tekens past. Dat doet de generator zelf ook.

Verworpen:

- **De 60 regels accepteren.** Dan moet de guard-test mee, en die bewaakt een belofte en geen
  opmaak.
- **Het bestand met de hand bijwerken.** Dat is precies wat QS8-569 verbiedt: de volgende
  hergeneratie wist het zonder dat er iets rood wordt.

## Grenzen

- Een `ComputedFields` met echte velden blijft staan. Een functie mét argumenten en een returntype
  dat zelf een blok is, blijven ook staan. Dit staat onder test in `tests/scripts/db-types.test.ts`.
- 📏 Ijking: vijf mutaties van het script geprobeerd. Vier ervan worden rood. De vijfde, `\w+` in
  de functienaam verruimd tot `.+`, blijft groen. Dat raakt alleen wat als naam geldt, niet wat er
  wordt weggehaald.
- De nabewerking is idempotent. Een tweede run op het resultaat geeft hetzelfde bestand.

**Wordt anders als:** de generator ooit echte computed fields schrijft. Die blijven dan staan, en
dan breekt `groepsrij()` terecht.
