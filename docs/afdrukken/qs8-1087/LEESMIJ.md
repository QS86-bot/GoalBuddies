# Afdrukken van de kop van Groep — QS8-1087

Gemaakt op 30-12-2026. `01-voor` is `main` @ `98932fd8`, `02-na` is deze tak (optie A). Breedte 390, schaal 2, Chromium;
uiterlijk B en C-baai, donker en licht. Scherm: `/groep` met één groep.

Vóór breekt "Je groepen" over twee regels naast trofee, zoeken en "Nieuwe groep". Na staat de titel op één regel. Waar
titel en knoppen niet samen passen, gaan de knoppen naar een tweede regel, rechts uitgelijnd.

## De twee opties (voorgelegd aan Orchestrator B)

| optie | wat | bestand |
|---|---|---|
| A (advies, gebouwd) | `Paginakop` slaat om als het niet past; alle knoppen blijven in de kop | `02-na-*` |
| B | trofee en zoeken gaan van de kop naar de knoppen onder de lijst; "Nieuwe groep" blijft naast de titel | `opties/03-optie-B-*` |

A houdt de twee besluiten heel: "Nieuwe groep" is de gevulde hoofdknop mét tekst (QS8-1081) en de symboolknoppen staan in
de kop (QS8-1000). Het geldt voor elke paginakop. 📏 Doelen, Vandaag, Lijst en Profiel zijn op 390 in B en C-baai, donker
en licht, pixel-gelijk vóór en na (zonder doelen en groepen, met de nagebootste Supabase). B is kleiner van omvang maar
verplaatst klassementen en zoeken naar een plek die lager staat dan waar QS8-1000 ze zette.

Bijvangst, niet van deze wijziging: in C-baai licht is het plusteken op de gevulde knop "Nieuwe groep" niet te zien, ook
vóór (zie `01-voor-C-baai-licht-390.png`).

De echte webexport met een nagebootste Supabase erachter; de groep is verzonnen. Het afdrukscript is niet gecommit. Wat ze
tonen staat onder test in `tests/browser/paginakop.test.ts`.
