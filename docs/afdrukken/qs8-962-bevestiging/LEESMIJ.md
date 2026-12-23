# Afdrukken van de zin bij een niet-bevestigd gezondheidsdoel: QS8-962, 0427

Gemaakt op 23-12-2026 voor de tekstkeuze door Quinten. Elk bestand heeft vier kolommen: uiterlijk B donker, B licht,
C-baai donker en C-baai licht. Breedte 390, schaal 2, Chromium, tot 256 kleuren teruggebracht.

Het harnas is een los blok met de echte `DeelVooraf` uit `src/schermen/vandaag/WeekDelen.tsx`, onder de echte
`ThemeProvider` en react-native-web. De groepen en het doel zijn verzonnen, en het afdrukscript is niet gecommit. De sleutel
`delen.niet_bevestigd` en `delen.niet_bevestigd_met_reden` staan onder test in
`tests/beloftes/het-vandaag-scherm-houdt-zijn-teksten.test.ts`, en welke van de twee er staat in
`tests/render/week-delen.test.ts` (in `DeelVooraf` én `DeelLater`).

**Besluit Quinten 23-12-2026 (QS8-962): de korte zin.** Staat de gezondheidszin al boven in het blok (er is een
bevestigde groep), dan komt alleen de korte zin eronder. Is er geen andere groep, dan begint de zin met de reden.

| Bestand | Wat je ziet |
|---|---|
| `twee-groepen-nl.png`, `twee-groepen-en.png` | Een gezondheidsdoel in twee groepen: "Hardloopclub" is bevestigd (de schakelaars en de zin over gezondheid), "Familie" niet (de korte zin) |
| `alleen-onbevestigd-nl.png`, `alleen-onbevestigd-en.png` | Alleen een groep die niet bevestigd is: geen schakelaars, de zin met de reden ervoor |

Niet afgedrukt: het paneel achteraf (`DeelLater`; daar staat dezelfde zin op dezelfde plek, en de render-test toetst
het), iOS en Android.
