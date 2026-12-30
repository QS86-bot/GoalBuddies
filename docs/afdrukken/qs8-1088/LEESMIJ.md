# QS8-1088: het plusteken op de gevulde hoofdknop

Scherm Groep (`/groep`), 390 breed, schaal 2, met nagebootste Supabase (één groep).

| Bestand | Wat |
|---|---|
| `01-voor-*` | `main` vóór deze wijziging: in C staat links van "Nieuwe groep" een leeg vak, in donker én licht |
| `02-na-*` | met deze wijziging: het plusteken staat er |
| `03-na-alle-zeven.png` | de knop in alle zeven uiterlijken, donker en licht, na de wijziging |

**Oorzaak:** geen kleur. De vulling van C (`Knopvulling`) is `position: absolute` en lag op het web óver de
kale `<svg>` van het symbool; de tekst ernaast zat in een gepositioneerde `div` en bleef zichtbaar. Het trof
alle vijf C-uiterlijken, niet alleen C-baai licht. A en B hebben geen verloop en hadden het niet.

**Kleuren:** ongewijzigd. Het symbool tekent in `knopTekst` uit `uiterlijken.ts`, dezelfde kleur als de tekst.
