# Afdrukken van de sociale lus — QS8-1065

## Tak A (K07, K35, K39, K48)

Gemaakt op 24-12-2026, tak `quintenstrijdonk/qs8-1065-expertronde-t4-de-sociale-lus-naam` @ `790e8df8`, met de
wijzigingen die op dat moment nog niet gecommit in de werkmap stonden. Breedte 390, schaal 2, Chromium; uiterlijk B en
C-baai, donker en licht. De bestandsnaam is `<scherm>-<uiterlijk>-<weergave>.png`; `C` is C-baai. Alleen de stand na de
wijziging, er is geen vóór-kant.

| Bestanden | Wat erop staat |
|---|---|
| `a-beoordelen-zin-*` | Bevestigen: één ingediende week van Robin in een gewone groep (nooit vindbaar geweest), met het veld "Eén zin terug (mag leeg)" en de teller (K07) |
| `a-bevestigd-*` | Vandaag: een bevestigde week met de kaart "Je week is bevestigd", de naam van Robin en zijn zin terug (K07) |
| `a-groepskaart-*` | De tab Groep: de kaart van de groep met de gezichten van de leden, "Nieuw in de chat" en "Applaus voor jou" (K35) |
| `a-feedback-*` | Het feedbackscherm voor een gewone gebruiker: uitleg, veld, teller en verzendknop (K48) |
| `a-feedback-beheerder-*` | Meldingen voor de platformbeheerder: de kaart "Ingestuurde feedback" met twee berichten en hun datum (K48) |
| `a-uitnodigen-*` | Het profiel van Robin na een tik op "Uitnodigen voor een groep": de keuze uit twee groepen (K39) |
| `a-uitnodigen-vastleggen-*` | Daarna een tik op "Uitnodigen" bij een groep die nog niet vastligt: de bevestiging "Uitnodigen en de groep vastleggen?" (K39) |
| `a-uitnodiging-inbox-*` | De tab Groep met bovenaan één openstaande uitnodiging (Leesclub, van Noor) met "Meedoen" en "Nee, bedankt" (K39) |

De echte webexport (`npx expo export -p web`) met een nagebootste Supabase erachter: sessie, profiel, weekdoel, groep en
de RPC's van deze schermen (`openstaande_beoordelingen`, `bevestigingen_van_mijn_weken`, `groepskaart_signalen`,
`feedback_voor_beheerder`, `profiel_van_lid`, `uitnodigbare_groepen_voor`, `mijn_groepsuitnodigingen`). De mensen, groepen,
teksten en het doel zijn verzonnen. De klok staat op woensdag 23-12-2026. De VAPID-sleutel in de export is een testwaarde
en de lokale "gezien"-stand van de groepskaart is leeg, dus beide signalen staan aan. Er is niets verstuurd: de knoppen
zijn alleen geopend, niet bevestigd. De plaatjes zijn tot 256 kleuren teruggebracht, dus meet er geen kleur op na.

Bij het kijken stond het gezichtje van Robin op de kaart "Je week is bevestigd" op een eigen regel boven de zin.
Dat is hersteld (`eb683e9a`) en `a-bevestigd-*` is daarna opnieuw afgedrukt.

Niet afgedrukt: iOS, Android en een breed scherm; de laad- en foutstaten; een groep die vindbaar is of was (daar staat
het veld voor de zin terug er niet); de staat na het versturen van feedback of een uitnodiging en de foutregels. Het
afdrukscript is niet gecommit: dit zijn afdrukken voor een review en geen test.
