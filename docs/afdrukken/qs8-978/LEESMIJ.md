# Afdrukken QS8-978

Uiterlijk B, licht en donker, op 390 en 1280 breed, dubbele pixeldichtheid.

- `bevestiging-*`: de bevestiging bij een andere startdag, met de nieuwe zin over de adempauze.
- `voor-*`: een adempauze van drie weken, in de tweede week, voordat je je startdag verzet. Een regel.
- `na-*`: dezelfde pauze nadat de week begint op dinsdag in plaats van zondag. Twee regels: de week die voorbij is
  blijft op haar oude datum staan, de twee andere verhuizen mee.

**Wat dit is:** de echte webexport van deze branch in Chromium.

**Wat dit niet is:** er zit geen Supabase achter; profiel, doel en pauzes zijn nagebootst. Dat de database een pauze zo
splitst, staat onder test in `tests/rls/weekstart-adempauze.test.ts`. iOS en Android zijn niet gemeten.
