# Installeren zonder aanbod toont de uitleg in beeld

**Datum:** 25-12-2026 · **Issue:** QS8-1069 · **Besluit:** Quinten (via Orchestrator B, MC)

## Context

QS8-920 zet een uitleg achter een i: tikken klapt hem open. Het scherm Installeren
(`src/schermen/instellingen/InstallerenPaneel.tsx`) volgde dat. Op 24-12-2026 viel de dubbele kop
weg (besluit Quinten, QS8-1069). Biedt de browser geen installatie aan, dan stond er daarna
alleen nog een i in de kaart. Er was geen knop, geen kop en geen tekst, dus het las als een leeg scherm.

## Besluit

1. De schermtitel blijft "App installeren".
2. **Zonder aanbod van de browser staat de uitleg als gewone tekst in de kaart.** Dat is een
   benoemde uitzondering op QS8-920. Het geldt voor elke weergave behalve `knop`:
   iOS-stappen, "open in Safari", al geïnstalleerd en niet beschikbaar.
3. Mét aanbod verandert er niets: de knop staat in beeld en de uitleg blijft achter de i.

## Hoe het bewaakt wordt

- `uitlegZonderAanbod` staat in `FUNCTIE_UITLEG_ZICHTBAAR` in `tests/beloftes/toelichting-register.ts`.
  Toets 6 in `tests/beloftes/toelichting.test.ts` wordt rood als die functie weer achter de i belandt.
  Dat is met de hand gemeten.
- Toets 6 aanvaardt nu twee vormen van "in beeld": `hulp={…}` op een `Sectie`, en `<Body>{…}`.

## Wat dit niet is

Geen verruiming van QS8-920 voor andere schermen. Een uitleg die het enige is in een kaart, staat
daar niet vanzelf in beeld. Elk volgend geval is een eigen besluit en een eigen rij in het register.
