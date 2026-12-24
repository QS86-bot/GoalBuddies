# Afdrukken van het visuele systeem — QS8-1064

Gemaakt op 24-12-2026. Na: deze tak (`quintenstrijdonk/qs8-1064-expertronde-t3-visueel-systeem` @ `5654e4b5`). Vóór: `main` @
`24b3d9a8`. Breedte 390, schaal 2, Chromium.

**Na:** alle zeven uiterlijken (A, B, C-baai, C-avondgloed, C-bosrand, C-pruim, C-koraal), elk donker en licht, als
`<scherm>-<uiterlijk>-<modus>.png` (70 bestanden). **Vóór:** B en C-baai, donker en licht, als
`voor-<scherm>-<uiterlijk>-<modus>.png` (20 bestanden). Schermen:

- `vandaag`: het tabblad Vandaag (`/`);
- `doel`: een doelpagina (`/doel/<id>`);
- `groep`: een groepspagina (`/groep/<id>`);
- `formulier`: Nieuw doel (`/doel/nieuw`);
- `ik`: het tabblad Profiel (`/profiel`).

De echte webexport met een nagebootste Supabase erachter. Het account, de doelen, de groep van drie en de mensen zijn
verzonnen. Het uiterlijk is per run als accountvoorkeur (`gebruikersvoorkeuren`) en als lokale kopie meegegeven. Verzoeken
die het nabootsen niet kende, kregen een lege lijst. Het venster is uitgerekt tot hoogstens 2600 px, dus de lange pagina's
(`doel`, `groep`) houden onderaan op. De plaatjes zijn tot 256 kleuren teruggebracht, dus meet er geen kleur op na. iOS,
Android en een breed scherm zijn niet afgedrukt. Het afdrukscript is niet gecommit: dit zijn afdrukken voor een review en
geen test.

**Aannames en afwijkingen:**

- `ik` is het tabblad Profiel: dat is de pagina "Ik" van deze app.
- Op de doelpagina is de gevoeligheidsvraag als "nee" beantwoord, zodat de mijlpalen hoger in beeld staan. In het
  formulier staat de vraag wel open.
- De vóór-set is gebouwd met de `node_modules` van deze tak. `main` mist alleen `expo-font` en
  `@expo-google-fonts/inter`, en gebruikt die niet.
