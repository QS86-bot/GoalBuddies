# De weekkaart beweert geen niveau dat hij niet kent — QS8-1016, 23-12-2026

## Wat er was

`WeekdoelKaart.tsx` gaf altijd `achieved="none"` door, en `rangeState()` las alles wat geen plafond was als de vloer. De kaart
zei daardoor "Vloer gehaald" bij een ingediend én bij een goedgekeurd plafond.

## Besluiten van Quinten (23-12-2026)

1. Een week **zonder vloer** blijft "Gehaald", niet "Plafond gehaald".
2. Is het niveau **onbekend** (nog niet geladen of de ophaal mislukte), dan zegt de kaart "Gehaald", met de balk op de vloerstreep.

## Gevolg in de code

- Het niveau komt uit de geldende voltooiing (`superseded_by` leeg), in één verzoek voor alle weken
  (`fetchIngediendeNiveaus()`).
- "Vloer gehaald" verschijnt alleen nog bij een bekend vloerniveau. Tijdens het laden staat er kort "Gehaald".
- De prop `ingediendNiveau` is verplicht: een tweede plek die deze kaart neerzet (het blok uit QS8-1011) wordt anders rood in `tsc`.
