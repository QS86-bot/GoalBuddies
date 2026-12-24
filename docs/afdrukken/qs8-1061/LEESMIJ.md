# QS8-1061: de zichtbare punten uit de expertronde

Gemaakt op 23-12-2026; de punten 22 tot en met 28 later die avond, met dezelfde `main` links. Per bestand links vóór (`main` @ `2f250610`), rechts na (deze tak), met een grijze streep ertussen.
Breedte 390, schaal 2, Chromium, venster 1500 hoog. Uiterlijk B en C-baai, donker en licht. Beide kanten zijn de echte
webexport met een nagebootste Supabase erachter; de groep, het doel, de badges en de mensen zijn verzonnen. De klok staat op
maandag 21-12-2026 07:00 in Amsterdam, zodat de week van 14-12 nog in de coulance zit. De plaatjes zijn tot 256 kleuren
teruggebracht, dus meet er geen kleur op na.

Het script staat ernaast: `docs/afdrukken/qs8-1061/maak-afdrukken.mjs <export> <uitmap> [scherm]`. Links en rechts zijn met
hetzelfde script en dezelfde gegevens gemaakt.

## Wat er te zien is

| Bestand | Punt | Wat er verandert |
|---|---|---|
| `instellingen-uiterlijk-*` | 4, 5 | De naam "Uiterlijk" staat één keer; de emoji-uitleg zegt niet meer "die later komen". |
| `instellingen-privacy-*` | 5 | De naam "Privacy en groepen" staat één keer. |
| `plan-leeg-*` | 9 | Onder de uitgeschakelde knop staat "Schrijf minstens drie tekens." |
| `plan-kalender-*` | 10 | Zin en datum ingevuld, kalender opnieuw open: geen wisknop meer naast het raster. |
| `onboarding-laatste-*` | 12 | Op stap 4 van 4 geen "Overslaan" meer naast "Aan de slag". |
| `prestaties-*` | 13 | De tekst begint op elke kaart op dezelfde plek, ook bij een kaart zonder emoji. |
| `vandaag-laden-*` | 14 | Terwijl de weekdoelen laden: een laadstaat in plaats van "Nog geen weekdoelen". |
| `vandaag-coulance-*` | 1, 15 | "1 weekpas" in het enkelvoud; de coulancetekst noemt geen zondagavond en maandagochtend. |
| `groep-uitstel-*` | 3 | "Van 31-01-2027 naar 28-02-2027." in plaats van ISO-datums. |
| `doel-uitstel-*` | aanvulling | Je eigen uitstelverzoek op het doelscherm: "om 31-01-2027 te verzetten naar 28-02-2027" in plaats van ISO-datums. |
| `nieuwdoel-*` | 22, 27 | De voorbeeldtekst in de velden is donkerder (`textSecondary`); bij de identiteit staat "Iemand die schrijft", niet afgekapt. |
| `doelen-*` | 23, 25 | Het menulabel staat in `knop` (in B licht iets donkerder; in de donkere paletten gelijk). Het label "Oppassen" van de risicobadge staat in de tekstkleur; rand en teken houden de toonkleur. |
| `lijst-*` | 24 | De knop "Verwijderen" staat op `panelDark` in plaats van transparant op het paneel. Het verschil is klein; het rood is gelijk. |
| `vandaag-coulance-*` | 23, 28 | Daarbij nu ook: de lege dagen in de weekstrook hebben een duidelijke rand (`textSecondary`). |

## Wat er niet is afgedrukt

- **Punt 2** (de Dagzet): stond al op `main` (QS8-1011), dus links en rechts zijn gelijk.
- **Punt 8** (de foutmelding van de coach): een mislukte AI-job vraagt een job die op `failed` komt. Dat is niet nagebootst.
  De tekst staat onder test in `src/modules/ai/foutmelding.test.ts`.
- **Punt 26** (het label van een tikbare regel): alleen voor een schermlezer, niet zichtbaar. Onder test in
  `tests/render/regel-label-qs8-1061.test.ts`.
- **Punt 23, de eyebrow**: staat op `nieuwdoel-*` boven de titel ("Eén doel tegelijk"); in B licht iets donkerder.
- **De pijl bij "Volgende"** (/beoordelen) en **"Daily Moves"** (Engels): niet in beeld met deze gegevens. Onder test in
  `tests/beloftes/beoordelen-bladert-zijwaarts-qs8-1061.test.ts` en de catalogustest.
- **Punt 11** (/beoordelen): de knop verschijnt pas bij een volle pagina beoordelingen. Niet nagebootst.
- **Punt 6, 7, 16 tot en met 21**: alleen tekst, op schermen die met deze gegevens niet in beeld komen of alleen in het
  Engels. Ze staan onder test in `src/shared/i18n/expertronde-qs8-1061.test.ts`.
- **Op `groep-uitstel-*`** staan meldingen als "De Ketting kon niet geladen worden". Dat komt door de nagebootste Supabase,
  die op die verzoeken een lege lijst geeft. Het staat links en rechts hetzelfde en hoort niet bij dit issue.
- iOS, Android en een breed scherm zijn niet afgedrukt.
