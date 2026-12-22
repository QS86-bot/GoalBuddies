# Afdrukken van het porren — QS8-928

Gemaakt op 22-12-2026 van tak `quintenstrijdonk/qs8-928-een-buddy-porren-met-een-knop`. Breedte 390 px en 1280 px, schaal 2, Chromium, donker (`donker-*`) en licht (`licht-*`).

| bestand | toestand |
|---|---|
| `*-leden.png` | twee leden: een met de knop *Porren*, een die vandaag al gepord is |
| `*-vandaag.png` | de kaart die alleen de ontvanger op Vandaag ziet, met twee porren |

Gerenderd met de echte `PorKnop` en `PorKaart` via react-native-web, met een nagebootste database. ⚠️ De ledenkaarten eromheen zijn nagebouwd in het harnas: op het echte scherm staan er ook de knoppen voor profiel, melden en blokkeren onder. Het harnas is niet gecommit; het gedrag staat onder test in `tests/render/porren.test.ts`.
| `*-schakel-uit.png`, `*-schakel-aan.png` | *Niet porren* in Instellingen, Privacy (besluit 22-12): los paneel met de echte `PorInstelling`, uit (standaard) en aan |
