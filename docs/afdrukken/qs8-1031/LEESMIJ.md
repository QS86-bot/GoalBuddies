# Afdrukken QS8-1031

Vier schermen, 390 breed, dubbele pixeldichtheid, uiterlijk B en C-baai, licht en donker, telkens vóór (`main`, 8a91dd4) en ná
deze tak. Het voorvoegsel `voor-` of `na-` zegt welke.

- `*-klassementen-*`: Alle klassementen. Na: `klassementen.uitleg` achter de i, die zonder kop op een eigen regel staat.
- `*-teamdoel-*`: een afgerond teamdoel. Na: `teamdoel.afgerond_uitleg` achter de i naast de kop "Afgerond".
- `*-meldingen-*`: een melding zonder toelichting. Voor en na gelijk: kop en tekst blijven in beeld.
- `*-profiel-*`: je eigen profiel, tab Statistieken. Voor en na gelijk: de regel blijft in beeld.

**Wat dit is:** de echte webexport van elke tak in Chromium. **Wat dit niet is:** de database is nagebootst (elk verzoek
naar Supabase krijgt een vast antwoord in de vorm van PostgREST), aanmelden is nagebootst, en de mensen en doelen zijn
verzonnen. 1280 breed, iOS en Android zijn niet afgedrukt. Het afdrukscript is niet gecommit.
