# Een publieke route zonder opslag: de gratis weekplan-tool (QS8-937)

Datum: 21-12-2026. Functie 10 van QS8-923, variant (c).

## Wat er is

`/proefplan`: een bezoeker typt een doel, kiest dagen per week, drukte en ervaring, en
ziet direct een plan van vier weken met een plafond en een vloer. Het rekenwerk is één
pure functie, `maakProefplan()` in `src/modules/goals/proefplan.ts`. Geen migratie.

## Besluiten (aannames, door de bouwsessie genomen)

1. **Geen AI, geen netwerk, geen opslag.** Een bezoeker heeft geen quotum en geen
   limiet (onwrikbare regel 5 en 6), en wat hij typt is persoonsdata zonder
   toestemming (AVG). De tool is daarom "dom" met opzet: er is niets te limiteren,
   niets te loggen en niets te verwijderen.
2. **De knop belooft niet dat het plan meegaat.** Het issue noemt "Bewaar met een
   account", maar zonder localStorage, cookie, URL of server is er niets om mee te
   nemen. De knop heet "Begin met een account" en de tekst eronder zegt eerlijk dat
   het voorbeeld niet meegaat. Wie dat wil, kiest later tussen tijdelijke
   server-side opslag (bewaartermijn, eigen besluit onder grens 1) en opnieuw
   intypen. Opslaan in `sessionStorage` is afgewezen: dat schendt de AVG-grens.
3. **De invoer staat nooit in een URL.** De CTA gaat naar de constante
   `ROUTE_AANMELDEN`; de toegangslogs van de host bewaren pad en query. Wie later
   "deel je plan" bouwt, breekt dit en maakt daar een eigen besluit van.
4. **`/proefplan` is publiek via een allowlist.** `PUBLIEKE_WORTELS` in
   `src/modules/auth/routewacht.ts` vervangt de losse uitnodigingstoets. Een wortel
   toevoegen maakt een scherm publiek: alleen voor schermen die niets ophalen of
   bewaren, en met `security-reviewer`.
5. **"Week 1 tot 4" zijn rangnummers.** Geen datum en geen weekdag: de week-start is
   per gebruiker (domeinregel 1) en een bezoeker heeft er geen.
6. **Er is altijd een vloer**, ook als die gelijk is aan het plafond (domeinregel 8).
7. **Ingang:** een knop "Probeer eerst zonder account" op het aanmeldscherm. Een
   ingelogde gebruiker mag de tool ook zien; zijn knop wijst naar `/doel/plan`.

## De regels

`aftrek = drukte {rustig 0, gewoon 1, vol 2} + ervaring {nieuw 2, opnieuw 1, gewend 0}`;
`start = clamp(dagen - aftrek, 1, dagen)`; plafond week w = `min(dagen, start + stap)`
met `stap = w-1` (bij `vol`: `floor((w-1)/2)`); vloer = `max(1, floor(plafond/2))`, bij
`vol` altijd 1. Productkeuzes, vastgelegd in `proefplan.test.ts`.

## Wat niet gemeten is

Er is geen renderer in dit project. De naadtest is een bronscan
(`tests/beloftes/proefplan-bewaart-niets.test.ts`), geen render met spies. Wat de
app-schil eromheen doet (sessie lezen, service worker, Sentry-vangnet) is niet
gemeten; de verwachting is dat een crashmelding geen invoer meestuurt.

## Voor de engineer-review

Wordt zwaarder als: de tool ooit een plan bewaart, deelt of een AI-aanroep krijgt.
