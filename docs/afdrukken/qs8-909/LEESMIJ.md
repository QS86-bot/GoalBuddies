# Afdrukken van het menu en Instellingen op de raakmaat — QS8-909

Gemaakt op 14-12-2026 op tak `quintenstrijdonk/qs8-909-de-overgebleven-eigen-44s-naar-de` (vanaf `main` @ `ec46711a`). Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker. 390 is een aanraakscherm (`pointer: coarse`), 390-muis is dezelfde breedte met een muis (`pointer: fine`), 1280 een muis.

| bestand | wat |
|---|---|
| `menu-390-*.png` | het menu open op een telefoon; de kopknop is 39 hoog (was 44) |
| `menu-390-muis-*.png` | dezelfde smalle vorm met een muis: hier bindt geen ondergrens en houdt de padding de kopknop op hoogte (review-bevinding) |
| `menu-1280-*.png` | het menu als kolom naast de pagina |
| `instellingen-390-*.png` / `instellingen-1280-*.png` | Instellingen met het menu; de rijen van de lijst volgen `raakminimum()` |

Gemeten hoogtes (px): kopknop 39 op 390, met aanraking en met een muis (sinds de reviewfix draagt de knop zelf `paddingVertical`, dus de 32 bindt niet meer); menu-tabs 35 op beide breedtes, bepaald door padding en tekst en dus boven de ondergrens. Met een muis is er geen minimum.

Gerenderd met de echte `Taakbalk` en het echte `Instellingenscherm` via react-native-web. Nagemaakt: `expo-router` (pad `/instellingen`) en `@/modules/auth` (een vast profiel). Daardoor staat in het paneel Tijdzone de ruwe tekst `{zone}`: dat is een gevolg van de nagebootste `userClock`, geen bevinding van dit issue. De harnas is niet gecommit.
