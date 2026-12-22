# Sjablonen zijn een vaste lijst in code en lopen via `pasPlanToe()`

QS8-934, functie 7 (variant b) van EPIC QS8-923. Geen reacties op het issue of de EPIC die de beschrijving overrulen.

## Besluit

- **Een vaste lijst in code, geen tabel en geen migratie.** Twaalf sjablonen in `src/modules/goals/sjablonen.ts`; alle teksten staan in de catalogus (`sjablonen.<id>.*`, nl en en). Een ontbrekende tekst is een `tsc`-fout.
- **Eén tik maakt een gewoon doel via de bestaande route.** Een sjabloon wordt `PlanRijen` en gaat door `pasPlanToe()`: doel, drie mijlpalen en een eerste weekdoel met vloer en plafond onder mijlpaal 1. Daarna `naEenNieuwDoel()`, net als `/doel/plan`. Er is geen tweede schrijfpad naar `goals`, `milestones` of `weekly_goals`.
- **Geen AI-aanroep per bezoek of per start.** `pasPlanToe()` schrijft alleen rijen. `tests/render/sjablonen-naad.test.ts` toetst dat het scherm geen `vraagPlan`, `werkJobAf` of `fetchJob` noemt en geen `rpc` of `ai_jobs`-insert doet.
- **Eigen teksten.** Niets uit `docs/research/habit-huddle-teardown.md` is overgenomen (hun voorwaarden §7). Er staan geen doelen van echte leden in de lijst.
- **Zoeken in codepunten.** `zoekvorm()` in `src/shared/tekst` normaliseert (hoofdletters, accenten, onzichtbare tekens) en knipt niets af. Elk woord van de term moet voorkomen in titel, omschrijving, vloer, plafond of categorielabel; alleen de huidige taal telt.
- **Dubbel tikken maakt één doel.** Een ref-slot en niet de state: twee tikken in dezelfde render zagen allebei "niet bezig". De naadtest vond dat.

## Aannames (niet gemeten of niet besloten door Quinten)

1. Geen bevestigstap; de streefdatum is vandaag plus 42 tot 120 dagen en staat zichtbaar in elke regel. Aanpassen kan daarna via `zetStreefdatum()`.
2. Ritme is `weekly`: `pasPlanToe()` geeft geen ritme mee.
3. Precies drie mijlpalen per sjabloon, zonder datum, zonder identiteitszin.
4. `Intl`/`normalize('NFKD')` met `\p{M}` op Hermes is niet op een toestel gemeten. `zoekvorm()` werpt niet en valt terug op de kleine-lettervorm.
5. Het sjabloon is een doel dat privé begint; wie meedoet bepaalt de bestaande stap `/doel/samen`.

## Besluit Quinten 22-12

Afdrukken akkoord, V1 (a), V2 (a). Doorgegeven door Orchestrator B.

## Wat dit niet is

Geen sjablonen in de database, geen door gebruikers gemaakte sjablonen, geen filterchips. Groeit de lijst tot iets dat gepagineerd moet worden, dan is dat een datamodelbesluit met een migratie en een eigen issue.

## Bijvangst, niet gerepareerd

`app/doel/plan.tsx` stuurt `?titel=&datum=` naar `/doel/nieuw`, maar `app/doel/nieuw.tsx` leest geen route-parameters. Dat is een apart vervolgissue.
