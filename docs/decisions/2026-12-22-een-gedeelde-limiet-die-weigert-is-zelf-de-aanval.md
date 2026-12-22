# Een gedeelde limiet die weigert, is zelf de aanval

**Datum:** 22-12-2026 · **Issue:** QS8-975 · **Migratie:** 0368 (voorlopig nummer) · **Besluit:** Quinten, reactie op het issue

## Wat er mis was

0131 gaf `invite_preview()` één teller per groep: 60 per uur. De sleutel was de uitnodigingscode, en die is van
iedereen die hem heeft. Met 61 aanroepen zonder account maakte één persoon hem vol, en daarna toonde de app elke
genodigde een uur lang een fout zonder knop. Meedoen zelf (`join_group_with_code()`) keek nooit naar die teller; alleen de
kaart ervóór blokkeerde. De deelkaart met QR-code (QS8-931) maakt de code vindbaar.

## Wat er nu geldt

| Wie | Teller | Boven de limiet |
|---|---|---|
| Ingelogd | eigen rij in `dagtellers`, 60 per uur over alle groepen | `{"limiet_bereikt": true}`, alleen voor deze gebruiker |
| Zonder account | per groep in `invite_preview_limits`, 60 per uur | dezelfde kaart zonder `member_count`, nooit een weigering |

De melding bij `limiet_bereikt` legt het sindsdien bij de lezer ("Je hebt het afgelopen uur te veel uitnodigingen
geopend") en niet bij de link; besluit Quinten, 22-12-2026.

Zichtbaarheid en klassement staan ook op de zuinige kaart: dat iemand weet waar hij ja tegen zegt (A41) mag niet van de
drukte afhangen.

## Wat is afgewezen

- **Per IP-adres.** Al afgewezen in `docs/decisions/2026-08-31-het-enige-oningelogde-eindpunt.md`: de header is door de
  aanroeper te zetten, en het zou IP-adressen opslaan. Quinten heeft dat op 22-12-2026 opnieuw besloten.
- **Alleen ingelogden een eigen teller.** De meeste genodigden hebben nog geen account, dus die bleven buitengesloten.
- **Anoniem helemaal geen limiet.** Dan vervalt beveiligingsregel 5 op het enige eindpunt zonder account.
- **Een nieuwe tabel.** `dagtellers` (0234) kent de soort `gebruiker` al.

## Wat dit niet is

Geen rem op het aantal aanroepen. Boven de limiet vervallen de ledentelling en de tellerschrijfactie; het opzoeken
blijft. Volume afknijpen hoort vóór Postgres (QS8-141).

## Hoe de telling atomair blijft

`tel_dagteller()` werpt boven zijn plafond en rolt dan zijn eigen telling terug. Daarom gaat de grootste integer als
plafond mee en vergelijkt `invite_preview()` zelf met 60: tellen en lezen is één statement met één rijvergrendeling.

## Volgorde

- 0368 landt na 0367 (QS8-947) en herschrijft hetzelfde functielichaam. Komt `ruim_standaard` (QS8-925) erbij, dan hoort
  dat veld ook op de zuinige kaart; `tests/rls/uitnodigingslimiet.test.ts` vergelijkt de sleutels en wordt anders rood.
- Rol de webbundel vóór de migratie uit. Een oude client toont boven de limiet anders letterlijk `{n} leden`.

## IJking (22-12-2026, lokale stack, mutatie per grendel)

| Mutatie | Rood |
|---|---|
| A. het lichaam van 0367 terug | 6 |
| B. anoniem weer geweigerd | 2 |
| C. de ingelogde grens weg | 3 |
| D. de wachttak van 0277 na de tellers | 1 |
| E. de eigen teller gedeeld door iedereen | 5 |
| F. eerst lezen, dan tellen | 1 (gelijktijdigheid) |
| G. een veld mist op de zuinige kaart | 1 |
| H. de anonieme grens weg | 1 |
| I. ook boven de limiet blijven schrijven | 1 |
| Scherm: de toets op een ontbrekend ledental weg | 1 |
