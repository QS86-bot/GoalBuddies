# Een AI-kostenrij overleeft het account, zonder persoon en zonder tekst

**Datum:** 06-12-2026 · **Issue:** QS8-830 · **Migratie:** `0344` · **Besluit:** Quinten, 06-12-2026, optie A

## 1. Wat er misging

`ai_jobs.user_id` stond sinds `0001` op `on delete cascade` naar `profiles`.
Verwijderde iemand zijn account, dan verdwenen al zijn AI-jobs, en daarmee ook
`cost_cents` en de tokens. Onwrikbare regel 6 zegt: log de kosten per user-id.
Wat de AI in totaal gekost heeft, viel na een verwijdering niet meer na te
rekenen.

Voor `goal_id` was dezelfde klasse al gerepareerd in `0182`
(`docs/decisions/2026-09-06-een-quotum-dat-telt-weegt-niets.md` §11a). Voor
`user_id` niet.

📏 **Gemeten op productie op 06-12-2026, alleen gelezen:**

| Wat | Uitkomst |
|---|---|
| `ai_jobs_user_id_fkey` | `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`, kolom NOT NULL |
| `ai_jobs_goal_id_fkey` | `ON DELETE SET NULL` (0182) |
| Een ander kostentotaal | geen. Alleen `ai_jobs` heeft kosten- of tokenkolommen. `ai_kosten_per_week()` is een som over `ai_jobs`. |
| Triggers, realtime | geen trigger op `ai_jobs`, niet in een publicatie |
| Policy | alleen `ai_jobs_select`: `user_id = (select auth.uid())` |
| Rijen | 2, allebei met `cost_cents` |

## 2. Het besluit

Quinten koos optie A: alleen het bedrag blijft over. `user_id` en `goal_id`
worden null, `input` en `output` worden gewist. `cost_cents`, de tokens,
`model`, `kind`, `status` en de tijden blijven staan.

De afgewezen opties: B (alles weg, zoals het was) en C (een apart dagtotaal
zonder persoon).

## 3. Hoe het gebouwd is

1. `user_id` mag null zijn, en de vreemde sleutel staat op `on delete set null`.
2. Een BEFORE-trigger `ai_jobs_zonder_persoon` vuurt op elke insert en update
   waarin `user_id` null is. Hij zet `goal_id`, `output` en `error` op null,
   `input` op `'{}'` en `input_hash` op `''`.
3. De CHECK `ai_jobs_zonder_persoon_zonder_tekst` weigert een rij zonder
   persoon die nog een doel of tekst draagt.

### Waarom een trigger en niet een regel in `verwijder_mijn_account()`

Een account verdwijnt langs meer dan één route: de RPC, het dashboard en de
admin-API (`delete from auth.users`). Ze komen allemaal uit bij dezelfde
cascade, en `on delete set null` is voor Postgres een UPDATE op `ai_jobs`.
Daarop vuurt de trigger. Een regel in de RPC dekt alleen de RPC. Zelfde les als
`0322` (de laatste beheerder sluit de deur).

### Waarom de trigger wist en niet weigert

Een job die `running` is op het moment van verwijderen, wordt daarna nog door
de Doelcoach afgerond. Die schrijft `output` en `cost_cents` in één update. Een
CHECK alleen zou die update weigeren, en dan gaat juist het bedrag verloren. De
trigger wist dus de tekst en laat de kosten binnenkomen. 📏 Getoetst: de
afgeronde job heeft daarna `cost_cents = 1.7` en `output` null.

### Waarom er toch een CHECK achter staat

De trigger is een schrijver; de belofte is een eigenschap van de rij. Wordt de
trigger later gedropt of uitgezet, dan weigert de CHECK de rij.

⚠️ **Gevolg: zonder de trigger faalt een accountverwijdering.** De cascade zet
dan `user_id` op null terwijl de tekst blijft staan, en de CHECK weigert dat.
📏 Met de hand gemeten: trigger gedropt → de verwijdering geeft een fout. Dat
is de goede kant op (luid, en er lekt niets), maar het blokkeert het wisrecht
tot de trigger terug is. Het staat als rij in `docs/ENGINEER-REVIEW.md`.

## 4. Aannames

⚠️ **Ik wis meer dan de vier kolommen uit het besluit.** Het besluit somt op
wat blijft staan. Twee kolommen staan in geen van beide lijsten, en die wis ik:

- `input_hash` wordt `''`. Het is een hash van de invoer, dus van tekst van de
  gebruiker. Een korte doeltitel is uit zo'n hash terug te raden.
