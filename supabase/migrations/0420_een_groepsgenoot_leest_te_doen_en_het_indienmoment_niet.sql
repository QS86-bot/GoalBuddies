-- 0420_een_groepsgenoot_leest_te_doen_en_het_indienmoment_niet.sql — QS8-969: "nog niets ingediend" is niet meer langs de toestemming heen te lezen
--
-- ⚠️ Stapelt op 0370 van QS8-925 (de toestemming) en 0419 van QS8-954 (de kolomgrant op `completions`), en landt na
--    allebei. Wie als tweede merget, hernummert.
--
-- ⚠️ **Uitrolvolgorde: eerst de webclient, dan deze migratie** (zelfde als QS8-954, `docs/DEPLOY.md` §2.5e).
--
-- ROLLBACK-PAD (geen gegevens; het lek gaat er wel mee open):
--   `weekly_goals_select` terug op het lichaam van 0321;
--   grant select (submitted_at) on public.completions to authenticated;
--   grant select on public.completion_approval_rules to authenticated;
--   `openstaande_beoordelingen()` terug op het lichaam van 0419 (QS8-954);
--   drop trigger if exists goals_touch on public.goals; en opnieuw zonder `when`, zoals in 0002;
--   drop function if exists public.mag_open_week_zien(uuid);
--   drop function if exists public.mijn_voltooiingsmomenten(timestamptz);   -- pas als de webclient ook terug is
--
-- laat bewust vallen: c.submitted_at as submitted_at,
-- laat bewust vallen: and status <> all (array['missed', 'carried', 'cancelled', 'excused']))
-- laat bewust vallen: or deelt_open_groep_met_doel(goal_id)
-- ⚠️ Die laatste twee komen terug met `todo` erbij respectievelijk ervoor; er gaat geen tak weg.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 22-12-2026 met een JWT per testgebruiker op het schema van 0366; op productie (alleen lezend) zijn de
-- policies en helpers gelijk. Een groepsgenoot las van een gekoppeld doel de weken op `todo`, in een beschermde en in
-- een open groep, en `submitted_at` van elke voltooiing die hij zag. `completion_approval_rules.created_at` gaf op de
-- microseconde hetzelfde moment. Zo was "nog niets ingediend" met één verzoek te lezen van wie daar geen ja op zei.
--
-- Besluiten van Quinten, 22-12-2026 (reacties op QS8-969):
--   * een open groep ziet `todo` alleen van een lid dat voor díe groep ja zei (QS8-925); een beschermde groep nooit;
--   * gemiste weken blijven in een open groep zichtbaar zoals A41 zegt;
--   * een beoordelaar krijgt geen indientijdstip, en de wachtrij sorteert op week;
--   * het chatbericht `completion_pending` blijft. Zijn tijdstip is dus nog te zien (rij 91 in 002).
--
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. `todo` alleen met een ja
-- ---------------------------------------------------------------------------

-- ⚠️ **Een week-id en geen doel-id, en `status = 'todo'` staat erin.** De functie heeft een client-grant nodig, want een
--    policy draait met de rechten van de lezer. Met een doel-id als vraag betekent `false` "dit lid zei geen ja", en
--    juist dat hoort niemand te kunnen opvragen (0370). Zo zegt `true` alleen wat de rij zelf ook toont, en laat `false`
--    in het midden of de week niet bestaat, niet openstaat of niet van jou te zien is.
-- ⚠️ Het ja en `zichtbaarheid = 'open'` gelden voor dezelfde groep: een ja in groep A opent niets via groep B.
create or replace function public.mag_open_week_zien(p_weekly_goal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from weekly_goals w
    join goals g on g.id = w.goal_id
    join goal_group_links l on l.goal_id = g.id
    join groups gr on gr.id = l.group_id
    where w.id = p_weekly_goal_id
      and w.status = 'todo'
      and gr.zichtbaarheid = 'open'
      -- Lidmaatschap van beiden, archief, organisatie, automatisch, ooit vindbaar en blokkades: allemaal in de poort.
      and public.lid_deelt_met_groep(gr.id, g.owner_id)
      -- Dubbel slot: een aandeel blijft in zijn teamgroep, en die komt nooit door de poort hierboven.
      and not public.is_aandeel_van_een_ander(g.id)
  );
