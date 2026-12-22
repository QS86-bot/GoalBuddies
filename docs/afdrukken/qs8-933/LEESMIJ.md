# Afdrukken van de meldingsrust-instelling — QS8-933

Gemaakt op 22-12-2026 van tak `quintenstrijdonk/qs8-933-meldingsrust-de-gebruiker-kiest`. Breedte 390 px en 1280 px, schaal 2, Chromium, donker (`donker-*`) en licht (`licht-*`).

| bestand | toestand |
|---|---|
| `*-direct.png` | de standaard: *Direct* gekozen, uitleg "Ten hoogste één melding per groep per dag." |
| `*-samenvatting.png` | *Samenvatting* gekozen, met de eerlijke regel dat de samenvatting er nog niet is (QS8-938) |

Gerenderd met het echte `MeldingsrustInstelling` (`src/schermen/instellingen/MeldingenPaneel.tsx`) via react-native-web, op de manier van `tests/browser/bundel.ts`, met stubs voor de native modules. Alleen dit paneel, niet het hele Instellingenscherm: de plaats in de lijst (tussen *Welke meldingen wil je?* en *Stille uren*) volgt uit `Instellingenscherm.tsx`. Het harnas is niet gecommit; wat de afdrukken tonen staat onder test in `tests/render/instellingenpanelen.test.ts`.
