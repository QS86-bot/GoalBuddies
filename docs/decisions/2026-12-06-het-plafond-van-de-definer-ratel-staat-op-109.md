# Het plafond van de definer-ratel gaat naar 109, vóórdat productie er is

**Datum:** 06-12-2026
**Issue:** QS8-181 (vervolg op PR #838, opdracht van Orchestrator B aan sessie B21)
**Status:** gemeten. Plafond 109 besloten door Quinten op 06-12-2026, 19:55 UTC (reactie op QS8-181). 📏 **Op 10-12-2026 om 14:06 UTC op productie gemeten (op 0348): 109, per naam precies de twee hieronder erbij en geen weg.** Zie §7. Tot die meting was 109 afgeleid uit 0346; §1 t/m §6 beschrijven die afleiding zoals ze klaargezet is.
**Raakt:** `scripts/adviseur-controle.mjs`, `tests/scripts/adviseur-controle.test.ts`
**Vorige stand:** `docs/decisions/2026-12-06-het-plafond-van-de-definer-ratel-staat-op-107.md`

## 1. Waarom vooraf, en waarom draft

`adviseur:controle` meet productie, en de ratel slaat twee kanten op. Met 109
in de lijst terwijl productie er 107 heeft, meldt de controle *te ruim*, en dat
is rood. Met 107 in de lijst ná de uitrol is hij ook rood. Er is dus geen
moment waarop één stand van de lijst voor en na klopt. Quinten koos ervoor de
PR vooraf klaar te zetten en direct na de uitrol te laten landen.

📏 Productie, alleen gelezen op 06-12-2026 ±20:25 UTC (`execute_sql`): laatste
migratie **0343** (346 rijen in `schema_migrations`), **107** definer-functies
in `public` die `authenticated` mag uitvoeren, en de twee functies hieronder
bestaan er niet. Vandaag mergen zou `main` dus rood maken.

## 2. Welke twee erbij komen — lokaal per naam vergeleken

0346 geeft twee nieuwe definer-functies aan `authenticated`:

| functie | migratie | grant |
| --- | --- | --- |
| `zet_weekpas_achteraf_in(p_goal_id uuid, p_cycle_start_date date)` | 0346 | regel 604–605: `revoke all … from public, anon, authenticated`, daarna `grant execute … to authenticated` |
| `open_weekpasvensters()` | 0346 | regel 638–639: idem |

📏 **Lokaal gemeten, niet op productie.** Een lege Postgres 16, opgebouwd met
`scripts/schema-opbouwen.sh` uit 0001 t/m 0347 (350 bestanden). Daarop telt
dezelfde query als hierboven **109**. Per naam naast de 107 uit §6 van het
vorige document gelegd: **precies deze twee erbij, nul weg.**

Wat er in 0344 t/m 0347 verder aan definer-functies staat, krijgt geen grant
aan `authenticated`: `ai_job_zonder_persoon()` (0344), de vier uurjobfuncties
(0345), `weekpas_achteraf_belet()`, `verbruik_weekpas()`,
`herbereken_reeks()` en `sluit_verstreken_weken_af()` (0346) en
`vorm_buddygroepen()` (0347). Lokaal gemeten met `has_function_privilege()`.

⚠️ **Wat de lokale meting niet zegt.** De adviseur leest productie en niet de
migratiemap. Hij telt mogelijk anders dan `has_function_privilege()` (op
06-12 kwamen beide op 107 uit, dus de telling liep toen gelijk). En een
uitrol die meer of minder meeneemt dan 0344–0347 geeft een ander getal.
Daarom de productiemeting vóór de merge.

## 3. Per functie

📏 Met `pg_get_functiondef()`, `pg_proc.proacl` en `has_function_privilege()`
op de **lokale** opbouw. Op productie bestaan ze nog niet.

| | `zet_weekpas_achteraf_in` | `open_weekpasvensters` |
| --- | --- | --- |
| definer | ja | ja |
| `search_path` | `public, pg_temp` | `public, pg_temp` |
| `proacl` | `postgres`, `service_role`, `authenticated`; geen `anon`, geen `PUBLIC` | idem |
| `anon` mag uitvoeren | nee | nee |
| toets op `auth.uid()` | `null` geeft `not_signed_in`; daarna `goals` met `owner_id = auth.uid()` en `for no key update`, anders `not_owner`. Pas daarna de toetsen | `where v.user_id = auth.uid()` en een join op `goals` met `owner_id = v.user_id` |
| verdere poort | `weekpas_achteraf_belet()` (niet gegrant): open venster van deze eigenaar, geen weekbelofte op die week, geen lopende keuring, nog niet beschermd, week echt gemist, een pas over | dezelfde `weekpas_achteraf_belet()`; `limit 200` |
| geeft terug | `{ok, reason}` | `goal_id`, `cycle_start_date`, `venster_tot` van de eigen vensters |
| schrijft | via `verbruik_weekpas()` één `spent`-rij in `week_pass_events`, daarna `herbereken_reeks()`. Geen punt | niets (`stable`) |
| tegenslag van een ander | nee: alles hangt aan het eigen doel, en `not_owner` komt vóór elke toets die iets over het doel zou zeggen | nee: alleen eigen rijen |

⚠️ **Twee dingen die de reviewer mag nalopen, geen bevinding.**
- De redenen `weekbelofte_op_deze_week` en `keuring_loopt` zeggen iets over
  `commitments` en `weekly_goals`, die de definer zonder RLS leest. Dat is alleen
  te bereiken voor een doel waarvan de aanroeper eigenaar is (de
  `not_owner`-toets staat ervoor), dus het gaat over eigen gegevens.
- `not_owner` maakt geen onderscheid tussen *bestaat niet* en *is van een
  ander*. Daarmee geeft de functie geen bit over andermans doel-uuid.

## 4. Wat er veranderd is, en de ijking

- `hoogstens` van 107 naar 109. Beide namen met handtekening en migratie in de
  reden, en de zin *"afgeleid uit 0346, nog niet gemeten op productie"*.
- De toets "elke functie bij naam" kreeg een derde lijst
  (`ERBIJ_SINDS_06_12`). De som is nu `81 + 24 + 2 + 2 = hoogstens`.
- Een nieuwe toets houdt de zin *"afgeleid uit 0346, nog niet gemeten op
  productie"* in de reden. ⚠️ **Wie de productiemeting invult, past die toets
  mee aan.** Hij is er om te zorgen dat de zin niet verdwijnt zonder dat er een
  meting voor in de plaats komt.
- De verwachte stand in de test is 109.

Met de hand gebroken in `scripts/adviseur-controle.mjs`:

| mutatie | wat er omviel |
| --- | --- |
| `hoogstens: 110` | 5 toetsen, waaronder "110e definer-functie", "daling van 109 naar 108" en "24 + 2 + 2" |
| `hoogstens: 108` | 10 toetsen: de verwachte stand zelf is rood, en daarmee elke toets die erop bouwt |
| `open_weekpasvensters()` uit de reden | precies één: "noemt open_weekpasvensters() in de reden" |
| de zin "afgeleid uit 0346, nog niet gemeten op" weg | precies één: "zegt met zoveel woorden dat 109 nog niet op productie gemeten is" |

## 5. Wat niet gemeten is

- **De adviseur op productie na de uitrol.** Dat is de voorwaarde voor de merge.
- `pg_get_functiondef()` van beide functies **op productie**. Hier gelezen op de
  lokale opbouw; na de uitrol opnieuw te lezen.
- `npm run adviseur:controle` zelf: vraagt een token voor de Management API.
- De RLS-suite: de lokale stack vraagt de PostgREST-binary, en die staat niet
  in deze container.

## 6. Wat er vóór de merge moet gebeuren

1. 0346 staat op productie (QS8-756, uitrol vanaf 07-12-2026 06:30 UTC).
2. `get_advisors` (security) op productie: de regel
   `authenticated_security_definer_function_executable` meldt **109**, en per
   naam zijn het de 107 uit het vorige document plus de twee hierboven.
3. `pg_get_functiondef()` van beide functies op productie komt overeen met §3.
4. In de reden en in de testkop de zin *"afgeleid uit 0346, nog niet gemeten op
   productie"* vervangen door de meting (datum, tijd, migratiestand), en de
   toets in §4 mee aanpassen. Zelfde zin in de statusregel van dit document.
5. Wijkt het getal af van 109, dan **niet** mergen: dan is de afleiding fout, en
   dat is een eigen bevinding.

## 7. De meting na de uitrol — 10-12-2026

📏 Alleen gelezen, productie `wehgocadxehottiiyvsc`, 10-12-2026 om 14:06 UTC
(`observed_at` 14:06:30Z). Productie staat op **0348** (351 rijen in
`schema_migrations`). U mat hetzelfde om ±14:10 UTC.

| regel | aantal |
| --- | --- |
| `authenticated_security_definer_function_executable` | **109** |
| `anon_security_definer_function_executable` | 1 (`invite_preview`) |
| `security_definer_view` | 3 |
| `rls_enabled_no_policy` | 3 |

Geen nieuw linttype. `has_function_privilege()` op productie geeft ook 109.

**Per naam:** de 109 naast de 107 uit §6 van het vorige document gelegd geeft
precies `open_weekpasvensters()` en
`zet_weekpas_achteraf_in(p_goal_id uuid, p_cycle_start_date date)` erbij, en
nul weg. (`weekpas_standen(p_goal_ids uuid[])` hoort bij de weekpasfuncties
die gemeld worden, maar stond al in de 107.)

**`pg_get_functiondef()` op productie:** de md5 van de definitie en `proacl`
zijn voor alle zes functies uit de nulmeting van 07-12 gelijk aan de lokale
opbouw (PR #867):

| functie | `proacl` | md5 |
| --- | --- | --- |
| `zet_weekpas_achteraf_in(uuid,date)` | `postgres`, `service_role`, `authenticated` | `a9ce454e463c8fffd2c7a8ab7a947c3b` |
| `open_weekpasvensters()` | `postgres`, `service_role`, `authenticated` | `95a94f1c4601cfb460bea58786c3d3c4` |
| `weekpas_achteraf_belet(uuid,uuid,date)` | `postgres`, `service_role` | `d3690eac534771d25839d57b7bfa2bf2` |
| `herbereken_reeks(uuid,uuid)` | `postgres`, `service_role` | `0b5e6ee81d608aefc36f0ee09ecba0b3` |
| `sluit_verstreken_weken_af(uuid,date)` | `postgres`, `service_role` | `2fb0cc2174867c353cd3b9f44757914a` |
| `verbruik_weekpas(uuid,uuid,date)` | `postgres`, `service_role` | `0179d3c265f1fd96ce534f457ce01c1d` |

Alle zes: definer, `search_path` op `public, pg_temp`, niet uitvoerbaar door
`anon`. Daarmee geldt §3 voor productie en niet alleen voor de lokale opbouw:
de definitie is byte voor byte dezelfde.


⚠️ De toets uit §4 die de zin *"afgeleid uit 0346, nog niet gemeten op productie"* vasthield, houdt nu de meting vast: de reden moet *"Gemeten op 10-12-2026"* en **109** noemen, en mag *"nog niet gemeten op"* niet meer bevatten.
