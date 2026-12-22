# Afdrukken van deel 3 van QS8-913: de resterende koppen

Gemaakt op 14-12-2026 van tak `quintenstrijdonk/qs8-913-deel-3-resterende-subheadings`. Breedte 390 en 1280 px, schaal 1, Chromium, licht en donker, uiterlijk B, Nederlands.

`rest-B-<modus>-<breedte>.png`: zeven kaarten uit profiel, instellingen en straf (Jouw reeks, Organisaties, Je statistieken, Je naam, Account verwijderen, Je straf intrekken). Samen 4 afdrukken.

## ⚠️ Wat dit is en niet is

Geen volledige schermen: de echte `Sectie`, `Card`, `Button` en teksten in dezelfde samenstelling als de code, met nepdata. Er zijn 20 `…uitleg`-teksten van `Body` of `Caption` in de inhoud naar `Sectie.hulp` verplaatst; de afdruk toont er een selectie van.

## Wat ervan te zien is

- De kop én de uitleg springen in. Knoppen en inhoud staan op de kaartrand, zoals de regels in `Sectie`.
- Bij een uitleg die een consequentie beschrijft (account verwijderen, straf intrekken) blijft de tekst `Body`.

## Wat afwijkt

- Een `Body muted` onder een kop is nu `Caption` (kleiner) tenzij het een consequentietekst is (`hulpNormaal`: verwijder, straf, belofte, intrekken).
- Vijf bestanden houden hun kop als `Subheading`, met reden in `NOG_SUBHEADING` in `tests/beloftes/geen-eigen-inspringing.test.ts`: de beheerscherm van een groep (een functie van 511 regels, het plafond van `regel15:controle` laat geen extra regel toe), `BelofteBevestigen`, `MeldingenPaneel`, `Voorvertoning` en `Weekpas`.
- Na de review staan ook de uitleg van het spraakvenster (`spraak.uitleg_body`, waar de stem naartoe gaat) en van de schakelaar Vindbaar (`vindbaar.uitleg`) op normale grootte (`hulpNormaal`). Of Vindbaar onder het besluit van 14-12 valt, is een vraag voor Quinten; de voorzichtige keus is genomen.
