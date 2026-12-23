# Afdrukken QS8-1038 en QS8-1039: Profiel en Instellingen samen, opgemaakt zoals InfluCoach

`voor-*` is `main` (8a91dd4), `na-*` is deze branch. Uiterlijk B en C (baai), licht en donker, 390 en 1280 breed,
elk op drie plekken: Profiel, Taal en tijd (`/instellingen/voorkeuren`) en Account (`/instellingen/account`).
Op 390 breed is het menu dicht, zodat de lijst te zien is.

- Het menu heeft geen item Instellingen meer. Op `/instellingen/...` licht Profiel op.
- Profiel: de naamkaart, en daaronder acht rijen met een symbool in een getint rondje, de titel, een hintregel en
  een pijl (besluit Quinten 23-12-2026, indeling A). Breed staat dezelfde lijst naast het paneel, zonder hintregel.
- Uitloggen staat onder Account, boven Account verwijderen.
- Gemaakt met een nagebootste sessie en een nagebootste Supabase. Er ging geen verzoek de machine uit.
- Niet bekeken: een echt toestel (iOS, Android), en de panelen Over jou, Je voortgang en Privacy en groepen
  (die worden getoetst in `tests/render/instellingenpanelen.test.ts`).

De MC-afdrukken van vóór het besluit staan in `mc/`.
