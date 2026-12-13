# Afdrukken van het adempauzeformulier na het inplannen — QS8-873

Gemaakt op 09-12-2026. "Vóór" is tak `quintenstrijdonk/qs8-875-plan_adempauze-zegt-ok-met-hersteld` @ `2bd6b4af` (#897), "na" is `quintenstrijdonk/qs8-873-na-een-adempauze-achteraf-zegt-het` @ `ac26d6cb`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker. De klok staat op maandag 07-12-2026 (Europe/Amsterdam); de gemiste week is die van 30-11-2026.

| bestand | toestand |
|---|---|
| `formulier-voor-*.png` | het ingevulde formulier: onder een goed ingevulde week staat "Een adempauze achteraf kan alleen de afgelopen week dekken." |
| `formulier-na-*.png` | dezelfde week: die regel staat er niet meer (alleen nog als de week verder terug ligt). |
| `ingepland-voor-*.png` | na *Inplannen*: geen bevestiging, en de pauze heet "Voorbij". |
| `ingepland-na-*.png` | "Je adempauze staat. Het minpunt voor die week is teruggedraaid. De weekpas die voor die week gebruikt is, heb je terug.", en de pauze heet "Achteraf ingesteld". |

Gerenderd met het echte doelscherm via react-native-web, op de manier van `tests/browser/bundel.ts`. Alleen de netwerkgrens is nagemaakt: `plan_adempauze` geeft `hersteld: 1, teruggegeven: 1`. De harnas is niet gecommit. Wat de afdrukken tonen, staat onder test in `tests/render/adempauze-achteraf.test.ts` en `src/schermen/doel/adempauze-uitkomst.test.ts`.
