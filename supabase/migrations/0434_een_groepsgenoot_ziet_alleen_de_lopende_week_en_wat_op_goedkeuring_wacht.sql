-- 0434_een_groepsgenoot_ziet_alleen_de_lopende_week_en_wat_op_goedkeuring_wacht.sql — QS8-1041
--
-- ⚠️ Nummer van de batch van ronde 3 (was 0419). Komt na 0420 (QS8-969), die dezelfde policy herdefinieert.
--
-- ROLLBACK-PAD:
--   drop policy if exists weekly_goals_select on public.weekly_goals;
--   create policy weekly_goals_select on public.weekly_goals
--     for select to authenticated
--     using ((exists (select 1 from goals g
--                      where g.id = weekly_goals.goal_id and g.owner_id = (select auth.uid())))
--            or (shares_group_with_goal(goal_id)
--                and status <> all (array['todo', 'missed', 'carried', 'cancelled', 'excused']))
--            or (status <> 'todo' and deelt_open_groep_met_doel(goal_id))
--            or (status = 'todo' and mag_open_week_zien(id))
--            or (status = 'pending' and aandeel_wacht_op_teamgenoot(goal_id)));
--   drop function if exists public.groepsgenoot_zichtbare_weekdoelen();
--   (Dat is de policy van 0420 §1, woordelijk.) Er gaan geen gegevens verloren: deze
--   migratie wijzigt geen enkele rij.
--
-- ---------------------------------------------------------------------------
-- In de batch (voorbereid voor ronde 2, geland in ronde 3): aangesloten op 0420, en sneller
-- ---------------------------------------------------------------------------
--
-- QS8-1041 is gebouwd zonder 0420 (QS8-969), die dezelfde policy herdefinieert. Samen geldt het
-- strengste van beide: een groepsgenoot ziet van een ander `pending` altijd, `approved` alleen in
-- het lopende venster, en `todo` nooit langs deze tak. `todo` blijft alleen te zien langs
-- `mag_open_week_zien()` (open groep, met een ja; 0420), en de open-groepstak blijft voor alles
-- behalve `todo` zoals 0420 hem liet.
--
-- 📏 Prestatie, gemeten op de lokale stack (Postgres 16): Bram leest 5000 weekdoelen van Anna
-- (100 doelen × 50 weken) zonder filter. 0420: 499 ms. De vorm van QS8-1041 (een definer per rij):
-- 4267 ms. Deze vorm: zie het beslisdocument; de groepsgenotentak is één verzameling per query
-- (`groepsgenoot_zichtbare_weekdoelen()`, een *hashed SubPlan*) in plaats van een aanroep per rij.
-- Die functie geeft alleen id's terug die de policy toch al laat zien: geen datum, geen status.
-- De helper per id (`groepsgenoot_ziet_weekdoel(uuid)`) vervalt: niets roept hem nog aan.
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
--   (vervangen door `groepsgenoot_zichtbare_weekdoelen()`, die shares_group_with_goal() zelf aanroept.)
-- laat bewust vallen: and status <> all (array['missed', 'carried', 'cancelled', 'excused']))
-- laat bewust vallen: and status <> all (array['todo', 'missed', 'carried', 'cancelled', 'excused']))
--   (0420, batch ronde 3: vervangen door de verzameling plus de status-tak voor `todo` hieronder.)
--   (vervangen door de positieve lijst `status in ('pending', 'approved')` plus het venster: het besluit, en `todo` alleen met een ja, 0420.)
--
-- Wat er mee verandert, en gewild is: `completions_select` leest `weekly_goals` als
-- aanroeper, dus de voltooiingen van een oudere week van een ander verdwijnen ook. En
-- `goal_dashboard` (security_invoker) telt voor een groepsgenoot alleen nog de zichtbare
-- weken. Geen scherm toont dat; `/doel/[id]` van een ander is alleen met een getypte URL te
-- openen. Rij 7 en rij 78 in docs/decisions/002-domeinregel7-oppervlakken.md.

-- De vorm van de eerste versie (drie argumenten) gaat weg: zie keuze 4.
drop policy if exists weekly_goals_select on public.weekly_goals;
drop function if exists public.groepsgenoot_ziet_weekdoel(uuid, date, text);

create or replace function public.groepsgenoot_zichtbare_weekdoelen()
returns setof uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- Eerst de doelen die de kijker met een groep deelt (begrensd door zijn lidmaatschappen), dan hun weken.
  with doelen as (
    select distinct l.goal_id, d.owner_id
      from group_members m
      join goal_group_links l on l.group_id = m.group_id
      join goals d            on d.id = l.goal_id
     where m.user_id = auth.uid()
       and m.status <> 'inactive'
       and public.shares_group_with_goal(l.goal_id)
  )
  select w.id
    from doelen d
    join profiles p     on p.id = d.owner_id
    join weekly_goals w on w.goal_id = d.goal_id
   where w.status = 'pending'
      or (w.status = 'approved'
          and w.cycle_start_date between (now() at time zone p.tz)::date - 6
                                     and (now() at time zone p.tz)::date);
$$;

revoke all on function public.groepsgenoot_zichtbare_weekdoelen() from public, anon, authenticated;
grant execute on function public.groepsgenoot_zichtbare_weekdoelen() to authenticated;

comment on function public.groepsgenoot_zichtbare_weekdoelen() is
  'QS8-1041, batch ronde 3: de weekdoelen van een ander die een groepsgenoot langs de groepsgenotentak van '
  'weekly_goals_select ziet: elke week op pending, en approved in het lopende venster van de eigenaar. Alleen '
  'id''s, die de policy toch al laat zien. Eén verzameling per query in plaats van een definer per rij.';

-- De vorm per id van QS8-1041 gaat ook weg: de policy leest de verzameling hierboven (batch ronde 3).
drop function if exists public.groepsgenoot_ziet_weekdoel(uuid);

drop policy if exists weekly_goals_select on public.weekly_goals;
create policy weekly_goals_select on public.weekly_goals
  for select to authenticated
  using ((exists (select 1 from goals g
                   where g.id = weekly_goals.goal_id and g.owner_id = (select auth.uid())))
         or (status in ('pending', 'approved') and id in (select public.groepsgenoot_zichtbare_weekdoelen()))
         or (status <> 'todo' and deelt_open_groep_met_doel(goal_id))
         or (status = 'todo' and mag_open_week_zien(id))
         or (status = 'pending' and aandeel_wacht_op_teamgenoot(goal_id)));
