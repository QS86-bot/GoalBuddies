# Afdrukken van de schakelaar "goedkeuring door een buddy" en de goedkeuringsstroom — QS8-926 (B66)

Gemaakt op 22-12-2026 van tak `quintenstrijdonk/qs8-926-dr3-goedkeuren-optioneel-per-groep` (werkmap, nog niet gecommit). Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand (`<nr>-<toestand>-<breedte>-<licht\|donker>.png`) | toestand |
|---|---|
| `1-beheer-aan-*` | Groepsbeheer, goedkeuring aan, blad dicht |
| `2-beheer-aan-bevestiging-uitzetten-*` | na een tik op de schakelaar: `bevestiging.goedkeuring_uitzetten` |
| `3-beheer-uit-na-bevestigen-*` | na "Ja, zet het uit": de stand is teruggelezen, melding eronder |
| `4-beheer-uit-bevestiging-aanzetten-*` | goedkeuring uit, na een tik: `bevestiging.goedkeuring_aanzetten` |
| `5-beheer-vindbaar-vast-*` | vindbare groep: schakelaar uitgeschakeld met de reden |
| `6-stroom-telt-meteen-*` | na afronden in een groep zonder goedkeuring: viering, "zelf bevestigd" en "Telt meteen: ..." |
| `7-stroom-wacht-op-buddy-*` | na afronden in een groep mét goedkeuring: het bestaande "wacht op je buddy" |
| `8-stroom-zelf-bevestigd-stand-*` | dezelfde week bij een volgend bezoek: het label "zelf bevestigd", zonder de melding |

Samen 32 afdrukken.

## Wat dit is en niet is

De **echte** `GoedkeuringSchakelaar` en `WeekdoelKaart` (met `FloorCeiling`, `Viering`, `Bevestiging`), via een Vite-web-harnas met nepgegevens: geen database, geen routewacht, niet op een toestel. Het harnas staat buiten de repo en is niet gecommit; het zijn afdrukken voor een review en geen test.

- De groep, het antwoord van `zet_groepsgoedkeuring()` en de voltooiing (`completions.zelf_bevestigd`) zijn nagemaakt. Dat de database een week echt zelf bevestigt staat onder test in `tests/rls/zelf-bevestigen.test.ts`, niet hier.
- Pictogrammen zijn vervangen door een leeg kader en `Screen`, kop en terugknop ontbreken (zelfde reden als bij QS8-917). Alleen de relevante kaart is uitgesneden.
- In de afbeeldingen van de stroom staat "Vloer gehaald" ook als het plafond gekozen is: `WeekdoelKaart` geeft `FloorCeiling` altijd `achieved="none"`. Dat was al zo en is hier niet veranderd.
- De beheerkaarten staan in het echte scherm onder de zichtbaarheid en het klassement.

## Wat afwijkt van de opdracht

- De viering na een week die meteen telt zei "Een buddy heeft je week goedgekeurd". Dat is hier onwaar, dus er is een eigen viering (`viering.zelfbevestigd.*`) bijgekomen.
- De bevestiging bij uitzetten noemt straf en weekbelofte anders dan in de opdracht: de backend (0367) staat geen straf of belofte toe in een groep zonder goedkeuring en weigert het uitzetten zolang er een loopt.
