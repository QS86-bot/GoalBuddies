# Afdrukken QS8-1035

Het scherm Vandaag, 390 breed, dubbele pixeldichtheid, uiterlijk B en C-baai, licht en donker. Sanne heeft deze week twee
weken ingediend, allebei op het plafond. "Hardlopen" is ontkoppeld en heeft niemand die kan goedkeuren; "Lezen" is gedeeld met
een groep met een actieve buddy. In het blok "Wacht nog op je buddy" staat een eerdere week van "Hardlopen".

- `voor-lijst-*`: de tak van #1049 (69466a2f). Beide kaarten zeggen "Plafond gehaald: wacht op je buddy".
- `na-lijst-*`: deze tak. "Hardlopen" zegt "Plafond gehaald: niemand kan nu goedkeuren", "Lezen" niet.
- `na-blok-*`: deze tak, het blok "Wacht nog op je buddy" met dezelfde tekst op de kaart en de regel van QS8-1017 eronder.
- `mc-lijst-*`: voor de MC, niet besloten. "Hardlopen" ingediend op de vloer en "Mediteren" zonder vloer, allebei zonder
  iemand die kan goedkeuren. Ze houden "Vloer gehaald: wacht op je buddy" en "Gehaald: wacht op je buddy".

**Wat dit is:** de echte webexport van elke tak in Chromium. **Wat dit niet is:** de database is nagebootst (elk verzoek
naar Supabase krijgt een vast antwoord in de vorm van PostgREST), aanmelden is nagebootst, en de mensen en doelen zijn
verzonnen. iOS en Android zijn niet afgedrukt. Het afdrukscript is niet gecommit.
