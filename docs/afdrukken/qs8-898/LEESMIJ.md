# Afdrukken van het inspringen zoals de Status Tracker — QS8-898

Gemaakt op 14-12-2026 van tak `quintenstrijdonk/qs8-898-inspringen-zoals-de-status-tracker` (werkmap op `aabc0a7e`, schoon: de wijziging zit in die lokale commit). Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand | scherm |
|---|---|
| `lijst-B-<modus>-<breedte>.png` | Lijst (`/lijst`) |
| `doelen-…` | Doelen (`/doelen`) |
| `doel-…` | Detail van een doel (`/doel/<id>`): kopkaart met accentlijn, Mijlpalen, Weekplan en de sectiekoppen |
| `meldingen-…` | Meldingen (`/meldingen`) |

`<modus>` is `licht` of `donker`, `<breedte>` is `390` of `1280`. Samen 16 afdrukken. C-baai is niet gemaakt.

## Hoe ze gemaakt zijn

Een echte web-export (`npx expo export --platform web`) met `EXPO_PUBLIC_SUPABASE_URL` op een nepadres, lokaal geserveerd, en Playwright erop. Elk verzoek naar het nepadres is afgevangen en kreeg nepdata. De sessie stond vooraf in `localStorage`. Het uiterlijk kwam uit een nagemaakte rij in `gebruikersvoorkeuren`. De klok stond op dinsdag 15-12-2026 om 14:00 (Europe/Amsterdam). De viewport is na het laden zo hoog gemaakt als de inhoud, zodat de hele pagina erop staat.

Het harnas zelf is niet gecommit: het zijn afdrukken voor een review en geen test.

## Wat er nagemaakt is

- een profiel ("Sanne", onboarding af, week begint op maandag, platformbeheerder zodat Meldingen openstaat);
- vier taken in de lijst, waarvan één afgevinkt;
- drie doelen met voortgang en risicostand (op koers, oppassen, achterstand), één met een identiteitszin;
- het eerste doel in detail: drie mijlpalen (één gehaald, één met omschrijving, één met streefdatum) en drie weekplanstappen;
- twee meldingen via `openstaande_meldingen` (één met toelichting, één zonder en via escalatie).

Alle andere tabellen en RPC's gaven een lege lijst: groepen, commitments, adempauzes, verzoeken en koppelingen.

## Wat afwijkt

- Het detailscherm toont daardoor de lege staten van Gedeeld met, Straf en Deadline; er is geen groep en geen straf.
- Het menu (taakbalk, en bovenaan op 390) volgt de vormtaal nog niet; dat valt buiten dit issue.
- De weekdoelen van de lopende week ontbreken op het detail (lege tabel); alleen het weekplan is gevuld.

## Wat opvalt op de afdrukken

- **Het doeldetail:** de sectiekop springt in (19), maar de uitleg eronder staat op x=0 in 26 van de 28 secties; alleen Mijlpalen en Weekplan lopen via `Sectie` met `hulp`. Het is een open vraag aan Quinten (staat in `docs/decisions/2026-12-14-inspringen-zoals-de-status-tracker.md` en `docs/ENGINEER-REVIEW.md`): springt de uitleg mee, of springt de kop niet in?
- **Weekplan:** drie x'en in één sectie (kop en uitleg op 19, de stappen op 21, "Een geplande stap telt nog niet mee" op 0).
- **Geen aanraakweergave:** de afdrukken zijn met een muis gemaakt; op een aanraakscherm is de inspringing 36 en het vinkvak 23 breed.
- **Doelen:** "1 weken afgerond" is een bestaande tekst die niet bij dit issue hoort.
