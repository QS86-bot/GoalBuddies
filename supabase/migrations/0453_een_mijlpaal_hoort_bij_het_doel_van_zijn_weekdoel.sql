-- 0453_een_mijlpaal_hoort_bij_het_doel_van_zijn_weekdoel.sql — de mijlpaal van een weekdoel of weekplanstap hoort bij hetzelfde doel (QS8-1103)
--
-- ⚠️ Voorlopig nummer; de batch die hem meeneemt, hernummert als dat nodig is (QS8-318).
--
-- DUMP VOORAF: deze migratie schrijft geen rij; ze vervangt twee foreign keys en voegt één unieke sleutel toe.
--   Een `pg_dump` vooraf door Quinten (gratis tier, geen automatische backups). Bewaar daarnaast de oude vorm:
--   psql "$PROD_URL" -Atc "select conrelid::regclass, conname, pg_get_constraintdef(oid) from pg_constraint
--     where conname in ('weekly_goals_milestone_id_fkey', 'weekly_plan_steps_milestone_id_fkey')" > voor-0453.txt
--
-- ⚠️ Stap 1 weigert de hele migratie zodra er een rij is waarvan de mijlpaal bij een ander doel hoort. Ze past
--    nooit een rij aan: zo'n rij weggooien of leegmaken is grens 2 en een besluit van Quinten. 📏 Productie op
--    31-12-2026 (alleen SELECT): 8 weekdoelen, waarvan 4 met een mijlpaal, 3 weekplanstappen zonder mijlpaal, en
--    0 rijen met een mijlpaal van een ander doel.
--
-- ROLLBACK-PAD:
--   alter table public.weekly_goals drop constraint if exists weekly_goals_milestone_id_fkey;
--   alter table public.weekly_goals add constraint weekly_goals_milestone_id_fkey
--     foreign key (milestone_id) references public.milestones (id) on delete set null;
--   alter table public.weekly_plan_steps drop constraint if exists weekly_plan_steps_milestone_id_fkey;
--   alter table public.weekly_plan_steps add constraint weekly_plan_steps_milestone_id_fkey
--     foreign key (milestone_id) references public.milestones (id) on delete set null;
--   drop index if exists public.weekly_goals_doel_mijlpaal_idx;
--   drop index if exists public.weekly_plan_steps_doel_mijlpaal_idx;
--   alter table public.milestones drop constraint if exists milestones_goal_id_id_uniq;
--     ⚠️ Dat zet het id-orakel en het schrijven in het weekdoel van een ander (QS8-1101, F2 en L2) weer open.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Security-review van QS8-1101 (F2): `weekly_goals_insert`, `weekly_goals_update` en `weekly_plan_steps_insert`
-- toetsen alleen dat het doel van `auth.uid()` is, niet dat de mijlpaal bij datzelfde doel hoort. 📏 Nagespeeld:
-- een client vult het mijlpaal-id van een ander in en de rij landt; met een verzonnen id faalt dezelfde insert op
-- 23503. Het verschil verraadt of een id bestaat. En wist de ander zijn mijlpaal, dan schrijft `on delete set
-- null` als tabeleigenaar een lege `milestone_id` in het weekdoel van de eerste (L2).
--
-- Besluit van Quinten, 31-12-2026, via MC bij Orchestrator B: een vervolgissue nu, met een migratie.
--
-- De vorm (uitleg en afgewezen varianten in
-- `docs/decisions/2026-12-31-een-mijlpaal-hoort-bij-het-doel-van-zijn-weekdoel.md`):
--   `(goal_id, milestone_id) → milestones (goal_id, id) on delete set null (milestone_id)`.
--   Een mijlpaal van een ander doel en een verzonnen id falen nu op dezelfde sleutel met dezelfde code en dezelfde
--   tekst; er valt niets meer te onderscheiden. `set null (milestone_id)` (Postgres 15) laat `goal_id` staan, dat
--   `not null` is. De namen van de constraints blijven, zodat PostgREST dezelfde relatie ziet en `database.types.ts`
--   na `types:db` alleen in de kolommen van die twee relaties verandert.
--
-- ---------------------------------------------------------------------------

-- 1. Weiger als er al een rij is die de nieuwe sleutel zou schenden. Nooit stil repareren.
do $$
declare
  n_weekdoel int;
  n_stap     int;
begin
  select count(*) into n_weekdoel
    from public.weekly_goals w
    join public.milestones m on m.id = w.milestone_id
   where m.goal_id <> w.goal_id;

  select count(*) into n_stap
    from public.weekly_plan_steps s
    join public.milestones m on m.id = s.milestone_id
   where m.goal_id <> s.goal_id;

  if n_weekdoel > 0 or n_stap > 0 then
    raise exception 'QS8-1103: % weekdoel(en) en % weekplanstap(pen) wijzen naar een mijlpaal van een ander doel; dat is een besluit (grens 2), geen migratie',
      n_weekdoel, n_stap;
  end if;
end;
$$;

-- 2. De doelsleutel. `id` is al uniek, dus dit paar ook; de samengestelde foreign key vraagt hem uitdrukkelijk.
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.milestones'::regclass and conname = 'milestones_goal_id_id_uniq'
  ) then
    alter table public.milestones add constraint milestones_goal_id_id_uniq unique (goal_id, id);
  end if;
end;
$$;

-- 3. Weekdoel en weekplanstap: dezelfde naam, een andere vorm. Alleen vervangen zolang hij nog op één kolom staat.
do $$
declare
  tabel text;
  naam  text;
begin
  foreach tabel in array array['weekly_goals', 'weekly_plan_steps'] loop
    naam := tabel || '_milestone_id_fkey';

    if exists (
      select 1 from pg_constraint
       where conrelid = format('public.%I', tabel)::regclass and conname = naam
         and cardinality(conkey) = 1
    ) then
      execute format('alter table public.%I drop constraint %I', tabel, naam);
    end if;

    if not exists (
      select 1 from pg_constraint
       where conrelid = format('public.%I', tabel)::regclass and conname = naam
    ) then
      execute format(
        'alter table public.%I add constraint %I foreign key (goal_id, milestone_id) '
        'references public.milestones (goal_id, id) on delete set null (milestone_id)',
        tabel, naam);
    end if;
  end loop;
end;
$$;

-- 4. Index op de foreign key zoals hij nu is, met beide kolommen vooraan (onwrikbare regel 11). ⚠️ Niet partieel:
--    `indexdekking_bewaking()` (0366) telt een gedeeltelijke index alleen als dekking bij een foreign key op één
--    kolom met precies `<kolom> IS NOT NULL`; bij twee kolommen telt alleen een volledige. De oude, partiële
--    `(milestone_id)`-indexen blijven staan.
create index if not exists weekly_goals_doel_mijlpaal_idx
  on public.weekly_goals (goal_id, milestone_id);
create index if not exists weekly_plan_steps_doel_mijlpaal_idx
  on public.weekly_plan_steps (goal_id, milestone_id);
