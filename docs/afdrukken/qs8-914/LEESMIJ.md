# Afdrukken QS8-914

Doelscherm met één gehaalde en twee open mijlpalen. 390 breed in uiterlijk B en C (baai), 1280 breed in B; licht en donker,
dubbele pixeldichtheid.

- `1-doel-*`: de gehaalde mijlpaal heeft geen prullenbak, de open mijlpalen wel.
- `2-vraag-*`: de bevestigingsvraag bij een open mijlpaal, zonder de zin over de voortgang.
- `3-geweigerd-*`: de mijlpaal is intussen op een ander toestel gehaald. De vraag is weg, de prullenbak ook, en de melding
  staat onder de lijst.

**Wat dit is:** de echte webexport van deze tak in Chromium, met een nagebootste Supabase erachter; ook de weigering is
nagebootst. Dat de database echt zo weigert, staat onder test in `tests/rls/gehaalde-mijlpaal-blijft.test.ts`.

**Wat dit niet is:** iOS en Android zijn niet gemeten. Het afdrukscript is niet gecommit.
