# QS8-1020: de i-uitleg op proefplan, sjablonen en de nachtuilvraag

Gemaakt op 23-12-2026. `voor/` is `main` @ `f41a70b7`, `na/` is deze tak. Breedtes 390 en 1280, schaal 2, Chromium.
Uiterlijk B en C-baai, donker en licht. Een bestand eindigt op `-open` als alle i's op het scherm openstaan (alleen
in `na/`). Beide kanten zijn de echte webexport met een nagebootste Supabase erachter. De klok staat op woensdag
23-12-2026 07:00 in Amsterdam en er is één ritme-weekdoel, zodat de nachtuilvraag komt. De plaatjes zijn tot 256
kleuren teruggebracht.

Het script staat ernaast: `docs/afdrukken/qs8-1020/maak-afdrukken.mjs <export> <uitmap>`. Links en rechts zijn met
hetzelfde script en dezelfde gegevens gemaakt.

## Wat er verandert

- **Proefplan** (`proefplan-*`): de intro onder de titel staat achter een losse i. "Haal je de vloer, dan telt de week
  gewoon mee" staat achter de i naast "Je plan voor …". "Er wordt niets opgeslagen of verstuurd" en "Dit voorbeeld gaat
  niet mee naar je account" blijven in beeld, want ze zeggen wat er met je invoer gebeurt.
- **Sjablonen** (`sjablonen-*`): "Eén tik maakt een gewoon doel …" staat achter een losse i onder de titel.
- **Nachtuil** (`nachtuil-*`, op Vandaag): "Tot 08:00 telt gisteren nog mee. Gisteren was …" staat achter de i naast
  de vraag. "Deze weekdoelen van vorige week kun je nog afronden" is de aanloop naar een lijst en blijft staan; die
  zin komt in deze gegevens niet in beeld.

Op de nachtuilafdruk telt het script 3 i's vóór en 4 erna. De andere i's op Vandaag zijn ongewijzigd.

Niet afgedrukt: de verplaatsing van `uitnodiging.blijft_bewaard` naar `ALTIJD_ZICHTBAAR`. Die tekst stond al in beeld
en blijft daar; alleen het register verandert.
