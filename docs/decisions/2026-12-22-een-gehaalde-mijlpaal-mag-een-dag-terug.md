# Een gehaalde mijlpaal mag een dag terug

**Datum:** 22-12-2026
**Issue:** QS8-919 (afgesplitst van QS8-914)
**Besluit:** Quinten, 22-12-2026, via de keuzepagina (o2, optie a). Het staat als reactie op QS8-919.
**Migratie:** 0367

## Het besluit

Een gehaalde mijlpaal mag binnen 24 uur na het afvinken terug naar open. Dat is er om een mis-tik te herstellen.
Terug naar "laten vallen" (`dropped`) mag nooit. Dit is de benoemde uitzondering op "voortgang loopt alleen omhoog"
(domeinregel 10).

Later die dag, rechtstreeks via een meerkeuzevraag bij Orchestrator B (tweede reactie op QS8-919):

- **Uitleg op het scherm (V1, V2).** Binnen 24 uur staat er dat terugzetten kan, en bij een gekoppelde groep dat het
  bericht blijft staan. Daarna is de knop weg en staat er waarom.
- **Eén tik, geen bevestiging (V3).** Terugzetten is zelf al het herstel.
- **Niet onder een afgerond doel (V4)**, ook niet binnen 24 uur. Afronden is niet terug te draaien.
- **Opnieuw afvinken plaatst een tweede groepsbericht (V5).** Dat blijft voorlopig zo; voorkomen is QS8-986.

## Wat er was

`authenticated` heeft UPDATE op `milestones.status`, en geen enkele trigger keek naar de overgang weg van `done`.
Een gehaalde mijlpaal kon dus onbeperkt terug naar `todo` of `dropped`, met één PATCH.

Productie, gemeten op 22-12-2026 (alleen gelezen): 13 mijlpalen, waarvan 1 gehaald. Die heeft een tijdstempel en is
ouder dan 24 uur, dus hij staat na de uitrol vast.

## Hoe het is afgedwongen

De trigger `mijlpaal_terugzetvenster` draait vóór elke UPDATE die een mijlpaal van `done` af haalt. Hij werpt
`check_violation` als de nieuwe stand niet `todo` is, als `completed_at` leeg is of ouder dan 24 uur, of als het doel
afgerond is.

- **Een trigger en geen policy.** Een policy ziet de oude en de nieuwe rij niet naast elkaar.
- **Voor elke rol**, ook `service_role`, net als `stempel_mijlpaal()` (0196).
- **24 klokuren** vanaf de laatste keer afvinken. Geen kalenderdag, dus geen tijdzone.
- **Los van `bedenktijd()`** (0046). Dat is de termijn om een heel doel weg te gooien.

## Het scherm

De knop en de uitleg lezen allebei `terugzetstand()` in `src/modules/goals/mijlpalen.ts`, via `ouderDan()` uit
`shared/time`. De database beslist; het scherm biedt alleen aan. Loopt het venster af terwijl het scherm openstaat, dan
wordt de weigering als uitleg getoond en niet als storing gemeld, en de lijst ververst.

Een teamaandeel krijgt de zin over het groepsbericht niet, want daarover plaatst de database geen bericht (0321).

**Eigen tekst, niet voorgelegd als aparte vraag:** onder een afgerond doel staat "Je doel is afgerond, dus deze mijlpaal
blijft gehaald." De zin over 24 uur zou daar onwaar zijn. Hij staat op de afdrukken.

## Geen correctie-record

Domeinregel 6 gaat over voltooiingen en streaks. `milestones` is een statusrij en geen append-only log. Wat aan een
gehaalde mijlpaal hangt en wél append-only is, blijft bij terugzetten staan: de badge met zijn XP, en de telling in de
teambalk (0320). Een mijlpaal boekt geen punten, dus er valt niets te corrigeren.

## Wat dit niet dichtzet

- **Terug naar open en daarna laten vallen.** Binnen 24 uur kan dat in twee stappen. Na het herstel is het een gewone
  open mijlpaal. Geen enkel scherm biedt `dropped` aan.
- **Het venster vernieuwen.** Binnen 24 uur terugzetten en meteen weer afvinken start een nieuw venster. Dat raakt alleen
  de eigenaar zelf, en elke ronde plaatst opnieuw een groepsbericht. Dichtzetten vraagt een kolom met het eerste
  afvinkmoment. **Wordt zwaarder als:** er punten of een straf aan een losse mijlpaal gaan hangen.
- **Gelijktijdig afronden en terugzetten.** Er is geen slot tussen `rond_doel_af()` en deze trigger. Vallen ze precies
  samen, dan kan er toch een open mijlpaal onder een afgerond doel staan. **Wordt zwaarder als:** iets anders dan het
  scherm uit die combinatie een gevolg trekt.
- **Een los aandeel dat aan een eigen groep hangt** (0364) krijgt de zin over het groepsbericht, terwijl er voor een
  aandeel nooit een bericht is geplaatst.
- **Verwijderen.** Een gehaalde mijlpaal weggooien kan tot QS8-914 geland is, en ook dan daalt de voortgang.
- **De teller die de groep ziet.** Het groepsoverzicht (0327) en het profiel (0308) tellen `status = 'done'` live. Zet
  iemand een mijlpaal terug, dan daalt die teller voor de groep. Dat kon al zonder grens en kan nu alleen nog binnen het
  venster. Er gaat geen bericht over uit.
- **De hint in `getelde_mijlpaal_blijft()`** (0320) raadt `dropped` aan. Voor een gehaalde mijlpaal klopt dat niet meer.
  Hij staat alleen in de databasefout en nooit op het scherm; QS8-914 werkt aan dezelfde plek.

## Security-review

22-12-2026, akkoord. Geen omzeiling, geen regressie op cascades, `rond_doel_af()`, `herorden_mijlpalen()` of
accountverwijdering. Een groepsgenoot krijgt op een PATCH nul rijen en geen melding.

## Toetsing

`tests/rls/mijlpaal-terugzetten.test.ts`, met een echte JWT en aan beide randen van het venster. De ijking is op
22-12-2026 met de hand gedraaid, één mutatie per grendel:

| Mutatie | Rood |
| -- | -- |
| de `dropped`-tak weg | laten vallen kan nooit |
| de tijdstak weg | een minuut na het venster; `service_role` |
| de toets op een leeg tijdstempel weg | zonder tijdstempel is het venster dicht |
| `old.status = 'done'` uit de `when` | een open mijlpaal mag vallen en weer terugkomen |
| de hele `when` weg | alle negen |
| de toets op een afgerond doel weg | onder een afgerond doel kan het niet |
| 23 in plaats van 24 uur | een minuut voor het einde kan het nog |

Het scherm staat onder `tests/render/mijlpaal-terugzetten.test.ts` (ijking in de kop). De naad tussen het getal en de
teksten in TypeScript en die in 0367 staat onder `tests/beloftes/mijlpaal-terugzetten.test.ts`.
