# Een groepsgenoot ziet alleen de lopende week en wat op goedkeuring wacht

**Datum:** 23-12-2026 · **Issue:** QS8-1041 · **Migratie:** 0434 (batch ronde 3) ·
**Besluit:** Quinten, 23-12-2026, optie B (reactie op QS8-1041; MC van B177, onderdeel 4)

## 1. Het spoor

De security-review van #1054 (QS8-1022) vond het, en het bestond al: in een beschermde groep liet
`weekly_goals_select` een groepsgenoot `todo`, `pending` en `approved` zien, en geen `missed`, `carried`,
`cancelled` of `excused`. Wie vóór en na de rollover `GET /rest/v1/weekly_goals?select=id` deed, zag een week
verdwijnen als ze gemist of gepauzeerd was en blijven staan als ze gehaald was. §4 van 002 aanvaardt de
*afwezigheid* van een weekdoel als zwak signaal; een week die eerst zichtbaar was en dan wegvalt, is sterk.

## 2. Het besluit

Optie B: een groepsgenoot ziet van een ander alleen

- de lopende week van de eigenaar (`cycle_start_date` tussen `eigenaarsdatum() - 6` en `eigenaarsdatum()`), met
  status `todo` of `approved`;
- elke week die op `pending` staat, ook buiten dat venster.

