# De tijdzonesync onthoudt per sessie en niet per lading (QS8-1080)

**Datum:** 24-12-2026 · **Issue:** QS8-1080 · **Besluit:** bouwsessie, onder *Beslisbevoegdheid* (geen grens geraakt)

## Wat er gemeten is

Orchestrator U zag bij het laden van Vandaag en Profiel drie keer `PATCH /rest/v1/profiles`.
Het vermoeden was "de sync van tz en locale".

- **Er is geen taalsync.** De enige schrijver die bij het laden vanzelf `profiles` raakt, is
  `useTijdzoneSync()` (`Tijdzonewacht` in `app/_layout.tsx`). `locale` wordt alleen geschreven als
  de gebruiker in Voorkeuren een taal kiest. 📏 Nagelopen op elke `.from('profiles')…update(` in
  `src/` en `app/`.
- **De sync schreef één keer per volle paginalading**, niet één keer per sessie. Het geheugen dat
  een herhaling tegenhoudt was een `useRef`, en die is bij elke lading leeg. Zolang de database de
  zone overneemt, schrijft de volgende lading niet. Neemt hij haar niet over, dan schrijft elke
  lading opnieuw.
- 📏 **Ervoor**, in de webexport met een netwerkteller (Playwright, nagebootste Supabase die de
  zone niet overneemt, drie volle ladingen `/`, `/profiel`, `/`): **3** schrijfacties bij een
  afwijkende zone, **0** bij een gelijke. **Erna: 1 en 0.**
- 📏 In de edge-logs van productie had account 5d9b95 op 24-12 **één** `PATCH profiles` die aankwam
  (19:52:41, lichaam van 25 bytes, `{"tz":"Europe/Amsterdam"}`) en één preflight zonder PATCH
  erachter (19:52:18). Elke meting liep in een nieuwe sessie. De drie van de meting zijn in
  productie dus niet terug te vinden. Hoe U er drie telde, is een **aanname**: waarschijnlijk
  ladingen in contexten met een andere apparaatzone dan het profiel, of een nagebootste server.

## Wat er verandert

Het geheugen staat buiten de component, per gebruiker, en op het web in `sessionStorage`
(`sessieGeheugen()` in `src/modules/auth/tijdzonesync-regel.ts`). Op native leeft het zo lang als het
proces. Een gelijke zone schrijft nooit, een andere zone hooguit één keer per sessie. Op het scherm
verandert niets.

## De prijs

**Een mislukte of afgebroken poging wordt pas in een volgende sessie opnieuw geprobeerd**, niet meer
bij de volgende herlaadactie. Tot die tijd rekent de app in de oude zone, zoals hij dat vóór de
poging ook deed. Dit gold al binnen één lading (de ref telde een mislukte poging ook mee, tegen een
schrijflus); nu geldt het voor de hele sessie. Een sluitend alternatief (alleen een geslaagde poging
onthouden) laat de lus terugkomen bij een server die de zone structureel anders terugschrijft. Dat
is precies het geval waar de grendel voor is.

## Toetsen

- `tests/beloftes/tijdzonesync-schrijft-hooguit-een-keer.test.ts`: meerdere ladingen op één opslag,
  tegen een server die de zone wel en niet overneemt, plus de twee bevindingen uit de
  security-review van QS8-472 (ander account, profiel van een vorig account). Geijkt met vier
  mutaties, één per grendel; elke mutatie maakt precies de bedoelde toets rood.
- `tests/browser/profielschrijven-bij-laden.test.ts`: de echte export, drie volle ladingen, 0
  schrijfacties bij een gelijke zone, precies `[{ tz }]` bij een andere en nooit een `locale`.
  Geijkt tegen een export van `main` zonder deze wijziging (3 schrijfacties, rood) en met een
  `locale` in de schrijfactie (rood). Deze groep draait 's nachts en niet in de poort.
