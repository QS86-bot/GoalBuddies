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

## Wat het kost

Gaat het registreren ná de toestemming mis (bijvoorbeeld als `/sw.js` als HTML
geserveerd wordt), dan heeft de gebruiker toestemming gegeven zonder dat er een
abonnement is. Het scherm zegt dan "mislukt", zoals eerst ook. Bij een volgende
klik verschijnt er geen nieuwe prompt (de toestemming staat al op `granted`) en
wordt alleen het registreren opnieuw geprobeerd. Dat is te herstellen. Een
weigering die de gebruiker nooit zag, is dat op iOS niet: dan moet de app van het
beginscherm af en er opnieuw op.

## Hoe het bewaakt wordt

`src/modules/notifications/webpush-registratie.test.ts`, describe *"de volgorde
binnen de klik"*. Daar hangt het registreren eeuwig, en de toets eist dat de
toestemming toch gevraagd wordt. De ijking staat in de kop van die describe.

## Pad terug

Draai deze commit terug. Er hangt geen migratie of gedeelde code aan.
