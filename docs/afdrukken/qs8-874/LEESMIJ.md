# Afdrukken van de route naar een adempauze achteraf op Vandaag — QS8-874

Gemaakt op 09-12-2026. "Vóór" is tak `quintenstrijdonk/qs8-873-na-een-adempauze-achteraf-zegt-het` @ `aacd5856` (#898); "na" is `quintenstrijdonk/qs8-874-de-route-naar-een-adempauze`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker. De klok staat op woensdag 09-12-2026 (Europe/Amsterdam); de gemiste week is die van 30-11-2026.

| bestand | toestand |
|---|---|
| `voor-automatisch-*.png` | de rollover zette de pas in: "Een weekpas heeft je reeks gered … één punt afgegaan", en verder niets. |
| `na-automatisch-*.png` | daaronder: "Die week kun je nog als adempauze instellen. Dan gaat het minpunt eraf en krijg je de weekpas terug." met de knop. |
| `voor-zonderpas-*.png` | geen weekpas in voorraad, open venster: geen aanbod en geen knop. |
| `na-zonderpas-*.png` | "Die week kun je nog als adempauze instellen. Dan gaat het minpunt eraf." met de knop. |

Gerenderd met het echte `StandBlok` via react-native-web, op de manier van `tests/browser/bundel.ts`. De routes zijn als prop meegegeven, zoals `open_adempauzeroutes()` ze teruggeeft. Het harnas is niet gecommit. Wat de afdrukken tonen, staat onder test in `tests/render/weekpas-achteraf.test.ts` en `tests/rls/adempauze-route.test.ts`.
