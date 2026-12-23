# Een AI-job start binnen een uur na de aanvraag, of nooit

QS8-979, migratie `0399`. Er is geen Edge Function gewijzigd en geen deploy nodig.

## 1. Wat er misging

Het dagbudget (0182) telt jobs op `created_at`, over de laatste 24 uur. `vraag_ai_job()` controleert het budget bij het **aanvragen**. De Doelcoach controleert bij het **starten** alleen van wie de job is en of hij nog op `queued` staat. Een job die langer dan een dag bleef staan, telde dus niet meer mee en was nog wel te starten.

📏 Gemeten op de lokale stack op 23-12-2026:

- Tien jobs klaargezet. 25 uur later meldt `ai_verbruik()` 0 cent.
- Daarna een vol budget van 30 cent opgemaakt met tien nieuwe jobs.
- De tien oude startten alsnog alle tien. Aan 8,8 cent per job (de dure job uit `tests/rls/ai-budget.test.ts`) is dat samen 118 cent, terwijl de meter 30 bleef zeggen.

Wie dagen spaart, spaart tien jobs per dag. Er was geen bovengrens.

📏 Productie, alleen gelezen op dezelfde dag: drie jobs, geen enkele op `queued` of `running`.

## 2. Wat er gekozen is

**De database weigert een job te starten die ouder is dan een uur.** De trigger `ai_jobs_te_oud_om_te_starten` bewaakt elke stap naar `running`.

- **Een uur en niet een dag.** Met een dag start je alles op 23:59, en dan telt het een minuut later niet meer mee. Met een uur telt een gestarte job nog minstens 23 uur mee.
- **Een fout en geen stille `failed`.** De Doelcoach leest of zijn update een rij teruggeeft. Bij een stille omzetting komt die rij terug en roept hij het model alsnog aan. Bij een fout stopt hij met 409.
- **De gebruiker merkt er niets van.** De app start alleen een job die hij net heeft aangemaakt (`hergebruikt` is `false`). Een oude job starten kan alleen met een rechtstreeks API-verzoek.

**Afgewezen: het budget opnieuw berekenen bij de start.** Dat vraagt een kolom `started_at` en een wijziging in `vraag_ai_job()` en `ai_verbruik()`, voor jobs die de app nooit start.

## 3. Wat dit niet dicht

- **Tien verse jobs klaarzetten en ze daarna alle tien starten.** Elke wachtende job telt voor het voorschot van 3 cent, ook als hij meer gaat kosten. 📏 Gemeten: tien jobs aan 8,8 cent kosten 88 cent bij een budget van 30. De meter ziet dat achteraf wel, als de jobs op `done` eindigen. De kop van 0182 noemt ongeveer 43 cent als plafond; dat klopt dus niet. De rij staat in `docs/ENGINEER-REVIEW.md`.
- **Een mislukte job die wel betaald is.** Kapt het antwoord af op `max_tokens`, dan gooit `vraagClaude()` een fout zonder het verbruik mee te geven. De job staat dan op `failed` zonder bedrag en telt voor 3 cent. Gevonden door de security-review, alleen gelezen in de code.
- **Een job die op `queued` blijft hangen.** 📏 Gemeten: `vraag_ai_job()` geeft een job van 25 uur oud bij dezelfde vraag terug als `bezig`. De app start een hergebruikte job niet, dus de gebruiker wacht op niets. Dat was al zo. Sinds 0399 mag `vraag_ai_job()` zo'n oude job veilig overslaan, want hij kan nooit meer starten.
- **Precies 24 uur.** Een job telt vanaf de aanvraag en niet vanaf de start. Rond de wissel passen er dus hooguit twee dagbudgetten in 24 uur. Dat stapelt niet op.

## 4. Hoe het getoetst is

De naad heeft twee kanten: `tests/rls/ai-budget.test.ts` claimt met de update van de Doelcoach, en `tests/beloftes/doelcoach-claim.test.ts` draait de echte handler tegen een geweigerde claim.

📏 Met de hand gebroken, en telkens werd de bedoelde toets rood: de trigger uit, de grens op een dag, de grens op 30 minuten, alleen `queued` bewaken, elke statusstap weigeren, stil op `failed` zetten, en in de Doelcoach een fout of een lege uitkomst als claim tellen.

📏 De gedeployde Doelcoach (versie 26) is op 23-12-2026 alleen gelezen: `index.ts` is gelijk aan `main`, dus hij claimt op dezelfde manier. De weigering zelf is niet op productie uitgevoerd.
