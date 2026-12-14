# Afdrukken van het menu en Instellingen op de raakmaat — QS8-909

Gemaakt op 14-12-2026 op tak `quintenstrijdonk/qs8-909-de-overgebleven-eigen-44s-naar-de` (vanaf `main` @ `ec46711a`). Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker. 390 is een aanraakscherm (`pointer: coarse`), 1280 een muis.

| bestand | wat |
|---|---|
| `menu-390-*.png` | het menu open op een telefoon; de kopknop is 32 hoog (was 44) |
| `menu-1280-*.png` | het menu als kolom naast de pagina |
| `instellingen-390-*.png` / `instellingen-1280-*.png` | Instellingen met het menu; de rijen van de lijst volgen `raakminimum()` |

Gemeten hoogtes (px): kopknop 390 = 32 (de ondergrens bindt); menu-tabs 35 op beide breedtes, bepaald door padding en tekst en dus boven de ondergrens. Met een muis is er geen minimum.

Gerenderd met de echte `Taakbalk` en het echte `Instellingenscherm` via react-native-web. Nagemaakt: `expo-router` (pad `/instellingen`) en `@/modules/auth` (een vast profiel). Daardoor staat in het paneel Tijdzone de ruwe tekst `{zone}`: dat is een gevolg van de nagebootste `userClock`, geen bevinding van dit issue. De harnas is niet gecommit.
