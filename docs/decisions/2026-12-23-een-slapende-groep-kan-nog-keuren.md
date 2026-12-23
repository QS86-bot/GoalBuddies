# Een slapende groep kan nog keuren

**Datum:** 23-12-2026
**Issue:** QS8-1050 (gevonden in security-review ronde 4 van QS8-1027)
**Besluit:** Quinten, 23-12-2026, via MC bij Orchestrator B, als reactie op het issue: **A.** Een slapende groep met
leden telt als een groep waarin nog gekeurd kan worden. Indienen en goedkeuren wekken de groep **niet** (optie B is
afgewezen).
**Migratie:** `0432_een_slapende_groep_kan_nog_keuren.sql`. ⚠️ Het nummer is voorlopig: de tak staat op de ronde-2-tak
(`2c2e8e04`) en landt in ronde 3, waar hij hernummerd wordt.

## Wat er mis was

`slaap_stille_groepen()` zet een groep na dertig dagen stilte op `sleeping`. De keten die bepaalt of er nog iemand kan
keuren, toetste `gr.status = 'active'`, dus vanaf dat moment telde de groep als "geen beoordelaar". Toch werkt de
goedkeurknop daar gewoon, en de leden zijn er nog.

📏 Gemeten door de reviewer en nagespeeld in `tests/rls/slapende-groep-keurt.test.ts`, met echte JWT's:

1. Quorum 2, vier buddies, niemand stemt, de groep slaapt. `vastgelopen_goedkeuringen()` geeft `geen_actieve_groep`, en
   na zeven dagen is de week `approved`, met +2 bij nul stemmen.
2. B1 vraagt toelichting, de groep slaapt, de eigenaar zet B1 eruit. De lid-trigger stempelt niet. Eén chatbericht wekt
   de groep, B2 keurt goed, en de termijn keurt goed met 1 van de 2 stemmen.

Pad 3 van domeinregel 11 is bedoeld voor een week die niemand meer **kan** keuren. Dit was een vierde pad zonder buddy.

## Wat er gebouwd is

Overal in de keten staat `gr.status in ('active', 'sleeping')` in plaats van `gr.status = 'active'`. Alleen een
gearchiveerde groep heeft geen beoordelaars meer.

| Functie | Wat er verandert |
|---|---|
| `heeft_nog_beoordelaar()` | een lid van een slapende groep is een beoordelaar |
| `vastgelopen_goedkeuringen()` | een week met een slapende groep waarin nog iemand kan stemmen, ligt niet vast |
| `drempel_haalbaar()` | de drempel is ook te halen in een slapende groep |
| `noteer_beoordelaar_weg_lid()` | iemand eruit zetten in een slapende groep stempelt zoals in een actieve |
| `noteer_ontkoppeling()` | ⚠️ aanname: ontkoppelen van een slapende groep stempelt zoals van een actieve |
| `noteer_beoordelaar_weg_groep()` | ⚠️ aanname: stempelt bij elke overgang naar `archived`, ook vanuit `sleeping`; `active` → `sleeping` stempelt niet |
| `openstaande_beoordelingen()` | de wachtrij van de buddy kiest de groep waarin hij keurt nooit meer uit een gearchiveerde groep. Gevonden in de security-review van deze tak: hing een doel aan een gearchiveerde groep én een slapende, dan wees de wachtrij soms naar de gearchiveerde. Goedkeuren met die groep werd geweigerd, en de week bleef voorgoed open omdat de termijn hem nu niet meer oppakt |
| `doelenZonderBeoordelaar()` (client, `src/modules/goals/weekly.ts`) | de kopie van `heeft_nog_beoordelaar()` voor het blok op Vandaag telt een slapende groep mee; anders zegt het blok "er is niemand" terwijl de database een buddy ziet (`tests/rls/wachtende-weken.test.ts`, geval 15, legt ze naast elkaar) |

## Aannames van de bouw

- **De laatste twee rijen staan niet in het besluit.** Ze hebben dezelfde poort. Zonder deze twee blijft het gat open via
  een omweg: laat de groep slapen en ontkoppel of archiveer hem dan. Er komt geen stempel, en de termijn keurt goed met
  `geen_koppeling` of `geen_actieve_groep`. Dat is precies het pad dat het besluit sluit, dus de bouw sluit het mee. 📏
  Beide omwegen hebben een test, en die wordt rood met het oude lichaam.
- **`te_beoordelen_voor()` blijft zoals hij is.** Die voedt de herinneringen, en een slapende groep krijgt geen
  herinneringen meer (die functie toetst `gr.status = 'active'`). Daarmee is de spiegel tussen die functie en
  `vastgelopen_goedkeuringen()` bewust gebroken op één voorwaarde. Dat staat in het commentaar van de functie.
- **Een week in een slapende groep waar niemand stemt, blijft dus open** tot iemand stemt of de eigenaar iets doet. Er
  komt geen herinnering. Dat volgt uit het besluit: zo'n week keurt niet meer vanzelf goed.
- **De reden `geen_actieve_groep` houdt haar naam**, en betekent nu: elke gekoppelde groep is gearchiveerd.

## Hoe het getoetst is

`tests/rls/slapende-groep-keurt.test.ts`, zeven tests: de twee meetscenario's, de twee omwegen (archiveren en ontkoppelen),
een must-allow waarin een buddy eruit gaat in groep H terwijl de slapende groep G nog kan keuren (geen stempel), een
must-allow waarin twee buddies in een slapende groep goedkeuren (de week telt, de groep blijft slapen), en een
must-allow dat de wachtrij naar de slapende groep wijst en niet naar een gearchiveerde.

📏 Elke grendel is apart met de hand gebroken door het lichaam van vóór 0432 terug te zetten. Elke breuk maakt precies
één test rood: `vastgelopen_goedkeuringen()` scenario 1, de lid-trigger scenario 2, `noteer_ontkoppeling()` en de
groepstrigger hun omweg, `heeft_nog_beoordelaar()` en `drempel_haalbaar()` allebei de must-allow met groep H, en `openstaande_beoordelingen()` met het lichaam uit 0420 de wachtrijtest.

Productie (alleen gelezen, 23-12-2026): drie groepen, alle drie op `approval_rule = 'any'`. Niemand is geraakt.
