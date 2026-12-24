-- 0433_het_puntenplafond_wordt_bij_het_lezen_geteld_en_niets_schrijft_het_doel_nog.sql — QS8-1040: een wijziging van een weekdoel schrijft het doel niet meer, dus de rij verschuift niet.
--
-- ⚠️ Nummer van de batch van ronde 3 (was 0420). Bevat #1054 (QS8-1022, batch 0424). ⚠️ Deze migratie moet ná
--    0424 blijven: komt
--    die erna, dan maakt haar `create or replace` `recalc_goal_max_points()` opnieuw aan, met een verwijzing naar
--    de kolom die hier wegvalt (security-review QS8-1040, L2).
--
-- ROLLBACK-PAD (dump vooraf; de kolom is afgeleid en volledig opnieuw te berekenen):
--   alter table public.goals add column if not exists max_points integer not null default 0;
--   update public.goals g set max_points = coalesce((
--     select sum(case when w.floor_days is not null and w.ceiling_days is null
--                     then w.points_floor else w.points_ceiling end)
--     from public.weekly_goals w where w.goal_id = g.id and w.status <> 'excused'), 0);
--   create or replace view public.mijn_doelvelden ... (de vorm van 0422, met `g.max_points` en `g.updated_at`);
--   zet recalc_goal_max_points() terug zoals in 0424 (QS8-1022), met
--     revoke all on function public.recalc_goal_max_points() from public, anon, authenticated;
--   (zonder die regel geven de standaardrechten hem aan authenticated) en zijn trigger:
--     create trigger weekly_goals_recalc_max_points
--       after insert or update of points_ceiling, points_floor, floor_days, ceiling_days, status, goal_id or delete
--       on public.weekly_goals for each row execute function public.recalc_goal_max_points();
--   drop trigger if exists weekly_goals_vergrendelt_doel on public.weekly_goals;
--   drop function if exists public.vergrendel_doel_van_weekdoel();
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 23-12-2026 in de security-review van #1054 (QS8-1040): een adempauze met terugwerkende kracht zet
-- een gemiste week op `excused`. Die telt niet mee in de som, dus `max_points` daalt, `recalc_goal_max_points()`
-- schrijft het doel, en de nieuwe rijversie staat achteraan. Een groepsgenoot in een beschermde groep die `goals`
-- zonder `order` leest, ziet het doel verschuiven en weet daarmee dát er een gemiste week was. 0424 (QS8-1022)
-- sloot alleen het pad waarop de som gelijk bleef.
--
-- `max_points` zelf leest een groepsgenoot al sinds 0236 niet (kolomgrant). Wat overbleef was dát het doel
-- geschreven werd.
--
-- Besluit Quinten, 23-12-2026, optie C: het plafond wordt bij het lezen geteld, in `mijn_doelvelden`. Niets
-- schrijft het doel nog bij een wijziging van een weekdoel. Uitleg in
-- docs/decisions/2026-12-23-het-puntenplafond-wordt-bij-het-lezen-geteld.md.
--
-- ---------------------------------------------------------------------------
-- Drie keuzes
-- ---------------------------------------------------------------------------
--
-- 1. **Het slot op het doel blijft, en alleen het slot.** QS8-981 (0404) en 0424 leunen erop: een wijziging van
--    een weekdoel neemt het doel `for no key update` vóór de reeks herberekend wordt. Een rijslot maakt geen
--    nieuwe rijversie, dus de rij verschuift niet (📏 ctid gelijk, getoetst in
--    tests/rls/plafond-bij-het-lezen.test.ts). De functie heet nu naar wat ze doet.
--
-- 2. **De som staat alleen in de view en niet in een functie voor `authenticated`.** Een aanroepbare
--    `doel_puntenplafond(goal)` gaf voor andermans doel precies het getal dat 0236 dichtzette. De view is van de
--    eigenaar (`owner_id = auth.uid()`, `security_barrier`), zoals in 0236.
--
-- 3. **De kolom gaat weg.** Laten staan zonder schrijver is een tweede waarheid die stil veroudert. Ze is
--    afgeleid en dus terug te rekenen; zie het rollback-pad.
--
-- laat bewust vallen: update goals g
--   (de schrijfactie van recalc_goal_max_points(); dat is het hele punt van QS8-1040.)
-- laat bewust vallen: recalc_goal_max_points
--   (vervangen door vergrendel_doel_van_weekdoel(), die alleen het slot zet.)

begin;

-- 1. Het slot, onder een eigen naam ---------------------------------------------------------------

create or replace function public.vergrendel_doel_van_weekdoel()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
begin
  -- Alleen het slot, onvoorwaardelijk: QS8-981 leunt erop. Geen schrijfactie op `goals` (QS8-1040).
  perform 1 from goals g where g.id = coalesce(new.goal_id, old.goal_id) for no key update;
  return coalesce(new, old);
end;
$$;

revoke all on function public.vergrendel_doel_van_weekdoel() from public, anon, authenticated;

comment on function public.vergrendel_doel_van_weekdoel() is
  'QS8-1040: neemt bij elke wijziging van een weekdoel het doel for no key update, zodat herbereken_reeks() en de '
  'rollover in een vaste volgorde lopen (QS8-981). Schrijft het doel niet: het puntenplafond wordt bij het lezen '
  'geteld in mijn_doelvelden.';

drop trigger if exists weekly_goals_vergrendelt_doel on public.weekly_goals;
create trigger weekly_goals_vergrendelt_doel
  after insert or update of points_ceiling, points_floor, floor_days, ceiling_days, status, goal_id or delete
  on public.weekly_goals
  for each row execute function public.vergrendel_doel_van_weekdoel();

drop trigger if exists weekly_goals_recalc_max_points on public.weekly_goals;
drop function if exists public.recalc_goal_max_points();

-- 2. Het plafond, bij het lezen ---------------------------------------------------------------------

create or replace view public.mijn_doelvelden with (security_invoker = false, security_barrier = true) as
select
  g.id,
  g.identity_statement,
  g.available_hours_per_week,
  coalesce((
    select sum(
      case when w.floor_days is not null and w.ceiling_days is null then w.points_floor else w.points_ceiling end
    )
    from weekly_goals w
    where w.goal_id = g.id
      and w.status <> 'excused'
  ), 0)::integer as max_points,
  -- Sinds 0422 (QS8-1019) leest de eigenaar hier ook `updated_at`; `or replace` laat geen kolom vallen (batch ronde 2).
  g.updated_at
from goals g
where g.owner_id = (select auth.uid());

comment on view public.mijn_doelvelden is
  'De velden van een doel die alleen de eigenaar leest (0236). max_points wordt sinds QS8-1040 (0433) bij het '
  'lezen geteld: de plafondpunten (bij een vloer zonder plafond de vloerpunten) van alle weekdoelen behalve '
  'excused. Geen kolom op goals, dus geen schrijfactie die de rij verplaatst.';

revoke all on public.mijn_doelvelden from public, anon, authenticated;
grant select on public.mijn_doelvelden to authenticated;

-- 3. De kolom weg -----------------------------------------------------------------------------------

alter table public.goals drop column if exists max_points;

commit;
