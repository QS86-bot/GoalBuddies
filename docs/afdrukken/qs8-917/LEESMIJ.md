# Afdrukken van het gesplitste beheerscherm van een groep — QS8-917

Gemaakt op 14-12-2026 van tak `quintenstrijdonk/qs8-917-inspringen-het-beheerscherm-van-een`. Breedte 390 en 1280 px, schaal 1, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand | scherm |
|---|---|
| `beheer-B-<modus>-<breedte>.png` | Formulier, zichtbaarheid, uitnodigingslink en archiveren van een actieve groep |
| `beheer-gearchiveerd-…` | Dezelfde kaarten voor een gearchiveerde groep: onderaan het terughalen |

Samen 8 afdrukken.

## ⚠️ Wat dit is en niet is

De **echte** `BeheerFormulier`, `ZichtbaarheidKaart`, `LinkKaart` en `StatusKaart`, met een nagemaakte groep als invoer. Niet te zien: `KlassementSchakelaar`, `OntdekKaart` en de kaart met aanvragen (uit `src/schermen/groep` en de aanvragenlading, die de database nodig heeft), en het scherm eromheen (kop, terugknop). De deelknop staat als leeg vierkant: een vervangend pictogram in het harnas, geen fout in de app.

## Wat ervan te zien is

- De kop van elke kaart (zichtbaarheid, uitnodigingslink, archiveren, terughalen) springt in, met zijn uitleg op dezelfde x.
- De uitleg bij openzetten en archiveren staat op normale grootte (`hulpNormaal`): ze beschrijft een gevolg voor anderen.

## Wat afwijkt van vóór de splitsing

- Bij de zichtbaarheid staat nu eerst de uitleg en daaronder "Nu ingesteld: …"; eerst stond het andersom.
- De uitleg bij archiveren en terughalen is niet meer gedempt (`Body` op normale grootte), en de tekst voor een gewoon lid ("geen beheerder") is een bijschrift onder de kop.
- Op het formulier is niets veranderd: het staat nog zonder sectiekop, want het is één kaart met velden.
