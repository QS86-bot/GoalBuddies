# Afdrukken van de twee waarschuwingen — QS8-848, optie A deel 1 (draft)

Gemaakt op 07-12-2026. "Vóór" is tak `quintenstrijdonk/qs8-850-het-weekpasaanbod-op-vandaag-blijft` @ `69e97945` (#878), "na" is `quintenstrijdonk/qs8-848-eerst-een-weekpas-achteraf-daarna` @ `20ab56ba`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker. De klok staat op maandag 07-12-2026 (Europe/Amsterdam); de gemiste week is die van 30-11-2026 en daarop is al een weekpas verbruikt.

| bestand | toestand |
|---|---|
| `*-formulier-*.png` | het adempauzeformulier, geopend via *Adempauze achteraf instellen*. Na: de afronding eindigt met "De weekpas voor die week komt niet terug." |
| `*-bevestiging-*.png` | de bevestiging na *Weekpas inzetten*. Na: "Kies je liever een adempauze, doe dat dan eerst." staat vóór "Je groep ziet hier niets van." |

Gerenderd met het echte doelscherm en de echte `StandBlok` via react-native-web, op de manier van `tests/browser/bundel.ts`. Alleen de netwerkgrens is nagemaakt: `week_pass_events` geeft een `spent`-rij terug. De harnas is niet gecommit. Wat de afdrukken tonen, staat onder test in `tests/render/adempauze-achteraf.test.ts` en `tests/render/weekpas-achteraf.test.ts`.
