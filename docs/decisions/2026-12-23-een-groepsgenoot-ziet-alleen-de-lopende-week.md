# Een groepsgenoot ziet alleen de lopende week en wat op goedkeuring wacht

**Datum:** 23-12-2026 · **Issue:** QS8-1041 · **Migratie:** 0419 (nummer voorlopig, ronde 2) ·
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

`groepsgenoot_ziet_weekdoel(goal_id, cycle_start_date, status)`, een `security definer`-helper, vervangt in
`weekly_goals_select` de tak `shares_group_with_goal(goal_id) and status <> all (…)`. Twee keuzes:

1. **De helper, en geen inline-expressie.** `eigenaarsdatum()` is sinds 0134 niet aan `authenticated` gegeven, en
   dat blijft zo. De helper geeft alleen `true` als de kijker het doel al met een groep deelt; anders zou hij voor
   een willekeurig doel-id de weekstart van de eigenaar verraden. Getoetst.
2. **`pending` buiten het venster blijft.** `completion_approvals_insert` en `openstaande_beoordelingen()` lezen het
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

## 5. Aannames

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
| de helper zonder `shares_group_with_goal` | de orakeltoets |
