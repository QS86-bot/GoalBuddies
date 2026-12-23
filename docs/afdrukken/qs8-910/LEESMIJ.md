# Afdrukken van het doortrekken van het inspringen — QS8-910

Gemaakt op 14-12-2026 van tak `quintenstrijdonk/qs8-910-inspringen-doortrekken-uitleg-onder`. Breedte 390 en 1280 px, schaal 1, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand | scherm |
|---|---|
| `doel-B-<modus>-<breedte>.png` | Detail van een doel (`/doel/<id>`) |
| `groep-…` | Groepsscherm (`/groep/<id>`) |
| `teamdoel-…` | Teamdoel (`/teamdoel/<id>`) |

Samen 12 afdrukken. Gemaakt met een web-export tegen een nagemaakte backend (nepdata, klok op 15-12-2026); het harnas is niet gecommit.

## Wat ervan te zien is

- Op het doeldetail springt de uitleg onder een kop mee, op dezelfde x als de kop (26 van de 28 secties).
- Op groep en teamdoel zijn de kaarten met `Sectie` ingesprongen (Wie er meedoen, Het gesprek, Je doel delen, Deze groep verlaten, Teambalk, Jouw aandeel).

## Wat afwijkt

- De uitleg is nu `Caption` (kleiner en gedempt), want `Sectie.hulp` rendert zo. Voorheen stond ze in `Body`.
- Op het groepsscherm staan nog kaarten op de oude vorm (De Ketting, Jouw groep, Klassement, Groep dempen): die staan in componenten buiten `app/groep/[id].tsx` en horen bij het vervolgissue.
- Geen aanraakweergave: afdrukken zijn met een muis gemaakt.
