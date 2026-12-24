# Afdrukken QS8-1062

Onderbalk en Vandaag in drie zones. Uiterlijk B en C (kleurvariant Baai), donker en licht, dubbele pixeldichtheid.
390 breed is de telefoon, 1280×800 is breed (zijbalk). Gemaakt op 24-12-2026 (donderdag).

- `1-vandaag-*-390`: Vandaag, de hele pagina. Bovenaan de held (verschijning van vandaag), dan Nu doen met de
  huddledagkaart van Ochtendmensen, de duwtje-zin ("Klein beginnen is ook beginnen.") en drie weekkaarten, dan Jouw week
  (weekstrook, tellers, Je stand met de weekpassen onderaan), dan Meer (dicht). In de kop het reekschip met vlam en balk.
  Onderaan de onderbalk met vijf tabs, Vandaag actief.
- `2-vandaag-meer-open-*-390`: hetzelfde scherm met Meer open (het prestatieblok met twee prestaties) en de (i) van Je
  stand open (de puntenlegenda).
- `3-todo-*-390`: To-do met vijf taken, waarvan één afgevinkt onder Klaar. Elke rij heeft een vinkvak en een Meer-knop.
- `4-todo-menu-open-*-390`: hetzelfde, met het Meer-menu van "Spaanse les inplannen met Lucía" open in de rij
  (Omhoog, Omlaag, Wijzigen, Verwijderen, Delen met Ochtendmensen).
- `5-vandaag-breed-*-1280`: Vandaag op 1280×800: de zijbalk links, Nu doen in de eerste kolom, Jouw week in de tweede.
- `6-doelen-breed-*-1280`: Doelen op 1280×800, met Doelen actief in de zijbalk.

**Wat dit is:** de echte webexport van deze branch (vers gebouwd met `expo export --platform web --clear`, lege
Sentry-DSN, neppe `EXPO_PUBLIC_*`), geserveerd via de gegenereerde `.htaccess` en bekeken in Chromium met echte klikken
(Toon meer, de (i), de Meer-knop van een rij). Tijdzone van de browser Europe/Amsterdam.

**Wat dit niet is:** Supabase is nagebootst, net als in `tests/browser/nep-app.ts`: een verzonnen sessie en vaste
antwoorden per pad. Verzonnen zijn het profiel (Sanne, week begint op maandag, Europe/Amsterdam, onboarding af), drie
doelen met elk een weekdoel deze week (hardlopen met vloer en plafond en twee afgevinkte dagen, Spaans al goedgekeurd op
plafond, lezen open), reeksen van 6, 4 en 2 weken, weekpasstanden (1, 2 en 0), de groep Ochtendmensen met huddledag
donderdag, een heldverschijning van Ignis met vandaag als datum, twee prestaties, 2 punten deze week en vijf taken. Elk
ander verzoek kreeg een lege lijst. De uiterlijkkeuze staat in een nagebootste rij `gebruikersvoorkeuren`. iOS en Android
zijn niet gemeten.

**Wat niet te zien is of opviel:**
- De 390-afdrukken zijn de hele pagina: de viewport is zo hoog gemaakt als de inhoud. Daardoor staat de onderbalk aan het
  eind en is niet te zien of hij bij 844 hoog inhoud bedekt. Bij een losse proef op 390×844 viel de kaart eronder weg
  zoals bij scrollen hoort.
- Op 1280×800 valt de zone Meer onder de rand van het scherm; die staat niet op afdruk 5.
- Het citaat van de held wisselt per keer laden, dus het verschilt tussen de afdrukken.
- Geen weekpas is gebruikt en geen weekpas loopt; de groep ziet hier niets van, dat staat er niet op.
- To-do: de bovenrand van de Meer-knop raakt in de dichte rijen 2 tot en met 4 de scheidingslijn boven die rij.
- Doelen (breed): de categoriechip loopt over de hele breedte van de kaart. Dat bestand is niet door deze branch
  veranderd.

**Opnieuw gemaakt op 24-12-2026**, nadat de negatieve marge van de Meer-knop in `Regel.tsx` eruit ging. Met `marginVertical: -5`
raakte de knop de scheidingslijn boven de rij (zichtbaar in de eerste `3-todo-*`). Alle 24 afdrukken komen uit dezelfde verse export.

## Na het inmergen van main 3a19091a (T6, QS8-1067)

Alle 24 afdrukken zijn na de merge opnieuw gemaakt en pixel voor pixel naast de vorige gelegd. 📏 Geen enkele wijkt af:
de woorden die T6 veranderde staan niet op deze zes schermen in de getoonde stand. De bestanden zijn daarom ongewijzigd.