$$;

revoke all on function public.mag_open_week_zien(uuid) from public, anon, authenticated;
grant execute on function public.mag_open_week_zien(uuid) to authenticated;

comment on function public.mag_open_week_zien(uuid) is
  'Mag de aanroeper deze openstaande week van een ander zien? Alleen in een open groep waar de eigenaar ja zei '
  '(QS8-969). Voor de policy op weekly_goals; zegt nooit wie geen ja gaf.';

-- Lichaam van 0321, met `todo` uit de twee groepstakken en één eigen tak erbij.
drop policy if exists weekly_goals_select on public.weekly_goals;
create policy weekly_goals_select on public.weekly_goals
  for select to authenticated
  using ((exists (select 1 from goals g
                   where g.id = weekly_goals.goal_id and g.owner_id = (select auth.uid())))
         or (shares_group_with_goal(goal_id)
             and status <> all (array['todo', 'missed', 'carried', 'cancelled', 'excused']))
         or (status <> 'todo' and deelt_open_groep_met_doel(goal_id))
         or (status = 'todo' and mag_open_week_zien(id))
         or (status = 'pending' and aandeel_wacht_op_teamgenoot(goal_id)));

-- ---------------------------------------------------------------------------
-- 2. Het indienmoment is van de eigenaar
-- ---------------------------------------------------------------------------
--
-- ⚠️ Een kolomgrant kent geen eigenaar: ook jijzelf leest `submitted_at` niet meer uit de tabel, maar via de functie
--    hieronder. Zij heeft geen parameter voor een ander.

revoke select on public.completions from public, anon, authenticated;
-- ⚠️ `zelf_bevestigd` (0387) staat erin sinds de batch van ronde 2, zelfde reden als in 0419.
grant select (id, weekly_goal_id, user_id, achieved_level, cycle_start_date, superseded_by, zelf_bevestigd)
  on public.completions to authenticated;

revoke select on public.completion_approval_rules from public, anon, authenticated;
grant select (completion_id, group_id, approvals_required)
  on public.completion_approval_rules to authenticated;

create or replace function public.mijn_voltooiingsmomenten(p_vanaf timestamptz default null)
returns table (cycle_start_date date, submitted_at timestamptz, superseded_by uuid)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.cycle_start_date, c.submitted_at, c.superseded_by
  from completions c
  where c.user_id = (select auth.uid())
    and (p_vanaf is null or c.submitted_at >= p_vanaf)
  order by c.submitted_at desc, c.id;
$$;

revoke all on function public.mijn_voltooiingsmomenten(timestamptz) from public, anon, authenticated;
grant execute on function public.mijn_voltooiingsmomenten(timestamptz) to authenticated;

comment on function public.mijn_voltooiingsmomenten(timestamptz) is
  'De indienmomenten van de aanroeper zelf, voor de statistiekpagina (QS8-969). Nooit die van een ander.';

-- ⚠️ **Een derde plek: `goals.updated_at`.** `recalc_goal_max_points()` schrijft bij elke statuswijziging van een week in
--    `goals`, en `goals_touch` stempelde dan mee. Een groepsgenoot las daar het indienmoment, en in een beschermde groep
--    ook de rollover die een week op `missed` zet (gevonden door de security-review, 📏 nagemeten).
-- ⚠️ Een lijst van wat wél telt en niet van wat niet telt: een nieuwe kolom die een trigger vult, stempelt dan niet mee.
--    Geen ingetrokken grant, want de webclient van vóór deze migratie leest de kolom bij elk doel.
drop trigger if exists goals_touch on public.goals;
create trigger goals_touch before update on public.goals
  for each row
  when ((new.title, new.description, new.category, new.identity_statement, new.target_date,
         new.available_hours_per_week, new.status, new.ritme)
        is distinct from
        (old.title, old.description, old.category, old.identity_statement, old.target_date,
         old.available_hours_per_week, old.status, old.ritme))
  execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. De wachtrij sorteert op week
