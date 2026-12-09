# Een afrondaanvraag vervalt bij vertrek, en één trigger vangt elke route

**Datum:** 09-12-2026 · **Issue:** QS8-888 · **Migratie:** 0351 (voorlopig nummer; bouwt op 0349 en 0350)

## Besluit van Quinten

Op 09-12-2026 ±11:55 UTC: verlaat de aanvrager de groep, dan **vervalt zijn afrondaanvraag**. Daarna kan een ander
lid opnieuw aanvragen. Er komt geen bericht en geen spoor in de groep (domeinregel 7).

Aanleiding: de security-review van QS8-884 (Laag 2). Een aanvraag van iemand die vertrok, kon niemand meer intrekken,
en geen ander lid kon een nieuwe aanvraag doen (`al_gevraagd`). Een teamgenoot kon hem wel nog goedkeuren.

## Waar de vertrekroutes samenkomen

📏 Gemeten op de lokale stack. Alle vier de routes landen op `group_members`:

| Route | Wat er met `group_members` gebeurt |
|---|---|
| De groep verlaten (`verlaat_groep()`) | `status` gaat naar `inactive` |
| Eruit gezet worden (`verwijder_lid()`) | `status` gaat naar `inactive` |
| De organisatie verlaten (`verlaat_organisatie()`) | `ruim_teamlidmaatschappen_op()` (0317) zet `status` op `inactive` |
| Het account verwijderen | de rij verdwijnt via de cascade vanuit `profiles`; de foreign key zet de aanvrager op het teamdoel eerst op null |

Daarom is het één trigger, `AFTER DELETE OR UPDATE OF status` op `group_members`, en geen aanpassing in elke RPC. Een
vijfde route die er later bijkomt, valt er dan vanzelf onder. Het is dezelfde vorm als `sluit_gedeelde_taken()`
(0248).

## Keuzes (Beslisbevoegdheid)

- **Alleen een lopend teamdoel.** Een afgerond teamdoel is definitief (0326); daar blijven vrager en goedkeurder staan.
- **Ook een aanvraag zonder aanvrager in dezelfde groep vervalt.** 📏 Gemeten: bij een accountverwijdering heeft de
  foreign key de aanvrager al op null gezet wanneer de trigger vuurt. Zonder die tak bleef er een tijdstip zonder
  persoon achter.
- **Niets doen als de groep zelf verdwijnt.** `bewaak_teamdoel()` weigert een UPDATE op een teamdoel zonder groep. 📏
  Gemeten: zonder deze toets slaagt het verwijderen van een groep toch, omdat de teamdoelen dan al weg zijn. De toets
  is daarom een vangnet en lokaal niet rood te krijgen.
- **Geen spoor**: geen systeembericht, geen `group_events`-rij en geen tijdstip. Het vertrek zelf laat zijn eigen,
  bestaande spoor na (`member_left`, `member_removed`); daar verandert niets aan.

## Getoetst

`tests/rls/teamafronding-vertrek.test.ts` toetst elke route afzonderlijk, plus twee tegenproeven: een vertrek van een
ander lid, en een groep die verdwijnt. Vier mutaties zijn met de hand gebroken; welke test welke mutatie vangt,
staat in de kop van dat bestand. `tests/rls/teamafronding-intrekken.test.ts` legde het oude gedrag vast (de aanvraag
bleef staan) en volgt nu het besluit.
