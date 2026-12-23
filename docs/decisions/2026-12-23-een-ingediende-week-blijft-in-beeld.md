# Een ingediende week blijft in beeld tot je buddy beslist heeft

QS8-1011. Besluit van Quinten op 23-12-2026: 1a en 2a. Er is geen migratie.

## 1. Wat er mis was

Het issue zegt dat een afgekeurde week weer open komt te staan op de oude datum. Afkeuren bestaat niet: een buddy keurt goed
of stelt een vraag (`more_info`), en dan blijft de week `pending`. Trekt hij zijn goedkeuring in, dan wordt ze weer `pending`.

`fetchWeekdoelen()` vraagt alleen de af te sluiten week en de week erna op. Verzet je je startdag, dan staat de ingediende week
op een datum die niet meer gevraagd wordt. De vraag van je buddy en de knop "opnieuw indienen" staan alleen op de weekkaart, en
er komt geen melding van een vraag. Je kon dus niet meer antwoorden.

Gemeten op 23-12-2026 op de lokale database, zeven oude bij zeven nieuwe startdagen, met een vraag en met een ingetrokken
goedkeuring:

| | Status | Te zien op Vandaag |
|---|---|---|
| startdag verzet (42 combinaties, twee gevallen) | `pending`, oude datum | nooit meer |
| niet verzet (7 combinaties, twee gevallen) | `pending` | nu wel, na 10 dagen niet meer |

**Het gebeurt dus ook zonder wissel**, zodra de week voorbij is. Na drie weken was de week nog steeds `pending`: geen minpunt en
geen gebroken reeks, maar ook nooit de punten en de week in je reeks. De meting draaide op het schema van QS8-1010. "Te zien"
is daar berekend met de functies van de app; de tests in §4 toetsen het op deze tak met de echte lezers.

Op productie wachtte die dag geen enkele week.

## 2. Wat er gekozen is

- **1a:** Vandaag krijgt een blok met al je eerdere ingediende weken die op je buddy wachten, met de bestaande weekkaart. Niet
  alleen de weken met een vraag, en niet alleen na een wissel.
- **2a:** de kop is "Wacht nog op je buddy", met per kaart "Week van <datum>".

`dien_opnieuw_in()` werkt op elke `pending` week, wat haar datum ook is. De database hoefde dus niet te veranderen.

## 3. Hoe het in elkaar zit

- `fetchWachtendeWeken()` krijgt de weken mee die al in de gewone lijst staan en slaat die over. Een eigen datumgrens zou een
  tweede versie zijn van de regel die de lijst samenstelt. Lopen die twee uiteen, dan staat een week dubbel of nergens.
- Het filtert op `owner_id`. RLS laat een groepsgenoot jouw ingediende week lezen, dus zonder die filter stond zijn week hier.
- Het wacht op de gewone lijst. Mislukt het blok zelf, dan blijft de lijst staan en is er geen blok.
- **Hoogstens 20 weken, nieuwste eerst.** Elke kaart haalt zelf haar vragen en de bewijseis op: hoogstens vier
  verzoeken per kaart, dus 80 bij een vol blok, en normaal één verzoek als er niets wacht. Wie er meer heeft, ziet de oudste pas als er een
  nieuwere beslist is.
- **Een beantwoorde vraag verdwijnt na opnieuw indienen.** De kaart laadde haar vragen niet opnieuw, dus de vraag bleef staan en
  het leek of er niets gebeurd was. Dit geldt ook voor de gewone lijst.
- Het symbool bij de kop is dat van "Nog open van eerdere weken" (`openstaand`). Een nieuw symbool is een eigen besluit.
- Het blok staat alleen op je eigen Vandaag. De groep ziet niets nieuws, dus `002-domeinregel7-oppervlakken.md` verandert niet.

**Twee takken.** De eerste tak bouwde voort op QS8-1010, omdat een wijziging aan `zet_week_startdag()` waarschijnlijk leek. Die
bleek niet nodig. Deze tak staat daarom rechtstreeks op `main` en hoeft niet op QS8-1010 te wachten.

## 4. Tests en ijking

`tests/rls/wachtende-weken.test.ts` loopt de keten met de functies van de app tegen de lokale database: startdag verzetten in
beide richtingen, vraag, antwoord, goedkeuring, punten en reeks. `tests/render/vandaag-wachtend-qs8-1011.test.ts` rendert het blok
met twee weekstarts.

Met de hand gebroken op 23-12-2026, telkens één mutatie:

| Mutatie | Rood |
|---|---|
| filter op `owner_id` weg | de week van een groepsgenoot |
| filter op `pending` weg | 4 databasetests |
| de query negeert wat al in beeld is | 3 databasetests |
| volgorde omgedraaid | voorbije weken, nieuwste eerst |
| de hook geeft de lijst niet door | 6 schermtests (week staat dubbel) |
| niet wachten op de lijst | 4 schermtests |
| fout van de lijst genegeerd | "als de lijst niet geladen kon worden" |
| niet verversen na indienen | "dient een eerdere week opnieuw in" |
| de kaart laadt haar vragen niet opnieuw | "dient een eerdere week opnieuw in" |
| leeg blok toont een kop | 4 schermtests |
| blok uit het scherm | "zet het blok onder de lijst" |
| "Week van" weg | 2 schermtests |

## 5. Gezien en niet gerepareerd

De weekkaart op Vandaag geeft het gehaalde niveau niet door (`achieved="none"` in `WeekdoelKaart.tsx`). Een week waarvan je het
plafond indiende, toont daardoor "Vloer gehaald: wacht op je buddy" en een balk tot de vloer. Dat staat al op `main`, maar het
nieuwe blok toont zulke weken langer.

**Een week kan zonder buddy goedgekeurd raken door haar opnieuw in te dienen** (security-review). Gemeten op de lokale database:
dien een week in, ontkoppel het doel, en dien na een week opnieuw in. `vastgelopen_goedkeuringen()` vergelijkt met de laatste
indiening, dus zeven dagen later staat ze op `approved` met 2 punten. Zonder opnieuw indienen blijft ze `pending` met 0. Dit kon
al met één API-verzoek; het nieuwe blok geeft het een knop. De reparatie is een migratie en een eigen issue. Het staat in
`docs/ENGINEER-REVIEW.md`.
