# Een afrondaanvraag intrekken, en waarom afwijzen niet bestaat

**Datum:** 09-12-2026 · **Issue:** QS8-884 · **Migratie:** 0350 (voorlopig nummer; bouwt op 0349 van QS8-878)

## Besluit van Quinten

Quinten besliste op 09-12-2026 ±11:10 UTC, als reactie op QS8-884 en telkens volgens het advies:

- **Intrekken: ja.** Bij je eigen openstaande aanvraag staat een knop "Aanvraag intrekken", met een bevestiging. Er
  gaat geen bericht naar de groep.
- **Afwijzen: nee.** Wie het niet eens is, keurt niet goed. Er bestaat dus nergens een stand "afgewezen" die iemand
  overkomt (domeinregel 7).

## Wat ik zelf koos (Beslisbevoegdheid)

- **Alleen de aanvrager, en pas na de lidtoets.** Een teamgenoot die intrekt, wijst in feite af. Daarom weigert de
  RPC dat met `niet_eigen_aanvraag`. Wie de groep verliet, trekt niets meer in; dat is dezelfde poort als in 0326.
- **Geen spoor.** Er komt geen systeembericht, geen `group_events`-rij en geen tijdstip. Na het intrekken is de stand
  gelijk aan die van vóór de aanvraag. Wie het moment wil zien, kan dat alleen door te pollen (QS8-885).
- **`for update` op het teamdoel**, zoals in `keur_teamdoel_goed()`. Een goedkeuring en een intrekking die tegelijk
  komen, worden zo na elkaar afgehandeld. Wie als tweede komt, krijgt `niet_actief` of `niet_gevraagd`.
- **De knop is `secundair` en staat achter een bevestiging**, zoals elke handeling die iets weghaalt.

## Getoetst

`tests/rls/teamafronding-intrekken.test.ts` loopt van de kaart via de RPC tot de stand. Drie mutaties zijn met de
hand gebroken; welke test welke mutatie vangt, staat in de kop van dat bestand. De afdrukken staan in
`docs/afdrukken/qs8-884/`.

## Uit de securityreview

De review gaf akkoord, zonder Kritiek, Hoog of Middel. Er waren drie Laag-punten:

1. **De rij wordt vergrendeld vóór de lidtoets.** Dat patroon komt uit 0326. Het staat als dossierrij QS8-886.
2. **Een aanvrager die vertrekt, kan zijn aanvraag niet meer intrekken.** Een teamgenoot kan het teamdoel nog wel
   afronden; wie vertrok, krijgt dan geen bonus. Dat past bij "alleen de aanvrager", en het staat nu onder test.
   Een nieuw lid kan in die tijd geen eigen aanvraag doen (`al_gevraagd`), maar wel goedkeuren.
3. **De race tussen intrekken en goedkeuren is niet met twee sessies gemeten.** Dat staat als dossierrij QS8-887.
