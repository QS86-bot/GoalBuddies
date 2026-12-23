# Een hergebruikte knop houdt zijn oude onPress (QS8-1047)

**Datum:** 23-12-2026 · **Issue:** QS8-1047 · **Geen migratie**

## Wat er misging

`tests/render/gehaalde-mijlpaal-blijft.test.ts` viel om onder parallelle belasting. 📏 Bij 10 runs tegelijk op 4 kernen
werden alle 10 runs rood, met alle 40 gevallen op "Test timed out in 5000ms". Er zaten twee oorzaken onder.

1. **Het scherm, en dat is een echte fout.** `MijlpaalStatusknop` (`src/schermen/doel/MijlpaalStatus.tsx`) gaf
   "Gehaald" en "Toch niet gehaald" als hetzelfde `<Button>` op dezelfde plek. React hergebruikt dan de Pressable.
   react-native-web leest `onPress` uit `PressResponder._config`, en dat veld wordt pas in een passieve `useEffect`
   bijgewerkt. Een tik tussen de commit en dat effect voert de oude handler uit. 📏 In een rode run werd
   `zetMijlpaalStatus(m-2, …)` twee keer met `done` aangeroepen: de tik op "Toch niet gehaald" zette de mijlpaal dus
   opnieuw op gehaald.
2. **De test.** Elk geval deed `vi.resetModules()` en daarna `await import('app/doel/[id]')`. 📏 Bij zes runs tegelijk
   kostte die koude import ~4 s, en dat valt binnen de 5 s van het eerste geval. Viel dat geval om, dan was de import
   ook bij het volgende geval weer koud.

## Wat er veranderd is

- De twee knoppen hebben een eigen `key`. Daardoor maakt React een nieuwe knop, die vanaf de eerste render de juiste
  handler heeft.
- De test importeert het scherm statisch, ná `./scherm`. De import valt zo in het verzamelen, buiten de tijd van een
  geval. `resetModules` is weg: de mocks lezen hun staat op het moment van de aanroep.
- De timeout is niet verhoogd. Er is niets overgeslagen en niets in quarantaine gezet.

## IJking (met de hand, 23-12-2026)

| Teruggezet | Uitslag, 10 runs tegelijk |
|---|---|
| niets | 30 van 30 runs groen (3 rondes) |
| de `key`s weg | 5 van 30 runs rood, allemaal op "de vraag komt niet terug" |
| `resetModules` met de dynamische import terug | 20 van 20 runs rood, alle gevallen op een time-out |

De volle unit-suite: 3 keer groen (601 bestanden, 10277 tests). Een vierde run met 6 losse runs van dit bestand ernaast
was ook groen.

## Wat dit niet oplost

Dezelfde klasse kan bij elke `Button` voorkomen die op dezelfde plek van betekenis wisselt: een andere `onPress` of
`disabled` bij hetzelfde element. Een algemene reparatie in `src/shared/ui/Button.tsx` zou `onPress` via een ref in
een `useLayoutEffect` kunnen lezen. Die is hier niet gebouwd, want dat raakt elke knop in de app. `disabled` zou er
ook niet mee gedekt zijn. Het is een kandidaat voor een vervolgissue.

⚠️ Het gedrag is gemeten onder react-native-web in jsdom. Of een echte webbrowser een tik tussen commit en passief
effect kan afleveren, is aannemelijk maar niet gemeten. Op native speelt `PressResponder` van react-native-web niet.
