# plist nagekeken, en één glob-advisory ingetrokken

**Datum:** 22-12-2026
**Issue:** QS8-943 (gevonden bij de poort van PR #940)
**Gewijzigd:** alleen `NAGEKEKEN` in `scripts/audit-controle.mjs`. Geen `package.json`, geen lockfile, geen
migratie.

## Wat er gebeurde

Op 22-12-2026 werd `audit:controle` rood zonder dat de code veranderd was. `main` was groen om 05:58 UTC
(547ec547). De oorzaak lag bij het register van npm:

* `plist` (high) kwam erbij en stond niet in `NAGEKEKEN`;
* bij `glob` waren de advisories veranderd: 1250818 en 1251594 werden 1250818.

De controle draait in CI, dus elke PR werd rood.

## plist: nagekeken, niet bijgewerkt

| Vraag | Antwoord (gemeten 22-12-2026) |
|---|---|
| Advisory | 1253785, GHSA-rwwr-mcmf-whxp, `<5.0.1`: onbegrensde recursie in de parser |
| Pad | `expo > @expo/config-plugins@57.0.8 > xcode@3.0.1 > simple-plist@1.3.1 > plist@3.1.1`, en alleen daar (`npm ls plist --all`) |
| Runtime of build | Build: prebuild-tooling die de eigen Xcode-projectbestanden leest. Nul imports in `src/`, `app/`, `supabase/functions/` en `scripts/` |
| In de bundel | Nee. Verse `npm run build` met dummy-EXPO_PUBLIC-waarden (dist/ van 6,1 MB, twee JS-bestanden): **0** treffers op `malformed document. First element should be <plist>` en **0** op `Invalid PLIST tag`, tegen **327** op de controlegrep `supabase` |
| Veilige versie | 5.0.1 en later. Dat is een ESM-only major (`type: module`) |

**Waarom geen `overrides`.** `simple-plist` laadt `plist@^3.0.5` met `require`. Een override naar 5.x haalt de
API onder dat pakket weg. Dat is dezelfde afweging als bij `css-what`
(`docs/decisions/2026-12-10-css-what-nagekeken-geen-override-naar-een-esm-major.md`).

**Waarom geen `npm audit fix`.** npm meldt `fixAvailable: true`, maar dat is hier geen reparatie.
`npm audit fix --omit=dev --dry-run` doet 142 toevoegingen, 36 verwijderingen en 109 wijzigingen. Daaronder
vallen `expo` 57.0.13 → 57.0.34, `xcode` 3.0.1 → 4.0.0 en `simple-plist` → 1.4.0. 📏 En `simple-plist@1.4.0`
vraagt nog steeds `plist@^3.0.5`. De Expo-patch lost de advisory dus niet op, en hij is te groot voor een issue
dat CI moet vrijmaken. Hetzelfde is bij `glob` al eerder afgewogen (QS8-821).

**Wordt zwaarder als:** eigen code of een geplande taak een plist uit invoer van buiten gaat parsen, of als de
bundel de marker toch gaat bevatten. De rij valt weg zodra `simple-plist` of `xcode` een `plist` ≥5.0.1 meeneemt,
en dat meldt de controle zelf.

## glob: één advisory ingetrokken

npm meldt 1251594 niet meer. Alleen 1250818 staat er nog, met `>=13.0.5 <=14.0.5`. Aan de boom is niets
veranderd: `glob@13.0.7` hangt onder dezelfde vijf ouders. Dezelfde verse bouw geeft **0** treffers op de marker
uit de rij. Het register volgt npm: de rij draagt nu `[1250818]`.

⚠️ **Dit is geen verzwakking van de controle.** De controle meldt elke verandering in de verzameling advisories,
in beide richtingen. Een advisory die verdwijnt is ook een verandering, en die is hier nagelopen voordat het
register volgde. Komt 1251594 terug, dan wordt de controle weer rood. Zo ging het ook met `image-size` op
24-09-2026.

## Wat níet gedaan is

* Geen wijziging aan `package.json` of de lockfile.
* Geen wijziging aan de logica van de controle. Alleen het register is bijgewerkt.
