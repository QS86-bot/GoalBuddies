# Meer dan drie keuzes is een uitklaplijst

**Datum:** 23-12-2026 · **Issue:** QS8-1018 · **Migratie:** geen

## Besluit van Quinten

Quinten wil meer overzicht: een dropdown waar er meer dan drie keuzes zijn. Hij koos op 23-12-2026, na drie varianten als
afdruk (`docs/afdrukken/qs8-1018/`):

| Vraag | Keuze |
|---|---|
| Vorm | een eigen uitklaplijst in de huisstijl; niet het paneel van onder en niet de lijst van het toestel |
| Grens | vanaf vier keuzes |
| Korte lijsten zoals 1 tot 7 dagen | ook |
| Uitzonderingen | de tabs op je eigen profiel, en de gevoel- en heldvragen in de vragenlijst, blijven knoppen |
| Lijsten van wisselende lengte (groepen, personen, mijlpalen) | dezelfde regel |
| De vraag erboven | blijft een gewone kop |

Dit vervangt de oude regel in `Choice.tsx`, die een uitklapmenu juist afwees omdat het een extra tik kost. Die extra tik
is er nu, en dat is bekend.

## Hoe

- `Choice` kiest zelf. De grens staat in `src/shared/ui/keuzelijst-vorm.ts`, de lijst in `src/shared/ui/Keuzelijst.tsx`.
  Een scherm hoeft niets te doen, en een nieuw scherm volgt de regel vanzelf.
- `GegroepeerdeKeuze` (de doelcategorieën) is ook een uitklaplijst en houdt de groepen met hun kopje.
- `altijdKnoppen` is de uitzondering voor de profieltabs. Een test houdt vast dat alleen `app/mensen/[id].tsx` hem
  gebruikt. De gevoel- en heldvragen gebruiken `Choice` niet en zijn niet geraakt.
- De waarden en `onKies` zijn gelijk gebleven: geen ander gedrag en geen ander datamodel.

## Keuzes in de uitwerking

- **De lijst schuift de rest omlaag en zweeft niet.** Een zwevend vlak wordt door een kaart afgekapt, en op Android is het
  buiten zijn ouder niet aan te tikken.
- **Niets gekozen is "Kies".** De app valt nooit terug op de eerste optie. Dat telt bij een straf of een getuige.
- **Een knop die radio's opent, en geen `listbox`.** Een `listbox` belooft bediening met pijltjes. Tab, Enter, de
  spatiebalk en Escape werken; na het kiezen staat de focus weer op het veld.
- **Een lange lijst scrolt** binnen een vaste hoogte van ruim acht regels, en opent bij de gekozen regel.

## Gevolg dat je moet kennen

Dezelfde vraag kan er anders uitzien als de lijst groeit: drie groepen zijn knoppen, vier een lijst. Bij de vloer in dagen
gebeurt dat als het plafond verandert. Quinten heeft daar bewust voor gekozen (één regel).

## IJking

Met de hand, 23-12-2026, één mutatie tegelijk in een kopie van de repo. De tests staan in
`src/shared/ui/keuzelijst-vorm.test.ts`, `tests/render/keuzelijst.test.ts` en `tests/browser/keuzelijst.test.ts`.

| Mutatie | Rood |
|---|---|
| de grens naar vier knoppen | vorm en render |
| de lijst sluit niet na kiezen | render en browser |
| de focus gaat niet terug naar het veld | browser, twee tests |
| de lijst schuift niet naar de gekozen regel | browser |
| de lijst blijft open als de keuze uitgaat | render |
| Escape doet niets | browser |
| terugval op de eerste optie | vorm en render |
| `altijdKnoppen` weg bij de profieltabs | render |
| de spatiebalk op een regel weg | browser |
| de groepsnaam weg | render |

## Niet gemeten

Alles is gemeten op react-native-web in Chromium. Op een echte telefoon, met TalkBack of met VoiceOver is niets getest.
