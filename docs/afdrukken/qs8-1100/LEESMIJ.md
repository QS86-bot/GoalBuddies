# Afdrukken QS8-1100

Vandaag in de coulance: welke week bedoelen de kop ("Week van …") en de zin onder "Nu doen"? Uiterlijk B en C (kleurvariant
Baai), donker en licht, 390 breed, dubbele pixeldichtheid. Gemaakt op 30-12-2026.

- `optie-0-*`: **de huidige stand.** Kop "Week van 24-12-2026" en de kaarten van die week, maar de zin "Nog 7 dagen in je
  week. Eén zet telt." telt de nieuwe week. Dat is de fout van het issue, nagebootst.
- `optie-1-*`: kop blijft "Week van 24-12-2026", **de zin vervalt in de coulance.** De coulancekaart bovenaan zegt al dat de
  vorige week nog even doorloopt. Geen nieuwe tekst.
- `optie-2-*`: kop blijft, **een eigen zin voor de coulance:** "Je vorige week kun je nog tot 12:00 afsluiten. Eén zet telt."
  De tijd komt na de bouw uit `shared/time` (rollover plus `GRACE_HOURS`), in de tijdzone van de gebruiker.
- `optie-3-*`: **de kop draagt de eindtijd:** "Week van 24-12-2026 · nog tot 12:00", en de zin vervalt.

In alle drie de opties verwijzen kop, zin (of het ontbreken ervan) en kaarten naar dezelfde week, de week die je nog afsluit.
De weekstrook "Jouw week" blijft de lopende week tonen; die heeft zijn eigen kop.

**Advies: optie 1.** De coulancekaart staat er al en zegt het met zoveel woorden; een tweede zin over dezelfde twaalf uur is
herhaling, en een tijd in de kop (optie 3) maakt de kop in een smalle breedte lang. Optie 2 is de keuze als de zin onder
"Nu doen" er altijd moet staan.

**Wat dit is:** de echte webexport van deze branch met de drie varianten tijdelijk achter een schakelaar (niet gecommit),
`expo export --platform web --clear` met lege Sentry-DSN en neppe `EXPO_PUBLIC_*`, geserveerd via de gegenereerde
`.htaccess` en bekeken in Chromium. Browserklok vast op do 31-12-2026 00:30 Europe/Amsterdam, een half uur na de
weekwissel. Bewegingen gereduceerd.

**Wat dit niet is:** Supabase is nagebootst zoals in `tests/browser/nep-app.ts`. Verzonnen: het profiel (week begint op
donderdag, Europe/Amsterdam, account van oktober), twee doelen met elk een weekdoel in de week van 24-12 (hardlopen drie
dagen met plafond, Spaans zonder dagen), en de uiterlijkkeuze. Elk ander verzoek kreeg een lege lijst. Daardoor staat er
geen buddy, geen groep en een lege weekstrook. Het citaat "Twee uur aan hoofdstuk 3 gewerkt" is de voorbeeldtekst van de
Dagzet. iOS en Android zijn niet gemeten. De duwtje-zin wisselt per dag; op deze datum en zonder vloer is het de zin met
"Nog N dagen", net als in de live meting.

## Besluit en afdrukken na de bouw

**Quinten koos op 31-12-2026 optie 1** (reactie op QS8-1100). `na-bouw-optie-1-*` zijn de afdrukken van de gebouwde
versie, zonder schakelaar: een verse export van deze branch, verder dezelfde opstelling en dezelfde verzonnen gegevens als
hierboven. Kop "Week van 24-12-2026", de coulancekaart, geen zin onder "Nu doen", en de kaarten van de week van 24-12.
