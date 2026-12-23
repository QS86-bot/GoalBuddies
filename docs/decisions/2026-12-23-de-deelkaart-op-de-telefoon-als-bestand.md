# De deelkaart op de telefoon als bestand (QS8-953)

Besluit van Quinten, 22-12-2026: op iOS en Android wordt de deelkaart als PNG gedeeld via het deelvenster van het systeem.

## Hoe

`deelkaart-delen.native.ts` legt de kaart vast zoals hij op het scherm staat (`captureRef`) en geeft het tijdelijke bestand aan `shareAsync`. Metro kiest dat bestand alleen op de telefoon; `deelkaart-delen.ts` is de lege helft, zodat de twee pakketten niet in de webbundel komen. Het web houdt `deelkaart-web.ts`.

De kaart komt alleen op het scherm als `deelbareKaart()` hem geeft, dus de voorwaarden zijn die van de tekstdeling.

## Wat de gebruiker ziet

Besluit van Quinten, 23-12-2026 (via orchestrator B): de knop heet "Deel als afbeelding" en de regel over de schermafbeelding vervalt; na het delen komt geen bevestiging, omdat het deelvenster niet meldt of er echt gedeeld is; bij een mislukking staat er "Delen lukt hier niet. Maak een schermafbeelding". Ook de twee pakketten en de nieuwe native build zijn akkoord. Er is geen afdruk: de wijziging is alleen op de telefoon zichtbaar en die is hier niet na te bootsen.

## De twee dependencies

| | `react-native-view-shot` | `expo-sharing` |
|---|---|---|
| Versie | 5.1.0 (de versie die Expo SDK 57 voorschrijft) | 57.0.12 |
| Licentie | MIT | MIT |
| Onderhoud | `gre/react-native-view-shot`; 5.1.0 van mei 2026, nieuwste 6.4.1 van december 2026 | onderdeel van de Expo-monorepo |
| Uitgepakt | 2,9 MB (inclusief voorbeeld- en testbestanden) | 0,3 MB |
| Meegekomen | `html2canvas` 1.4.1 (MIT, 3,4 MB; alleen voor hun webhelft) met `css-line-break`, `text-segmentation`, `utrie`, `base64-arraybuffer` | niets nieuws |

`expo-sharing` staat exact op 57.0.12. De nieuwste 57.0.x vraagt een nieuwere `@expo/config-plugins` en trekt daarmee de Expo-boom mee omhoog, wat de nagekeken uitslag van `audit:controle` verlegt. Met deze versies blijft die controle groen.

`expo install` werkte in de bouwsessie niet (api.expo.dev is geblokkeerd); de versies komen uit `node_modules/expo/bundledNativeModules.json`.

## Gemeten

De webbouw (`npm run build`) bevat geen `html2canvas`, `RNViewShot` of `ExpoSharing`.

## Aannames, niet gemeten

- Op een toestel of simulator is niets gedraaid. Dat de PNG er goed uitziet en dat het deelvenster opent, is niet gezien.
- Beide pakketten hebben native code: er is een nieuwe native build nodig.
