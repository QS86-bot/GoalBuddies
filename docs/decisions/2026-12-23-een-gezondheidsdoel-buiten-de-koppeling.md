# Een gezondheidsdoel buiten de koppeling: wat er open blijft, en één vraag erbij

**Datum:** 23-12-2026 · **Issue:** QS8-982 · **Besluiten:** Quinten, 23-12-2026 · **Migratie:** 0369

0368 (QS8-977) weigert een gezondheids- of verslavingsdoel in een groep zonder bevestiging, maar alleen op
`goal_group_links`. Dit document legt vast welke andere wegen er van een doel naar een groep lopen, en wat er per weg
besloten is.

## De inventaris

📏 Gemeten op 22-12-2026 op de lokale stack (0368), als `authenticated` met de claims van de gebruiker, op een doel met "ja".

| Weg | Wat de ander krijgt | Gemeten | Besluit |
|---|---|---|---|
| Straf met een groep of persoon als getuige | de straftekst met je naam, zodra ze verschuldigd is | komt aan | V1: zo laten |
| Weekbelofte met een getuige | de belofte met je naam, als je haar niet houdt | komt aan | V2: zo laten |
| Teamaandeel, en een straf of belofte met een team of teamgenoot | het aandeel, of de tekst zodra ze verschuldigd is | een nieuw aandeel met "ja" weigert; een later "ja" laat het staan | V3: zo laten, ook voor teams |
| Beloning met een groep | de beloning zodra ze vrijkomt | komt aan | V4: zo laten |
| **Straf of belofte van vóór een later "ja"** | als bij de eerste twee | blijft staan, zonder dat iemand het vraagt | **V5: blijft staan, en de app vraagt "zo houden of intrekken"** |
| Een oud uitstelverzoek na ontkoppelen | het verzoek dat er al lag | komt aan; een nieuw verzoek zonder koppeling weigert | V6: zo laten |
| Gedeelde taak | de taaktekst | komt aan | V7: zo laten, geen extra zin |
| Hulpvraag terwijl "zo houden?" nog openstaat | het chatbericht | komt aan | V8: zo laten |
| Systeemberichten | naam en gebeurtenis, nooit een titel | geen titel | was al dicht |
| Dagzet | niets zonder eigen keuze | dicht | was al dicht |

⚠️ **De open wegen zijn een besluit en geen gat.** De bevestiging per groep geldt voor het delen van het dóel; wie een
getuige kiest of een taak deelt, kiest daar zelf een ander bij. Zet er niet als bijvangst alsnog een weigering op. Of dat
onder AVG art. 9 volstaat, is een vraag voor de jurist (QS8-973).

📏 Productie op 22-12-2026, alleen gelezen: 3 doelen, 2 koppelingen, en geen enkele straf, taak, uitstelverzoek of teamgroep.

## Wat er voor V5 gebouwd is

- `doel_strafvraag` (0369): één rij per straf of belofte die liep op het moment dat het antwoord "ja" werd. Alleen de
  eigenaar leest hem, geen client schrijft hem, en hij staat niet in de realtime-publicatie.
- Een trigger op `doel_gevoeligheid` legt de vraag vast, alleen bij de overgang naar "ja".
- `houd_straf()` bewaart "zo houden". Intrekken loopt over de twee stappen die er al waren.
- `StrafVraag` op het doelscherm, direct onder het antwoord op de gezondheidsvraag. Niets is voorgeselecteerd.

⚠️ **Geen strafpad leest deze tabel.** Zonder reactie blijft de straf gelden, en de kaart zegt dat. Dat is de zwaarste
belofte hier: een straf mag nooit stil losser worden (domeinregel 5).

**Waarom een tabel.** `doel_gevoeligheid` onthoudt alleen het tijdstip van het eerste antwoord. Van "nee" naar "ja" is
daarna niet meer te zien of een straf er al vóór het "ja" stond.

**Eigen keuzes, te herzien:** een straf van ná het "ja" vraagt niets (volgt uit V1); een beloning vraagt niets (volgt uit
V4); wie "zo houden" koos en later van "nee" weer op "ja" komt, krijgt de vraag over diezelfde straf niet opnieuw; is het
antwoord intussen geen "ja" meer, dan verdwijnt de vraag.

**Wat het niet vangt:** wie op hetzelfde moment in twee tabbladen een straf en een "ja" opslaat, kan de vraag missen
(beredeneerd, niet gemeten). De straf geldt dan gewoon.

## IJKING

Met de hand, 23-12-2026, elke mutatie apart en teruggezet. Vooraf 12 van 12 (database) en 43 van 43 (scherm) groen.

| Mutatie | Rood |
|---|---|
| trigger ook bij opnieuw "ja" | "niet bij een straf van ná het ja" |
| trigger ook voor beloningen; ook voor ingetrokken straffen | "niet bij liever niet, een beloning of een ingetrokken straf" |
| trigger bij elk antwoord | dezelfde, en "ontstaat bij een straf die al liep" |
| SELECT voor iedereen; `houd_straf()` zonder eigenaartoets | "een groepsgenoot ziet de vraag niet" |
| `p_bevestigd = false` in plaats van `is not true` | "zonder uitdrukkelijk ja" |
| `houd_straf()` zonder statustoets | "na het verschuldigd worden" |
| schrijfgrants voor `authenticated` | "niemand schrijft de tabel zelf" |
| de straf vervalt bij "ja" | "zonder reactie blijft de straf gelden", en vijf andere |
| tabel in de realtime-publicatie | "niet in de realtime-publicatie" |
| keuze voorgeselecteerd | "niets is voorgeselecteerd" |
| kiezen legt meteen vast | "zo houden legt de keuze vast" |
| het antwoord niet gelezen | "als het antwoord intussen geen ja meer is" |
| de vraag zonder filter op `gehouden_op` | acht schermtests |
| belofte via de strafstap | "zegt weekbelofte en niet straf" |
| fout verzwegen | "mislukt het vastleggen" |
| de zin "kies je niets" weg | "de kaart zegt wie de tekst te lezen krijgt" |
| de kaart niet op het doelscherm | "de naad" |
| intrekken schrijft bij de eerste tik | "intrekken kiezen schrijft niets" |
