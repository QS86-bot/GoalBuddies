# De oude Samen op de stapel: elke terugkeer mount de inhoud opnieuw

**Datum:** 06-12-2026 · **Issue:** QS8-844 · **Gevonden in:** milestone-review van 06-12-2026 (critical-user)

## Wat er gebeurde

"Nieuwe groep maken" op `/doel/samen` doet `push('/groep/nieuw?doel=…')`. Na het maken keert `app/groep/nieuw.tsx` terug met `replace('/doel/samen?doel=…')`. De wortel van de app is één `Stack`, dus daarna staan er twee Samens op de stapel. De oude blijft gemount met wat hij bij het openen laadde.

📏 **Gemeten in Chromium, niet alleen afgeleid uit de code.** Ik heb een mini-app gebouwd met expo-router 57.0.13 (de versie van dit project), een root-`Stack` en dezelfde `push`/`replace`, en die met `expo export -p web` uitgerold. Daarna liep Playwright erdoorheen: Samen (instantie 1, geen groep) → "Nieuwe groep maken" → "Maak" → Samen (instantie 2, wel een groep) → browser-terug. Wat er toen stond: **instantie 1, "Je hebt nog geen groep"**, terwijl de groep er al was. Wie dat ziet, denkt dat het mislukt is en maakt een tweede groep. En dat is precies de gebruiker die nog nergens is, want QS8-838 zette de knop in de lege staat.

## Besluit

`Samen()` wordt een omhulsel, en de inhoud heet nu `SamenScherm()`. Bij elke terugkeer naar het scherm, behalve de eerste focus, mount het omhulsel de inhoud opnieuw met een `key`.

- **Een `key` en geen `herlaad()`.** `useAsync` houdt bij herladen de oude data vast. Een herlaadbeurt zou de verouderde lege staat dus heel even tóch laten zien. Met een verse mount begint de lading bij `undefined` en zie je de spinner. 📏 In de mini-app gemeten: direct na browser-terug "laden", daarna "Je hebt een groep".
- **Elke terugkeer, niet alleen na de knop.** `/groep/nieuw` is vanaf drie plekken te bereiken: de lege staat, `KiesGroep` en de stand "verlopen" (#855). Een vlag per knop, het model van `KlassementUitnodiging`, mist de volgende knop die erbij komt. De prijs is twee lichte lezingen per terugkeer, plus de buddyzoekkaart.
- **Niet gekozen: de stapel zelf opruimen** (bijvoorbeeld `dismissTo` in `nieuw.tsx`). Dat verandert de navigatie van een tweede scherm, en `nieuw.tsx` wordt ook zonder Samen eronder geopend. Met het herladen bij terugkeer laat de oude Samen geen verouderde stand meer zien, ongeacht hoe de stapel eruitziet.

De Engelse tekst van `samen.leeg_tekst` is herschreven naar *"Create one and send the link to anyone you'd like to join. Or skip: the app works fine solo."* De Nederlandse tekst blijft gelijk.

## Toetsen

- `tests/render/samen-terug.test.ts`: het echte scherm, gerenderd met een gesimuleerde terugkeer. `tests/render/scherm.ts` kent daarvoor sinds dit issue een opt-in `focus`; staat die uit, dan doet hij niets, zoals voorheen.
- Twee bestaande toetsen lazen het lichaam van `export default function Samen(`, en lezen nu `function SamenScherm(`. Na de verhuizing heb ik ze met de hand gebroken: dezelfde toets werd rood.

## Wat niet gemeten is

- Of expo-router op **native** (iOS of Android) bij terug ook een focus geeft. De meting is op het web. Op native is de stapel van react-navigation dezelfde, en `useFocusEffect` is daar het standaardmechanisme. Dat is een aanname.
- De mini-app staat niet in de repo: een `expo export` per testrun is te zwaar voor de poort.

## Pad terug

Het omhulsel weghalen, en `SamenScherm` weer `export default function Samen` noemen. Er is niets in de database veranderd.
