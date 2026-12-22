# Een doorgeschoven week is dezelfde afspraak (QS8-984)

Migratie 0367. Gemeten en gebouwd op 22-12-2026.

## Wat er misging

📏 Gemeten op de lokale stack met echte JWT's, met week-start maandag en zondag. Een gemiste ritme-week met vloer 1 en
plafond 5 dagen werd doorgeschoven, daarna diende de eigenaar het plafond in en keurde een buddy het goed:

| Afgevinkte dagen | Punten vóór 0367 | Punten erna |
|---|---|---|
| 0 | +2 | indienen wordt geweigerd |
| 1 | +2 | +1 (vloer) |

`schuif_weekdoel_door()` (0091) noemt de kolommen die hij kopieert. 0140 voegde later `floor_days` en `ceiling_days` toe.
De opvolger kreeg daar NULL, en dan is het een gewoon weekdoel: `niveau_uit_dagen()` doet niets en het formulier kiest.
Beide functies waren los correct en getest.

📏 Op productie stonden die dag nul ritme-weken en nul doorgeschoven weken. Er is dus niets te herstellen.

## Wat er gekozen is

1. **De twee kolommen gaan ongewijzigd mee.** De rest van het lichaam is woordelijk 0185.
2. **De grendel gaat over elke kolom, niet over deze twee.** `tests/rls/doorschuiven-ritme.test.ts` deelt de kolommen van
   `weekly_goals` in: gaat mee, of eigen aan de week. Een nieuwe kolom is rood tot iemand kiest. Met de hand gemeten door
   een proefkolom toe te voegen.
3. **Het aantal dagen past zich niet aan de resterende week aan.** Wie op zaterdag een week met vloer 3 doorschuift, haalt
   hem niet meer. Dat geldt ook voor een nieuwe ritme-week die halverwege gemaakt wordt. Voorgelegd met als alternatieven
   een waarschuwing of een weigering; **besluit van Quinten, 22-12-2026: zo laten** (doorgegeven via Orchestrator B).

## Wat dit niet dichtzet

📏 Een week die uit het weekplan komt (`weekplanstap_naar_weekdoel()`), heeft op een ritme-doel ook geen dagen, en levert
langs dezelfde weg +2 op. Daar is niets om te kopiëren: de planstap kent geen dagen. Dat vraagt een productkeuze en staat
in `docs/ENGINEER-REVIEW.md`.
