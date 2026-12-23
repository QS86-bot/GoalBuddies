# Afdrukken van de zin bij een niet-bevestigd gezondheidsdoel: QS8-962, 0427

Gemaakt op 23-12-2026 voor de tekstkeuze door Quinten. Elk bestand heeft vier kolommen: uiterlijk B donker, B licht,
C-baai donker en C-baai licht. Breedte 390, schaal 2, Chromium, tot 256 kleuren teruggebracht.

Het harnas is een los blok met de echte `DeelVooraf` uit `src/schermen/vandaag/WeekDelen.tsx`, onder de echte
`ThemeProvider` en react-native-web. De groepen en het doel zijn verzonnen, en het afdrukscript is niet gecommit. De sleutel
`delen.niet_bevestigd` staat onder test in `tests/beloftes/het-vandaag-scherm-houdt-zijn-teksten.test.ts`.

| Bestand | Wat je ziet |
|---|---|
| `twee-groepen-nl.png`, `twee-groepen-en.png` | Een gezondheidsdoel in twee groepen: "Hardloopclub" is bevestigd (de schakelaars en de bestaande zin over gezondheid), "Familie" niet (de nieuwe zin) |
| `alleen-onbevestigd-nl.png`, `alleen-onbevestigd-en.png` | Alleen een groep die niet bevestigd is: geen schakelaars, alleen de nieuwe zin |

⚠️ **Wat Quinten kan beoordelen:** in de eerste afdruk begint de nieuwe zin met dezelfde woorden als de zin bovenaan
("Dit doel gaat over je gezondheid of een verslaving."). Wie dat dubbel vindt, kiest een kortere versie, bijvoorbeeld
"Wil je met Familie delen, bevestig dan eerst op de pagina van het doel dat Familie het mag zien." Dan valt bij
`alleen-onbevestigd` wel de reden weg.

Niet afgedrukt: het paneel achteraf (`DeelLater`; daar staat dezelfde zin op dezelfde plek), iOS en Android.
