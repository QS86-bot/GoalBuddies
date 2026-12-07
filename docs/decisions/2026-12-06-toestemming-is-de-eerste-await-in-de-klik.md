# Toestemming is de eerste `await` in de klik — QS8-117

**Datum:** 06-12-2026 · **Issue:** QS8-117 · **Wie:** bouwsessie B11, op eigen beslisbevoegdheid

## Wat er veranderde

`zetMeldingenAan()` in `src/modules/notifications/webpush-registratie.ts` vroeg
eerst `navigator.serviceWorker.register('/sw.js')` en wachtte daarop. Pas daarna
kwam `Notification.requestPermission()`. Nu is het andersom: eerst de
toestemming, dan de worker, dan het abonnement.

## Waarom

Safari op iOS 16.4+ geeft push alleen als de toestemming uit een
gebruikershandeling komt. Firefox eist dat ook. Bij een eerste klik moet
`register()` `/sw.js` nog over het netwerk halen, en op een telefoon met een
trage verbinding kan dat lang duren. Of de klik daarna nog geldt, verschilt per
browser.

⚠️ **Aanname, niet gemeten:** hoelang WebKit een klik over een `await` heen laat
gelden. Deze sessie heeft geen iPhone en kon de bron niet ophalen. Dat maakt het
een aanname over de grens. Wat vaststaat is de richting: de nieuwe volgorde komt
nooit later dan de oude bij de klik, en een volgorde zonder wachten ervoor kan
die grens niet overschrijden.

## Wat het kost, en wat dat opvangt

Gaat het registreren ná de toestemming mis (bijvoorbeeld als `/sw.js` als HTML
geserveerd wordt), dan staat de toestemming op `granted` zonder abonnement.

⚠️ **Dat was eerst een leugen op het scherm** (security-review op deze wijziging).
`huidigeMeldingenstand()` leest alleen `Notification.permission`. Na een herlaad
zei het scherm dan "aan", toonde het alleen "uitzetten", en kwam er nooit een
melding. Daarom leest het paneel bij het openen nu `standMetAbonnement()`: `aan`
zonder abonnement wordt `uit`, en de knop "aanzetten" staat er weer. Een tweede
klik vraagt niets opnieuw (de toestemming is er al) en probeert alleen de worker
en het abonnement opnieuw.

Een weigering die de gebruiker nooit zag, is op iOS niet zo te herstellen: dan
moet de app van het beginscherm af en er opnieuw op. Die afweging maakt de nieuwe
volgorde de goedkopere.

Verder vangt `zetMeldingenAan()` nu een `requestPermission()` op die werpt.
Zonder die vangst bleef de knop eeuwig laden.

## Hoe het bewaakt wordt

`src/modules/notifications/webpush-registratie.test.ts`:

- describe *"de volgorde binnen de klik"*. Het registreren hangt eeuwig, en de
  vraag moet synchroon in de aanroep vallen. Ook één `await` op een al opgeloste
  waarde ervoor maakt de toets rood (geijkt).
- describe *"standMetAbonnement"*: toestemming zonder abonnement is `uit`.

De ijkingen staan in de kop van elke describe.

## Pad terug

Draai deze commit terug. Er hangt geen migratie of gedeelde code aan.
