# Het AI-budget geldt ook bij de start van een job

QS8-1004, migratie `0402`. ⚠️ Er hoort een deploy bij: **Edge Function `doelcoach` deployen bij E2**. De poort in de database werkt ook met de oude versie; de melding en het boeken bij een mislukking niet.

## 1. Wat er misging

`vraag_ai_job()` toetst het dagbudget van 30 cent bij het **aanvragen**. Een wachtende job telt daar voor het voorschot van 3 cent. Bij het **starten** keek de Doelcoach alleen of de job van jou is en nog op `queued` staat.

📏 Gemeten op de lokale stack op 23-12-2026, met gelijktijdige verzoeken door PostgREST en de claim-update van de Doelcoach:

| Situatie | Gestart van de 10 | Kosten aan 8,8 cent per job |
|---|---|---|
| Vóór `0402`, tegelijk of na elkaar | 10 | 88 cent |
| Met de poort, zonder slot (prototype) | 5 tot 7 | 44 tot 62 cent |
| Met de poort en het slot | 4 | 35,2 cent |

Het is dus niet alleen een race: ook na elkaar starten kwam op 88 cent uit.

## 2. Wat er gekozen is

**Een trigger op `ai_jobs` toetst het budget bij elke stap naar `running`.**

- **Een lopende job telt voor 8,8 cent**, het dure geval. Een klare job telt voor zijn echte bedrag, met 3 cent als bodem. Het plafond is daarmee het budget plus één dure job: 38,8 cent.
- **Hetzelfde slot per gebruiker als in `vraag_ai_job()`.** Wie die functie herdefinieert, laat de sleutel staan.
- **Wachtende jobs tellen niet mee.** Ze hebben niets gekost en moeten zelf ook langs de poort.
- **Een fout en geen stille `failed`.** Bij een stille omzetting krijgt de Doelcoach een rij terug en roept hij het model alsnog aan.
- **Een job zonder persoon start niet.** Na een accountverwijdering is er geen budget om tegen te toetsen.

**Wat een gebruiker merkt:** wie jobs na elkaar draait, houdt tien gewone jobs per dag. Tegelijk lopen er hoogstens vier.

**Afgewezen: het voorschot verhogen naar 8,8 cent.** Dan passen er nog vier aanvragen in een dag, ook voor wie gewone jobs draait.

**Twee besluiten van Quinten, 23-12-2026** (doorgegeven via orchestrator B):

- **Bij een geweigerde start leest de gebruiker meteen de bestaande budgetzin.** De Doelcoach zet de job op `failed` met de tekst van `coach.daglimiet`, in de taal van het profiel. Zonder dat keek het scherm twee minuten naar een job die nooit loopt.
- **Een mislukte maar betaalde job boekt zijn echte bedrag** als Anthropic het verbruik meestuurt: een afgekapt antwoord, een weigering, een antwoord zonder tekst of zonder geldige JSON. Bij een time-out of een storing is er geen bedrag en telt hij voor 3 cent.

**Gevonden door de security-review: de invoer was in de prompt niet begrensd.** De database begrenst de invoer op 8.000 tekens, maar de Doelcoach zette hem met inspringing in de prompt. 📏 Nagemeten: een diep geneste invoer van 7.801 tekens werd 7.820.502 tekens. De invoer gaat nu zonder inspringing mee. ⚠️ Dit deel werkt pas na de deploy.

⚠️ Een geweigerde start telt daarna zelf voor 3 cent, net als een job die op de gezondheidsvraag geweigerd is. Dat remt het herhalen.

## 3. Wat dit niet dicht

- **Een job ouder dan een dag** valt buiten het venster en telt na de start niet mee. Dat dicht QS8-979. Die moet eerst of tegelijk landen.
- **Een aanroep die op de time-out van 30 seconden stukloopt** kan betaald zijn zonder dat we het bedrag kennen. Hij telt voor 3 cent.
- **8,8 cent is een schatting en geen harde grens.** De uitvoer is begrensd door `MAX_TOKENS`; de invoer is op 4.000 tokens geschat (0182). Een invoer vol emoji kan er meer zijn. Een job kan dan iets duurder uitvallen dan zijn reservering.
- **Een job die op `running` blijft hangen** reserveert 8,8 cent tot hij 24 uur oud is. Vier zulke jobs sluiten die gebruiker een dag af. Zie `docs/ENGINEER-REVIEW.md`.

## 4. Hoe het getoetst is

`tests/rls/ai-budget-start.test.ts` toetst de naad tussen aanvragen en starten, met een race in drie rondes. `tests/beloftes/doelcoach-reservering.test.ts` legt de 8,8 cent naast `MAX_TOKENS` en de prijs in de Doelcoach. `tests/beloftes/doelcoach-budget.test.ts` draait de echte handler: bij een vol budget gaat er niets naar de provider, en een mislukte job boekt zijn bedrag.

📏 Met de hand gebroken, en telkens werd de bedoelde toets rood: het slot weg, een lopende job op het voorschot, wachtende jobs meetellen, het filter op gebruiker weg, het venster weg, de persoonstoets weg, elke statusstap bewaken, stil op `failed` zetten, een klare job op het voorschot, de trigger weg, `MAX_TOKENS` verdubbeld en de prijs verhoogd. In de Doelcoach: de budgetfout niet herkennen, elke fout als budget lezen, altijd Nederlands, een afwijkende zin, het bedrag niet of te laat onthouden, bij een storing nul boeken, en de invoer weer laten inspringen.
