# De schakelaar staat rechts, op de eerste regel van zijn tekst (QS8-1030)

**Datum:** 23-12-2026. **Besluit van:** Quinten, op de MC van Orchestrator B (reactie op QS8-1030 van 10:45 UTC).

## Aanleiding

Quinten schreef: *"De schuifknoppen mogen allemaal uiterst rechts in het blok georiënteerd worden. Bijvoorbeeld achter de
tekst 'Deze groep ziet meer van je', i.p.v. boven die tekst."*

📏 Gemeten op 23-12-2026 om 10:35 UTC. Op `main` (`9baf971`) stond één schakelaar, het Klassement in Groepsbeheer. Die stond
al rechts, verticaal in het midden. Op de open PR's stonden er nog zes:

| Plek | PR | Stand |
|---|---|---|
| Toestemming per groep | #957 | gestapeld: naam, schakelaar, stand |
| Niet porren | #1035, #960 | gestapeld: uitleg, schakelaar, stand |
| Goedkeuring door een buddy | #959 | rechts, midden |
| Week delen: notitie en foto | #1029 | rechts, midden |
| Omschrijving delen | #1044 | rechts, midden |

Elk scherm bouwde zijn eigen rij, en twee keer werd die anders gebouwd.

## Besluit

| Vraag | Keuze |
|---|---|
| (a) Tekst van meer regels | de schakelaar staat op de hoogte van de **eerste regel** |
| (b) Een kop met een uitleg | de schakelaar staat naast **het geheel**: de tekst stopt vóór de schakelaar |
| (c) Een smal scherm | altijd naast elkaar, ook op 320 |
| (d) De open PR's | deze PR landt eerst. #957, #959, #1029, #1035 en #1044 nemen het component over bij hun volgende merge van `main` |

## Vorm

- `src/shared/ui/Schakelregel.tsx` is de enige rij. De tekstkolom heeft `flex: 1` en `minWidth: 0`. Het vak met de
  schakelaar is zo hoog als de eerste regel (`eersteRegel`: `sectiekop`, `body` of `caption`). Het tikvlak van 52 × 32
  staat daarin gecentreerd en steekt erboven en eronder uit, dus het tikvlak wordt niet kleiner.
- `EERSTE_REGEL` in `schakelaar-vorm.ts` is een kopie van de regelhoogtes in `Text.tsx`. `schakelaar-vorm.test.ts` leest
  die regelhoogtes terug en wordt rood als de twee uiteenlopen.
- `npm run schakelaar:controle` weigert een `Schakelaar`, een `Switch` uit `react-native` of een eigen rol `switch` buiten
  `Schakelregel`. Vrijgesteld zijn alleen `Schakelaar.tsx`, `Schakelregel.tsx` en de export in `index.ts`.

⚠️ **Waarom een controle en geen afspraak.** De rij bestond al als gewoonte (`rij` en `tekst` in `KlassementSchakelaar`), en
toch landden er twee gestapelde varianten in open PR's. Zonder controle komt de achtste schakelaar weer los. Met de
controle wordt een open PR rood bij zijn volgende merge van `main`. Dat is bedoeld: zo kan geen losse schakelaar landen.

## Wat niet besloten is

- De aan/uit-keuzes met `Choice`-knoppen (Uiterlijk > emoji, Dagzet privé of groep) zijn geen schakelaar en blijven zoals
  ze zijn. Ze omzetten naar een schakelaar is een eigen vraag.
- Een schakelaar met een eerste regel in een andere letterstijl dan de drie hierboven vraagt een uitbreiding van
  `EERSTE_REGEL`, en de test leest die stijl dan ook uit `Text.tsx`.

## Toetsing

- `tests/browser/schakelregel.test.ts` meet in Chromium dat de baan tegen de rechterrand van de rij staat, dat de tekst
  vóór het tikvlak ophoudt en dat het midden van de baan binnen 1 px op het midden van de eerste regel staat, per
  letterstijl en met tekst van meer regels. De ijking staat in de kop: vier mutaties, en alle vier werden rood.
- `tests/scripts/schakelaar-controle.test.ts` voedt elke vorm los aan de controle, zowel de vormen die hij moet vinden
  als de vormen die hij met rust moet laten. Hij is per grendel geijkt.
