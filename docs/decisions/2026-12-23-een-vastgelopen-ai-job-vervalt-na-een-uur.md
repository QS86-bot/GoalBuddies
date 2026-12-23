# Een vastgelopen AI-job vervalt na een uur

QS8-1005, migratie `0400`. Besluit van Quinten op 23-12-2026: opties 1A en 2A, doorgegeven via orchestrator B. Er is geen Edge Function gewijzigd en geen deploy van een functie nodig.

## 1. Wat er misging

Valt de verbinding weg tussen het aanvragen en het starten van een AI-job, dan blijft hij op `queued` staan. Valt de Doelcoach halverwege weg, dan blijft hij op `running`. Bij dezelfde vraag gaf `vraag_ai_job()` die job terug als `bezig`, zonder leeftijdsgrens.

📏 Gemeten op de lokale stack op 23-12-2026: dat gebeurde bij 10 seconden, 30 minuten, 2 uur, 25 uur en 29 dagen oud, voor allebei de statussen.

📏 Productie, alleen gelezen, zelfde dag: drie jobs, geen enkele op `queued` of `running`.

De app maakte het per scherm anders erg:

| Scherm | Wat er gebeurde met een wachtende job |
|---|---|
| Mijlpalen | niet gestart; twee minuten wachten, dan "Het duurde te lang". "Opnieuw" stuurt dezelfde vraag |
| Weekdoelen | niet gestart; "Opnieuw" stuurt een andere vraag en kwam dus wel los |
| `/doel/plan` | wel gestart. Met de grens van QS8-979 zou hij na een uur ook vastlopen |

## 2. Wat er gekozen is

- **Jonger dan een uur: de app start hem alsnog.** `startAlsHijWacht()` in `src/modules/ai/jobs.ts` kijkt of een hergebruikte job nog op `queued` staat. Alle drie de schermen gebruiken die functie. Dubbel betalen kan zo niet: de Doelcoach claimt een job één keer.
- **Ouder dan een uur: hij telt als vervallen** en dezelfde vraag geeft een nieuwe job. Dat geldt ook voor `running`.
- **De oude rij blijft staan en telt mee in het dagbudget**, voor het voorschot van 3 cent. Vastlopen geeft dus geen gratis poging.

⚠️ **De grens is dezelfde als die van QS8-979.** Die weigert een job te starten die ouder is dan een uur. Is de grens hier ruimer, dan krijgt de gebruiker een job terug die nooit meer kan starten. De twee migraties horen in dezelfde uitrol.

## 3. Afgewezen

- **Alleen de server.** Bij Mijlpalen bleef dezelfde vraag dan het eerste uur hangen.
- **Alleen de app.** Na een uur weigert de database de start en loopt het weer vast.

## 4. Wat dit niet dicht

- Een job die rond het uur start en dan nog loopt, kan een tweede keer betaald worden. De rij staat in `docs/ENGINEER-REVIEW.md`.
- De automatische mijlpaaltip start een wachtende job niet opnieuw. Die staat uit (`TIP_ZONDER_TIK`). Gaat hij weer aan, dan hoort hij deze functie ook te gebruiken. *(Sinds QS8-974 staat hij aan en gebruikt `laadTips()` `startAlsHijWacht()`.)*

## 5. Hoe het getoetst is

De naad heeft drie delen: `tests/rls/ai-vastgelopen-job.test.ts` (aanvragen als gebruiker, claimen als de Doelcoach), `src/modules/ai/start-als-hij-wacht.test.ts` (de app per status) en `tests/beloftes/wachten-op-de-coach.test.ts` (elk scherm dat op een job wacht, gebruikt de functie).

📏 Met de hand gebroken, en telkens werd de bedoelde toets rood:

- **Database:** de voorwaarde weg, de grens op 30 minuten, de grens op een dag, alleen `queued` laten vervallen, `running` nooit hergebruiken, ook de cache op een uur, en vervallen jobs niet meetellen in het budget.
- **App:** een hergebruikte job nooit starten, altijd starten, stoppen als de stand onleesbaar is, helemaal niet starten, en `werkJobAf()` terug in elk van de drie schermen.
