# Een vertrokken starter heet "Een oud-lid", en zijn afspraak blijft te melden

**Datum:** 30-12-2026 · **Issue:** QS8-1082 · **Migratie:** 0449 (voorlopig nummer) · **Besluiten:** Quinten, 24-12 en 30-12-2026

## Wat er lekte

📏 Gemeten in de security-review van QS8-1079 (24-12-2026): `groepsuitdaging()` gaf in `schrijver` de **huidige**
naam van wie de afspraak schreef, ook nadat die persoon de groep verlaten had. Een oud-lid dat onvindbaar werd en zijn
naam veranderde, bleef zo met de nieuwe naam zichtbaar voor de groep die hij verliet, zolang de uitdaging liep
(28 tot 91 dagen). Elke andere deur (`shares_group_with_user()`, `profiel_van_lid()`, `mijn_blokkades()` sinds 0448)
gaf toen al geen naam meer.

## Wat er besloten is

1. **24-12:** de naam staat er alleen zolang de starter nog lid is van de groep; daarna "Een oud-lid".
2. **30-12:** de afspraak van een vertrokken lid mag gemeld blijven worden. De meldknop blijft staan.

## Wat er gebouwd is

- `schrijver` geeft een naam alleen als er een niet-inactieve rij in `group_members` voor déze groep is. Een gedeelde
  andere groep telt niet: de vraag is of iemand nog in de groep zit waar de afspraak staat.
- Er komt een nieuwe sleutel bij, `schrijver_vertrokken`: het account bestaat nog, maar is geen lid meer.
- De client maakt daar "Een oud-lid" van. Omdat `schrijver` daarmee gevuld is, houdt `meldbareUitdaging()` de knop.
  `meld_uitdaging()` (0398) weigerde al alleen bij een schrijver zonder account, dus aan de serverkant hoefde daar niets.

## Waarom twee sleutels en niet één

De client moet vier toestanden onderscheiden:

| schrijver | bestaat | vertrokken | client | meldknop |
|---|---|---|---|---|
| naam | ja | nee | de naam | ja |
| `null` | ja | ja | "Een oud-lid" | ja |
| `null` | ja | nee | "Nog geen naam" (0447) | ja |
| `null` | nee | nee | "Een oud-lid" (0398) | nee |

Met één sleutel zou een vertrokken lid het label krijgen van een lid zonder naam.

## Twee routes naar "vertrokken"

`verlaat_groep()` **verwijdert** de rij; `verwijder_lid()` laat haar staan met `status = 'inactive'`. De toets dekt
allebei. Zonder de tweede bleef een functie groen die élke rij als lid telde: 📏 bij de ijking was dat precies zo.

## Wat dit niet is

- Geen wijziging aan wie de afspraak leest of meldt. De tekst blijft voor de groep staan tot de uitdaging afloopt.
- Geen nieuw systeembericht of realtime.
- Komt een vertrokken lid terug, dan staat de naam er weer. Dat is de naam van iemand die weer lid is, net als overal.
