# Een label "wacht op goedkeuring" in de lijst met teamdoelen

**Datum:** 10-12-2026 · **Issue:** QS8-883 · **Migratie:** 0365 (voorlopig nummer; bouwt op 0359 tot en met 0361)

## Besluit van Quinten

V18 = A (09-12-2026): wanneer iemand een afronding aanvraagt, gaat er geen systeembericht naar de groep. Wel komt er een
label "wacht op goedkeuring" in de lijst met teamdoelen. Het label noemt geen persoon; de bron is `gevraagd`, nooit wie.

## Wat ik zelf koos (Beslisbevoegdheid)

- **Een lijstvariant van de leesfunctie, en geen aanroep per rij.** De lijst bladert per twintig, en twintig keer
  `teamdoel_afrondstand()` per bladzijde is de N+1 die regel 12 verbiedt. `teamdoelen_wachtend(ids)` krijgt de ids van
  één bladzijde en geeft alleen de ids terug waarop een aanvraag wacht.
- **Alleen ids, geen `door_mij`.** Het label is voor iedereen in de groep hetzelfde. Of het je eigen aanvraag is, zie
  je op het teamdoel zelf (rij 66).
- **Dezelfde poort en dezelfde lezing als 0359:** actief lid van de teamgroep (`is_group_member()`), een lopend
  teamdoel, en een aanvraag mét aanvrager. Een id buiten je groepen geeft hetzelfde als een verzonnen id: niets.
- **Hoogstens honderd ids per verzoek**, zodat één aanroep niet de hele tabel kan aflopen. De client stuurt er twintig.
- **Een fout bij het label laat de lijst staan, zonder label.** Het label is een hint en geen stand. Wie het teamdoel
  opent, ziet daar de echte stand. De fout wordt wel gemeld.
- **Een gewone `Caption` onder de titel, zonder eigen kleur.** Nieuwe kleuren horen in de tokens, niet in een scherm.
  **Gecentreerd**, zoals de titel: besluit van Quinten bij #905 (optie B, 10-12-2026). Dat gebeurt met een `View`
  in het scherm, omdat `Caption` met opzet geen `style` doorgeeft.

## Getoetst

`tests/rls/teamdoelen-wachtend.test.ts` loopt van `fetchTeamdoelen()` (de functie van het scherm) via `team_goals` en
de RPC tot het label. Vier mutaties zijn met de hand gebroken; welke test welke mutatie vangt, staat in de kop van dat
bestand. De unittest in `src/modules/organisaties/teamdoelen.test.ts` toetst één verzoek per bladzijde. De afdrukken
staan in `docs/afdrukken/qs8-883/`.

## Uit de securityreview

De review gaf akkoord, zonder Kritiek, Hoog of Middel. Er waren drie Laag-punten:

1. **Wie de aanvraag deed, is af te leiden uit tijd en correlatie.** Een lid dat vaak kijkt, ziet wanneer het label
   verschijnt of verdwijnt, ook bij een vertrek. Dat gold al sinds 0359; 0365 maakt het goedkoper. Het staat als
   aanvulling op dossierrij QS8-885.
2. **De volgorde van uitrollen.** Komt de frontend vóór 0365 op productie, dan faalt elke lijst stil zonder label,
   met een melding in Sentry per bladzijde. **0365 moet vóór de frontend uit**; dat staat ook in de PR.
3. **Een gearchiveerde teamgroep.** De lijst is daar zichtbaar, maar het label niet, terwijl een aanvraag in de
   database open kon blijven staan. Dossierrij QS8-892; sinds 0412 vervalt hij bij het archiveren
   (`docs/decisions/2026-12-13-archiveren-laat-een-afrondaanvraag-vervallen.md`).
