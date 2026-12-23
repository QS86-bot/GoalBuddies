# Een planstap draagt zijn eigen dagen

**22-12-2026 (QS8-990, migratie 0390).** Besluit van Quinten; de uitwerking eronder is besloten onder
*Beslisbevoegdheid*.

## Wat er aan de hand was

Op een doel met een ritme ("een aantal keer per week" of "elke dag") telt een week dagen. Het weekplan van de coach
kende geen dagen. Begon zo'n geplande week, dan was `weekly_goals.ceiling_days` leeg, en dan doet
`niveau_uit_dagen()` (0140) niets: het plafond was in te dienen met nul afvinkingen, en goedkeuren boekte +2.

📏 Gemeten op 22-12-2026 (QS8-984) met echte JWT's. Het gebeurde ook zonder opzet, via de rollover. Op productie
stonden die dag nul ritme-doelen en nul planstappen, dus er was niets te herstellen.

## Wat Quinten besloot

| | besluit |
|---|---|
| V1 | Je kiest de dagen één keer, boven "Zet het hele plan klaar". Per stap pas je ze aan met het potlood. |
| V2 | De keuze geldt ook voor stap 1 (die meteen een weekdoel wordt) en voor de losse knop "Voeg toe als weekdoel". |
| V3 | Een planstap op een ritme-doel heeft altijd dagen. Het formulier "Weekdoel toevoegen" blijft zoals het is. |
| V4 | Zonder dagen wordt opslaan geweigerd: "Kies op hoeveel dagen je hieraan werkt." |
| V5 | "Start deze nu" laat in de week, met een vloer die niet meer te halen is: geen waarschuwing. |

⚠️ **Gevolg van V3.** Via "Weekdoel toevoegen" kan een week op een ritme-doel nog zonder dagen bestaan; daar kiest de
gebruiker per week zelf of hij dagen telt (A53). Dat is een besluit en geen vergeten pad.

## Keuzes in de uitwerking

- **Een trigger en geen CHECK** voor V3. Het ritme staat op `goals`, en een CHECK kan geen andere tabel lezen. Een
  client kan `goals.ritme` niet wijzigen, dus een stap die klopte wordt later niet ongeldig.
- **De trigger zwijgt als de invoerder niet de eigenaar is.** Een before-trigger antwoordt vóór de RLS-policy, en zijn
  foutmelding zou een ander vertellen dat het doel een ritme heeft. De policy weigert die rij toch.
- **De CHECK eist `ceiling_days is not null` naast een vloer.** De vorm van 0140 laat "vloer 3, plafond leeg" door,
  want een CHECK keurt NULL goed. ⚠️ **Vervangen op 23-12-2026 (QS8-991, migratie 0391):** een vloer zonder plafond mag,
  en de week wordt op de vloer beoordeeld. Zie `docs/decisions/2026-12-23-een-vloer-zonder-plafond.md`.
- **De dagen zijn verplicht in het type van `stelWeekplanstapBij()`**, zonder `.default(null)`. Met een default wist een
  titelcorrectie ze stil.
- **"Elke dag" is altijd zeven, in de client.** Alleen de vloer is dan een vraag. De database eist dagen en geen zeven:
  het formulier "Weekdoel toevoegen" staat al meer toe (V3), dus een slot hier alleen zou niets tegenhouden.
- **`Dagenkeuze` is één component** voor "Weekdoel toevoegen", het coachscherm en het potlood. De teksten zijn die van
  het bestaande formulier.
- **Wisselen van potlood begint opnieuw** (`key` op het formulier). Zonder dat bewaarde het de velden van stap A op
  stap B. Dat was al zo voor de titel; met dagen erbij raakt het de punten.

## Uitrol

⚠️ **Eerst de migratie, dan de webversie, en dat is verplicht.** Een nieuwe webversie op de oude database kan op geen
enkel doel een plan bewaren, want de kolommen bestaan dan niet.

Een oude webversie op de nieuwe database kan alleen op een ritme-doel geen plan bewaren, met de algemene melding. Stap 1
en "Voeg toe" maken daar nog een week zonder dagen, tot de gebruiker de pagina herlaadt.

**Tel vlak vóór de uitrol**, op productie en alleen lezend. De migratie telt ook en geeft een `WARNING` boven nul:

```sql
select count(*) from weekly_plan_steps s join goals g on g.id = s.goal_id
 where s.activated_cycle is null and s.ceiling_days is null and g.ritme <> 'weekly';
```

Boven nul: zo'n stap schuift nog één keer in zonder dagen. Wat daarmee moet gebeuren, is aan Quinten.

Daarna `npm run types:db`, en dan vervalt `src/modules/goals/weekplan.tijdelijk.ts`; `tests/beloftes/typebrug-register.ts`
wordt rood zolang dat niet gebeurd is.

## IJking

Met de hand gebroken op 22-12-2026, elke keer vanaf een groene stand en per grendel.

`tests/rls/planstap-dagen.test.ts` (36 tests):

| gebroken | wat er rood werd |
|---|---|
| dagen niet mee in `weekplanstap_naar_weekdoel()` | 12: nul afvinkingen, vloer en "neemt ongewijzigd mee", via beide wegen en beide week-starts |
| triggerregel uit | 4: "scherm en database zijn het eens" (twee ritmes), service_role, dagen weghalen |
| eigenaarstoets uit de trigger | 1: "een groepsgenoot leert het ritme niet uit de foutmelding" |
| trigger luistert niet naar `goal_id` | 1: "niet naar een ritme-doel verhuizen" |
| andere zin in de trigger | 3: de herkenning in de client |
| CHECK zonder `ceiling_days is not null` | 1: "vloer 3 en plafond null" |

`tests/render/planstap-dagen.test.ts` en de toetsen ernaast:

| gebroken | wat er rood werd |
|---|---|
| stap 1 zonder dagen | 2: "één keuze aan stap 1 én de rest", "elke dag is zeven" |
| rest van het plan zonder dagen | 1: "één keuze aan stap 1 én de rest" |
| losse stap zonder dagen | 1: "dezelfde dagen aan een losse stap" |
| `eis()` weigert nooit, of geeft geen melding | 3: beide knoppen en het potlood |
| ritme "weekly" maakt de dagen leeg | 1: "laat staan wat er stond" |
| `key` weg | 1: "wisselen van potlood" |
| insert of update zonder de kolommen | 2: `tests/scripts/kolomrechten-controle.test.ts` |
| `weekplanSchema` zonder de ordening | 1: "kent dezelfde regels" |
