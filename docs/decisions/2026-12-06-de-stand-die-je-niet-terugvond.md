# De stand die je niet terugvond: een ingang naar de buddyzoekopdracht op het doeldetail

**Datum:** 06-12-2026 · **Issue:** QS8-233 (AC 4) · **Besluit:** Quinten, 18:35 UTC, via orchestrator B ("a + A")

## Aanleiding

AC 4 van QS8-233 luidt: *wie te lang wacht, krijgt een alternatief en geen stilte.* QS8-643 (Done, 22-11, migratie 0306) bouwde dat al. Na veertien dagen laat `/doel/samen` zien dat er gezocht is, met de datum, en het stelt hoogstens drie ontdekbare groepen voor.

📏 **Maar die stand was na het eerste bezoek niet terug te vinden.** `/doel/samen` werd op origin/main `07d4f80` alleen geopend door:

- `naEenNieuwDoel()` (`src/modules/goals/doelroute.ts`), direct na het aanmaken van een doel;
- de terugweg uit `app/groep/nieuw.tsx`.

Het doeldetail en Vandaag linkten er niet naar. Wie op dag 14 terugkwam, vond de verlopen zoekopdracht en de alternatieven nergens. Hij kon voor een bestaand doel ook niet alsnog gaan zoeken. Elk onderdeel klopte, maar de keten liep niet (regel 18, vraag 5). `schermingang:controle` bleef groen, want de route hád een ingang.

## Besluit

1. **AC 4 is af via QS8-643.**
2. Daarbovenop komt een regel "Buddy's zoeken" op het doeldetail (`src/schermen/doel/BuddyzoekRegel.tsx`). Hij heeft een laad-, fout- en lege staat, en een knop naar `naarSamen(goalId)`.
3. De stand "verlopen" krijgt ook een knop "Nieuwe groep maken", naar `/groep/nieuw?doel=`.
4. Voorwaarden van Quinten:
   - een ander ziet niets (rij 99 in 002; de eerdere nummers waren bij het landen al vergeven);
   - de criteria worden niet ruimer;
   - "Zoek opnieuw" houdt de volledige bevestiging.
5. Niet gebouwd:
   - geen alternatief tijdens het wachten;
   - geen pushmelding bij het verlopen;
   - geen verkorte bevestiging.

## Keuzes in de uitvoering

- **Alleen de eigenaar, alleen een actief doel.** Een groepsgenoot kan het doelscherm openen (`goals_select`). `buddyzoek_stand()` geeft hem nul rijen, en zonder de `vanMij`-toets zou hij lezen "je zoekt nog geen buddy's". Dat is een bewering over andermans doel.
- **`gekoppeld` geeft geen regel.** "Gedeeld met" toont de groep al.
- **De knop staat buiten de `AsyncView`.** Zo blijft de weg naar het scherm bestaan als de stand niet laadt. Dit is dezelfde vorm als de knoppen in `app/doel/samen.tsx`.
- **Eén definitie van "verlopen".** De regel leest `isVerlopen()`, niet alleen `stand.status`. Daardoor zegt hij op dag 15 ook "gestopt" als de koppelpas nooit draaide (0306).
- **`naarSamen()` en nooit een kaal `SAMEN`.** Zonder `?doel=` rendert het scherm geen buddyzoekkaart. `tests/beloftes/buddyzoek-vanaf-het-doel.test.ts` zoekt elke navigatie naar `/doel/samen` in `app/` en `src/schermen/` op.

## Aanname

`fetchBuddyzoekStand()` meldt een RPC-fout aan Sentry en geeft dan `null`. Bij een storing leest de regel daarom "Je zoekt nog geen buddy's voor dit doel", en niet de foutstaat. De knop blijft staan, en het scherm erachter laadt de stand opnieuw. De datalaag veranderen zou ook `/doel/samen` raken, en dat valt buiten dit besluit.

## Pad terug

De regel en de knop zijn alleen UI. Terugdraaien betekent: `<BuddyzoekRegel …/>` uit `app/doel/[id].tsx` halen, en de knop uit `Verlopen`. Er staat niets in de database.