- `error` wordt null. Meestal komt de melding uit de code, maar een
  `JSON.parse`-fout citeert een stuk van het AI-antwoord, en dat gaat over het
  doel van de gebruiker.

Dit is de voorzichtige kant voor het wisrecht en kost niets voor de
kostentelling. Wil Quinten een van de twee bewaren, dan is dat één regel in de
trigger en één in de CHECK.

⚠️ **`database.types.ts` is niet hergenereerd.** Het bestand komt van
productie, en daar staat `0344` nog niet. Na de uitrol wordt `user_id` daar
`string | null`. De client leest alleen zijn eigen rijen, dus voor hem is
`user_id` nooit null.

## 5. Wie een rij zonder persoon nog ziet of telt

| Lezer | Gedrag | Getoetst |
|---|---|---|
| `ai_jobs_select` | `null = auth.uid()` is nooit waar: geen enkele gebruiker leest hem | ja, en de mutatie `or user_id is null` op de policy maakt de test rood |
| `anon` | geen SELECT (0261) | gemeten op productie (alleen REFERENCES) |
| `vraag_ai_job()`, `ai_verbruik()` | filteren op `user_id = auth.uid()`: telt voor niemands quotum | ja, voor `ai_verbruik()` |
| De Doelcoach | weigert een job waarvan `user_id` niet de aanroeper is: een `queued` job draait nooit meer | gelezen in `supabase/functions/doelcoach/index.ts`, niet getoetst |
| `ai_kosten_per_week()` | telt de rij mee in jobs, tokens en kosten, niet in `gebruikers` | gelezen, niet getoetst |

## 6. De test en de ijking

`tests/rls/ai-kostenlog-na-accountverwijdering.test.ts` verwijdert een account
via `verwijder_mijn_account()` als de gebruiker zelf, en kijkt daarna naar de
rijen. Zes toetsen.

📏 Elke grendel apart met de hand gebroken op de lokale stack:

| Mutatie | Rood |
|---|---|
| vreemde sleutel terug op `cascade` | 5 van 6 |
| trigger gedropt | 5 van 6 (de verwijdering faalt op de CHECK) |
| CHECK gedropt | 1 van 6 (de toets met de trigger uit) |
| trigger wist `error` niet | 3 van 6 |
| policy met `or user_id is null` | 1 van 6 |

⚠️ In de eerste versie bleven bij de cascade-mutatie twee toetsen groen: "geen
woord achtergelaten" en "voor niemand leesbaar" zijn ook waar als de rijen weg
zijn. Beide toetsen eisen nu eerst dat de twee rijen er nog zijn.

## 7. Security-review

Oordeel: akkoord, met niets op Kritiek of Middel. De reviewer toetste op de
lokale stack: geen lezer van een rij zonder persoon (policy, grants, realtime,
views, functies), geen invloed op een ander zijn quotum, geen tekst die
achterblijft (ook niet via `service_role`: de trigger wist bij elke schrijfactie),
en een verwijdering die lukt met jobs in alle vier de statussen.

Drie bevindingen op Laag. Twee staan in `docs/ENGINEER-REVIEW.md`: een tip-job
die tijdens de verwijdering loopt verliest zijn bedrag, en een `queued` job
blijft op `queued` staan. De `queued` job zet ik bewust níet op `failed`, omdat
het besluit zegt dat de status blijft. De derde is niet nieuw: gewiste tekst
staat tot een VACUUM nog fysiek in oude rijversies en in eerdere dumps, net als
bij de oude cascade.

Dat een nieuw account een nieuw dagquotum krijgt is ook niet nieuw. De rem
daarop is de limiet op registraties in Supabase Auth.

## 8. Wat de gebruiker hierover leest — QS8-845

De uitleg bij Account verwijderen (`profiel.verwijder_uitleg` in `src/shared/i18n/nl.ts`
en `en.ts`) noemt de kostenrij sinds QS8-845. De zin staat los van "die zijn van hen",
want de kostenrij is niet van de buddy's. Hij noemt wat er gewist wordt ("zonder jou, je
doel of je tekst") en waarom de rij blijft ("zodat we onze kosten kunnen blijven tellen").
Er staat bewust geen "alleen het bedrag" in, want tokens, model, soort, status en tijden
blijven ook staan. Er staat ook geen "anoniem" in, want de tijdstippen blijven staan.
`tests/beloftes/de-verwijderuitleg-noemt-de-kostenrij.test.ts` toetst de zin in beide
talen op de catalogus.

⚠️ Verandert wat 0344 laat staan of wist, dan klopt deze zin niet meer. Werk hem dan in
dezelfde PR bij.
