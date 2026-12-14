# Afdrukken van de knoppen als symbool, deel 1 (Overal, Doel, Weekplan) — QS8-912

Gemaakt op 14-12-2026 van tak `quintenstrijdonk/qs8-912-knoppen-door-de-hele-app-naar`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand | scherm |
|---|---|
| `doel-B-<modus>-<breedte>.png` | Doel (`/doel/<id>`) met drie mijlpalen en een weekplan van drie stappen |
| `doel-fout-B-<modus>-<breedte>.png` | Hetzelfde scherm met een mislukte lading: de foutstaat met het ververssymbool |

Wat er te zien is:

- **Kop:** de terugpijl (`arrow-left`) in plaats van "← Terug".
- **Doel:** het potlood van het hele doel staat in de kop van de kaart, naast de titel. De potloden van de mijlpalen staan in hun eigen rij. Per mijlpaal: omhoog, omlaag, potlood en prullenbak (rood omlijnd). "Gehaald" en "Weekstappen" blijven tekst.
- **Mijlpaal toevoegen** en **Weekdoel toevoegen**: plus met tekst.
- **Weekplan:** per stap omhoog, omlaag, potlood en een kruisje (`close`, uit het plan halen) en "Start deze nu" met een afspeelsymbool.
- **Microfoon** rechts onder het beloningsveld (zichtbaar op Doel), **oog** in wachtwoordvelden, bel met getal in de paginakop, maandpijlen en "Geen datum" in de datumkiezer (de laatste drie staan op andere schermen dan deze afdrukken).

## Hoe ze gemaakt zijn

Een echte web-export met `EXPO_PUBLIC_SUPABASE_URL` op een nepadres, lokaal geserveerd, Playwright erop. Elk verzoek naar het nepadres is afgevangen en kreeg nepdata. Het harnas is niet gecommit.

## Wat niet te zien is

- Geen aanraakweergave, hover of focusring.
- De bevestiging bij het verwijderen van een mijlpaal.
- De datumkiezer, het wachtwoordveld en de meldingenbel zijn niet op deze afdrukken; ze zijn getoetst in `tests/beloftes/pictogramknoppen-qs8-912.test.ts`.
- Bij 390 px breekt de rij met vijf knoppen van een mijlpaal naar een tweede regel (de prullenbak komt dan alleen te staan). Dat is zo gebleven; ik heb het niet aangepast zonder dat het gevraagd is.
