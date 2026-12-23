# Afdrukken van de schakelregel (QS8-1030)

Gemaakt op 23-12-2026 in Chromium, 390 breed en schaal 2, in uiterlijk B en C-baai, donker en licht.

## `klassement-voor-na-*.png`: het Klassement in Groepsbeheer, de enige schakelaar op `main`

Links staat de stand vóór (`main` @ `d76558de`), rechts na (deze tak, met `main` erin gemerged). Dit is de echte
webexport met een nagebootste Supabase erachter. Afgedrukt is alleen de strook rond de schakelaar. Na staat de schakelaar
op de regel van de kop "Klassement" en niet meer in het midden van het blok.

## `mc/`: de MC voor Quinten, met zes plekken

De zes plekken zijn de toestemming per groep (#957), Niet porren (#1035), het Klassement, de goedkeuring (#959), Week delen
(#1029) en Omschrijving delen (#1044). Ze staan in een harnas met de echte componenten (`Card`, `Sectie`, `Body`,
`Caption`, `Schakelaar`) en de teksten van hun tak, zonder scherm en zonder database. "Voor" is per plek nagebouwd uit het
bestand op die tak.

- `overzicht-*-390.png` heeft drie kolommen: voor, na op de eerste regel (het advies) en na verticaal in het midden.
- `vraag-b-*` vergelijkt de schakelaar naast het geheel (links) met de schakelaar alleen naast de kop (rechts).
- `vraag-c-*` toont het advies op 320 breed.

Niet afgedrukt zijn iOS, Android en een breed scherm. De afdrukscripts zijn niet gecommit. De plek van de schakelaar staat
onder test in `tests/browser/schakelregel.test.ts`, en de controle in `tests/scripts/schakelaar-controle.test.ts`.
