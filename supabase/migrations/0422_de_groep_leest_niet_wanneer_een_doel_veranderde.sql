-- 0422_de_groep_leest_niet_wanneer_een_doel_veranderde.sql — `updated_at` van een doel gaat dicht voor de
-- groep, op `goals` en in `goal_dashboard`, want hij verspringt als een week als gemist sluit (QS8-1019).
--
-- ROLLBACK-PAD (in één transactie; geen gegevens, alleen leesrechten en views; het lek is daarna terug):
--   grant select (updated_at) on table public.goals to authenticated;
--   drop function if exists public.koppelbare_doelen(uuid);
--   drop view if exists public.goal_dashboard;
--   drop view if exists public.mijn_doelvelden;
--   en daarna secties 2, 3 en 4 van 0236 opnieuw afspelen.
--
-- ⚠️⚠️ **VOLGORDE: pas ná de webversie die `updated_at` niet meer opvraagt.** Een oudere bundel vraagt hem terug bij
--    het aanmaken en wijzigen van een doel, en krijgt dan 42501: het doel wordt niet opgeslagen. Andersom kan wel, de
--    nieuwe bundel werkt ook op het oude schema. Zie `docs/DEPLOY.md` §2.5e.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 23-12-2026, lokaal, met echte JWT's via PostgREST in een beschermde groep. Een groepsgenoot las
--    vóór en na `sluit_verstreken_weken_af()` een andere `updated_at`, op `goals` en in `goal_dashboard`.
--    De sluiting zet een weekdoel op `missed`, `weekly_goals_recalc_max_points` werkt het doel bij, en
--    `goals_touch` zet de tijd. Een gemiste week had zo een tijdstempel (domeinregel 7). Een privéwijziging, zoals van
--    `identity_statement`, gaf hetzelfde spoor.
--
-- ⚠️ Geen scherm en geen RPC las de waarde. De eigenaar leest hem voortaan uit `mijn_doelvelden`.
-- Uitleg in `docs/decisions/2026-12-23-de-groep-leest-niet-wanneer-een-doel-veranderde.md`.
-- ---------------------------------------------------------------------------

-- 1. De eigenaar houdt hem, in de view die alleen zijn eigen rijen geeft (0236).
--    `or replace` laat de bestaande rechten staan; een kolom mag er alleen achteraan bij.
create or replace view public.mijn_doelvelden with (security_invoker = false, security_barrier = true) as
select
  g.id,
  g.identity_statement,
  g.available_hours_per_week,
  g.max_points,
  g.updated_at
from goals g
where g.owner_id = (select auth.uid());

revoke all on public.mijn_doelvelden from public, anon, authenticated;
grant select on public.mijn_doelvelden to authenticated;

-- 2. `goal_dashboard` zonder de kolom. `or replace` kan geen kolom laten vallen, dus hij gaat eerst weg, en
--    `koppelbare_doelen()` hangt aan zijn rijtype. ⚠️ Zonder `cascade`, zodat een nieuwe afhankelijke hard faalt.
--    ⚠️⚠️ `security_invoker` blijft `true`: daar hangt `weekly_total` per kijker van af (0236, sectie 2).
drop function if exists public.koppelbare_doelen(uuid);
drop view if exists public.goal_dashboard;

create view public.goal_dashboard with (security_invoker = true) as
select
  g.id,
  g.owner_id,
  g.title,
  g.description,
  g.category,
  g.target_date,
  g.status,
  g.created_at,
  (select count(*) from milestones m where m.goal_id = g.id and m.status <> 'dropped') as milestones_total,
  (select count(*) from milestones m where m.goal_id = g.id and m.status = 'done') as milestones_done,
  (select count(*) from weekly_goals w where w.goal_id = g.id) as weekly_total,
  (select count(*) from weekly_goals w where w.goal_id = g.id and w.status = 'approved') as weekly_approved,
  g.ritme
from goals g;

comment on view public.goal_dashboard is
  'Een doel met zijn tellingen, voor eigenaar en groepsgenoot. security_invoker '
  'blijft aan: daar hangt weekly_total van af (QS8-393, 0236). De prive kolommen '
  'van de eigenaar, ook updated_at (QS8-1019, 0422), staan in mijn_doelvelden.';

revoke all on public.goal_dashboard from public, anon, authenticated;
grant select on public.goal_dashboard to authenticated;

-- 3. De tabel zelf. `goals` leest sinds 0236 per kolom, dus een intrekking per kolom werkt hier.
revoke select (updated_at) on table public.goals from public, anon, authenticated;

-- 4. `koppelbare_doelen()` terug, ongewijzigd: het lichaam en de rechten uit 0236.
create or replace function public.koppelbare_doelen(p_group_id uuid)
returns setof goal_dashboard
language sql
stable
set search_path to 'public', 'pg_temp'
as $$
  select d.*
  from goal_dashboard d
  where d.owner_id = (select auth.uid())
    and d.status = 'active'
    and not exists (
      select 1 from goal_group_links l
      where l.goal_id = d.id and l.group_id = p_group_id
    )
  order by d.target_date asc, d.id asc
$$;

revoke all on function public.koppelbare_doelen(uuid) from public, anon, authenticated;
grant execute on function public.koppelbare_doelen(uuid) to authenticated;
