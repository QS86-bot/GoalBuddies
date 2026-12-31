# ws gepatcht, glob en uuid nagekeken

**Datum:** 31-12-2026
**Issue:** QS8-1102 (gevonden bij de poort van QS8-1100)
**Gewijzigd:** vijf `ws`-regels in `package-lock.json` en `NAGEKEKEN` in `scripts/audit-controle.mjs`. Geen
`package.json`, geen `overrides`, geen migratie.

## Wat er gebeurde

Op 31-12-2026 werd `audit:controle` rood terwijl de lockfile gelijk was aan `main`. `main` was er dus ook rood
op. De oorzaak lag bij het register van npm:

* `ws` (high) kwam erbij en stond niet in `NAGEKEKEN`;
* bij `glob` kwamen er twee advisories bij, en npm noemde de reparatie voortaan `brekend`;
* bij `uuid` noemde npm de reparatie voortaan `brekend`.

## ws: gerepareerd met een patch binnen het bereik

| Vraag | Antwoord (gemeten 31-12-2026) |
|---|---|
| Advisories | 1255200/1255201 (geheugen vasthouden), 1255213/1255214 (TypeError bij het parsen van frames), 1255226/1255227 (decompressie loopt door na de limiet), 1255230/1255231 (event loop blokkeert). Alle DoS, in 7.x tot 7.5.16 en in 8.x tot 8.23.4 |
| Pad | `ws@7.5.14` onder `@react-native/dev-middleware`, `metro`, `react-devtools-core` en `react-native`, en `ws@8.23.1` onder `@expo/cli` (`npm ls ws --all`) |
| Runtime of build | Dev-server, Metro en devtools: Node-tooling. `ws` is een Node-pakket en draait niet in de webbundel of de app |
| Bereik van de ouders | `^7.5.10`, `^7` en `^8.12.1` |
| Wat er gedaan is | `npm update ws`: 7.5.14 naar 7.5.16 en 8.23.1 naar 8.23.4. Vijf lockfile-ingangen, verder niets |

**Waarom geen register-rij.** De reparatie past binnen het bereik dat de ouders zelf vragen, het zijn
patchversies, en er verandert geen ander pakket. Na de update meldt `npm audit --omit=dev` `ws` niet meer. Er
is geen major geraakt, dus er hoefde niets voorgelegd te worden.

## glob: nagekeken, niet bijgewerkt

| Vraag | Antwoord (gemeten 31-12-2026) |
|---|---|
| Nieuwe advisories | 1255212 (`includeChildMatches:false`-ignorepatroon uit een niet-ge-escapete mapnaam, `>=10.4.0 <=15.0.4`) en 1255221 (omzeiling van `childrenIgnored()` bij letterlijke padprefixen, `>=9.2.0 <15.0.14`). 1250818 staat er nog |
| Pad | `glob@13.0.7` onder dezelfde vijf Expo-ouders, die allemaal `^13.0.0` vragen. Boom ongewijzigd |
| Veilige versie | 15.0.14. 13.0.7 is de laatste 13.x, dus binnen het bereik is er niets te halen |
| Reparatie volgens npm | `brekend`: `expo@52.0.49`, een downgrade van vijf majors. Dat is geen reparatie |
| In de bundel | Nee. Verse `npm run build` met dummy-EXPO_PUBLIC-waarden (dist/ van 7,1 MB): **0** treffers op `nocase option contradicts provided scurry option` en **0** op `cannot ignore child matches, ignore lacks add() method.`, tegen **403** op de controlegrep `supabase` |

**Waarom geen `overrides`.** Een override naar 15 is twee majors onder vijf ouders die `^13` vragen. Alle drie
de advisories gaan over `ignore`-patronen in bouwtooling die patronen uit de eigen repo leest. Het risico van
de override is groter dan dat van de advisory.

## uuid: nagekeken, en de oude meting klopte niet

| Vraag | Antwoord (gemeten 31-12-2026) |
|---|---|
| Advisory | 1119441, ongewijzigd: geen grenscontrole op `buf` in v3/v5/v6, `<11.1.1` |
| Pad | `expo > @expo/config-plugins > xcode@3.0.1 > uuid@7.0.3`, ongewijzigd |
| Reparatie volgens npm | `brekend` (`expo@52.0.49`). Eerder `gratis`; de boom is niet veranderd |
| In de bundel | Nee, en nu echt gemeten (zie hieronder) |

⚠️⚠️ **De marker die er stond kon nooit raken.** `stringify.unsafe` is een bestandsnaam uit uuid 8.x en later.
`node_modules/uuid` is 7.0.3 en heeft dat bestand niet. De "nul treffers" van 05-11-2026 bewees dus niets. De
marker is nu de foutmelding van v1 uit uuid@7.0.3 zelf, `Can't create more than 10M uuids/sec`. Die staat
niet in `expo-modules-core`. Verse bouw: **0** treffers.

⚠️ **Wat er wél in de bundel staat.** De v3/v5-foutmelding `namespace must be uuid string or an Array of 16
byte values` staat één keer in `dist/`. Die komt uit Expo's eigen port, `expo-modules-core/src/uuid/lib/v35.ts`,
en niet uit het npm-pakket. npm telt die port niet als `uuid`. Eigen code roept hem niet aan: `src/`, `app/` en
`supabase/functions/` gebruiken alleen `crypto.randomUUID()`.

## Aanname

* Dat de port in `expo-modules-core` dezelfde `buf`-fout heeft, is niet uitgezocht. Hij wordt niet aangeroepen
  door eigen code, en een aanroep met `buf` van buiten de app is er niet.
* Dat `ws` niet in de app draait, volgt uit het pad (dev-server en devtools). De bundel is er niet op gegrept,
  want na de patch staat `ws` niet meer in de audit.

## Wordt zwaarder als

* **glob:** eigen code `glob` gaat gebruiken met een `ignore` of een mapnaam uit invoer van buiten.
* **uuid:** eigen code de uuid v3/v5 van Expo met een `buf`-argument gaat aanroepen, of de v1-marker opduikt
  in `dist/`.
