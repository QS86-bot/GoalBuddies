# Een publieke route zonder opslag: de gratis weekplan-tool (QS8-937)

Datum: 21-12-2026. Functie 10 van QS8-923, variant (c).

Besluit Quinten 22-12: afdrukken akkoord (`docs/afdrukken/qs8-937/`), PR #945 blijft zoals
gebouwd ("Begin met een account"), en het proefplan gaat later mee naar het account via
tijdelijke opslag op de server met een bewaartermijn (optie (b), QS8-952).

⚠️ **Sinds 23-12-2026 gebouwd (QS8-952, migratie 0367).** Besluit 1 en 2 hieronder gelden nog voor alles vóór de tik op
de bewaarknop. Daarna geldt
`docs/decisions/2026-12-23-een-proefplan-gaat-tijdelijk-mee-naar-het-account.md`.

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
   het voorbeeld niet meegaat. Op 22-12 is gekozen voor tijdelijke
   server-side opslag met een bewaartermijn in plaats van opnieuw intypen (QS8-952); tot
   dat gebouwd is, gaat er niets mee. Opslaan in `sessionStorage` is afgewezen: dat schendt de AVG-grens.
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

## Nagemeten op 22-12-2026: Sentry en de service worker

Gevraagd: toon aan dat wat een anonieme bezoeker typt nooit naar Sentry gaat en nooit in
een cache belandt. Wat gemeten is, en wat niet.

**Sentry.** Er is geen Sentry-SDK in deze app (`src/lib/observability/sentry-sink.ts`
bouwt zelf het envelope). Daarom bestaan er geen breadcrumbs (input, console,
navigatie), geen request-URL, geen user en geen `contexts`, en vallen de routes
"`beforeSend`/`beforeBreadcrumb` filteren" en "Sentry op deze route uitzetten" af: er is
niets te filteren. Het envelope draagt alleen `exception`, `tags`, `extra`, `logger` en
vaste metadata. Gekozen is de derde route, een test door de echte sink met een
onderschept vervoer: `tests/beloftes/proefplan-niets-naar-sentry.test.ts`.

- Rekenen met tien vijandige invoeren (leeg, 5000 tekens, emoji, los surrogaat, HTML,
  getal, `null`, object) gooit niet, meldt niets en schrijft niets naar de console.
- De foutmeldingen van het schema dragen de invoer niet.
- Een gemelde fout met de invoer in de context, via de stack of tussen aanhalingstekens,
  lekt niet. Een doel als contextsleutel is `[weggelaten]`.
- Het envelope heeft precies de verwachte sleutels en geen adres.
- De bestanden van de tool bevatten geen `throw`, geen `new Error` en geen `console`.

⚠️ **De gemeten rest-grens.** `scrubMessage()` haalt e-mail, tokens en tekst tussen
aanhalingstekens weg, maar **geen losse vrije tekst**: `new Error('doel ' + invoer)` lekt de
invoer wel (gemeten: lekt zonder aanhalingstekens, lekt niet met). De belofte rust dus op
de bronscan "geen `throw`/`new Error` in de tool", en een toekomstige wijziging die een
Error uit de invoer bouwt, wordt daar rood. Een React-renderfout meldt
`root.render` met alleen een componentnaam-stack; de invoer staat in state en niet in
een prop-naam. Niet gemeten: er is geen renderer om een echte renderfout uit te lokken.

**De URL.** De invoer staat nergens in een adres (zie de naadtest van de bronscan). Het
envelope bevat geen adres, dus ook een fout op `/proefplan` draagt geen query.

**Service worker.** `public/sw.js` bewaart nooit een antwoord van het netwerk, alleen de
statische schilbestanden uit `sw-lijst.json`, en onderschept een navigatie zonder ooit
te schrijven. `tests/pwa/sw-schil.test.ts` kreeg een blok voor `/proefplan`: navigaties
met de invoer in query, hash en een POST, online en offline, laten de cache onveranderd en
zonder het kanarie-woord in naam, sleutel of inhoud; `/proefplan.html` zelf is een
schilbestand zonder invoer en komt offline uit de cache.

**Met de hand gebroken, steeds de bedoelde toets rood:** een `breadcrumbs`-sleutel in het
envelope, een `request.url` in het envelope, `doel` als toegestane contextsleutel, een
`throw new Error` met de invoer in de tool, en een worker die een netwerkantwoord
bewaart (drie toetsen rood, waaronder de nieuwe).

## Wat niet gemeten is

Er is geen renderer in dit project. De naadtest is een bronscan
(`tests/beloftes/proefplan-bewaart-niets.test.ts`), geen render met spies. Wat de
app-schil eromheen doet (sessie lezen, service worker, Sentry-vangnet) is niet
gemeten; de verwachting is dat een crashmelding geen invoer meestuurt.

## Voor de engineer-review

Wordt zwaarder als: de tool een plan deelt of een AI-aanroep krijgt. Bewaren doet hij sinds QS8-952; zie het document daarvan.
