# Afdrukken van deel 2 van QS8-913: groepskaarten, teamdoel, ledenrijen

Gemaakt op 14-12-2026 van tak `quintenstrijdonk/qs8-913-deel-2-groep-teamdoel-groepskaarten`. Breedte 390 en 1280 px, schaal 1, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand | wat |
|---|---|
| `groepkaarten-B-<modus>-<breedte>.png` | De Ketting (de echte component), Jouw groep (de echte `Groepskaart`), Klassement-uitnodiging, Groep dempen, een ledenkaart als `Regel`, en de afrondkaart van een teamdoel |
| `orgleden-…` | Organisatie: de ledenrijen (ongewijzigd, met de meer-knop rechts) en de uitnodigingscode met `code_uitleg` als hulptekst |

Samen 8 afdrukken.

## ⚠️ Wat dit is en niet is

Geen volledige schermen. `Ketting` en `Groepskaart` zijn de echte componenten; de overige kaarten zijn de echte `Sectie`, `Regel`, `Card` en teksten in dezelfde samenstelling als de code, met nepdata. Een hook zoals `useDemping` is niet gedraaid. Het blokje onder "6 weken afgerond" is de deelknop met een vervangend pictogram: dat is een harnasartefact, geen fout in de app.

## Wat ervan te zien is

- De kop van De Ketting, Jouw groep, het Klassement, Dempen en Afronden springt in; de uitleg erachter staat op dezelfde x. De balk en de teksten onder een kop staan op de kaartrand, zoals de regels in `Sectie`.
- De ledenkaart op de groep is een `Regel`; de naam staat er, het doel gedempt onder.

## Wat afwijkt

- Op De Ketting stond de label ("3 schakels deze week") naast de kop; nu staat hij eronder als hulptekst.
- De ledenrijen van organisatie blijven zoals ze waren: een `Regel` heeft geen plek voor een knop rechts op de titelregel, en besluit QS8-773 (variant B: een rij is even hoog met en zonder knop) blijft staan. Wil Quinten ze toch als `Regel`, dan krijgt `Regel` eerst zo'n slot.
- De uitleg onder het Klassement-aanbod en bij Dempen blijft gewone `Body` in de inhoud of is `hulp` op bijschriftgrootte; alleen de bevestigteksten zijn `hulpNormaal`.
- `organisatie.code_uitleg` staat onder de kop zodra er een code is; zonder code staat er alleen de lege staat.
