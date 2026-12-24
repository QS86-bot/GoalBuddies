# De samenvatting van de vragenlijst wijzigt op zijn plek — QS8-1036

**Datum:** 23-12-2026 · **Besluit:** Quinten, via MC bij Orchestrator B · **Migratie:** geen

## Aanleiding

> "Wanneer ik bij de intake 'Een paar korte vragen' op iets klik wat ik ingevuld heb, dan ga ik terug naar dat scherm.
> Maak van al die vlakken pulldown menu's, zodat ik niet terug ga naar het scherm waar ik het ingevuld heb, maar op dit
> 'Een paar korte vragen' scherm blijf."

📏 Gemeten vóór de bouw: een regel in de samenvatting zette de stap terug naar zijn vraag. "Volgende" liep daarna stap
voor stap door alle latere vragen, het voorbeeld en de samenvatting, dus één wijziging kostte tot negen tikken.

## Besluit (overal het advies)

| | keuze | gevolg |
|---|---|---|
| V1 | (a) meerkeuze (focus, valkuil) is een uitklaplijst met vinkjes: `Meerkeuzelijst` | nieuw gedeeld component naast `Keuzelijst`; blijft open tot je het veld weer aantikt; focus weigert een vierde stil en zegt waarom |
| V2 | (a) het eigen-tekstveld met teller staat onder de gevoellijst, alleen als die open is | `Keuzelijst` kreeg `onder` en `veldtekst`; voorstel én eigen woorden blijven samen mogelijk; een te lange tekst blijft dicht zichtbaar als fout en zet "Bewaren en verder" uit |
| V3 | (b) de held blijft een eigen stap | `volgendeStap()`: wie vanaf de samenvatting naar de heldenvragen gaat, komt na de laatste direct terug op de samenvatting |
| V4 | (a) bewaren pas bij "Bewaren en verder" | geen nieuwe schrijfactie; de wis-logica van `useVragenlijst` blijft zoals hij is |

## Wat het kost

Wie de samenvatting via de terugknop verlaat zonder te bewaren, verliest wat hij daar wijzigde. Vroeger bewaarde de
omweg via de vraag tussendoor. Zo gekozen (V4 (a)).

## Waar het getoetst wordt

- `tests/render/vragenlijst-samenvatting-wijzigen.test.ts`: elke regel en de grendel "geen knop behalve de held zet een
  stap", met de hand gebroken.
- `tests/browser/vragenlijst-samenvatting.test.ts`: op de echte export blijven route en samenvatting staan, en pas
  "Bewaren en verder" schrijft naar `profiles`. Met de hand gebroken.
- `src/schermen/vragenlijst/stappen.test.ts`: `volgendeStap()`.