**Ook een goedgekeurde oudere week verdwijnt.** Dat was een MUST-ALLOW van het issue ("een goedgekeurde week blijft
zichtbaar"), en Quinten heeft die voor groepsgenoten bewust aangepast. Het is de prijs die het spoor dicht maakt:
elke week verdwijnt nu op een moment dat alleen van de klok afhangt, en het verdwijnen zegt niets meer. Optie A (een
gesloten week neutraal als "afgesloten") is afgewezen: die vraagt een view én het opgeven van "goedgekeurd" bij oude
weken, en geeft de groep een lijst die niets zegt.

## 3. Hoe het gebouwd is

`groepsgenoot_ziet_weekdoel(p_weekly_goal_id)`, een `security definer`-helper, vervangt in `weekly_goals_select`
de tak `shares_group_with_goal(goal_id) and status <> all (…)`. De policy roept hem aan als
`status in ('pending', 'todo', 'approved') and groepsgenoot_ziet_weekdoel(id)`. Drie keuzes:

1. **Een helper die alleen een bestaand weekdoel-id aanneemt.** `eigenaarsdatum()` en `profiles.tz` zijn sinds 0134
   niet aan `authenticated` gegeven, en dat blijft zo. ⚠️ **De eerste versie nam `(goal_id, cycle_start, status)`
   aan, en dat was een orakel.** 📏 De security-review mat dat Bram, groepsgenoot van een Anna in
   `Pacific/Auckland`, via `POST /rpc/groepsgenoot_ziet_weekdoel` met de datums 15 tot en met 25-12 precies voor
   18 tot en met 24-12 `true` kreeg, en daaruit haar lokale datum las (24-12, terwijl het in UTC 23-12 was). Door elk
   uur te vragen kreeg hij haar UTC-offset. Nu leest de helper datum en status zelf uit de rij. Over een datum
   waarvoor geen rij bestaat zegt hij niets, en over een bestaande rij zegt hij wat de policy al zegt. Getoetst: de
   vorm met een datum bestaat niet meer, een verzonnen id geeft `false`, een niet-lid krijgt `false`.
2. **De statustoets staat in de policy, vóór de helper.** De status is een kolom die de lezer al ziet, dus daar
   filteren geeft niets weg. In de helper staat eerst het venster (een join op `profiles`, geen geneste definer) en
   pas dan `shares_group_with_goal()`. Zie §6 voor de prestatie.
3. **`pending` buiten het venster blijft.** `completion_approvals_insert` en `openstaande_beoordelingen()` lezen het
   weekdoel met de rechten van de beoordelaar. Een wachtende week die daarna goed- óf afgekeurd wordt, verdwijnt
   in beide gevallen.

## 4. Wat er mee verandert

Policies die `weekly_goals` in een subquery lezen, erven de grens (RLS geldt ook daar): `completions_select`,
`completion_approval_rules_select` en daarmee `bewijsfotos_select` (002 rij 33). De voltooiing en de bewijsfoto van
een oudere week van een ander zijn dus ook weg. `goal_dashboard` staat op `security_invoker = true` en telt voor een
groepsgenoot alleen de zichtbare weken.

📏 Nagelopen op de lokale stack (pg_proc, pg_policies en de client), 23-12-2026:

| Oppervlak | Leest `weekly_goals` als | Gevolg |
|---|---|---|
| De Ketting (`chain_links`, `ketting_stand()`) | leest het niet | geen |
| Het groepsoverzicht (`group_overview()`) | leest het niet | geen |
| Het klassement (`groep_klassement()`, `klassement_standen()`) | `points_ledger`, definer | geen |
| Applaus (`geef_applaus()`, `applaus_bij()`) | definer | geen |
| De seizoensrecap (`season_recaps`) | eigen tabel, `mag_groep_lezen()` | geen |
| `groep_deze_week()`, `profiel_weekdoelen_van_lid()` | definer, alleen de lopende week | geen |
| `openstaande_beoordelingen()` | invoker, alleen `pending` | geen: `pending` blijft |
| `/doel/[id]` van een ander | `goal_dashboard`, invoker | "X van Y weekdoelen afgerond" telt alleen de zichtbare weken. Geen knop in de app opent dit scherm voor een ander doel; alleen een getypte URL |

Geen scherm toont oude weken van een ander, dus er was geen scherm te vervangen.

## 5. Aannames en wat blijft

- ⚠️⚠️ **Het doel zelf verraadde de week ook, en dat kanaal sluit pas met QS8-1040.** 📏 De security-review mat:
  `sluit_verstreken_weken_af()` zet `todo` op `missed` of `excused`, de trigger van `recalc_goal_max_points()`
  schrijft het doel, en `goals_touch` zet `updated_at` op `now()`. Een groepsgenoot leest `goals.updated_at`
  (kolomgrant), dus een sprong op het rollovermoment zei *gemist of gepauzeerd*, ook bij een week die met een
  weekpas gered was. Dat bestond vóór deze migratie al. QS8-1040 (besluit C) haalt de schrijfactie weg: het
  puntenplafond wordt bij het lezen geteld en niets schrijft het doel nog bij een wijziging van een weekdoel. **Met
  alleen QS8-1041 is het spoor dus niet dicht**; dat is de reden voor de blokkeerrelatie in Linear. Getoetst in
  de naadtest van QS8-1040.
- **Rijen verdwijnen op de lokale middernacht van de eigenaar,** één keer per week. Een groepsgenoot die elk uur
  kijkt, leert daaruit de tijdzone van de eigenaar op een uur nauwkeurig. Dat zit in het besluit zelf (een venster
  op de eigen week, domeinregel 1) en is hier vastgelegd in plaats van opgelost.
- **Een week die op `todo` stond toen het venster sloot.** Verschijnt er in de coulance daarna geen `pending`, dan
  is de week waarschijnlijk gemist of gepauzeerd. Dat zag een pollende groepsgenoot vóór 0434 ook al; het is
  dezelfde klasse als §4 rij 1 van 002 (een week die er is of niet).
- **`cancelled` verdwijnt halverwege de week.** `sluit_weekdoel_af()` zet binnen het venster `todo` op
  `cancelled`, en dan valt de rij weg. Dat hangt niet van de klok af, maar het is een handeling van de eigenaar zelf,
  en het was vóór 0434 al zo. **Wordt zwaarder als:** iets anders dan de eigenaar binnen de lopende week op
  `cancelled`, `missed` of `excused` kan zetten.

- **De open groep is niet veranderd.** `deelt_open_groep_met_doel` geeft daar nog elke week met elke status. Het
  spoor bestaat in een open groep niet (de groep ziet tegenslag per keuze, A41) en het besluit noemt de open groep
  niet. Wil Quinten ook daar alleen het lopende venster, dan is dat één regel in dezelfde policy.
- **Het moment van de omslag is niet gemeten.** De test zet de week een cyclus terug in plaats van de klok te
  verzetten; voor deze grens is dat hetzelfde, want het venster vergelijkt alleen `cycle_start_date` met
  `eigenaarsdatum()`. Of de omslag rond middernacht in de tijdzone van de eigenaar precies valt, is niet gemeten.
- **Een doorgeschoven week** verschijnt als een nieuwe `todo` in de lopende week met de titel van de vorige. Dat is
  dezelfde zwakke klasse als §4 rij 1 (een week die er is of niet), en bestond al.
- **In de coulance** staat de vorige week voor een groepsgenoot al buiten het venster. Dient de eigenaar haar dan
  nog in, dan verschijnt ze weer als `pending`. Dat zegt dat er is ingediend, een positief signaal.

## 6. Grendels

`tests/rls/gesloten-week-van-een-ander.test.ts` (vóór en na de echte rollover, over `CENSUS`) en
`tests/rls/policies.test.ts` (alle zeven statussen, oud, lopend en volgend). Met de hand gebroken, 23-12-2026:

| Mutatie | Rood |
|---|---|
| het venster weg (todo en approved altijd) | beide bestanden, 4 toetsen |
| de `pending`-tak weg | `policies.test.ts`, en de opbouw van de naadtest (Bram kan niet goedkeuren) |
| het venster te ruim (`- 13`) | de naadtest, 2 toetsen |
| de helper zonder `shares_group_with_goal` | de orakeltoets, en "houdt alles van een vreemde onzichtbaar" in `policies.test.ts` |
| de vorm met een datum (drie argumenten) teruggezet | "de helper neemt geen datum aan" |

⚠️ **De stack-probe van de naadtest telt alleen de vorm met één argument.** 📏 De eerste ijking van de laatste
mutatie werd rood op de probe en niet op de toets; daarom stond `pronargs = 1` in de probe. Sinds de batch (ronde 3) telt de probe `groepsgenoot_zichtbare_weekdoelen` met `pronargs = 0`.

**Prestatie.** 📏 Gemeten op 5000 rijen (100 doelen × 50 weken, Bram leest alles zonder filter): 0321 deed het in
564 ms, de eerste versie van deze helper in 4033 ms, deze in 2812 ms. Een eigenaar leest in 2,8 ms (de eerste tak
sluit kort). De rest zit in de aanroepen per rij: een week die de helper afwijst, gaat daarna nog langs
`deelt_open_groep_met_doel()`. Dat staat als Laag in `docs/ENGINEER-REVIEW.md`, met wanneer het zwaarder wordt.

### In de batch (voorbereid voor ronde 2, geland in ronde 3): aangesloten op 0420, en de prestatie terug

QS8-1041 is gebouwd zonder 0420 (QS8-969), die dezelfde policy herdefinieert. In de batch geldt het strengste van
beide, in 0434:

- `pending` ziet een groepsgenoot altijd, `approved` alleen in het lopende venster van de eigenaar;
- `todo` ziet hij langs deze tak nooit, ook niet in het venster. Alleen `mag_open_week_zien()` (open groep, met een
  ja; 0420) laat hem zien;
- de open-groepstak geldt voor alles behalve `todo`, zoals 0420 hem liet.

De helper per id is vervangen door `groepsgenoot_zichtbare_weekdoelen()`: één verzameling id's per query, die de
planner als *hashed SubPlan* één keer uitrekent, in plaats van een definer-aanroep per rij. Hij neemt niets aan en
geeft alleen id's van weken die de policy toch al laat zien, dus hij is geen orakel op `profiles.tz`.

📏 Gemeten op de lokale stack (Postgres 16), dezelfde 5000 rijen, Bram leest alles zonder filter (twee runs):

| vorm | tijd |
|---|---|
| 0420 (de policy vóór 0434) | 499 ms |
| QS8-1041 zoals afgeleverd, op 0420 | 4267 ms |
| deze vorm | 92 ms |

Eén doel van een ander (50 rijen): 17 ms. De eigenaar: 0,7 ms. ⚠️ De verzameling groeit met wat de kijker van zijn
groepsgenoten ziet (alle weken op `pending` en de weken in het venster), niet met hun archief.

IJking, met de hand: `todo` terug in de verzameling maakt de naadtest rood ("een lopende week op todo: niet in een
beschermde groep"), en het venster eruit maakt "een goedgekeurde gesloten week is weg" rood.
