# Afdrukken van App installeren — QS8-915

Gemaakt op 14-12-2026 van tak `quintenstrijdonk/qs8-915-app-installeren-zichtbaar-maken`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker.

| bestand | toestand |
|---|---|
| `1-android-knop-*.png` | Android Chrome, de browser doet een aanbod: knop *App installeren* |
| `2-iphone-banner-*.png` | iPhone Safari: de eenmalige uitleg op Vandaag, met sluitknop |
| `3-iphone-onderdeel-*.png` | iPhone Safari: het onderdeel in Instellingen (dezelfde uitleg, vast te vinden) |
| `4-chrome-desktop-knop-*.png` | Chrome op een computer met aanbod: dezelfde knop |

De toestand "geen aanbod" staat er niet bij: de tekst is na de review herschreven en niet opnieuw afgedrukt.

Gerenderd met de echte `InstallerenPaneel` en `Beginschermbanner` via react-native-web, met de user-agent per toestand en een nagemaakt `beforeinstallprompt`-event (`prompt()` en `userChoice`) voor de knop. De harnas is niet gecommit.

Wat de afdrukken **niet** zijn: de volledige Instellingenpagina. Het paneel staat los, met de titel en uitleg van het onderdeel erboven; de lijst links op 1280 px en de kop van de pagina ontbreken. Het kruis in de sluitknop is een nagetekend kruis (SVG): het echte pictogram uit `@expo/vector-icons` bundelt niet in deze harnas. De knop zelf is de echte `Pictogramknop`.

Bijgewerkt na de merge van #933: kop en uitleg staan nu in `Sectie` (de kop springt in, zoals de grendel in `geen-eigen-inspringing` eist) en de banner heeft de sluitknop met tekst onder de uitleg in plaats van rechts naast de kop.
