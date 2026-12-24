# Vandaag in drie zones, en rustige to-do-rijen — QS8-1062

**Datum:** 24-12-2026. **Besluit van:** Quinten, in de expertronde (bundel QS8-1043). De drie open punten zijn op dezelfde dag via Orchestrator B beslist.

De navigatie (K01) heeft een eigen document:
`docs/decisions/2026-12-24-een-onderbalk-met-pictogrammen-en-raakmaat-44-voor-de-tabs.md`.

## Wat er gekozen is

| K | Keuze | Waar het zit |
|---|---|---|
| K03 A | Vandaag krijgt drie zones: Nu doen, Jouw week en Meer (ingeklapt). Er staat hooguit één promotiekaart. | `src/schermen/vandaag/zones.tsx`, `promotie-vorm.ts` |
| K62 A | Vanaf 1100 breed zijn er twee kolommen. Jouw week en Meer staan dan in de zijkolom; smaller staan ze eronder. | `Screen` (`zijkolom`), `schermindeling()` |
| K20 A | Op de huddledag van een groep staat er een kaart bovenaan. | `huddle-vorm.ts`, `HuddleBlok.tsx` |
| K21 A | De puntenlegenda staat één keer, achter (i). De weekpassen staan onderaan het blok. | `StandBlok.tsx`, `DoelStandKaart.tsx` |
| K22 A | De kop krijgt een reekschip met een vlam, het getal 17/700 tabulair, en een balk van 6px. In C heeft de balk het verloop. | `Reekschip.tsx`, `reekschip-vorm.ts` |
| K23 A | Op zijn dag staat de held bovenaan, met embleem en heldenpalet. Daarna staat hij in Meer. | `HeldBlok.tsx`, `HeldEmbleem.tsx` |
| K26 A | Er staat een wisselende zin, zonder doeltitel. | `duwtje-vorm.ts`, `dagenOverInCyclus()` |
| K27 A | Het prestatieblok blijft verborgen tot de eerste prestatie. | `BadgeBlok` |
| K44 A | Een to-do-rij heeft afvinken plus Meer. Meer bevat de rest van de acties. | `app/(tabs)/lijst.tsx`, `Regel` (`rechts`) |
| K46 A | Overal waar het scherm bedoeld is, staat "To-do". | `lijst.*`, `todo*.*` in `nl.ts` en `en.ts` |

## De drie punten die het besluit openliet (beslist 24-12-2026)

1. **K22: wat de balk vult.** De balk vult tot het volgende blok van vier weken (`reeks % 4`). Hij is vol bij 4, 8, enzovoort. De invoer is alleen de reeks en nooit punten, volgens domeinregel 10.
2. **K20: meer groepen op één dag.** Er komt één kaart per groep, met een maximum van twee (`MAX_HUDDLEKAARTEN`). De kaart blijft de hele huddledag staan, ook na de afsluiting. Weghalen zou per groep een query vragen.
3. **K03: welke promotie voorgaat.** De volgorde is proefplan, dan vragenlijst, dan beginscherm. Bevestigen, porren, nachtuil, huddledag en held tellen niet als promotie: het zijn handelingen of momenten.

## Wat de bouw zelf invulde (de conservatiefste lezing)

- **"Weekpassen onderaan"**: één weekpasdeel onder alle doelen. Bij meer dan één doel staat de doeltitel erbij. Het aanbod "weekpas achteraf" gaat over een gevolg (domeinregel 5), dus het blijft zichtbaar en staat niet achter de (i).
- **Huddlekaart**: de dag komt alleen uit `isHuddledagOp()` (domeinregel 1). De pure filter neemt alleen `{id, naam, huddle_day, tz}` aan. Daardoor kan hij geen leden, afsluitstand of achterstand noemen (domeinregel 7). Alleen actieve groepen tellen mee.
- **Duwtje**: het verschijnt alleen als er een weekdoel op `todo` staat. De zin hangt af van de lokale datum. Geen enkele sleutel draagt `{titel}`. De vloerzin komt alleen bij een weekdoel met een vloer.
- **To-do-rij**: wat de groep van een taak leest ("Gedeeld met …", "Niet gedeeld"), blijft ook in een dichte rij als tekst staan. Wat er gedeeld is, mag niet achter een knop verdwijnen.
- **K46**: "lijst" blijft staan waar het niet het To-do-scherm bedoelt, zoals een klassementlijst of "Lijst verversen" bij beoordelen.
