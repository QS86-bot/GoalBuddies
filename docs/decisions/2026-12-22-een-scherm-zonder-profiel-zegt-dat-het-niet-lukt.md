# Een scherm zonder profiel zegt dat het niet lukt, en na vijftien seconden

Datum: 22-12-2026. Issue: QS8-950, vervolg op QS8-940. Geen migratie.

## Wat er misging

Laadde het profiel niet, dan bleef Vandaag voorgoed half geladen: lege dagrondjes, "Nog geen weekdoelen" en een spinner
zonder einde. Er was geen fout en geen herlaadknop, en "Nog geen weekdoelen" was niet waar.

Twee oorzaken, los van elkaar:

1. **Niemand las de fout van `useProfiel()`.** `useAsync(profiel ? … : null)` blijft terecht laden zolang zijn invoer er
   niet is. Mislukt het profiel, dan komt die invoer nooit.
2. **Een timeout werd drie keer herhaald.** `AbortSignal.timeout()` breekt af met een `TimeoutError`, en postgrest-js
   (2.112.3) ziet alleen `AbortError` als definitief. Een GET zonder antwoord duurde daardoor 4 × 15 s plus 1, 2 en 4 s
   wachten: 67 seconden, terwijl `src/lib/supabase.ts` vijftien belooft. Dat gold voor **elke** leesactie in de app.

## Wat we doen

- **`MetProfiel`** (`src/schermen/profiel/`) geeft laden, fout en leeg zolang er geen profiel is. Staat er een profiel, dan
  blijft de inhoud staan, ook als een herlaadronde mislukt: een half ingevuld formulier mag daar niet van verdwijnen.
- **De herlaadknop zet het profiel weer op laden** als er nog geen is. Anders blijft de fout staan en lijkt de knop dood.
- **`fetchMetTimeout()` maakt van een verlopen timeout een `AbortError`.** Een verbroken verbinding wordt nog wel herhaald.
  De toets leest het signaal en niet de naam van de fout: op iOS en Android vervangt Expo `fetch` en komt er een gewone fout
  terug. De eerste versie keek naar de naam en had daar dus niets gedaan (gevonden in review; uit de broncode van Expo en een
  nabootsing, niet op een toestel gemeten).

⚠️ Het laatste punt verandert gedrag buiten het profiel: elke hangende leesactie geeft nu na 15 s een fout in plaats van na
67 s. Dat is wat de code al beloofde. De prijs: wie na 15 s alsnog door een stille herhaling geholpen werd, drukt nu zelf op
de herlaadknop. Overwogen en afgevallen: `.retry(false)` alleen op het profiel. Dat laat elk ander scherm op 67 s staan en
neemt het profiel ook de herhaling bij een kort verbroken verbinding af.

Schrijfacties gaan hierdoor niet dubbel: postgrest-js herhaalt alleen GET, HEAD en OPTIONS, storage en functions herhalen
niets. Wie na een timeout zelf opnieuw drukt, kan wel dubbel schrijven; dat was al zo.

⚠️ Is het token verlopen en hangt ook de vernieuwing, dan duurt het nog steeds langer: auth-js herhaalt die zelf, buiten
`fetchMetTimeout()`. Berekend, niet gemeten: ongeveer 45 s.

## De schermen

| Scherm | Zonder profiel, eerst | Nu |
|---|---|---|
| Vandaag, Overzicht, Statistiek, Prestaties, Weekbelofte | spinner zonder einde | `MetProfiel` |
| Nieuw doel, Plan uit één zin, Weekstappen genereren | formulier waarvan de knop stil niets doet | `MetProfiel` |
| Vragenlijst | had al een foutstaat | dezelfde, via `MetProfiel` |
| Profiel, Instellingen, teamdoelen, onboarding | lezen de fout al | niets |
| Doel, Doelcoach, Groep, Lijst, Meldingen, chat, weekafsluiting | werken door met een terugval | niets |

Op `app/doel/[id].tsx` en `app/doel/samen.tsx` vallen losse onderdelen (kalender, buddyzoeker) stil weg zonder profiel. De rest
van die schermen werkt, dus dat is hier niet meegenomen.

## Getoetst

`tests/browser/profiel-mislukt.test.ts` op de echte webexport met een nagebootste Supabase: zeven schermen met het profiel op
500 (foutstaat, geen spinner, herlaadknop herstelt), Vandaag zonder antwoord, en Groep als tegenproef. De toets dekt
Weekstappen genereren en de Vragenlijst niet. `tests/beloftes/een-timeout-wordt-niet-herhaald.test.ts` toetst de naad met
postgrest-js.

Met de hand gebroken, 22-12-2026:

- `MetProfiel` laat altijd door (de oude toestand) → 8 van 9 browsertoetsen rood; alleen de tegenproef Groep groen.
- de vertaling naar `AbortError` weg → de naadtoets rood, en in de browser alleen "zonder antwoord".
- de toets op `fout.name === 'TimeoutError'` terug → alleen het Expo-geval in de naadtoets rood.
- de eigen `fetch` uit `supabase()` gehaald, of vijftien seconden zestig gemaakt → de naadtoets rood.
- een herlaadknop die niets doet → de zeven herstellende toetsen rood.
