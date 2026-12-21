# Afdrukken van de terugknop van Instellingen — QS8-905 (ter goedkeuring)

Gemaakt op 21-12-2026 op de tak `quintenstrijdonk/qs8-905-terugknoppen-van-instellingen`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker (uiterlijk B), Nederlands.

| bestand | scherm |
|---|---|
| `instellingen-<breedte>-<modus>.png` | `/instellingen`, met de terugknop (pijl) boven de titel |
| `onderdeel-<breedte>-<modus>.png` | `/instellingen/[onderdeel]`, met dezelfde terugknop |

Samen 8 afdrukken.

## Wat dit is en niet is

Het echte `Screen` (kop, terugknop, menu) met het echte thema via react-native-web. Niet echt: `expo-router` is een stub, het pictogram is een vervangend pijlteken (het pictogrammenpakket draait niet in dit harnas), en de inhoud is een plaatshouder met de echte titels en uitleg van de onderdelen. Het harnas is niet gecommit. Wat de knop *doet* is met een afdruk niet te zien; dat staat onder test in `tests/beloftes/de-terugknop-van-instellingen.test.ts`.

## Wat er verandert

- Met geschiedenis gaat de knop terug naar het vorige scherm; zonder geschiedenis (directe link) naar Vandaag.
- Op een onderdeel gaat de knop altijd naar Instellingen.
- Er staat nergens meer een harde `/profiel` als terugdoel van Instellingen. De knop blijft op elk scherm staan (besluit Quinten, 21-12).
