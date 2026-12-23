# Het plafond van de definer-ratel staat op 143, en anon op 3

**Datum:** 23-12-2026
**Issue:** QS8-1046 (opdracht van Orchestrator B aan sessie B182, na de uitrol van E2 ronde 1)
**Status:** gemeten op productie, alleen lezen. Geen migratie nodig: niets is geërfd.
**Raakt:** `scripts/adviseur-controle.mjs`, `tests/scripts/adviseur-controle.test.ts`
**Vorige stand:** `docs/decisions/2026-12-06-het-plafond-van-de-definer-ratel-staat-op-109.md`

## 1. De meting

📏 Productie, op 23-12-2026 om 16:39 UTC, na de uitrol van `main` `d1d916cf`
(migraties 0367–0418 live). Alleen `select` via `execute_sql`, en daarna
`get_advisors` en `npm run adviseur:controle` tegen de Management API.

|                                           | adviseur | `has_function_privilege()` | plafond tot nu |
| ----------------------------------------- | -------- | -------------------------- | -------------- |
| definer, uitvoerbaar door `anon`          | 3        | 3                          | 1              |
| definer, uitvoerbaar door `authenticated` | 143      | 143                        | 109            |

Per naam vergeleken met de 105 van §6 in
`docs/decisions/2026-11-22-het-plafond-van-de-definer-ratel-staat-op-105.md`
plus de twee van 06-12 en de twee van 10-12: **34 erbij, nul weg.** Voor `anon`
zijn er twee bij: `bewaar_proefplan` en `wis_proefplan`.

## 2. Besloten of geërfd

**Besloten, alle 36.** Dat is op drie manieren vastgesteld:

1. **De migratie.** Elke functie doet `revoke … from public, anon, authenticated`
   (regel 4 van CLAUDE.md) en daarna `grant execute … to <rol>`. Gelezen met
   commentaar eruit en witruimte plat, op de manier van
   `tests/rls/functiegrants.test.ts`.
2. **De `proacl` op productie.** Overal `{postgres, service_role, <rol>}`. Geen
   `PUBLIC`, en geen `anon` bij de authenticated-functies. De twee
   anon-functies hebben `authenticated` níét.
3. **De generieke toets van `functiegrants.test.ts`, nagebootst op productie.**
   Elke grant-handtekening uit de migraties gaat door `to_regprocedure()` en
   wordt naast `has_function_privilege()` gelegd, voor élke definer-functie en
   niet alleen de 36. Uitkomst: **0 rechten zonder grant-regel**, van 146.

De vraag "geërfd via default privileges" heeft dus geen geval. Daarom is er
geen migratie voor ronde 2 en geen nieuwe test die op erven rood wordt. Die
test bestaat al: de tweede toets in `tests/rls/functiegrants.test.ts` is
precies die klasse, voor élke functie. ⚠️ Hij draait alleen met een stack
(`rlsTestsConfigured`), en de nagebootste versie hierboven is wat er vandaag
op productie gemeten is.

## 3. De twee oningelogde functies

