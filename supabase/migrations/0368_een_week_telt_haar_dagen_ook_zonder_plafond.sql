-- 0368_een_week_telt_haar_dagen_ook_zonder_plafond.sql — een vloer in dagen zonder plafond wordt op de vloer beoordeeld (QS8-991)
--
-- ROLLBACK-PAD, in deze volgorde:
--   Zet `niveau_uit_dagen()` terug naar de vorige versie (0140 §7, of die van QS8-983 als die geland is),
--   `recalc_goal_max_points()` naar 0002 §5 en `weekplanstap_heeft_dagen()` naar 0367 §2 (create or replace).
--   Zet de trigger `weekly_goals_recalc_max_points` terug naar `update of points_ceiling, status, goal_id`.
--   Zet de CHECK `weekly_plan_steps_dagen_geordend` terug naar 0367 §1.
--   ⚠️ Die laatste stap faalt zolang er planstappen met een vloer zonder plafond zijn. Laat `weekly_goals_dagen_geordend`
--      staan: de vorm uit 0140 is ruimer en liet ook vloer 99 door.
--   ⚠️ Met de oude `niveau_uit_dagen()` is elke week met vloer zonder plafond weer +2 waard zonder afvinking.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 23-12-2026 met echte JWT's: een week met vloer 3 en een leeg plafond kwam door de CHECK van 0140, want
-- `null between 1 and 7` is NULL en een CHECK keurt NULL goed. `niveau_uit_dagen()` keek alleen naar het plafond en
-- deed dus niets: nul dagen afvinken, plafond claimen, goedkeuren, +2. Vloer 99 kwam er ook door. Op productie stonden
-- die dag nul zulke rijen.
--
-- Besluit Quinten, 23-12-2026: zo'n week mág, en wordt op de vloer beoordeeld. Onder de vloer valt er niets in te
-- dienen, vanaf de vloer is het `floor` (+1), en het plafond is niet te halen. Ook in het weekplan.
-- Uitleg in docs/decisions/2026-12-23-een-vloer-zonder-plafond.md.
--
-- ⚠️ **Eerst deze migratie, dan de webversie.** Andersom biedt het formulier de keuze aan terwijl de database nog +2
--    geeft zonder afvinking.
--
-- Idempotent: `drop … if exists`, `create or replace`.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. De CHECK zegt nu wat hij toelaat
-- ---------------------------------------------------------------------------
--
-- ⚠️ Elk veld apart en zonder een vergelijking met NULL die per ongeluk goedkeurt. De derde regel is pas aan de beurt
--    als beide gevuld zijn.

alter table public.weekly_goals drop constraint if exists weekly_goals_dagen_geordend;
alter table public.weekly_goals add constraint weekly_goals_dagen_geordend check (
  (floor_days is null or floor_days between 1 and 7)
  and (ceiling_days is null or ceiling_days between 1 and 7)
  and (floor_days is null or ceiling_days is null or floor_days <= ceiling_days)
);

alter table public.weekly_plan_steps drop constraint if exists weekly_plan_steps_dagen_geordend;
alter table public.weekly_plan_steps add constraint weekly_plan_steps_dagen_geordend check (
  (floor_days is null or floor_days between 1 and 7)
  and (ceiling_days is null or ceiling_days between 1 and 7)
  and (floor_days is null or ceiling_days is null or floor_days <= ceiling_days)
);

comment on column public.weekly_goals.ceiling_days is
  'Het aantal dagen dat deze week op zijn best oplevert. NULL met een gevulde floor_days: een week zonder plafond, die '
  'op de vloer wordt beoordeeld (QS8-991). Allebei NULL: een gewoon weekdoel dat op tekst wordt beoordeeld.';
comment on column public.weekly_goals.floor_days is
  'Vanaf hoeveel dagen deze week telt. Mag zonder ceiling_days bestaan (QS8-991).';
comment on column public.weekly_plan_steps.ceiling_days is
  'Op hoeveel dagen de eigenaar mikt in deze geplande week. Gaat ongewijzigd mee naar weekly_goals. Op een ritme-doel '
  'is deze of floor_days verplicht (QS8-990, QS8-991).';
comment on column public.weekly_plan_steps.floor_days is
  'De vloer in dagen van deze geplande week. Mag zonder ceiling_days bestaan (QS8-991).';

-- ---------------------------------------------------------------------------
-- 2. Het niveau komt uit de dagen, ook zonder plafond
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **QS8-983 herdefinieert deze functie ook**, en git ziet daar geen conflict. Die laat haar zwijgen tegen wie niet
--    de eigenaar is: een before-trigger antwoordt vóór de policy, en "2 van de 3 dagen" is fijnmazige tegenslag van een
--    ander (domeinregel 7). Die toets staat hier daarom ook in, zodat deze versie het lek niet heropent. Landt QS8-983
--    ná deze migratie, dan moet dát lichaam de regel over een leeg plafond overnemen; `tests/rls/vloer-zonder-plafond.test.ts`
--    wordt anders rood.
--
-- ⚠️ De toets staat bij elke `raise` en niet bovenaan: deze trigger vult ook `achieved_level`, en dat moet ook gebeuren
--    als er met verhoogde rechten onder andermans sessie geschreven wordt.

