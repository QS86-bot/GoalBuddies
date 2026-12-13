# Afdrukken van het weekpasaanbod — QS8-850

Gemaakt op 07-12-2026. "Vóór" is tak `quintenstrijdonk/qs8-849-adempauze-achteraf-instellen-opent` @ `bf5304be`, "na" is `quintenstrijdonk/qs8-850-het-weekpasaanbod-op-vandaag-blijft` @ `e239f259`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker. De klok staat op maandag 07-12-2026 (Europe/Amsterdam); het doel heeft een reeks van 5 weken en **2 weekpassen**.

| bestand | toestand |
|---|---|
| `voor-aanbod-*.png` | "Je hebt een weekpas over" bij twee passen; "Dit kan nog tot …" onder beide routes. |
| `na-aanbod-*.png` | "Je hebt nog 2 weekpassen"; "Een weekpas inzetten kan nog tot …". |
| `voor-weigering-*.png` | na *Weekpas inzetten* → *Inzetten* met de weigering `niet_gemist`, en de herlading die daarop volgt: de melding is weg. |
| `na-weigering-*.png` | hetzelfde: de melding "Die week telt al, …" blijft staan. |

Gerenderd met de echte `StandBlok` via react-native-web, op de manier van `tests/browser/bundel.ts`. Alleen de netwerkgrens is nagemaakt; de herlading is nagebootst doordat `onKlaar` het venster weghaalt, zoals `open_weekpasvensters()` dan doet. De harnas zelf is niet gecommit. Wat de afdrukken tonen, staat onder test in `tests/render/weekpas-achteraf.test.ts`.

## Naadreview, 08-12-2026

| bestand | toestand |
|---|---|
| `weigering-voor-*.png` | `69e97945`: na *Weekpas inzetten* → *Inzetten* met de weigering `geen_weekpas` en de herlading: "Een adempauze achteraf kan nog wel.", zonder knop. |
| `weigering-na-*.png` | dezelfde weigering, nu mét de knop *Adempauze achteraf instellen* naar de gemiste week. |

De stand toont 1 weekpas: zo ziet het eruit als het scherm een pas toonde die er in de database al niet meer was, het geval waarin `geen_weekpas` voorkomt.

## Kopzin, besluit Quinten 08-12-2026 (tekstvoorstel)

| bestand | toestand |
|---|---|
| `kopzin-voor-*.png` | "Je hebt nog 2 weekpassen. Zet je er een in, dan loopt je reeks van 5 weken gewoon door." De adempauze staat alleen in de kleine regel. |
| `kopzin-na-*.png` | "Met een adempauze achteraf of een weekpas blijft je reeks van 5 weken staan." De voorraad staat nu in de regel van de weekpas: "Je hebt nog 2 weekpassen. Een weekpas inzetten kan nog tot …" |
| `kopzin-na-en-*.png` | hetzelfde in het Engels: "A breather or a week pass keeps your 5-week streak intact." |
