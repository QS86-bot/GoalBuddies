# Afdrukken van de desktopschaal — QS8-921

Gemaakt op 30-12-2026. Vóór: `main` @ `0eeac0bd`. Na: deze tak (`quintenstrijdonk/qs8-921-lettergroottes-op-pc-en-laptop-na`).
Chromium, schaal 2, uiterlijk B donker en C-baai licht. Schermen: `vandaag` (`/`), `doelen` (`/doelen`), `groep` (`/groep`)
en `todo` (`/lijst`).

- **1280 × 800**, vóór en na: `voor-<scherm>-<uiterlijk>-1280.png` en `na-<scherm>-<uiterlijk>-1280.png` (16 bestanden).
  Een muis, dus na de wijziging de desktopschaal van optie K: tekst 15, knop 13, koppen 30/23/18.
- **390 × 844**, alleen na: `na-<scherm>-<uiterlijk>-390.png` (8 bestanden). Mobiel blijft gelijk: de vóór-set op 390 is
  ook gemaakt en was **pixel voor pixel gelijk** aan deze (verschilkader leeg op alle acht), daarom staat hij er niet bij.

Gemeten in de na-export op 1280 (berekende `font-size` van elk element met tekst, alle vier schermen, beide uiterlijken):
geen enkel element op 17 of 20; lopende tekst en titels van weekdoelen, doelen en to-do's 15, kapitaal 12, label en knop
13, sectiekop 18.

De echte webexport met een nagebootste Supabase erachter (`tests/browser/nep-app.ts`). Het account, de doelen, de
weekdoelen en de to-do's zijn verzonnen. Het uiterlijk is als accountvoorkeur (`gebruikersvoorkeuren`) meegegeven. Het
venster is 800 hoog, dus lange pagina's houden onderaan op. De plaatjes zijn tot 256 kleuren teruggebracht, dus meet er
geen kleur op na. Een aanraakscherm op 1280 (tablet) en native zijn niet afgedrukt; dat die de schaal van het toestel
houden, staat onder test in `tests/beloftes/een-typeschaal.test.ts`. Het afdrukscript is niet gecommit: dit zijn
afdrukken voor een review en geen test.