-- ---------------------------------------------------------------------------
--
-- Lichaam van 0419 (QS8-954), met één regel anders. De functie is invoker en zou na §2 omvallen op `submitted_at`.

CREATE OR REPLACE FUNCTION public.openstaande_beoordelingen(p_limit integer DEFAULT 20, p_na_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_na_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(completion_id uuid, weekly_goal_id uuid, group_id uuid, owner_id uuid, owner_name text, owner_avatar text, goal_title text, weekly_title text, floor_text text, ceiling_text text, achieved_level text, note text, attachment_url text, submitted_at timestamp with time zone, approvals_done integer, approvals_required integer, total_open bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with wachtrij as materialized (
    select
      c.id             as completion_id,
      w.id             as weekly_goal_id,
      k.group_id       as group_id,
      g.owner_id       as owner_id,
      p.display_name   as owner_name,
      p.avatar_url     as owner_avatar,
      g.title          as goal_title,
      w.title          as weekly_title,
      w.floor_text     as floor_text,
      w.ceiling_text   as ceiling_text,
      c.achieved_level as achieved_level,
      -- ⚠️ De week en niet het indienmoment (QS8-969). De naam blijft: de cursor van de client hangt eraan.
      (c.cycle_start_date::timestamp at time zone 'UTC') as submitted_at,
      s.gedaan         as approvals_done,
      s.nodig          as approvals_required
    from completions c
    join weekly_goals w on w.id = c.weekly_goal_id
    join goals g on g.id = w.goal_id
    join profiles p on p.id = g.owner_id
    join lateral (
      select l.group_id
      from goal_group_links l
      join group_members m on m.group_id = l.group_id
      where l.goal_id = g.id
        and m.user_id = auth.uid()
        and m.status <> 'inactive'
      order by l.linked_at asc
      limit 1
    ) k on true
    join lateral (
      select
        (select count(*)::int
           from completion_approvals a
          where a.completion_id = c.id
            and a.group_id      = k.group_id
            and a.status        = 'approved'
            and not exists (
              select 1 from approval_withdrawals x where x.approval_id = a.id
            )) as gedaan,
        coalesce(
          (select r.approvals_required::int
             from completion_approval_rules r
            where r.completion_id = c.id
              and r.group_id      = k.group_id),
          vereiste_goedkeuringen(k.group_id, g.owner_id)::int
        ) as nodig
    ) s on true
    where c.superseded_by is null
      and w.status = 'pending'
      and c.user_id <> auth.uid()
      and not exists (
        select 1 from completion_approvals a
        where a.completion_id = c.id
          and a.approver_id = auth.uid()
          -- Een ingetrokken oordeel telt niet als oordeel (Q-TODO A19).
          and not exists (
            select 1 from approval_withdrawals x where x.approval_id = a.id
          )
      )
  )
  select
    q.completion_id,
    q.weekly_goal_id,
    q.group_id,
    q.owner_id,
    q.owner_name,
    q.owner_avatar,
    q.goal_title,
    q.weekly_title,
    q.floor_text,
    q.ceiling_text,
    q.achieved_level,
    b.note,
    b.attachment_url,
    q.submitted_at,
    q.approvals_done,
    q.approvals_required,
    (select count(*) from wachtrij) as total_open
  from wachtrij q
  left join lateral public.voltooiing_bewijs(q.completion_id) b on true
  where
    p_na_at is null
    or p_na_id is null
    or (q.submitted_at, q.completion_id) > (p_na_at, p_na_id)
  order by q.submitted_at asc, q.completion_id asc
  limit greatest(0, least(coalesce(p_limit, 20), 50));
$function$;

revoke execute on function public.openstaande_beoordelingen(integer, timestamptz, uuid) from public, anon, authenticated;
grant  execute on function public.openstaande_beoordelingen(integer, timestamptz, uuid) to authenticated;

commit;
