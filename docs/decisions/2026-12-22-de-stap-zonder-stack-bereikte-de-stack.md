# De stap "RLS zonder stack" bereikte de lokale stack

Datum: 22-12-2026. Issue: QS8-993. Geen migratie. Vult
`2026-12-16-de-poort-draait-de-database-vrije-rls-tests.md` aan.

## Wat er gebeurde

De poortstap werd rood op zijn eigen limiet van 300 s. De limiet was niet het probleem. `schoneOmgeving()` haalde elke
`PG*`-variabele weg, en de psql-tests vielen daarmee terug op hun eigen standaard `127.0.0.1:5433`: de lokale stack.
`stackBeschikbaarOfFaal()` zwijgt zonder `RLS_DOEL` alleen als er géén server is. Draaide de stack (en dat doet hij bij
wie de volledige poort draait), dan liepen de databasetests in deze stap mee, dubbel met de stap `RLS-suite`.
Het besluit van 16-12 beloofde "de stap kan dus nooit een database bereiken", en dat was niet waar.

## Gemeten (22-12-2026, main op 683a60a0, cloudsessie met vier cores)

| Toestand | Duur | Uitslag |
|---|---|---|
| main, geen stack, run 1 en 2 | 66 s en 68 s | groen, 31 tests, 2845 overgeslagen |
| main, stack draait | 300 s | rood, "vitest leverde geen uitslag op" |
| met de reparatie, stack draait | 62 s | groen, 31 tests, 2845 overgeslagen |

Het issue meldt 4m49 op main en 908 tests in 4m45 met een ruimere limiet. **Aanname:** die metingen zijn met een
draaiende stack gedaan. Dat past bij wat hier gemeten is, maar de omgeving van die sessie is niet nagegaan.

## Keuze

`PGHOST` wijst in de stap naar een socketmap die niet bestaat. Niet de limiet verruimen en niet splitsen: allebei
hadden de dubbele databaserun laten staan, en die groeit met elke RLS-test mee. De poort belooft er niet minder door:
met stack draaien de databasetests in `RLS-suite`, zonder stack draaiden ze nergens en dat blijft zo. CI draait deze
stap niet.

De limiet blijft 300 s. Ze meldt zichzelf nu bij naam in plaats van "geen uitslag".

## IJking (met de hand, met een draaiende stack)

- Een tijdelijke falende test in `tests/rls/`: exitcode 1, "1 test(s) rood".
- Een test die nooit klaar is (async): exitcode 1 via de testlimiet van vitest.
- Een synchrone eindeloze lus: exitcode 1 na 301 s, "afgebroken op de tijdslimiet van 300 s".

## Wat dit niet doet

Na die laatste afbreking blijven het vitest-proces en zijn lussende werker als wees draaien: `spawnSync` stopt alleen
`npx`. Dat was al zo en is hier niet gerepareerd.
