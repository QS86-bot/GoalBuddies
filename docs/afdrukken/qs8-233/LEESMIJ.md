# QS8-233: ingang naar je buddyzoekopdracht op het doeldetail

Opnieuw gemaakt op 24-12-2026, na de merge van `main` met de onderbalk (T1, QS8-1062). Per bestand links
`main` @ `e37558f5`, rechts deze tak @ `9750d87e`, met een grijze streep ertussen. Breedte 390, schaal 2, Chromium.
Uiterlijk B en C (baai), donker en licht. Beide kanten zijn de echte webexport met een nagebootste Supabase erachter;
doel, groep en mijlpalen zijn verzonnen. De klok staat op maandag 21-12-2026 07:00 in Amsterdam. De plaatjes zijn tot
256 kleuren teruggebracht, dus meet er geen kleur op na.

Het script staat ernaast: `docs/afdrukken/qs8-233/maak-afdrukken.mjs <export-voor> <export-na> <uitmap> [scherm]`.

| Bestand | Wat je ziet |
|---|---|
| `doel-niet-gezocht-*` | Doeldetail, je zoekt nog niet. |
| `doel-wachtend-*` | Doeldetail, de zoekopdracht loopt. |
| `doel-verlopen-*` | Doeldetail, de zoekopdracht is verlopen. |
| `samen-verlopen-*` | Het scherm Samen na verlopen, met de knop "Nieuwe groep maken". Links (`main`) staat die knop er niet. |

## Wat er zichtbaar verandert ten opzichte van de goedgekeurde afdrukken (f495e552, head `cc2ce765`)

- **Doeldetail (alle drie de standen):** de kaart "Buddy's zoeken" zelf is gelijk: symbool, kop, zin en de knop
  "Bekijk", op dezelfde plek tussen "Gedeeld met" en "Deadline". Wat eromheen verandert komt van `main`: de onderbalk
  in plaats van het menu bovenaan, en de andere blokken (mijlpaalknoppen, Adempauze, Afronden) in hun nieuwe vorm.
- **Samen, verlopen:** wél anders. Op `main` is "Alle groepen bekijken" een pictogramknop geworden, en
  knoppenrij:controle (QS8-1024) eist dat de knoppen van één blok in één `Knoppenrij` staan. Daardoor staat
  "Nieuwe groep maken" nu als gewone knop náást het pictogram, in plaats van als volle breedte-knop onder
  "Alle groepen bekijken". De tekst en de route zijn ongewijzigd.
