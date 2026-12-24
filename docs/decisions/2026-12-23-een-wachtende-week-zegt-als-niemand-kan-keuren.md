# Een wachtende week zegt het als er niemand is die kan goedkeuren

**Datum:** 23-12-2026
**Issue:** QS8-1017 (gevonden door B126 bij QS8-1015)
**Bouwt op:** #1016 (QS8-1011), en het besluit 2a op QS8-1015 en QS8-1021.
**Tekst:** besluit van Quinten, 23-12-2026, via MC bij Orchestrator B: vraag 1 = a, 2 = a en 3 = a.

## Wat er mis was

Het blok "Wacht nog op je buddy" op Vandaag toonde elke eigen ingediende week die nog op `pending` staat. Na ontkoppelen blijft
zo'n week open tot je het doel weer deelt (2a). Het blok zei dan nog steeds dat je op een buddy wacht, terwijl die er niet is.

## Wat er nu staat

Onder een week waarvan het doel nu niemand heeft die kan goedkeuren:

> Er is nu niemand die deze week kan goedkeuren. Deel het doel weer met een groep, dan kan een buddy hem alsnog goedkeuren.

Met de knop "Naar het doel". Daar staat "Gedeeld met". De kop van het blok blijft.

## Waarom zo

- **De app toetst wat de database toetst.** `doelenZonderBeoordelaar()` is de spiegel van `heeft_nog_beoordelaar()` (0147):
  een koppeling met een actieve groep, met een actief lid dat niet de eigenaar is. De eigenaar mag die rijen lezen. De stempel
  `beoordelaar_weggehaald_op` mag hij sinds 0236 niet lezen, en dat blijft zo.
- **Geen migratie.** Een precieze tekst ("blijft open" of "wordt op {datum} vanzelf goedgekeurd") vraagt een nieuwe RPC voor
  de eigenaar, ná 0367 en 0368. Dat was vraag 1b.
- **De tekst belooft niets over vanzelf goedkeuren.** Dat blijft aan `vastgelopen_goedkeuringen()`. Na ontkoppelen blijft de
  week open; een solo-doel en een doel waarvan de buddy zelf vertrok worden na zeven dagen vanzelf
  goedgekeurd (pad 3). *(Een groep die slaapt viel hier tot 0437 ook onder; sinds QS8-1050, besluit Quinten 23-12-2026,
  kan een slapende groep met leden nog keuren en keurt de termijn daar niets vanzelf goed.)* De zin is in alle gevallen waar.

## Aanname

Een solo-doel krijgt tot de automatische goedkeuring ook de regel "deel het doel". Dat is waar, maar niet nodig.

## Tests en ijking

- `tests/rls/wachtende-weken.test.ts`, blok "wie er nog kan goedkeuren": per geval (actieve buddy, zelf ontkoppeld, buddy niet
  meer actief, groep gearchiveerd, groep slaapt) de app naast `heeft_nog_beoordelaar()`, met echte JWT's.
- `tests/render/vandaag-wachtend-qs8-1011.test.ts`: de regel staat alleen onder de juiste week en de knop opent dát doel.
- `src/modules/goals/zonder-beoordelaar.test.ts`: de vormen zonder database.

Met de hand gebroken op 23-12-2026, telkens één mutatie:

| Mutatie | Rood |
|---|---|
| de eigenaar telt zelf als buddy | "de buddy is niet meer actief" |
| de status van de groep genegeerd | "gearchiveerd" en "slaapt" |
| de status van het lid genegeerd | "de buddy is niet meer actief" |
| de regel nooit tonen | de twee rendertests van de regel en de knop |
| de knop opent de week in plaats van het doel | "opent het doel van díe week" |

## Buiten bereik

- De week van déze week staat in de gewone lijst en niet in dit blok. Die krijgt de regel niet.
- Op de weekkaart zelf staat nog "Gehaald: wacht op je buddy". Vraag 3 = a van Quinten: zo laten in deze PR; vervolgissue QS8-1035.
