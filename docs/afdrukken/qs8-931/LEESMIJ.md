# Afdrukken van de staande deelkaart — QS8-931

Gemaakt op 22-12-2026 op de tak `quintenstrijdonk/qs8-931-groep-delen-met-een-staande-kaart`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker (systeemvoorkeur). Groep "Ochtendploeg Noord", open link.

| bestand | wat |
|---|---|
| `deelkaart-*-licht.png`, `deelkaart-*-donker.png` | de uitnodigingskaart in het groepsbeheer, uitgeklapt: de knop, de kaart (naam, QR, "Doe mee"), "Bewaar als afbeelding" en de uitleg |

Gerenderd met het echte `Deelkaart`-component via react-native-web en de echte `react-native-svg`. De kaart blijft in beide standen wit met donkere inkt: een QR scant alleen donker op licht. Pictogrammen in knoppen zijn in dit harnas een lege plek; dat is het harnas en niet de app. De harnas is niet gecommit. Niet gemeten: scannen met een telefoon, en het opslaan van de PNG (canvas) in een echte browser; de PNG-route is getest op de tekstbreking, niet op een toestel.
