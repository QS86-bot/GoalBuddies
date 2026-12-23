# Afdrukken QS8-974

De Doelcoach en de weekdoelen in uiterlijk B, licht en donker, op 390 en 1280 breed, dubbele pixeldichtheid.

- `1-coach-vraag-*`, `5-week-vraag-*`: nog geen antwoord. De vraag, zonder voorselectie en zonder AI-knop.
- `2-coach-ja-*`, `6-week-ja-*`: antwoord ja. De toestemming met twee even zware knoppen.
- `3-coach-nee-*`, `7-week-nee-*`: antwoord nee. Titel, antwoord, "Antwoord wijzigen" en de gewone knop.
- `4-coach-liever-niet-*`: hetzelfde na "zeg ik liever niet".
- `8-plan-ja-*`: `/doel/plan` met de gewijzigde zin over andere AI-hulp.

**Wat dit is:** de echte webexport van deze branch in Chromium. Bij alle afdrukken telde de browser 0 verzoeken naar de AI-route.

**Wat dit niet is:** er zit geen Supabase achter; sessie, profiel, doel en antwoord zijn nagebootst. Het venster is uitgerekt tot de
scrollhoogte (hoogstens 2600). iOS en Android zijn niet gemeten.
