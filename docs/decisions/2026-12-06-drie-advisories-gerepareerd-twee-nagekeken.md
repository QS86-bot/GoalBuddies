# Drie advisories gerepareerd binnen hun bereik, twee nagekeken — 06-12-2026 (QS8-821)

**Beslist door:** een bouwsessie, onder *Beslisbevoegdheid*. Geen commitment device, kost geen geld en is niet onomkeerbaar: de lockfile gaat met `git revert` terug. Raakt geen auth, RLS, punten of groepsoppervlak.

## Het probleem

`npm run audit:controle` was op 06-12-2026 rood op `main`, zonder dat een commit iets veranderd had. Het npm-register had nieuwe advisories:

- **nieuw:** `cross-spawn` (critical), `terser` (moderate), `ws` (high);
- **gewijzigd:** `glob`, `minimatch`, `node-forge`.

## Per pakket

De volgorde van de afweging staat in het issue: eerst een update binnen dezelfde major, dan een `overrides`-regel, dan een rij in `NAGEKEKEN`.

| Pakket | Waar het zit (`npm ls --omit=dev`) | Kwetsbare route bereikbaar? | Oplossing |
|---|---|---|---|
| `cross-spawn` | `expo-notifications > @expo/image-utils > @expo/spawn-async` en `@expo/cli > @react-native/dev-middleware > @react-native/debugger-shell` | Nee. De drie advisories gaan over het starten van `.bat`/`.cmd`-bestanden op **Windows** met argumenten van buiten. Dit is CLI-tooling van Expo, geen app-code. | **Update binnen de major:** 7.0.6 → 7.1.2 (ouders vragen `^7.0.6`). |
| `terser` | `expo > @expo/metro > metro-minify-terser` | Nee. Het lek gaat over `sourcesContent` uit een invoer-sourcemap die in de uitvoer belandt. Terser is de minifier van de bouw en draait niet in de app. | **Update binnen de major:** 5.50.0 → 5.51.4 (ouder vraagt `^5.15.0`). |
| `ws` | `@expo/cli` (8.x), `metro`, `@react-native/dev-middleware`, `react-devtools-core` en `react-native` (7.x) | Nee in productie. De DoS via automatische pong-antwoorden raakt een websocket-server of -client die met een kwaadwillende peer praat. Dat zijn hier de dev-server en de debugger. | **Update binnen de major:** 8.21.3 → 8.23.1 en 7.5.13 → 7.5.14 (ouders vragen `^8.12.1`, `^7.5.10` en `^7`). |
| `node-forge` | `expo > @expo/cli` en `@expo/code-signing-certificates` | Nee. Nul imports in `src/`, `app/`, `supabase/functions/` en `scripts/`. | **Update binnen de major:** 1.4.0 → 1.4.4 (ouders vragen `^1.3.3`). Alle 22 advisories vallen weg, en de rij gaat uit `NAGEKEKEN`. |
| `glob` | `expo > @expo/cli`, `@expo/config`, `@expo/config-plugins`, `@expo/fingerprint`, `@expo/metro-config` | Nee. De twee resterende advisories gaan over `ignore`-patronen. Expo's bouwtooling vult die uit de eigen repo en de Expo-configuratie, niet uit invoer van buiten. | **Update binnen de major:** 13.0.6 → 13.0.7 repareert 1250742. **NAGEKEKEN** voor 1250818 en 1251594: zie hieronder. |
| `minimatch` | `expo > @expo/fingerprint` en `glob` | Nee. 1251034 raakt alleen wie `minimatch.escape()` aanroept op invoer van buiten. Eigen code gebruikt `minimatch` nergens. | **NAGEKEKEN**: zie hieronder. |

Alle updates zijn gedaan met `npm update cross-spawn terser ws node-forge glob`. Die blijft binnen het bereik dat de ouders vragen. De lockfile-diff raakt alleen die pakketten: negen versieregels, geen toevoegingen en geen verwijderingen. Er is geen `npm audit fix` en geen `--force` gebruikt.

## Waarom geen override voor `glob` en `minimatch`

- **`glob`**: 1250818 en 1251594 hebben geen 13.x-reparatie. De eerste vaste versie is 14.0.6, en alle vijf de ouders vragen `^13.0.0`. Een `overrides`-regel naar 14 is een **major-upgrade onder die ouders**, en dat mag niet zonder voorleggen.
- **`minimatch`**: 10.2.6 is de laatste 10.x-versie. De eerste vaste versie is 11.0.8, een major onder `^10.2.2`. Zelfde reden.

📏 npm noemt `glob` `fixAvailable: true` ("gratis"). Dat klopt, maar de reparatie is niet klein. `npm audit fix --omit=dev --dry-run` doet 143 toevoegingen, 36 verwijderingen en 105 wijzigingen, want `@expo/cli` 57.0.34 vraagt `glob ^14.0.3`. Dat is een **Expo-patch binnen SDK 57**, en geen reparatie van één pakket. Zo'n patch raakt de app zelf en hoort in een eigen issue met een eigen test. Dezelfde afweging staat al bij `compression` (QS8-648) en `uuid` (QS8-669).

## Gemeten

- **Bundel:** een verse `npm run build` met dummy-`EXPO_PUBLIC_*`-waarden geeft `dist/` van 6,0 MB met twee JS-bestanden. **Nul** treffers op de markers `nocase option contradicts provided scurry option` en `cannot ignore child matches, ignore lacks add() method.` (glob), en op `string part in extglob AST??` en `pattern is too long` (minimatch). Daartegenover staan **316** treffers op de controlegrep `supabase` en **1** op `react-native-web`.
- **Imports:** nul `import`/`require` van `glob`, `minimatch`, `node-forge`, `ws`, `cross-spawn` of `terser` in `src/`, `app/`, `supabase/functions/` en `scripts/`.
- **Register:** `npm run audit:controle` meldt 11 kwetsbare wortels, allemaal nagekeken, waarvan 1 in de webbundel (`decode-uri-component`, ongewijzigd).

## Aanname

- De bereikbaarheid van de route is **beredeneerd** uit de beschrijving van de advisories en uit wie het pakket aanroept. Er is geen exploit gedraaid.
- Dat de nieuwe patchversies van `ws`, `terser` en `cross-spawn` de dev-server en de bouw niet breken, is gemeten met de bouw hierboven en met `npm run poort`. `expo start` met een echt toestel is niet gedraaid.

## Wanneer dit terugkomt

- **`glob`**: zodra de Expo-patch landt. Dan valt de rij weg en meldt de controle dat. Hij komt ook terug als een eigen script `glob` gaat gebruiken met een `ignore` uit invoer van buiten.
- **`minimatch`**: zodra Expo een `minimatch` ≥11.0.8 meeneemt, of eigen code `minimatch` gaat gebruiken.
