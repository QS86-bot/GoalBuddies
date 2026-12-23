# Een nieuwe Dagzet heeft één gekozen groep als lezer

**Datum:** 23-12-2026 · **Issue:** QS8-956 (deel van QS8-929) · **Besluiten:** Quinten, 21-12 (domeinregel 9) en 22-12-2026
(V1–V4 op het issue) · **Migratie:** 0371

Domeinregel 9 zegt sinds 21-12-2026 dat een nieuwe Dagzet zichtbaar is voor de groep. Dit document legt vast wélke groep dat
is, wie hem wanneer leest, en waar dat afgedwongen wordt.

## Wat er stond

📏 Gemeten op 23-12-2026 in het lokale schema (0370): `daily_moves_select` liet een Dagzet met `visibility = 'group'` én een
weekdoel lezen in élke groep van dat doel, zonder toestemming. De client schreef altijd `weekly_goal_id = null`, dus de keuze
"Deel met mijn groep" deelde met niemand. Een open deur waar niemand doorheen liep, en een knop die niets deed.

## Wat besloten is

| | Besluit van Quinten |
|---|---|
| V1 | Een gedeelde Dagzet kun je later alleen voor jezelf maken. Andersom nooit. |
| V2 | Wie zijn ja intrekt of vertrekt en later opnieuw ja zegt, deelt alles weer wat hij ooit met die groep deelde. |
| V3 | Wie later lid wordt, ziet alleen Dagzetten van na zijn eigen aansluiting. |
| V4 | De groepspagina toont de laatste 7 dagen: naam, dag en tekst. |

## Waar het afgedwongen wordt

- `daily_moves.group_id` is de ene groep. Een trigger weigert hem tenzij `lid_deelt_met_groep()` (QS8-925) waar is, en leidt
  `visibility` eruit af. Bestaande rijen kregen geen groep en blijven privé.
- `daily_moves_select` is eigenaar-only. De groep leest alleen via `groep_dagzetten()`, dat bij élke lezing opnieuw langs
  `groep_deelleden()` gaat. Daardoor werkt intrekken direct, en komt alles terug bij een nieuw ja (V2), zonder dat er iets
  gewist of teruggezet hoeft te worden.
- V3 is `created_at >= joined_at` van de kijker. Wie vertrekt en terugkomt, krijgt een nieuwe `joined_at` en is dus nieuw.
- Je eigen rij valt buiten V3: na terugkomen leest de groep hem weer, dus zie jij hem ook.
- De dag die de groep leest, ligt hoogstens één dag van je eigen datum. Privé blijft de dag vrij.
- V1 is `trek_dagzet_terug()`. `authenticated` heeft geen UPDATE (0197), dus een weg terug bestaat niet.

## Schermkeuzes van Quinten (23-12-2026, M1 tot en met M8, alle a)

De uitleg staat op Vandaag en niets is voorgeselecteerd; daarna staat de gekozen groep klaar. Zonder groep met ja is er geen keuze.
Terugtrekken kan op Vandaag en in het blok op de groepspagina, met bevestiging. Dat blok staat onder de leden en is er niet als er
niets te lezen valt. De toestemmingstekst zegt dat een nieuw ja eerder gedeelde Dagzetten terugbrengt (M7). Vandaag toont ook
gedeelde Dagzetten van de laatste zeven dagen, zodat een Dagzet van vorige week terug te trekken blijft (M8).

## Keuzes van de bouwsessie

1. **De voorkeursgroep staat in een eigen tabel** en niet op `gebruikersvoorkeuren`. Daar zet elke wijziging `bijgewerkt_op`,
   en de app gebruikt dat tijdstip om het uiterlijk tussen apparaten te verzoenen: een Dagzetkeuze zou een conflict in het
   uiterlijk geven.
2. **Geen rij is iets anders dan "alleen ik".** Zonder rij vraagt het scherm; met een lege groep staat "alleen ik" klaar.
3. **De cursor is een id en geen tijdstip.** Een tijdstip zou de groep vertellen hoe laat iemand schreef, en V4 noemt naam, dag
   en tekst.
4. **V2 en V4 samen:** de groep leest zeven dagen, dus "alles" is zichtbaar voor zover het binnen die zeven dagen valt.
5. **De functie telt niets.** Wie geen Dagzet schreef, komt er niet in voor, en dat is niet te onderscheiden van "niet
   gedeeld" (domeinregel 9).

⚠️ `inactive` → `active` zou de oude `joined_at` laten staan. Die weg bestaat alleen voor een groep met toetredingsverzoeken, en
die is vindbaar of van een organisatie: daar geeft `groep_deelleden()` nooit iemand. Komt er een groep van vrienden met zulke
verzoeken, dan is V3 daar niet meer waar.
