# Archiveren laat een afrondaanvraag vervallen

**Datum:** 13-12-2026 · **Issue:** QS8-892 · **Migratie:** 0368

**Besluit van Quinten (13-12-2026, keuze op QS8-892):** wordt een teamgroep gearchiveerd terwijl er een aanvraag openstaat
om een teamdoel af te ronden, dan vervalt die aanvraag. Dat is dezelfde regel als bij een vertrek (0361).

## Waarom

In een archief blijven de teamdoelen leesbaar, maar de app toonde "niet gevraagd" terwijl de aanvraag in de database nog
openstond. Nu zeggen ze hetzelfde. Wordt de groep heropend, dan vraagt een lid opnieuw aan; de oude aanvraag komt niet terug.

## Hoe

- Een trigger op `groups`, zodat elke route naar `archived` hem raakt. Alleen lopende teamdoelen; een afgerond teamdoel
  houdt zijn aanvrager. Geen bericht en geen spoor (domeinregel 7).
- Een aanvraag die tíjdens het archiveren binnenkomt, sluit QS8-886 (0367). **De twee horen samen uit.**
- Eén keer opruimen van wat al in een archief stond.

## Wat blijft staan

Archiveren kan botsen met de accountverwijdering van de aanvrager: één van de twee geeft dan een fout, en opnieuw proberen
werkt. Zie de rij van 22-12-2026 in `docs/ENGINEER-REVIEW.md`.