| functie                                                                          | migratie       | waarom zonder login                                                                                                                                                  |
| -------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bewaar_proefplan(p_doel text, p_dagen integer, p_drukte text, p_ervaring text)` | 0396 (QS8-952) | Besluit Quinten 22-12-2026, optie b: een bezoeker zonder account laat zijn proefplan zeven dagen staan. Een rem van 120 per uur voor iedereen samen, geen leesrecht. |
| `wis_proefplan(p_sleutel text)`                                                  | 0396 (QS8-952) | Trekt een bewaard proefplan weer in, alleen met de sleutel.                                                                                                          |
| `invite_preview(code text)`                                                      | 0131 (QS8-236) | Bekend: je bekijkt een uitnodiging vóór je een account hebt.                                                                                                         |

Het script voorspelde deze drie al ("ná de uitrol van 0396 worden het er drie").
De toetsen staan in `tests/rls/proefplan-mee.test.ts` en
`tests/rls/anonleesrecht.test.ts`.

## 4. De 34 voor `authenticated`

Alle 34 hebben `set search_path = public, pg_temp`. Dertig noemen `auth.uid()`
in hun eigen lichaam. Vier doen dat via een helper, en die keten is op
productie nagelopen.

| functie                                                                                                     | migratie                               | issue   | recht    | poort                                                                     |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------- | -------- | ------------------------------------------------------------------------- |
| `open_adempauzeroutes()`                                                                                    | 0357                                   | QS8-874 | besloten | `auth.uid()` in het lichaam                                               |
| `teamdoel_afrondstand(p_team_goal_id uuid)`                                                                 | 0359                                   | QS8-878 | besloten | `auth.uid()` in het lichaam                                               |
| `trek_teamdoel_afronding_in(p_team_goal_id uuid)`                                                           | 0360 (grant herhaald in 0411, QS8-886) | QS8-884 | besloten | `auth.uid()` in het lichaam                                               |
| `archiveer_organisatie(p_organization_id uuid, p_bevestigd boolean)`                                        | 0364                                   | QS8-880 | besloten | `auth.uid()` in het lichaam                                               |
| `mijn_aandeel_is_los(p_goal_id uuid)`                                                                       | 0364                                   | QS8-880 | besloten | `auth.uid()` in het lichaam                                               |
| `teamdoelen_wachtend(p_team_goal_ids uuid[])`                                                               | 0365                                   | QS8-883 | besloten | `auth.uid()` in het lichaam                                               |
| `bevestig_delen(p_goal_id uuid, p_group_id uuid, p_zichtbaarheid text, p_bevestigd boolean)`                | 0368                                   | QS8-977 | besloten | `auth.uid()` in het lichaam                                               |
| `houd_straf(p_commitment_id uuid, p_bevestigd boolean)`                                                     | 0369                                   | QS8-982 | besloten | `auth.uid()` in het lichaam                                               |
| `mijn_groepstoestemmingen(p_group_id uuid)`                                                                 | 0370                                   | QS8-925 | besloten | `auth.uid()` in het lichaam                                               |
| `zet_groepstoestemming(p_group_id uuid, p_antwoord text, p_tekstversie integer, p_herkomst text)`           | 0370                                   | QS8-925 | besloten | `auth.uid()` in het lichaam                                               |
| `groep_dagzetten(p_group_id uuid, p_na uuid, p_limiet integer)`                                             | 0372                                   | QS8-956 | besloten | `auth.uid()` in het lichaam                                               |
| `trek_dagzet_terug(p_dagzet_id uuid)`                                                                       | 0372                                   | QS8-956 | besloten | `auth.uid()` in het lichaam                                               |
| `zet_dagzet_voorkeur(p_group_id uuid)`                                                                      | 0372                                   | QS8-956 | besloten | `auth.uid()` in het lichaam                                               |
| `profiel_weekdoelen_van_lid(p_user uuid)`                                                                   | 0373                                   | QS8-960 | besloten | `lid_deelt_met_groep()` → `groep_deelleden()` → `lid_van_levende_groep()` |
| `groep_deze_week(p_group_id uuid, p_period_start date)`                                                     | 0374                                   | QS8-927 | besloten | `lid_van_levende_groep()`                                                 |
| `groep_pauzes(p_group_id uuid)`                                                                             | 0375                                   | QS8-958 | besloten | `lid_van_levende_groep()`                                                 |
| `groep_xp(p_group_id uuid, p_limit integer, p_offset integer)`                                              | 0376                                   | QS8-957 | besloten | `lid_van_levende_groep()`                                                 |
| `por(p_group_id uuid, p_ontvanger uuid)`                                                                    | 0378                                   | QS8-928 | besloten | `auth.uid()` in het lichaam                                               |
| `porbare_leden(p_group_id uuid)`                                                                            | 0378                                   | QS8-928 | besloten | `auth.uid()` in het lichaam                                               |
| `mijn_porren()`                                                                                             | 0378                                   | QS8-928 | besloten | `auth.uid()` in het lichaam                                               |
| `porren_gezien(p_ids uuid[])`                                                                               | 0378                                   | QS8-928 | besloten | `auth.uid()` in het lichaam                                               |
| `porren_uit()`                                                                                              | 0378                                   | QS8-928 | besloten | `auth.uid()` in het lichaam                                               |
| `zet_porren_uit(p_uit boolean)`                                                                             | 0378                                   | QS8-928 | besloten | `auth.uid()` in het lichaam                                               |
| `applaus_bij(p_completion_ids uuid[])`                                                                      | 0382                                   | QS8-932 | besloten | `auth.uid()` in het lichaam                                               |
| `geef_applaus(p_completion_id uuid, p_group_id uuid, p_soort text)`                                         | 0382                                   | QS8-932 | besloten | `auth.uid()` in het lichaam                                               |
| `vraag_todo_voorstel(p_tekst text, p_toestemming text)`                                                     | 0385                                   | QS8-902 | besloten | `auth.uid()` in het lichaam                                               |
| `neem_todo_voorstel(p_job_id uuid)`                                                                         | 0385                                   | QS8-902 | besloten | `auth.uid()` in het lichaam                                               |
| `zet_groepsgoedkeuring(p_group_id uuid, p_aan boolean, p_bevestigd boolean)`                                | 0387                                   | QS8-926 | besloten | `auth.uid()` in het lichaam                                               |
| `mijn_proefplan(p_sleutel text)`                                                                            | 0396                                   | QS8-952 | besloten | `auth.uid()` in het lichaam                                               |
| `wis_mijn_proefplan()`                                                                                      | 0396                                   | QS8-952 | besloten | `auth.uid()` in het lichaam                                               |
| `groepsuitdaging(p_group_id uuid)`                                                                          | 0397                                   | QS8-935 | besloten | `auth.uid()` in het lichaam                                               |
| `start_groepsuitdaging(p_group_id uuid, p_start date, p_weken integer, p_regels text, p_bevestigd boolean)` | 0397                                   | QS8-935 | besloten | `auth.uid()` in het lichaam                                               |
| `stop_groepsuitdaging(p_group_id uuid, p_bevestigd boolean)`                                                | 0397                                   | QS8-935 | besloten | `auth.uid()` in het lichaam                                               |
| `meld_uitdaging(p_group_id uuid, p_uitdaging_id uuid, p_reden text, p_toelichting text)`                    | 0398                                   | QS8-948 | besloten | `auth.uid()` in het lichaam                                               |

## 5. Security-review

`security-reviewer` heeft de laatste definitie van elk van de 36 gelezen. Twee
worden in 0357–0418 opnieuw gedefinieerd: `trek_teamdoel_afronding_in` (0411) en
`groep_deze_week` (0375). Allebei houden ze hun handtekening en hebben ze geen
`drop`, dus de ACL blijft staan.

**Oordeel: akkoord. Geen recht hoeft ingetrokken te worden.** Er is niets met
ernst Kritiek, Hoog of Middel.

- **Anon.** Er is geen leesrecht op `proefplannen`. `wis_proefplan` geeft
  `void` terug, dus je kunt er niet mee peilen of een sleutel bestaat. De
  sleutel heeft ongeveer 244 bits willekeur en de tabel bewaart alleen de
  sha256. De rem van 120 per uur voor iedereen samen kan door één bezoeker vol
  gezet worden; dat staat al als Laag in `docs/ENGINEER-REVIEW.md`. Dat
  `authenticated` deze twee niet heeft, is juist: een ingelogde gebruiker heeft
  geen bewaarpad nodig.
- **De vier zonder eigen `auth.uid()`.** De keten klopt.
  `lid_van_levende_groep()` (0333) eist `m.user_id = auth.uid()`, een actief
  lid en een groep die niet gearchiveerd is. Een niet-lid of een lege sessie
  krijgt nul rijen.
- **Een orakel over een ander zonder lidmaatschapstoets:** niet gevonden.
- **Een `revoke` die `authenticated` vergeet, in 0357–0418:** niet gevonden.

Twee bevindingen zijn als **Laag** toegevoegd aan `docs/ENGINEER-REVIEW.md`. Ik
heb ze zelf in de migratie gecontroleerd. Het is dezelfde klasse die 0411
repareerde: een niet-lid neemt een lock vóór de toegangstoets.

- `archiveer_organisatie()`: 0364, `for update` vóór `is_organisatiebeheerder()`.
- `zet_groepstoestemming()`: 0370, `for share` op `groups` vóór de ledentoets.

Ze lekken niets en houden een andere schrijver hoogstens één korte transactie
op.

📏 Een vraag die de review niet kon beantwoorden, heb ik op productie
nagekeken: de cronjob `wis-verlopen-proefplannen` staat actief, op `25 * * * *`.
Of er vóór PostgREST een rem per IP zit, is niet gemeten.

## 6. Wat er veranderd is, en de ijking

- `anon_security_definer_function_executable`: `hoogstens` 1 → **3**, met de drie namen in de reden.
- `authenticated_security_definer_function_executable`: `hoogstens` 109 → **143**, met de 34 handtekeningen in de reden.
- De test kent de 34 als `ERBIJ_SINDS_10_12` en toetst dat elk in de reden staat. Hij toetst ook de drie anon-namen.

📏 **Met de hand gebroken, elk één keer, en elk werd rood op de bedoelde toets:**
`hoogstens: 142` (de ratel en de optelling), `applaus_bij` uit de reden
(`noemt applaus_bij(p_completion_ids uuid[]) in de reden`, één toets) en anon
`hoogstens: 2` (de anon-ratel). Daarna teruggezet: 94 van 94 groen.

📏 **Tegen productie:** `npm run adviseur:controle` op `origin/main` geeft rood
(_hoogstens 109 en komt 143 keer voor_). Met deze wijziging geeft hij
_153 bevindingen, allemaal verklaard_.

⚠️ **Bijvangst, niet opgelost:** de MCP-tool `get_advisors` geeft sinds deze
meting een gegroepeerde vorm (`{name, count, findings: [{detail, metadata}]}`),
zonder `cache_key`. `normaliseer()` zou die vorm accepteren en verkeerd tellen:
één bevinding per regel. Het script gebruikt de Management API, en die geeft
nog de platte vorm met `cache_key` (gemeten: HTTP 200, 153 lints). Wie het
antwoord van de MCP-tool in `beoordeel()` stopt, krijgt dus een vals beeld.
