# Afdrukken van het menu met Instellingen als eigen knop — QS8-899 (ter goedkeuring)

Gemaakt op 14-12-2026 op de tak `quintenstrijdonk/qs8-899-instellingen-als-eigen-knop-in-het`. Breedte 390 en 1280 px, schaal 2, Chromium, donker en licht (uiterlijk B, kleurvariant geen).

| bestand | toestand |
|---|---|
| `390-uitgeklapt-*.png` | smal scherm, menu open op `/instellingen/taal`: Instellingen is het laatste item en licht op, Profiel niet |
| `390-dicht-*.png` | hetzelfde met het menu dicht: de kop noemt Instellingen |
| `1280-*.png` | breed scherm op `/instellingen/taal`: Instellingen onder Profiel, actief |
| `1280-profiel-*.png` | breed scherm op `/profiel`: Profiel actief, Instellingen niet |

Gerenderd met de echte `Taakbalk`, `Groepskop` en het echte thema via react-native-web, op de manier van `tests/browser/bundel.ts`. De inhoud naast het menu is een plaatshouder, het pad komt uit de URL en `expo-router` is een stub. Dit is dus niet de volledige web-export (die vraagt Supabase-sleutels). Het harnas is niet gecommit. Wat de afdrukken tonen staat onder test in `tests/render/taakbalk-route.test.ts`, `tests/beloftes/menu-instellingen.test.ts` en `tests/beloftes/menu-stijl.test.ts`.

Afwijkingen van de Status Tracker staan in `docs/decisions/2026-12-14-instellingen-is-een-menubestemming.md`: tikvlak blijft 44 punten, label blijft 15 punten, en de kop van het ingeklapte menu (smal) heeft zijn eigen omrande knop.
