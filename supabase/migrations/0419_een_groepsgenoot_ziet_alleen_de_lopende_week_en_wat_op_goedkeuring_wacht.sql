-- 0419_een_groepsgenoot_ziet_alleen_de_lopende_week_en_wat_op_goedkeuring_wacht.sql — QS8-1041
--
-- ⚠️ Migratienummer VOORLOPIG (ronde 2, 23-12-2026). De batchsessie zet het definitieve nummer.
--
-- ROLLBACK-PAD:
--   drop policy if exists weekly_goals_select on public.weekly_goals;
--   create policy weekly_goals_select on public.weekly_goals
--     for select to authenticated
--     using ((exists (select 1 from goals g
--                      where g.id = weekly_goals.goal_id and g.owner_id = (select auth.uid())))
--            or (shares_group_with_goal(goal_id)
--                and status <> all (array['missed', 'carried', 'cancelled', 'excused']))
--            or deelt_open_groep_met_doel(goal_id)
--            or (status = 'pending' and aandeel_wacht_op_teamgenoot(goal_id)));
--   drop function if exists public.groepsgenoot_ziet_weekdoel(uuid, date, text);
--   (Dat is de policy van 0321 §3, woordelijk.) Er gaan geen gegevens verloren: deze
--   migratie wijzigt geen enkele rij.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 23-12-2026 (QS8-1041, security-review van #1054): in een beschermde groep
-- liet `weekly_goals_select` een groepsgenoot `todo`, `pending` en `approved` zien, en
-- geen `missed`, `carried`, `cancelled` of `excused`. Wie vóór en na de rollover
-- `GET /rest/v1/weekly_goals?select=id` doet, ziet een week verdwijnen als ze gemist of
-- gepauzeerd is, en blijven staan als ze gehaald is.
--
-- Besluit Quinten, 23-12-2026, optie B: een groepsgenoot ziet alleen de lopende week van
-- de eigenaar en weken die nog op goedkeuring wachten. **Ook een goedgekeurde oudere week
-- verdwijnt uit dat zicht**: dat is de MUST-ALLOW van het issue, bewust aangepast. Elke
-- week verdwijnt dan op een moment dat alleen van de klok afhangt, gehaald of niet, en
-- het verdwijnen zegt niets meer. Uitleg in
-- docs/decisions/2026-12-23-een-groepsgenoot-ziet-alleen-de-lopende-week.md.
--
-- ---------------------------------------------------------------------------
-- Vier keuzes
-- ---------------------------------------------------------------------------
--
-- 1. **Het venster is de week van de eigenaar, met `eigenaarsdatum()` als klok.** Een
--    weekdoel hangt aan de persoonlijke cyclus (domeinregel 1), dus "lopend" is
--    `cycle_start_date` tussen eigenaarsdatum - 6 en eigenaarsdatum. Hetzelfde venster
--    als `profiel_weekdoelen_van_lid()` (0373). Een week die nog moet beginnen valt erbuiten.
--
-- 2. **`pending` blijft zichtbaar, in elk venster.** De beoordelaar moet hem kunnen zien
--    (`completion_approvals_insert` leest het weekdoel als aanroeper). Een wachtende week
--    die daarna goed- of afgekeurd wordt, verdwijnt in beide gevallen: ook dat zegt niets.
--
-- 3. **De open groep blijft zoals ze is** (`deelt_open_groep_met_doel`). Daar ziet de groep
--    ook tegenslag (A41), en daar lekt dus niets wat niet besloten is. Het besluit van
--    23-12 gaat over het spoor in de beschermde groep. Aanname, staat in het beslisdocument.
--
-- 4. **Een helper en geen inline-expressie.** `eigenaarsdatum()` is niet aan
--    `authenticated` gegeven (0134), en dat blijft zo. De helper geeft alleen `true` als de
--    kijker het doel al met een groep deelt, zodat hij geen orakel is voor de weekstart van
--    een willekeurig doel.
--
-- Wat er mee verandert, en gewild is: `completions_select` leest `weekly_goals` als
-- aanroeper, dus de voltooiingen van een oudere week van een ander verdwijnen ook. En
-- `goal_dashboard` (security_invoker) telt voor een groepsgenoot alleen nog de zichtbare
-- weken. Geen scherm toont dat; `/doel/[id]` van een ander is alleen met een getypte URL te
-- openen. Rij 7 en rij 78 in docs/decisions/002-domeinregel7-oppervlakken.md.

create or replace function public.groepsgenoot_ziet_weekdoel(
  p_goal_id uuid,
  p_cycle_start date,
  p_status text
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.shares_group_with_goal(p_goal_id)
     and (
       p_status = 'pending'
       or (
         p_status in ('todo', 'approved')
         and exists (
           select 1
           from goals g
           where g.id = p_goal_id
             and p_cycle_start between public.eigenaarsdatum(g.owner_id) - 6
                                   and public.eigenaarsdatum(g.owner_id)
         )
       )
     );
$$;

revoke all on function public.groepsgenoot_ziet_weekdoel(uuid, date, text) from public, anon, authenticated;
grant execute on function public.groepsgenoot_ziet_weekdoel(uuid, date, text) to authenticated;

comment on function public.groepsgenoot_ziet_weekdoel(uuid, date, text) is
  'QS8-1041: of een groepsgenoot dit weekdoel van een ander mag zien. Alleen als hij het '
  'doel met een groep deelt, en dan alleen een week die op goedkeuring wacht, of een week '
  'in het lopende venster van de eigenaar (eigenaarsdatum - 6 .. eigenaarsdatum) met '
  'status todo of approved. Een gesloten week verdwijnt dus altijd, gehaald of niet.';

drop policy if exists weekly_goals_select on public.weekly_goals;
create policy weekly_goals_select on public.weekly_goals
  for select to authenticated
  using ((exists (select 1 from goals g
                   where g.id = weekly_goals.goal_id and g.owner_id = (select auth.uid())))
         or public.groepsgenoot_ziet_weekdoel(goal_id, cycle_start_date, status)
         or deelt_open_groep_met_doel(goal_id)
         or (status = 'pending' and aandeel_wacht_op_teamgenoot(goal_id)));
