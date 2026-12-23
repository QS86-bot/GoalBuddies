# AI-tekst heeft een bewaartermijn van dertig dagen

**Datum:** 22-12-2026 · **Issue:** QS8-971 · **Migratie:** `0401` · **Besluit:** Quinten, 22-12-2026

## 1. Wat er misging

Wat iemand aan de Doelcoach vraagt en wat die antwoordt, bleef in `ai_jobs` staan
tot het account verwijderd werd. Bij een gezondheidsdoel is dat een bijzonder
persoonsgegeven dat langer bewaard wordt dan nodig (AVG art. 9 en art. 5 lid 1e).

📏 Gemeten op productie op 22-12-2026, alleen gelezen: 2 rijen, allebei ouder dan
30 dagen, soort `plan`, status `done`, samen 4,4181 cent.

## 2. Het besluit

Vastgelegd in twee reacties op QS8-971:

| Na 30 dagen gewist | Blijft staan |
|---|---|
| `input` (doelzin, doeltitel, antwoorden aan de coach), bij alle soorten | gebruiker, doel-id, soort, status, model |
| `output` (het plan of het voorstel) | tokens en bedrag (onwrikbare regel 6) |
| `input_hash` (een korte zin is eruit te raden) | de tijden |
| `error` (kan het AI-antwoord citeren) | bij een tip: het mijlpaal-id in `input`, en de tip in `milestone_tips` |

De app zegt er niets over. De termijn komt in de privacyverklaring (QS8-973).

De termijn loopt vanaf `created_at`, het moment van de aanvraag. Een aanvraag die
nooit afgerond is, heeft geen ander moment.

## 3. Hoe het gebouwd is

1. `ai_tekst_bewaartermijn()` geeft de 30 dagen, op één plek.
2. `wis_oude_ai_teksten()` leegt de velden op de rij zelf, hoogstens 5000 per run.
3. `pg_cron` roept hem elk uur aan op :20, als `wis-oude-ai-teksten`. Dit is de
   eerste `pg_cron`-job zonder Edge Function; hij gebruikt geen geheim en geen net.
4. `ai_teksten_over_termijn()` telt rijen die meer dan drie uur na de termijn nog
   tekst dragen. `uurjobs:controle` is rood boven nul.
5. De trigger `ai_jobs_geen_lege_vraag` weigert een job zonder invoer te starten.

### Waarom wissen op de rij en niet afsplitsen

Een aparte teksttabel raakt de poort, de Doelcoach, `fetchJob()`, RLS en 0344, en
vraagt een deployvolgorde. Hij beschermt niet beter: ook daar moet iets wissen.

### Waarom de hash mee moet

`vraag_ai_job()` hergebruikt een aanvraag die nog `queued` of `running` is op grond
van `input_hash`, zonder datumgrens. Bleef de hash staan, dan kreeg dezelfde zin de
gewiste rij terug. Een lege hash matcht nooit, want `md5()` geeft nooit een lege string.

### Waarom er een trigger bij kwam

Een `queued` rij die gewist is, heeft nog een geldig job-id. Wie dat id heeft, kan de
Doelcoach er rechtstreeks mee aanroepen en laten betalen voor een lege vraag. De
Doelcoach claimt een job met een update van `queued` naar `running` vóór hij het model
aanroept. Weigert de database die update, dan antwoordt hij 409. Zo geldt de regel ook
voor de versie die nu op productie staat, zonder deploy.

### Waarom de controle het resultaat telt en niet de run

Een geslaagde cronrun bewijst niet dat er gewist is. De telling is de belofte zelf. Hij
vangt ook een job die uit staat, een voorwaarde die een veld mist en een achterstand
boven de 5000 per uur.

### Waarom de telling ook naar `finished_at` kijkt

Een oude tip houdt zijn mijlpaal-id en is dus nog te starten. Zijn verse antwoord wist
de volgende run. Telde dat meteen mee, dan kon een gebruiker de controle vals rood
maken. Gevonden door de security-review (Middel) en gerepareerd vóór de merge.

## 4. Wat dit niet doet

- **Een lege vraag die de gebruiker zelf indient.** De trigger dekt wat het wissen
  achterlaat (`{}`). `vraag_ai_job()` neemt ook `[]` of een lege zin aan; dat bestond
  al, valt binnen het eigen dagbudget en staat in `docs/ENGINEER-REVIEW.md`.
- **Oude dumps en rijversies.** Gewiste tekst staat nog in dumps van vóór het wissen,
  en tot een VACUUM in oude rijversies. Zelfde grens als bij 0344.
- **De tip bij de mijlpaal** heeft geen bewaartermijn; dat is besluit 2.
- **Bij de AI-aanbieder** kan een eigen termijn gelden. Dat hoort in QS8-973.
- **Een aanvraag die langer dan een dag wacht** valt buiten het dagbudget: QS8-979.

## 5. De ijking

`tests/rls/ai-tekst-bewaartermijn.test.ts`, 18 toetsen. 📏 Elke grendel met de hand
gebroken op de lokale stack; schoon en na herstel zijn alle 18 groen.

| Mutatie | Rood |
|---|---|
| termijn 29 dagen / 31 dagen | 4 / 12 |
| hash blijft staan | 7, waaronder "geen hit" op een oude `queued` en `running` |
| `error` blijft staan | 5 |
| de tip-invoer wordt ook gewist | 2, waaronder de rem van drie |
| het bedrag wordt gewist | 5 |
| `goal_id` wordt gewist | 3 |
| de wisser kijkt niet naar `output` | 2 |
| de telling kijkt niet naar `error` | 1 |
| de telling zonder speling | 1 |
| `service_role` mag wissen | 1 |
| zonder de claim-trigger | 1 |
| de telling kijkt niet naar `finished_at` | 1 |

📏 Met 50.900 rijen gebruikt de telling de gedeeltelijke index (index only scan).

⚠️ `pg_cron` bestaat lokaal niet. De toets op de planning vangt met een nep-`cron` op
wat de migratie plant en voert dat commando uit. Dat productie hem elk uur draait,
wordt pas na de uitrol gemeten: `docs/DEPLOY.md` §2.12.
