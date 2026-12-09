# De route naar een adempauze achteraf stopt waar de reeks gevallen is

**Datum:** 09-12-2026 · **Issue:** QS8-874 · **Migratie:** 0351 (voorlopig nummer; wordt na 0354 hernummerd bij het landen) · **Status:** gebouwd, de keuze ligt als meerkeuze bij Orchestrator B

## Waar dit vandaan komt

Een adempauze achteraf kan tot het einde van de lopende week (0330), en levert sinds 0349 het minpunt én een verbruikte weekpas terug. Op Vandaag stond de enige knop ernaartoe in het weekpasaanbod. Dat aanbod bestaat alleen bij een open venster (48 uur, 0346) mét een weekpas in voorraad. Bij een automatisch ingezette pas (het vaakste geval), na het venster, en zonder voorraad was er geen route. Wie de app gelooft, laat dan een punt en een weekpas liggen.

## Wat er gebouwd is

`open_adempauzeroutes()` geeft per eigen doel de laatst gesloten week terug als die nog als adempauze achteraf kan. Vandaag toont dan "Die week kun je nog als adempauze instellen. Dan gaat het minpunt eraf[ en krijg je de weekpas terug]." met de knop naar het ingevulde formulier (QS8-849). Er staat nooit een tweede adempauzeknop naast het aanbod of naast een weigering die er zelf een draagt (`routeVoor()`).

De voorwaarden staan in de kop van 0351. Drie ervan volgen uit `plan_adempauze()`: een weekdoel op `missed` of `carried`, alleen de laatst gesloten week, en geen overlap met een pauze. De vierde en de vijfde zijn keuzes.

## Keuze 1 — geen route meer als de reeks gevallen is (voorwaarde 4)

De route staat er alleen als er op die week een weekpas verbruikt is, of als het venster nog open staat. In beide gevallen ziet de groep de reeks doorlopen (een pas) of bevroren (een open venster, 0346 punt 2).

Na het venster, zonder pas, staat de reeks op 0, en dat ziet de groep (A15). Een adempauze achteraf zet die week op `excused`. `herbereken_reeks()` telt hem dan neutraal, en de reeks springt terug naar N. "Gevallen en daarna hersteld" is precies het patroon dat 0346 met zoveel woorden wegnam, omdat het een gemiste week afleidbaar maakt (domeinregel 7). Een route die dat patroon promoot, gaat daar recht tegenin.

**Wat dit níet is:** een grens in de database. `plan_adempauze()` neemt die week nog steeds aan via het doelscherm; dat is ongewijzigd, en `tests/rls/adempauze-route.test.ts` legt het verschil vast. Of de database het ook moet weigeren, is een eigen vraag: dat verandert wat een gebruiker beloofd is (grens 1), en hoort niet als bijvangst in dit issue.

**Het alternatief:** de route altijd tonen zolang `plan_adempauze()` het aanneemt. Dat gaf iedereen het punt terug, ook na het venster, ten koste van een reeks die zichtbaar terugspringt. Dat ligt als optie (a) bij Orchestrator B; dit document beschrijft optie (b), die gebouwd is.

## Keuze 2 — geen route bij een weekbelofte op die week (voorwaarde 3)

Strenger dan `plan_adempauze()`, met hetzelfde predicaat als `weekpas_achteraf_belet()` (0346, besluit ⚑3a). Een adempauze zet de week op `excused`, en `excused` is voor een weekbelofte gehouden (0313). Een knop op Vandaag mag een commitment niet uitnodigen om losser te worden (domeinregel 5). Wie het toch wil, kan via het doelscherm; dat is de bestaande toestand, en de vraag over `carried` en `excused` ligt al bij Quinten op QS8-759.

## Wat gemeten is

- RLS (`tests/rls/adempauze-route.test.ts`, 11 gevallen, twee week-starts): bij elk geval met een route ook de echte aanroep van `plan_adempauze()` op die week. Elke voorwaarde is met de hand gebroken, en elke breuk viel op de bedoelde test.
- Render (`tests/render/weekpas-achteraf.test.ts`): de route zonder aanbod, met de week die meegaat; de tekst met de pas onder de melding "gered"; geen tweede knop; ook zonder weekpasstand. `routeVoor()` los getoetst; beide wachters met de hand gebroken.

## Uit de security-review

De route zei eerst "krijg je de weekpas terug" zodra er een `spent`-rij op die week stond. `plan_adempauze()` geeft de pas alleen terug als hij nog niet terug is en de voorraad onder `weekpas_maximum()` ligt. 📏 Gemeten: een route met de pas naast `teruggegeven: 0`, bij een voorraad die in de lopende week weer vol liep. `pas_terug` gebruikt nu dezelfde drie toetsen; de test met een volle voorraad staat ernaast. De Laag-bevinding over de weekregel op een derde plek staat in `docs/ENGINEER-REVIEW.md`.

## Wat een aanname is

- Dat de route verdwijnt na een pauze, volgt uit voorwaarde 1 (`excused` is niet `missed`), en voorwaarde 2 dekt alleen een pauze over een week die daarna toch gemist werd. Dat geval is gemeten met een rechtstreeks ingevoegde pauze, niet met de echte keten van `pending` naar `missed`.
