# Het meldingenpaneel zegt alleen "aan" met een rij op de server

**Datum:** 06-12-2026 · **Issue:** QS8-857 · **Gevonden in:** de security-review van #854 (QS8-117, B23)

## Wat er mis was

1. `standMetAbonnement()` keek alleen naar het abonnement in de browser. Weigerde
   `registreerPushToken()` (bijvoorbeeld `geen_pushdienst` of het dagplafond van 0214),
   dan stond er geen rij in `push_tokens`, en toch zei het paneel na een herlaad "aan".
2. De lezing bij het openen zette de stand ook als de gebruiker intussen al op een knop
   had gedrukt. Wie snel op "uitzetten" drukte, zag daarna weer "aan".
3. Op `register()`, `getRegistration()` en `subscribe()` stond geen termijn (regel 14).

## Wat er nu staat

| Punt | Keuze | Waarom |
|---|---|---|
| 1 | `standMetAbonnement(stand, opServer)` vraagt na het abonnement de eigen rij op (`pushTokenOpServer()`, een SELECT op `token`). Geen rij of niet te lezen: `uit`. | De conservatiefste fout. Een overbodige "aanzetten" kost een klik en vraagt niets opnieuw (de toestemming is er al). Een onterechte "aan" kost alle meldingen. |
| 1 | `opServer` is een verplicht argument, geen import. | `webpush-registratie.ts` importeert bewust niets uit de datalaag (zie de kop van dat bestand). Een verplicht argument laat geen aanroeper de servercheck vergeten. |
| 2 | Een ref `gehandeld` in `useMeldingenstand`. `zetAan()` en `zetUit()` zetten hem als eerste, en de lezing schrijft daarna niets meer. | De andere optie uit het issue, de knoppen `busy` houden tot de lezing binnen is, laat iedereen op mobiel wachten op een trage service worker voor een klik die nu meteen kan. De ref is synchroon, dus de belofte van QS8-117 (toestemming is de eerste `await` in de klik) blijft staan. |
| 3 | `binnenTermijn()` in `src/modules/notifications/termijn.ts`, met een terugval in plaats van een fout. `register()` en `subscribe()` 15 s, en dan `mislukt`. Lezen 5 s, en dan `uit`. | Elke aanroeper had al een betekenis voor "geen antwoord". `subscribe()` stond niet in het issue, maar is dezelfde klasse en laat de knop net zo goed eeuwig draaien. |

Er komt **geen nieuwe tekst** bij. Het paneel toont in het randgeval van punt 1 de
bestaande stand "uit", met de bestaande knop en de foutregel van `stilleWeigering`.
Daarom zijn er geen afdrukken gemaakt.

## Op een gedeeld apparaat

`push_tokens_select` toont alleen `user_id = auth.uid()`. Heeft iemand anders dit apparaat
het laatst geregistreerd, dan ziet deze gebruiker de rij niet, en is de stand `uit`. Dat
klopt: voor hem staat er niets aan. Een klik op "aanzetten" registreert het token opnieuw
op zijn naam (de overname van 0055).

## Getoetst

- `src/modules/notifications/webpush-registratie.test.ts`: abonnement zonder rij, server niet te lezen, en de termijn op `getRegistration()`, `register()` en `subscribe()`.
- `src/modules/notifications/tokens.test.ts`: `pushTokenOpServer()` met en zonder rij, bij een fout en na de termijn.
- `tests/render/meldingenpaneel-stand.test.ts`: de klik wint van de lezing, en het paneel geeft de serverlezing ook echt door.

Elke grendel is met de hand gebroken, één mutatie per grendel. De lijst staat in de koppen van de tests.

## Aanname

Of 15 seconden genoeg is voor `register()` bij een eerste klik op een trage mobiele
verbinding, is niet gemeten. Valt hij te kort uit, dan ziet de gebruiker "mislukt", en
een tweede klik vraagt geen toestemming opnieuw.