create or replace function public.niveau_uit_dagen()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  w          weekly_goals%rowtype;
  gehaald    integer;
  ondergrens integer;
  v_ander    boolean;
begin
  select * into w from weekly_goals where id = new.weekly_goal_id;

  -- Er is een sessie, en het weekdoel is niet van die gebruiker of bestaat niet.
  v_ander := (select auth.uid()) is not null
    and not exists (
      select 1 from goals g where g.id = w.goal_id and g.owner_id = (select auth.uid())
    );

  if w.id is null then
    if v_ander then return new; end if;
    raise exception 'Weekdoel % bestaat niet', new.weekly_goal_id;
  end if;

  -- Een gewoon weekdoel: niets aan de hand, de gebruiker kiest zelf.
  if w.floor_days is null and w.ceiling_days is null then
    return new;
  end if;

  select count(*)::integer into gehaald
  from day_checkins d
  where d.weekly_goal_id = new.weekly_goal_id;

  -- ⚠️ Zonder vloer is het plafond de ondergrens: er is dan één niveau, en dat haal je of niet.
  ondergrens := coalesce(w.floor_days, w.ceiling_days);

  if gehaald < ondergrens then
    if v_ander then return new; end if;
    raise exception
      'Deze week staat op % van de % dagen en haalt de vloer niet',
      gehaald, ondergrens
      using errcode = 'check_violation';
  end if;

  -- ⚠️ Zonder plafond is `gehaald >= null` NULL en valt `case` op `else`. Dat staat hier met zoveel woorden, want een
  --    vergelijking met NULL die toevallig goed uitvalt, is de fout waar deze migratie voor bestaat.
  new.achieved_level := case
    when w.ceiling_days is not null and gehaald >= w.ceiling_days then 'ceiling'
    else 'floor'
  end;

  return new;
end;
$$;

comment on function public.niveau_uit_dagen() is
  'Telt een week dagen (floor_days of ceiling_days gevuld), dan komt achieved_level uit het aantal afgevinkte dagen en '
  'niet uit het formulier. Onder de vloer wordt geweigerd. Zonder plafond is floor het hoogste niveau (QS8-991). '
  'Zwijgt tegen wie niet de eigenaar is: dan weigert de policy.';

revoke all on function public.niveau_uit_dagen() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Het puntenplafond van het doel telt wat er te halen valt
-- ---------------------------------------------------------------------------
--
-- Domeinregel 10: het plafond van een doel is de som van wat zijn weken op hun best opleveren. Een week zonder plafond
-- in dagen levert op haar best `points_floor` op.

create or replace function public.recalc_goal_max_points()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  target uuid := coalesce(new.goal_id, old.goal_id);
begin
  update goals g
  set max_points = coalesce((
    select sum(
      case when w.floor_days is not null and w.ceiling_days is null then w.points_floor else w.points_ceiling end
    )
    from weekly_goals w
    where w.goal_id = target
      and w.status <> 'excused'
  ), 0)
  where g.id = target;

  return coalesce(new, old);
end;
$$;

revoke all on function public.recalc_goal_max_points() from public, anon, authenticated;

drop trigger if exists weekly_goals_recalc_max_points on public.weekly_goals;
create trigger weekly_goals_recalc_max_points
  after insert or update of points_ceiling, points_floor, floor_days, ceiling_days, status, goal_id or delete
  on public.weekly_goals
  for each row execute function public.recalc_goal_max_points();

-- ---------------------------------------------------------------------------
-- 4. Een planstap op een ritme-doel heeft een vloer óf een plafond
-- ---------------------------------------------------------------------------
--
-- Woordelijk 0367 §2; alleen de eerste regel is anders.

create or replace function public.weekplanstap_heeft_dagen()
  returns trigger
  language plpgsql
  security invoker
  set search_path = public, pg_temp
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_eigenaar uuid;
  v_ritme    text;
begin
  if new.floor_days is not null or new.ceiling_days is not null then return new; end if;

  select g.owner_id, g.ritme into v_eigenaar, v_ritme
  from goals g
  where g.id = new.goal_id;

  if v_uid is not null and v_eigenaar is distinct from v_uid then return new; end if;

  -- ⚠️ De client herkent deze zin (`meldingZonderDagen()` in `src/modules/goals/weekplan-schemas.ts`).
  if v_ritme is not null and v_ritme <> 'weekly' then
    raise exception 'Een planstap op een ritme-doel heeft dagen nodig'
      using errcode = 'check_violation',
            hint = 'Vul floor_days of ceiling_days; zie 0368.';
  end if;

  return new;
end;
$$;

comment on function public.weekplanstap_heeft_dagen() is
  'Weigert een planstap zonder floor_days én zonder ceiling_days op een doel met ritme times_per_week of daily '
  '(QS8-990, QS8-991). Zwijgt als de invoerder niet de eigenaar is: dan weigert de policy.';

revoke all on function public.weekplanstap_heeft_dagen() from public, anon, authenticated;

commit;
