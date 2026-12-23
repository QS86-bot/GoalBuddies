# Afdrukken QS8-1038 en QS8-1039: Profiel en Instellingen samen, opgemaakt zoals InfluCoach

`voor-*` is `main` (8a91dd4), `na-*` is deze branch. Uiterlijk B en C (baai), licht en donker, 390 en 1280 breed.
Op 390 breed is het menu dicht, zodat de lijst te zien is. Elke afdruk is de hele pagina.

- `na-*`: Profiel en alle acht onderdelen (`/instellingen/<id>`).
- `voor-*`: Profiel en de zes onderdelen die op `main` al bestonden. Over jou en Je voortgang zijn nieuw.

Wat er verandert:

- Het menu heeft geen item Instellingen meer. Op `/instellingen/...` licht Profiel op.
- Profiel: de naamkaart, en daaronder acht rijen met een symbool in een getint rondje, de titel, een hintregel en
  een pijl (besluit Quinten 23-12-2026, indeling A). Elke rij is een eigen kaart. Breed staat dezelfde lijst als
  één navigatiekolom naast het paneel, zonder hintregel.
- Ruimte tussen de kaarten, op Profiel en op elke subpagina: 11 px, `KAARTAFSTAND` (= `space.blokGap`). Dat is
  gemeten in InfluCoach (a0c86c8): daar heeft een kaart op een profielsubpagina `margin: 0 0 11px`. Het was 14.
  Uiterlijk volgt zijn eigen dichtheid en valt erbuiten.
- Uitloggen staat onder Account, boven Account verwijderen.

Hoe ze gemaakt zijn: met een nagebootste sessie en een nagebootste Supabase. Er ging geen verzoek de machine uit. Het
nepprofiel heeft dezelfde velden als dat van `tests/browser/nep-app.ts`. Zonder `reminder_time` valt Meldingen om naar
`/`, op `main` net zo (zie `tests/browser/instellingen.test.ts`). Niet bekeken: een echt toestel (iOS, Android).

De MC-afdrukken van vóór het besluit staan in `mc/`.
