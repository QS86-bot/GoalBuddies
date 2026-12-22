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

---

# Deel 2 (Chat en Groep)

Zelfde opzet en harnas als hierboven, zelfde tak-afspraak: `quintenstrijdonk/qs8-912-knoppen-deel-2-chat-groep`.

| bestand | scherm |
|---|---|
| `chat-B-<modus>-<breedte>.png` | Groepschat (`/groep/chat/<id>`) met drie berichten, waarvan één eigen |
| `groep-B-<modus>-<breedte>.png` | Groepsdetail (`/groep/<id>`) als beheerder |
| `groep-fout-B-<modus>-<breedte>.png` | Groepsdetail met mislukte klassement- en heldenlading: de ververssymbolen |

Wat er te zien is:

- **Chat:** onder een bericht van een ander een vlag (melden), onder een eigen bericht een rode prullenbak (weghalen, het label noemt het bericht). Onder het invoerveld de microfoon rechts, dan foto toevoegen (`image-plus`) en document (`paperclip`) naast elkaar, en versturen (`send`). Versturen is uit zolang er niets staat en toont een spinner tijdens het versturen.
- **Groep:** "Alle leden", "Groepschat" en "Groep beheren" als symbool met tekst. "De weekafsluiting" en de rest blijven tekst.
- **Foutstaat:** een enkel ververssymbool onder de foutmelding.

Wat niet te zien is: de gekozen-bijlagestand (kruisje, `close`), omdat het harnas geen bestandskiezer aanstuurt; de bijlageknoppen in hun laadstand; de spinner van versturen.

---

# Deel 3 (de rest)

Tak `quintenstrijdonk/qs8-912-knoppen-deel-3-de-rest`, gestapeld op deel 2.

| bestand | scherm |
|---|---|
| `lijst-B-<modus>-<breedte>.png` | De Lijst: Toevoegen (plus met tekst), Delen als symbool met tekst "Delen met {groep}" bij elke taak |
| `avatar-B-<modus>-<breedte>.png` | Account, Profielfoto: camera en de prullenbak (rood, de foto is echt weg) |
| `profiel-B-<modus>-<breedte>.png` | Profiel: de ingangen Meldingen, Statistieken en Prestaties als alleen een symbool |
| `groepen-B-<modus>-<breedte>.png` | Het tabblad Groepen: Groep aanmaken, Iemand zoeken (alleen symbool) |
| `doel-bevestiging-B-<modus>-<breedte>.png` | Doel nadat het prullenbaksymbool van een mijlpaal is aangetikt: de bevestiging |
| `chat-accent-B-<modus>-<breedte>.png` | Groepschat met de verstuurknop in de accentkleur (rand van het palet) |
| `chat-bevestiging-B-<modus>-<breedte>.png` | Groepschat nadat de prullenbak van een eigen bericht is aangetikt: de bevestiging |

Wat niet te zien is: Delen met meerdere groepen (de keuzelijst), de bewijsfoto-knoppen en "Gekopieerd" bij de uitnodigingslink. Zie `docs/decisions/2026-12-14-knoppen-als-symbool-wat-bleef-en-waarom.md` voor de afweging bij Delen.
