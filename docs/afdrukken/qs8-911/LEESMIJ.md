# Afdrukken van de To-do-lijst met symbolen — QS8-911

Gemaakt op 14-12-2026 van tak `quintenstrijdonk/qs8-911-to-do-compacter-naar-boven-naar`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand | scherm |
|---|---|
| `lijst-B-<modus>-<breedte>.png` | Lijst (`/lijst`) met vier taken, waarvan één afgevinkt |

Wat er te zien is: onder elke taak vier omlijnde symboolknoppen: pijl omhoog, pijl omlaag, potlood en prullenbak (rood omlijnd, de gevaarvariant). Bij de bovenste taak is "omhoog" uit en bij de onderste "omlaag" (zo ook bij een afgevinkte taak, die onderaan staat).

## Hoe ze gemaakt zijn

Een echte web-export met `EXPO_PUBLIC_SUPABASE_URL` op een nepadres, lokaal geserveerd, Playwright erop. Elk verzoek naar het nepadres is afgevangen en kreeg nepdata (profiel "Sanne", vier taken, een voorkeursrij voor licht of donker). Het harnas is niet gecommit.

## Gemeten in dezelfde run

In de echte browser heeft elke knop `title` (de tooltip) gelijk aan zijn label: "Naar boven", "Naar beneden", "Tekst wijzigen", "Verwijderen". `Pressable` in react-native-web geeft `title` niet door (gemeten in de bron van 0.21); `Pictogramknop` zet hem daarom op de DOM-knoop.

## Wat niet te zien is

- Geen aanraakweergave (`pointer: coarse`); daar is elke knop 32 hoog en breed.
- De bevestiging bij verwijderen (een eigen paneel dat de knoppen vervangt) staat er niet op; dat is ongewijzigd.
- Het hoverstadium en de focusring.
