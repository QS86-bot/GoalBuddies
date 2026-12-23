# De beheerder ziet de naam van wie aanklopt (QS8-1028)

**Datum:** 23-12-2026 · **Besluit:** Quinten, optie A op QS8-1028 · **Migratie:** 0425 (nummer van de batch van ronde 2; was 0420)

## Wat er was

Na QS8-1023 laadde de lijst met lidmaatschapsaanvragen weer, maar de naam kwam uit een embed op `profiles`, en die
volgt `profiles_select`: de eigen rij of `shares_group_with_user()`. Wie via de zoeklijst aanklopt deelt nog geen groep
met de beheerder, dus de beheerder zag "Iemand" en moest beslissen op het bericht alleen.

## Het besluit

Een actieve beheerder ziet de weergavenaam van een aanvrager, **alleen zolang de aanvraag `pending` is**, via een
SECURITY DEFINER-functie die **alleen `request_id` en `display_name`** teruggeeft. De aanvrager leest het vooraf, in de
hint onder het berichtveld:

- NL: *"Optioneel. Eén of twee zinnen over waar je aan werkt. De beheerder van deze groep ziet je naam en leest dit."*
- EN: *"Optional. A sentence or two about what you are working on. The admin of this group sees your name and reads
  this."* (EN gekozen bij de bouw; "admin" volgt de bestaande EN-sleutels.)

## Keuzes bij de bouw

1. **Een functie, geen extra tak op `profiles_select`.** RLS kan geen kolommen beperken; een tak gaf de hele
   profielrij weg, ook buiten de lijst om.
2. **Geen `user_id` in de uitvoer.** De client heeft het al uit `group_join_requests`; de functie koppelt aan de
   aanvraag, niet aan de persoon.
3. **Nul rijen voor wie niet mag, geen fout.** Zelfde vorm als `verzoekers_eerder_lid()` (0219).
4. **De client vraagt de naam voor álle aanvragers via de functie**, ook voor wie al een groep deelt. De embed op
   `profiles` is weg: één bron voor de naam in deze lijst. Mislukt de functie, dan heet iedereen "Iemand" en blijft de
   lijst bruikbaar (zelfde afweging als het verleden in `verledenVanVerzoekers()`).
5. **Een blokkade trekt de naam in.** De security-review mat dat een aanvrager die de beheerder na het aanvragen
   blokkeert, zijn naam daar anders voorgoed liet staan: aannemen weigert dan met `blocked`. De functie sluit daarom
   uit wat `blokkade_met_groep()` raakt, dezelfde toets als bij het aannemen. Dat versmalt het besluit en verruimt het
   niet.
6. **Een aanvrager trekt zijn aanvraag zelf in** (besluit Quinten 23-12-2026, reactie op QS8-1028; migratie 0429,
   nummer van de batch van ronde 2; was 0421). Er was geen route: `group_join_requests` heeft geen update- of deletepolicy voor de aanvrager.
   `trek_lidmaatschapsaanvraag_in(p_group_id)` zet zijn eigen openstaande aanvraag op de nieuwe status `withdrawn`;
   daarmee valt ze buiten `aanvragers_van_groep()` en ziet de beheerder de naam meteen niet meer. **Geen delete**: de
   rij blijft, zodat de dagrem van `lidmaatschapsverzoeken_over()` een ingetrokken aanvraag blijft tellen (anders is
   intrekken en opnieuw aanvragen een omweg om de rem). **Het bericht gaat mee weg** (`bericht = null`): de aanvrager leest vooraf dat de beheerder zijn naam en bericht niet meer ziet, en de security-review mat dat de beheerder het anders met één select terugleest (de beheerderstak van `group_join_requests_select` kent geen status). Wat hij buiten de app nog wel leest: dát er een aanvraag was, de `user_id`, de status en wanneer. Geen systeembericht en geen `group_events`. Een besliste
   aanvraag is niet in te trekken (`not_pending`), en `beslis_lidmaatschapsverzoek()` op een ingetrokken aanvraag geeft
   `already_decided`. De knop staat in twee stappen op de kaart in de zoeklijst; de tekst gaat eerst met afdrukken
   langs Quinten.
7. **Typebrug** `src/modules/buddies/aanvragers.tijdelijk.ts` tot 0425 en 0429 op productie staan en `types:db` gedraaid is.

## Wat het niet is

Geen verruiming van `profiles_select`, geen naam na een besluit, geen naam voor een gewoon lid of een uitgezette
beheerder, en geen systeembericht. Rij 29 in `docs/decisions/002-domeinregel7-oppervlakken.md`.
