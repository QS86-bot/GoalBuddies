# Het AI-budget geldt ook bij de start van een job

QS8-1004, migratie `0367`. De poort werkt zonder deploy van de Doelcoach.

## 1. Wat er misging

`vraag_ai_job()` toetst het dagbudget van 30 cent bij het **aanvragen**. Een wachtende job telt daar voor het voorschot van 3 cent. Bij het **starten** keek de Doelcoach alleen of de job van jou is en nog op `queued` staat.

📏 Gemeten op de lokale stack op 23-12-2026, met gelijktijdige verzoeken door PostgREST en de claim-update van de Doelcoach:

| Situatie | Gestart van de 10 | Kosten aan 8,8 cent per job |
|---|---|---|
| Vóór `0367`, tegelijk of na elkaar | 10 | 88 cent |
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

## 3. Wat dit niet dicht

- **Een job ouder dan een dag** valt buiten het venster en telt na de start niet mee. Dat dicht QS8-979. Die moet eerst of tegelijk landen.
- **Een betaalde job die op `failed` eindigt** telt voor 3 cent, ook als Anthropic het verbruik meestuurde. Gelezen in de code, niet gemeten. Dit ligt als vraag bij Quinten.
- **Wat iemand ziet bij een geweigerde start.** De Doelcoach antwoordt met 409 en de job blijft op `queued`. Het scherm wacht dan ongeveer twee minuten en zegt dat het te lang duurt. Ook dit ligt bij Quinten.
- **8,8 cent is een berekening en geen meting.** De uitvoer is begrensd door `MAX_TOKENS`; de invoer is op 4.000 tokens geschat (0182).

## 4. Hoe het getoetst is

`tests/rls/ai-budget-start.test.ts` toetst de naad tussen aanvragen en starten, met een race in drie rondes. `tests/beloftes/doelcoach-reservering.test.ts` legt de 8,8 cent naast `MAX_TOKENS` en de prijs in de Doelcoach.

📏 Met de hand gebroken, en telkens werd de bedoelde toets rood: het slot weg, een lopende job op het voorschot, wachtende jobs meetellen, het filter op gebruiker weg, het venster weg, de persoonstoets weg, elke statusstap bewaken, stil op `failed` zetten, een klare job op het voorschot, de trigger weg, `MAX_TOKENS` verdubbeld en de prijs verhoogd.
