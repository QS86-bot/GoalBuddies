# Een mijlpaal hoort bij het doel van zijn weekdoel (QS8-1103)

**Datum:** 31-12-2026 · **Issue:** QS8-1103 · **Migratie:** 0453 (voorlopig nummer; de batch hernummert)
**Hoort bij:** QS8-1101 (PR #1156, security-review F2), `docs/decisions/2026-12-30-een-definer-functie-zegt-waarom.md`

## Aanleiding

De security-review van QS8-1101 vond dat `weekly_goals.milestone_id` en `weekly_plan_steps.milestone_id` niet aan
hetzelfde doel gebonden zijn. `weekly_goals_insert`, `weekly_goals_update` en `weekly_plan_steps_insert` toetsen
alleen dat het doel van `auth.uid()` is. `authenticated` heeft `INSERT` (en op `weekly_goals` ook `UPDATE`) op de
kolom. Dat gaf twee dingen:

1. **Een id-orakel.** Een verzonnen id faalde op 23503, het id van de mijlpaal van een ander landde. Het verschil
   verraadt of een id bestaat, ook voor een mijlpaal die de client niet kan lezen.
2. **Schrijven in de rij van een ander (L2).** Wiste die ander zijn mijlpaal, dan zette `on delete set null` als
   tabeleigenaar en dus buiten RLS een lege `milestone_id` in het weekdoel van de eerste.

Quinten besloot op 31-12-2026 via MC bij Orchestrator B: een vervolgissue nu, met een migratie.

## Meting vooraf (productie, alleen SELECT, 31-12-2026)

| tabel | rijen | met mijlpaal | mijlpaal van een ander doel |
|---|---|---|---|
| `weekly_goals` | 8 | 4 | **0** |
| `weekly_plan_steps` | 3 | 0 | **0** |

Er hoefde dus niets weg of om. Postgres op productie is 17.6, lokaal 16: `set null (kolom)` (sinds 15) kan op allebei.
De twee functies die `milestone_id` schrijven (`schuif_weekdoel_door()` en `weekplanstap_naar_weekdoel()`) kopiëren
`goal_id` en `milestone_id` samen uit dezelfde rij. De client (`weekly.ts`, `weekplan.ts`, `plan-toepassen.ts`)
gebruikt alleen mijlpalen van het eigen doel.

## Besluit

Een samengestelde foreign key:

```sql
foreign key (goal_id, milestone_id) references milestones (goal_id, id) on delete set null (milestone_id)
```

op beide tabellen, met een unieke sleutel `milestones_goal_id_id_uniq (goal_id, id)` als doel. De constraints houden
hun oude naam (`weekly_goals_milestone_id_fkey`, `weekly_plan_steps_milestone_id_fkey`), zodat PostgREST dezelfde relatie
blijft zien (📏 security-review: vier embeddings geven 200) en `src/lib/database.types.ts` na `types:db` alleen in de
`columns` van die twee relaties verandert.

Waarom deze vorm het orakel sluit en niet alleen het schrijven: een mijlpaal van een ander doel en een id dat nergens
bestaat falen nu op **dezelfde** sleutel, met dezelfde code (23503) en dezelfde tekst. Op het id na, dat de client
zelf meegaf, valt er niets te onderscheiden. Dat toetst `tests/rls/mijlpaal-zelfde-doel.test.ts` door de twee
antwoorden naast elkaar te leggen, niet door alleen te kijken of er een fout is.

Waarom `set null (milestone_id)` en niet `set null`: zonder kolomlijst maakt Postgres de hele sleutel leeg, ook
`goal_id`, en dat is `not null`. Dan faalt het wissen van elke mijlpaal waar een weekdoel naar wijst. De derde
mutatie van de ijking laat dat zien.

En L2 verdwijnt mee: een weekdoel kan alleen nog naar een mijlpaal van zijn eigen doel wijzen, dus wie een mijlpaal
wist, raakt alleen weekdoelen van zijn eigen doel.

## Afgewezen varianten

- **Een conjunct in de policies** (`milestone_id is null or exists (… m.goal_id = goal_id)`). Sluit het schrijven
  en het orakel bij `insert`, want RLS gaat vóór de foreign key. Maar er zijn drie policies, en elke volgende
  herdefinitie moet hem meenemen: een register in een functielichaam botst zonder git-conflict (QS8-358). Een
  definer-functie die schrijft, gaat er bovendien buitenom. De foreign key geldt voor elke rol.
- **Een trigger.** Meer code voor wat Postgres zelf afdwingt, een eigen foutcode die van de foreign key af kan wijken
  (en dan is het orakel terug), en hij draait tijdens de cascade als eigenaar (M1 van QS8-1101, naar de
  engineer-review).
- **Een CHECK met een functie.** Een CHECK mag geen andere tabel lezen zonder een functie die liegt over haar
  `immutable`-zijn; dat is een bekende valkuil, geen grendel.

## Wat de migratie niet doet

- Ze past geen rij aan. Stap 1 weigert de hele migratie zodra er een botsende rij is: dat zou grens 2 zijn.
- Ze raakt `team_progress_events.milestone_id` niet. Die kolom schrijft geen client.
- Ze werkt `FK_ACTIES` in `scripts/definercatalogus-controle.mjs` niet bij: dat register staat in PR #1156 (QS8-1101)
  en is nog niet op `main`. Zodra beide geland zijn, veranderen in de groep `milestones` twee sleutels in:
  `weekly_goals(goal_id, milestone_id) → milestones(goal_id, id) on delete set null on update no action (milestone_id)`
  en dezelfde voor `weekly_plan_steps`, en de teksten bij F1 en F2 van die groep. Wie als tweede merget, doet die
  bijwerking (zelfde afspraak als bij een migratienummer, QS8-318).

## Na de uitrol

- `npm run types:db`: de `columns` van de twee relaties worden `["goal_id", "milestone_id"]`. Tot dan loopt het
  bestand achter; met de hand bijwerken mag niet (QS8-569).
- De F2-rij van QS8-1101 in `docs/ENGINEER-REVIEW.md` op opgelost zetten, met een verwijzing naar QS8-1103.
