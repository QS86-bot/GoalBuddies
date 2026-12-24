# Afdrukken van de uitdaging van een groep — QS8-935

Gemaakt op 22-12-2026 van tak `quintenstrijdonk/qs8-935-uitdagingsseizoen-door-de`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker, uiterlijk B, Nederlands. Dezelfde afdrukken staan in het Artifact dat bij de PR genoemd is.

| bestand | scherm |
|---|---|
| `banner-B-<modus>-<breedte>.png` | De banner boven de groep met een lopende uitdaging en een afspraak |
| `standen-…` | De vijf andere standen onder elkaar: gepland, laatste week zonder afspraak, voorbij en nog niet geteld, uitslag, afgerond zonder getal |
| `starten-…` | De kaart in Groepsbeheer: het formulier |
| `bevestig-starten-…` | Hetzelfde met het bevestigingsblad open |
| `bevestig-stoppen-…` | Een lopende uitdaging met het bevestigingsblad om te stoppen |

Samen 20 afdrukken.

## ⚠️ Wat dit is en niet is

De **echte** `UitdagingBanner`, `UitdagingKaart` en `UitdagingBeheer` via react-native-web, op de manier van `tests/browser/bundel.ts`. De netwerkgrens, de router en de pictogrammen zijn nagemaakt en de klok staat op 22-12-2026; het harnas is niet gecommit. De groep, de afspraak en het getal 23 zijn voorbeelden. Niet te zien: de rest van de groepspagina en van Groepsbeheer. Het lege vierkantje onder het tekstveld is de emojiknop zonder zijn pictogram, geen fout in de app.

⚠️ De afspraak in vrije tekst met de vaste zin eronder is variant (a): een aanname die op een besluit van Quinten wacht.
