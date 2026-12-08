# Afdrukken van de zin over de weekpas in het adempauzeformulier — QS8-861

Gemaakt op 07-12-2026. "Vóór" is tak `quintenstrijdonk/qs8-848-eerst-een-weekpas-achteraf-daarna` @ `884489a6` (#879), "na" is `quintenstrijdonk/qs8-861-een-adempauze-op-een-week-met-een` @ `00eec3fd`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker. De klok staat op maandag 07-12-2026 (Europe/Amsterdam); op de gemiste week van 30-11-2026 is al een weekpas verbruikt.

| bestand | toestand |
|---|---|
| `voor-*.png` | "De weekpas voor die week komt niet terug." (#879, vóór 0349) |
| `na-terug-*.png` | voorraad 0 van 2: "De weekpas die je voor die week inzette, krijg je terug." |
| `na-vol-*.png` | voorraad 2 van 2: "De weekpas voor die week komt niet terug: je hebt er al het maximum." |

Gerenderd met het echte doelscherm via react-native-web, op de manier van `tests/browser/bundel.ts`. Alleen de netwerkgrens is nagemaakt: `week_pass_events` geeft een `spent`-rij en `weekpas_standen` de voorraad. De harnas is niet gecommit. Wat de afdrukken tonen, staat onder test in `tests/render/adempauze-achteraf.test.ts`; wat de database doet in `tests/rls/weekpas-teruggave.test.ts`.

## Naadreview, 08-12-2026

| bestand | toestand |
|---|---|
| `formulier-voor-*.png` | `d0243d70`: "De weekpas die je voor die week inzette, krijg je terug." |
| `formulier-na-*.png` | "De weekpas die voor die week gebruikt is, krijg je terug." (meestal zette de rollover hem zelf in) |
| `bevestiging-voor-*.png` | `884489a6` (#879): de bevestiging van de weekpas met "Kies je liever een adempauze, doe dat dan eerst." |
| `bevestiging-na-*.png` | zonder die zin: sinds 0349 geeft een adempauze ná de pas die pas terug. |
