# In de coulance zwijgt het duwtje — QS8-1100

**Besluit van Quinten, 31-12-2026 (optie 1), als reactie op QS8-1100.**

## Wat er mis was

In de coulance (de twaalf uur na de weekwissel) toonde Vandaag de kop "Week van …" en de kaarten van de vorige week
(`afTeSluiten`). Het duwtje telde zijn dagen in de lopende week (`cyclus`), en zei dan "Nog 7 dagen in je week". Kop,
zin en kaart noemden zo twee verschillende weken. 📏 Gemeten live op 30-12-2026 (QS8-942, account met de week op
donderdag) en nagebootst in `docs/afdrukken/qs8-1100/optie-0-*`.

## Wat er besloten is

- De kop blijft de week die je nog afsluit, net als de kaarten.
- Het duwtje valt in de coulance weg. De coulancekaart bovenaan zegt al dat de vorige week nog even doorloopt.
- Er komt geen nieuwe tekst bij.

Afgewezen: een eigen coulancezin met de eindtijd (optie 2) en de eindtijd in de kop (optie 3). Afdrukken van alle drie
staan in `docs/afdrukken/qs8-1100/`.

## Hoe het vastligt

`DuwtjeRegel` geeft `null` zolang `v.coulance` waar is. `weekregel()` staat nu in `src/schermen/vandaag/kop-vorm.ts`,
zodat de kop zonder het hele scherm te renderen is. `tests/render/vandaag-coulance-kop-qs8-1100.test.ts` rendert kop,
zin en kaart met één `useVandaag()` en twee week-starts, in en buiten de coulance; de ijking staat in de kop van die test.

⚠️ Buiten de coulance is `cyclus` gelijk aan `afTeSluiten`, en daar verandert niets. Wie het duwtje ooit in de coulance
terug wil, kan het niet zomaar in `afTeSluiten` laten tellen: die week is dan voorbij, en "Nog N dagen" klopt voor geen
enkele N. Dat is een nieuw besluit, met nieuwe tekst.
