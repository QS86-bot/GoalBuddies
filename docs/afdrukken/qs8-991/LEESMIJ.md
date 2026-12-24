# Afdrukken QS8-991

Uiterlijk B en C (kleurvariant Baai), licht en donker, op 390 breed, dubbele pixeldichtheid. Het doel heeft het ritme
"een aantal keer per week".

- `1-zonder-vloer-*`: "Geen plafond" gekozen en meteen op "Toevoegen" getikt.
- `2-gekozen-*`: hetzelfde formulier met een vloer van drie dagen.
- `3-kaart-onder-de-vloer-*`: de kaart op Vandaag met twee dagen afgevinkt.
- `4-kaart-vloer-gehaald-*`: dezelfde kaart met drie dagen. De cirkel is half vol en wordt niet voller.
- `5-weekplan-*`: het weekplan bij het doel, met één stap zonder plafond en één mét.
- `6-potlood-*`: de stap zonder plafond bijstellen.

**Wat dit is:** de echte webexport van deze branch in Chromium, tegen een lokale database met alle migraties tot en met
0391. Het weekdoel is met echte klikken gemaakt; in de database stond daarna vloer 3 en een leeg plafond.

**Wat dit niet is:** het inloggen is nagebootst. De afvinkingen en de twee planstappen zijn rechtstreeks in de database
gezet. Het scherm van de Doelcoach staat er niet bij; het gebruikt hetzelfde keuzeblok als het formulier, en
`tests/render/planstap-dagen.test.ts` toetst het. De afdruk toont het zichtbare deel van het scherm. iOS en Android zijn
niet gemeten.
