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

## Uit de securityreview

De review gaf **AANDACHT**: geen Kritiek of RLS-gat, maar één Middel en vijf Laag-punten.

- **M1, een deadlock die een vertrek liet omvallen. Opgelost.** Een vertrek neemt eerst `groups … for update`, en
  raakt daarna via de trigger het teamdoel. `keur_teamdoel_goed()` nam eerst het teamdoel, en daarna, bij de foreign
  key van `points_ledger` en `chat_messages`, de groep. Kwamen die twee tegelijk, dan brak Postgres er één af, en in
  de proef van de reviewer was dat het vertrek. 0351 definieert `keur_teamdoel_goed()` daarom opnieuw, met het
  lichaam van 0326 plus één regel: eerst `groups … for key share`, dan het teamdoel. Een test legt die volgorde vast
  met drie sessies, en is geijkt door 0326 terug te zetten.
- **L1, aanvragen die al vóór 0351 bleven hangen. Opgelost:** een eenmalige, idempotente opruiming in dezelfde
  migratie.
- **L2, een beheerder kan een aanvraag laten vervallen door de aanvrager uit te zetten.** Dat is geen afwijzing:
  elk ander lid kan meteen opnieuw aanvragen, en de uitzetting laat zelf een spoor na (`member_removed`). Het is een
  bijeffect van een veel zwaardere handeling. Dossierrij QS8-889.
- **L3, de kop beschreef `verlaat_groep()` verkeerd.** Die functie doet een `DELETE` en geen statuswijziging.
  Verbeterd.
- **L4, een beheerder kan zijn eigen rij met een kale PATCH op `inactive` zetten, buiten `verlaat_groep()` om.** Dat
  bestond al vóór 0351. De trigger vangt de afrondaanvraag langs die route wél op, maar andere opruiming (open
  verzoeken, gekoppelde doelen) slaat zo'n PATCH over. Dossierrij QS8-890.
- **L5, er was geen test op de race. Opgelost** met de lockvolgordetest hierboven.

### Herreview van de reparatie

De reparatie is akkoord: de cyclus is weg voor alle drie de vertrekroutes, er ontstaat geen nieuwe cyclus, en het
lichaam is verder gelijk aan 0326. Wel bleek **de test vals groen te kunnen blijven** (Middel). Hij toetste niet dat
de goedkeuring echt op een lock wachtte, en niet dat ze daarna slaagde. Beide toetsen zitten er nu in, en de ijking
is per grendel herhaald.

Twee Laag-punten zijn dossierrijen geworden:
- een accountverwijdering tegen een gelijktijdige goedkeuring, een cyclus via `profiles` die al sinds 0326 bestond
  (QS8-891);
- de groepsvergrendeling vóór de lidtoets, toegevoegd aan QS8-886.
