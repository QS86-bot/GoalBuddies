-- 0432_een_groepsgenoot_ziet_alleen_de_lopende_week_en_wat_op_goedkeuring_wacht.sql — QS8-1041
--
-- ⚠️ Nummer van de batch van ronde 2 (was 0419). Komt na 0420 (QS8-969), die dezelfde policy herdefinieert.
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
--   drop function if exists public.groepsgenoot_ziet_weekdoel(uuid);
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
-- Vijf keuzes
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
-- 4. **Een helper die alleen een bestaand weekdoel-id aanneemt.** `eigenaarsdatum()` en
--    `profiles.tz` zijn niet aan `authenticated` gegeven (0134), en dat blijft zo. 📏 De eerste
--    versie nam `(goal_id, cycle_start, status)` aan; de security-review mat dat een
--    groepsgenoot daarmee via `POST /rpc/groepsgenoot_ziet_weekdoel` met verzonnen datums de
--    lokale datum van de eigenaar uitlas, en door elk uur te vragen zijn UTC-offset. Met
--    alleen het id leest de helper datum en status zelf, en zegt hij niets over een datum
--    waarvoor geen rij bestaat. Wat hij over een bestaande rij zegt, zegt de policy al.
--
-- 5. **De statustoets staat in de policy, vóór de helper.** 📏 Gemeten op 5000 rijen
--    (100 doelen × 50 weken): de eerste versie las in 4033 ms, 0321 in 577 ms. De status
--    is een gewone kolom die de lezer al ziet, dus filteren in de policy geeft niets weg en
--    spaart de helper voor elke `missed`, `carried`, `cancelled` en `excused`. In de helper
--    eerst het venster (een join op `profiles`, geen geneste definer) en pas dan
--    `shares_group_with_goal()`.
--
-- laat bewust vallen: or (shares_group_with_goal(goal_id)
--   (vervangen door `groepsgenoot_ziet_weekdoel(id)`, die shares_group_with_goal() zelf aanroept.)
-- laat bewust vallen: and status <> all (array['missed', 'carried', 'cancelled', 'excused']))
--   (vervangen door de positieve lijst `status in ('pending', 'todo', 'approved')` plus het venster: het besluit.)
--
-- Wat er mee verandert, en gewild is: `completions_select` leest `weekly_goals` als
-- aanroeper, dus de voltooiingen van een oudere week van een ander verdwijnen ook. En
-- `goal_dashboard` (security_invoker) telt voor een groepsgenoot alleen nog de zichtbare
-- weken. Geen scherm toont dat; `/doel/[id]` van een ander is alleen met een getypte URL te
-- openen. Rij 7 en rij 78 in docs/decisions/002-domeinregel7-oppervlakken.md.

-- De vorm van de eerste versie (drie argumenten) gaat weg: zie keuze 4.
drop policy if exists weekly_goals_select on public.weekly_goals;
drop function if exists public.groepsgenoot_ziet_weekdoel(uuid, date, text);

create or replace function public.groepsgenoot_ziet_weekdoel(p_weekly_goal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from weekly_goals w
    join goals g    on g.id = w.goal_id
    join profiles p on p.id = g.owner_id
    where w.id = p_weekly_goal_id
      and (
        w.status = 'pending'
        or (
          w.status in ('todo', 'approved')
          and w.cycle_start_date between (now() at time zone p.tz)::date - 6
                                     and (now() at time zone p.tz)::date
        )
      )
      and public.shares_group_with_goal(w.goal_id)
  );
$$;

revoke all on function public.groepsgenoot_ziet_weekdoel(uuid) from public, anon, authenticated;
grant execute on function public.groepsgenoot_ziet_weekdoel(uuid) to authenticated;

comment on function public.groepsgenoot_ziet_weekdoel(uuid) is
  'QS8-1041: of een groepsgenoot dit bestaande weekdoel van een ander mag zien. Alleen als hij het '
  'doel met een groep deelt, en dan alleen een week die op goedkeuring wacht, of een week '
  'in het lopende venster van de eigenaar (zijn lokale datum - 6 .. zijn lokale datum) met '
  'status todo of approved. Neemt alleen een id aan: geen orakel op de tijdzone (security-review).';

drop policy if exists weekly_goals_select on public.weekly_goals;
create policy weekly_goals_select on public.weekly_goals
  for select to authenticated
  using ((exists (select 1 from goals g
                   where g.id = weekly_goals.goal_id and g.owner_id = (select auth.uid())))
         or (status in ('pending', 'todo', 'approved') and public.groepsgenoot_ziet_weekdoel(id))
         or deelt_open_groep_met_doel(goal_id)
         or (status = 'pending' and aandeel_wacht_op_teamgenoot(goal_id)));
