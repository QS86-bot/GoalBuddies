# Een kleinere typeschaal op de computer — QS8-921

**Datum:** 30-12-2026
**Besluit:** Quinten, 30-12-2026, via MC bij Orchestrator B: **optie K.**
**Bouw:** deze sessie, op `quintenstrijdonk/qs8-921-lettergroottes-op-pc-en-laptop-na`.

## Aanleiding

Quinten vond de letters op een pc of laptop groot (16-12). Sinds K50 (QS8-1064, 24-12) was de typeschaal
34/26/20/17/15/13 met kapitaal 12, op de computer dezelfde als op het toestel. De Status Tracker gebruikt 14 voor tekst
en 12–13 voor knoppen. Hij koos uit drie proefbeelden op 1280 × 800 (B donker en C-baai licht, Vandaag, Doelen, Groep en
To-do): A zoals nu, M (16/14, 32/24/19) en K.

## Het besluit

| maat | toestel (K50, ongewijzigd) | computer (K) |
|---|---|---|
| titel | 34 | 30 |
| kop | 26 | 23 |
| sectie | 20 | 18 |
| tekst | 17 | 15 |
| knop | 15 | 13 |
| label | 13 | 13 |
| kapitaal | 12 | 12 |

- **Wanneer de computer:** met een muis (`pointer` niet `coarse`, en niet native) **én** vanaf `BREED_VANAF` (900),
  dezelfde grens als de menukolom links. Beide voorwaarden, niet één.
- **Op een aanraakscherm nooit kleiner dan 12**, en in de praktijk nooit de desktopschaal: een tablet van 1280 breed
  houdt K50.
- **Eén bron:** `typeschaal` en `typeschaalDesktop` staan allebei in `src/shared/theme/tokens.ts`.

## Hoe het gebouwd is

- `typeschaalVorm(breedte, platform, grofteWijzer)` in `src/shared/ui/typeschaal-vorm.ts` beslist, zonder
  `react-native`, zodat elk geval los te toetsen is. `useTypeschaal()` in `src/shared/ui/useTypeschaal.ts` leest breedte,
  platform en wijzer in een component.
- De componenten die een krimpende maat tonen lezen hem uit de hook: `Text.tsx` (Heading, Subheading, Body, Caption,
  Reeksgetal), `Field`, `Keuzelijst`, `Meerkeuzelijst`, `Taakbalk` (het label in de kolom), `Button`, `Choice`,
  `Pictogramknop`, `RootVangnet`, `Schakelregel` en de voorvertoning van het scherm Uiterlijk. De `StyleSheet` houdt
  alleen het gewicht; de maat komt in het component.
- `knopmaatVoor(schaal)` in `src/shared/theme/knop.ts` geeft de knopmaat bij een schaal.

## Wat deze sessie zelf koos (aannames, geen besluit van Quinten)

1. **De regelhoogtes op de computer**: 36/28/24/22/18 bij 30/23/18/15/13, dezelfde verhouding als op het toestel,
   afgerond op een even getal. De proefbeelden noemden alleen de lettergroottes.
2. **Een knop houdt zijn regelhoogte van 20.** Alleen de letter wordt 13. Zo blijft een tekstknop 30 hoog, even hoog als
   een symboolknop (`GLYPHGROOTTE + 12`) en een veld van één regel; met 18 zou een rij met beide aan de onderrand
   uiteenlopen. Een link (de maat `label`) verandert niet.
3. **Een invoerveld houdt zijn regelhoogte van 24** (`VELD_REGELHOOGTE`, `VELD_EEN_REGEL` = 32). Alleen de letter wordt
   15. Om dezelfde reden als 2: de microfoonknop naast een veld is precies zo hoog.
4. **De schakelaar naast een regel krimpt mee**: `eersteRegelHoogte(stijl, schaal)` geeft op de computer 22 voor
   `body`, zodat de schakelaar op de eerste regel blijft staan.
5. **`cijfer` (20/26/34) verandert niet.** Dat zijn tellers en grote getallen, geen tekst, en het besluit noemt ze niet.
   Wil Quinten ze ook kleiner op de computer, dan is dat één regel in de tokens en een rij in de test.
6. **Twee letterlijke maten volgen de schaal met reden niet**: de deelkaart (een plaatje van vaste grootte dat gedeeld
   wordt) en de emoji op de prestatiekaart (een beeld, geen tekst). Ze staan in het register `VASTE_MATEN` van de test.
7. **De wijzer wordt per render gelezen, niet beluisterd.** Wie een muis aan een tablet koppelt, ziet de andere schaal pas
   bij de volgende render. De breedte volgt het venster wel direct.

## De grendel

`tests/beloftes/een-typeschaal.test.ts`, uitgebreid en per grendel met de hand geijkt (de mutaties staan in de kop):

- de desktopschaal is precies K, en het toestel blijft K50;
- een muis vanaf 900 krijgt hem, een aanraakscherm en native nooit, hoe breed ook;
- geen schaal komt onder `TEKST_MINIMUM`;
- geen component leest `typeschaal.tekst`, `.knop`, `.kop`, `.sectie`, `.titel` of `knopmaat.*.fontSize` rechtstreeks
  (een regelhoogte en de maat `label` mogen, die zijn op beide schalen gelijk);
- een letterlijke maat die op de computer zou moeten krimpen staat in `VASTE_MATEN`, met een reden.

`src/shared/ui/schakelaar-vorm.test.ts` legt de schakelaar op beide schalen naast de maat die `Text.tsx` leest.

## Wat niet gemeten is

Afgedrukt op 1280 en 390 in Chromium (`docs/afdrukken/qs8-921/`). Op 390 is de na-set pixel voor pixel gelijk aan de
vóór-set. Een echte tablet, Safari, Firefox en native zijn niet bekeken; dat die de schaal van het toestel houden, volgt uit
`typeschaalVorm()` en staat onder test, maar is niet op een toestel gezien.
