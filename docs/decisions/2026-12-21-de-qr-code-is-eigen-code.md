# De QR-code van de deelkaart is eigen code, niet een dependency

Datum: 22-12-2026. Issue: QS8-931 (functie 4 van QS8-923). Geen migratie.

## Besluit

De deelkaart toont een QR-code naar de bestaande uitnodigingslink. De encoder staat in `src/shared/qr/qr.ts` (circa 300 regels,
puur TypeScript) en er komt **geen nieuwe dependency** bij. Het tekenen gebeurt met `react-native-svg`, dat al in
`package.json` staat; op het web wordt de afbeelding rechtstreeks op een canvas getekend.

## Waarom niet een bibliotheek

Een link is circa 60 bytes. We hebben één modus (bytes), één niveau (M) en versie 1 t/m 10 nodig. Een bibliotheek brengt
kanji-, numerieke en alfanumerieke modi, ASCII-uitvoer en een eigen canvaspad mee die we nooit aanroepen, plus een
onderhoudsplicht (CLAUDE.md: een dependency is een afweging met verantwoording). De kleinste kandidaat, `qrcode-generator`,
is klein, maar zijn standaard stringcodering is ISO-8859-1 in plaats van UTF-8, en zijn strafregel laat de
zoekerpatroon-controle weg. Eigen code is dan geen extra risico, mits de uitvoer onafhankelijk is geijkt.

## Hoe het geijkt is (gemeten, 21-12-2026)

1. **Tegen een referentie-implementatie.** `qrcode-generator@1.4.4`, buiten de repo geïnstalleerd, voor 74 lengtes tussen 1 en
   213 bytes: de matrix van de referentie is steeds exact één van de acht gemaskeerde varianten van onze encoder. Daarmee
   kloppen gegevensbits, foutcorrectie, format- en versie-informatie. Twee referentiematrices staan als fixture in
   `src/shared/qr/qr.referentie.ts`; de herkomst staat in de kop.
2. **Met een echte decoder.** `jsQR@1.4.0`, buiten de repo, las 63 matrices terug (links van 18 tot 150 tekens en
   UTF-8-teksten met `é` en het euroteken) naar exact de invoer. Een decoder zit bewust niet in de repo.
3. **Mutaties met de hand.** Elke grendel is gebroken en de test die omviel is gecontroleerd: generatorpolynoom, niveau L in
   plaats van M, een verkeerd masker, versie-informatie weglaten, afkappen in plaats van `null`.

⚠️ **Wat niet geijkt is:** het scannen met een telefoon. Dat is een aanname tot iemand het met twee toestellen doet.

⚠️ **Maskerkeuze.** Onze encoder volgt de strafregels van de norm (vier regels). De referentie slaat de vierde over en kiest
soms een ander masker; beide zijn geldig en elke decoder leest elk masker. De test eist dus een exacte treffer op één van
de acht, niet op het gekozen masker.

## Wat de kaart is, en wat niet

- Een staande kaart met de groepsnaam, de QR en "Doe mee". Alleen in het beheer van de groep, achter de bestaande
  linkkaart; geen nieuwe route en geen nieuwe weg naar binnen. De link komt uit `deelbareKaart()`, dat via
  `deelbareUitnodiging()` loopt: een gesloten link geeft geen kaart.
- Geen ledennamen, aantallen of standen (domeinregel 7); rij 70 in `002-domeinregel7-oppervlakken.md`.
- ⚠️ **Web bewaart een PNG** (delen als bestand waar de browser dat toestaat, anders een download). **Native** toont de
  kaart en vraagt om een schermafbeelding, en de bestaande deelknop deelt de tekst met de link. Een bestand op native vraagt
  `react-native-view-shot` en `expo-sharing` of `expo-file-system`: dat is een dependency-afweging en een vervolg
  (aanname, niet gemeten op een toestel).
- Past een tekst niet in versie 10 (213 bytes), dan geeft `maakQr()` `null` en toont de kaart geen code. Een afgekapte link
  zou stil een andere link zijn.
- De kleuren zijn vast (`deelkaartKleuren`): een QR scant alleen donker op licht, in elk uiterlijk.

## Voor de engineer in november

Toets de encoder en de fixture, en scan de kaart met twee telefoons. Besluit onder grens 1 is dit niet: er wordt niets
beloofd of in rekening gebracht.
