# QS8-1069: de evidente punten uit de expertronde (T8)

Gemaakt op 24-12-2026. Per bestand links vóór (`main` @ `e37558f5`, na QS8-1063), rechts na (deze tak), met een grijze streep ertussen.
Breedte 390, schaal 2, Chromium, venster 1500 hoog. Uiterlijk B en C-baai, donker en licht. Beide kanten zijn de echte
webexport met een nagebootste Supabase erachter. De groep, het doel en de mensen zijn verzonnen. De klok staat op
maandag 21-12-2026 07:00 in Amsterdam, zodat de week van 14-12 nog in de coulance zit. De plaatjes zijn tot 256 kleuren
teruggebracht, dus meet er geen kleur op na.

Het script staat ernaast: `docs/afdrukken/qs8-1069/maak-afdrukken.mjs <export> <uitmap> [scherm]`. Het is een kopie van
dat van QS8-1061, met de schermen van dit issue.

## Wat er te zien is

| Bestand | Wat er verandert |
|---|---|
| `aanmelden-*` | De kop zegt "Welkom bij GoalBuddies". |
| `instellingen-naam-*` | Over jou, met een lege naam: de voorbeeldtekst is "Bijvoorbeeld Sam" en geen echte naam. Het onboardingformulier gebruikt dezelfde sleutel. |
| `vandaag-laden-*` | Terwijl de weekdoelen laden: twee stille kaartskeletten in plaats van een draaiende cirkel. De coulancetekst erboven is de volledige tekst van E3. |
| `vandaag-coulance-*` | De coulancetekst eindigt met "Handig als je gisteravond klaar was en nu pas afvinkt." |
| `beoordelen-*` | Eén terugknop (in de kop) in plaats van twee. Het weekdoel staat tussen aanhalingstekens achter "Week afgerond:". |
| `instellingen-installeren-*` | Eén kop: de schermtitel. De kaart erachter heeft geen eigen kop "App installeren" meer; de i blijft (QS8-920) en staat nu op zichzelf (besluit Quinten 24-12-2026). Zonder aanbod van de browser staat er dus alleen een i in de kaart. |
| `instellingen-installeren-open-*` | Hetzelfde, met de i opengeklapt: de uitleg staat op dezelfde plek als vóór. |
| `groep-ontdek-*` | De keuzelijst open: links staat "Overig" midden in de lijst (na Sociaal), rechts komt "Werk" daar en staat "Overig" achteraan. De lijst scrolt binnen zichzelf, dus het einde valt buiten beeld. |

## Wat er niet is afgedrukt

- **Alleen tekst** (weekafsluiting, badges, seizoen, De Ketting, de neutrale formuleringen in plaats van "hij", porren
  "Verstuurd."): op schermen die met deze gegevens niet in beeld komen. Ze staan onder test in
  `src/shared/i18n/expertronde-qs8-1069.test.ts`.
- **Alleen Engels** ("Your progress", "lose a point", "a week carried over", de werkcode-knoppen): niet afgedrukt. Wel onder
  test in dezelfde catalogustest.
- **Manifest**: `public/screenshot-smal.png` (780x1688) en `public/screenshot-breed.png` (1280x800) zijn met hetzelfde script gemaakt (`manifest-smal` en `manifest-breed`, B donker, alleen op naam), zonder label en zonder description (besluit Quinten 24-12-2026, optie B).
- **De dode token `gridLine`**: niet zichtbaar, want er gebruikte hem niets. Onder test in
  `tests/beloftes/expertronde-qs8-1069.test.ts`.
- **Groep beheren** gebruikt dezelfde volgorde als ontdekken (Overig achteraan). Niet apart afgedrukt.
- iOS, Android, een breed scherm en grote tekst op 200% zijn niet afgedrukt.
