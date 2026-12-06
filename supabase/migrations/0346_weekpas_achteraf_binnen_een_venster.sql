-- 0346_weekpas_achteraf_binnen_een_venster.sql — QS8-756: een weekpas achteraf inzetten, binnen 48 uur na het sluiten van de week
--
-- ROLLBACK-PAD:
--   drop function if exists public.open_weekpasvensters();
--   drop function if exists public.zet_weekpas_achteraf_in(uuid, date);
--   drop function if exists public.weekpas_achteraf_belet(uuid, uuid, date);
--   -- `herbereken_reeks()` terug naar het lichaam van 0074 (zonder de vensterbranch),
--   -- `sluit_verstreken_weken_af()` terug naar het lichaam van 0335 (zonder de twee
--   -- vensterblokken) en `verbruik_weekpas()` terug naar 0042 (zonder `for no key update`):
--   -- alle drie `create or replace`, dus grants en comments blijven staan.
--   -- Daarna de reeksen opnieuw rekenen, want een week met een open venster telde neutraal:
--   --   do $$ declare s record; begin
--   --     for s in select user_id, goal_id from public.user_streaks loop
--   --       perform public.herbereken_reeks(s.user_id, s.goal_id); end loop; end $$;
--   drop table if exists public.weekpas_vensters;
--   -- Een `spent`-rij die via deze RPC is gezet blijft staan: append-only (domeinregel 6),
--   -- en hij is niet te onderscheiden van een rij van de rollover. Er gaat geen punt verloren
--   -- of bij, want deze migratie boekt niets in `points_ledger`.
--   -- Dump vooraf: `weekpas_vensters` is nieuw; de rest is functiecode.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- De rollover zet bij een gemiste week een weekpas in als er een is (`verbruik_weekpas()`,
-- aangeroepen vanuit `sluit_verstreken_weken_af()`, 0335). Is er op dat uur geen pas, dan
-- blijft de week onbeschermd, ook als er kort daarna een pas bijkomt. Het hoofdgeval: een
-- eerdere week wordt laat goedgekeurd en `verdien_weekpassen()` geeft dan pas een weekpas.
-- Het slot `week_pass_events_uniek` en de eenmalige beoordeling laten geen tweede kans toe.
--
-- 📏 **Er is géén gat gemeten.** Productie heeft 2 profielen en 0 weekpas-gebeurtenissen
-- (`docs/research/meetverslag-gat-bij-een-gemiste-week.md`, herhaald 22-11). Quinten besloot
-- op 06-12-2026 toch te bouwen; AC 1 van het issue is vervallen. Besluiten en afwegingen in
-- `docs/decisions/2026-12-06-een-weekpas-achteraf-binnen-een-venster.md`.
--
-- ---------------------------------------------------------------------------
-- Wat er verandert
-- ---------------------------------------------------------------------------
--
-- 1. **`weekpas_vensters`**: één rij per gemiste week zonder pas, geschreven door de
--    rollover op het moment dat hij de week sluit, met `venster_tot = now() + 48 uur`.
--    ⚠️ **Een duur vanaf een gebeurtenis, geen weekrekenwerk** (correctheidsregel 7). Welke
--    week gesloten wordt, beslist nog steeds `shared/time` via `p_grens`; deze migratie
--    rekent geen enkele weekgrens uit. Een rollover die te laat draait kost de gebruiker zo
--    geen venstertijd: het venster begint bij het werkelijke sluitmoment.
--    Geen vensters met terugwerkende kracht: een week die vóór deze migratie gesloten is,
--    krijgt er geen (besluit Orchestrator B, 06-12).
--
-- 2. **`herbereken_reeks()`** telt een gemiste week met een open venster als **neutraal**:
--    de reeks bevriest op de stand van vóór die week, en ook een week erna telt pas mee als
--    het venster dicht is (besluit ⚑2b van Quinten; de bevriezing en niet alleen "niet
--    breken" komt uit de security-review, H1: anders kreeg `best_streak` blijvend een week
--    die nooit gehaald is, met badge en XP). ⚠️ **De functie leest daarmee `now()` en is niet meer puur.** Dat is de
--    prijs van AC 6: een groepslid ziet de reeks (A15, `group_visible_streaks`), en zonder
--    deze branch zou hij op het rolloveruur naar 0 vallen en na een pas achteraf terug naar
--    N springen. Dat patroon — "gemist en daarna gered" — bestond niet en is precies een
--    afleidbare gemiste week (domeinregel 7). Nu ziet de groep de reeks vlak blijven en
--    pas na het venster vallen, of blijven staan: hetzelfde als een week die de rollover
--    zelf met een pas redde, alleen 48 uur later.
--
-- 3. **`sluit_verstreken_weken_af()`** schrijft het venster en neemt **verlopen** vensters
--    op in `geraakte_doelen`, zodat dezelfde run de reeks dan opnieuw rekent. De rollover
--    roept deze functie elk uur voor elk profiel aan; de edge function hoeft niet opnieuw
--    gedeployd te worden, want de signatuur verandert niet.
--
-- 4. **`verbruik_weekpas()`** neemt een rijslot op het doel (`for no key update`). Twee paden zetten
--    nu een pas in — de rollover en de RPC — en zonder slot konden ze samen een voorraad
--    van één twee keer uitgeven op twee verschillende weken. De unieke index dekt alleen
--    dezelfde week.
--
-- 5. **`zet_weekpas_achteraf_in(goal, cyclus)`**: de enige weg voor een gebruiker (AC 2).
--    Faalt dicht en geeft `{ok, reason}` terug, zoals `plan_adempauze()`. Weigert:
--    `not_signed_in`, `not_owner`, `buiten_venster`, `weekbelofte_op_deze_week` (besluit
--    ⚑3a: een pas mag een gebroken belofte nooit stil op gehouden zetten, domeinregel 5),
--    `keuring_loopt`, `niet_gemist`, `al_beschermd` en `geen_weekpas`.
--
-- 6. **`open_weekpasvensters()`**: wat het scherm (QS8-827) mag aanbieden. Alleen de eigen
--    vensters waar de inzet nu zou lukken. De toetsen staan één keer, in
--    `weekpas_achteraf_belet()`, die ook de RPC leest: een aanbod dat na een adempauze
--    achteraf of een late goedkeuring blijft staan, of dat bij een weekbelofte bij voorbaat
--    geweigerd wordt, zei iets anders dan de database doet (critical-user-ronde op QS8-827).
--
-- ⚠️ **Geen punt.** Een weekpas beschermt de reeks, niet het punt (domeinregel 10). Het
--    correctie-record van AC 4 is de append-only `spent`-rij in `week_pass_events`; het
--    minpunt in `points_ledger` blijft staan en er komt geen rij bij.
--
-- ⚠️ **Geen systeembericht, geen melding, geen push** (besluit ⚑6/7a). `weekpas_vensters` is
--    alleen voor de eigenaar leesbaar en staat niet in de realtime-publicatie.
--
-- laat bewust vallen: select 1 from goals g where g.id = p_goal_id and g.owner_id = p_user_id
--   (in `verbruik_weekpas()`: dezelfde eigenaarstoets staat er nog, nu als `perform … for no key update`
--   met `if not found`, zodat de toets ook het slot neemt.)
--
-- Idempotent: `create table if not exists`, `create or replace`, `drop policy if exists`.
-- Geen herberekening van bestaande reeksen: bij de uitrol bestaat er nog geen venster, dus
-- elke reeks komt met de nieuwe functie op hetzelfde uit.

-- ---------------------------------------------------------------------------
-- 1. De tabel
-- ---------------------------------------------------------------------------

create table if not exists public.weekpas_vensters (
  goal_id           uuid not null references public.goals(id) on delete cascade,
  cycle_start_date  date not null,
  user_id           uuid not null references public.profiles(id) on delete cascade,
  venster_tot       timestamptz not null,
  -- Gezet door de rollover zodra het venster verlopen is en de reeks opnieuw gerekend.
  herberekend_op    timestamptz,
  created_at        timestamptz not null default now(),
  primary key (goal_id, cycle_start_date)
);

create index if not exists weekpas_vensters_user_idx
  on public.weekpas_vensters (user_id, venster_tot)
  where herberekend_op is null;

comment on table public.weekpas_vensters is
  'Het achteraf-venster van QS8-756: een gemiste week zonder weekpas die de eigenaar tot '
  'venster_tot nog zelf kan laten beschermen. Geschreven door sluit_verstreken_weken_af(); '
  'alleen leesbaar voor de eigenaar, nooit door een client te schrijven.';

revoke all on table public.weekpas_vensters from public, anon, authenticated;
grant select on table public.weekpas_vensters to authenticated;
alter table public.weekpas_vensters enable row level security;

drop policy if exists weekpas_vensters_select on public.weekpas_vensters;
create policy weekpas_vensters_select on public.weekpas_vensters
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists weekpas_vensters_insert on public.weekpas_vensters;
create policy weekpas_vensters_insert on public.weekpas_vensters
  for insert to authenticated with check (false);
drop policy if exists weekpas_vensters_update on public.weekpas_vensters;
create policy weekpas_vensters_update on public.weekpas_vensters
  for update to authenticated using (false) with check (false);
drop policy if exists weekpas_vensters_delete on public.weekpas_vensters;
create policy weekpas_vensters_delete on public.weekpas_vensters
  for delete to authenticated using (false);

-- ---------------------------------------------------------------------------
-- 2. verbruik_weekpas(): een slot op het doel
-- ---------------------------------------------------------------------------
--
-- ⚠️ Het lichaam is dat van 0042 (de laatste definitie); alleen `for no key update` is nieuw.

create or replace function public.verbruik_weekpas(
  p_user_id uuid,
  p_goal_id uuid,
  p_cycle_start_date date
)
  returns boolean
  language plpgsql
  security definer
  set search_path to 'public', 'pg_temp'
as $$
declare
  voorraad  integer;
  gezet     integer;
begin
  -- ⚠️ `for no key update` (QS8-756): de rollover en `zet_weekpas_achteraf_in()` zetten allebei
  --    een pas in. Het slot op het doel maakt het tellen van de voorraad en de insert
  --    ondeelbaar, zodat één pas nooit op twee weken landt. `no key` (security-review L1):
  --    het sluit de twee paden net zo goed uit, en blokkeert geen foreign-key-insert in een
  --    kindtabel van `goals`, die alleen `for key share` neemt.
  perform 1 from goals g
   where g.id = p_goal_id and g.owner_id = p_user_id
   for no key update;
  if not found then
    return false;
  end if;

  -- Is deze cyclus echt gemist? De aanroeper zegt het, maar de aanroeper is een
  -- job en jobs hebben bugs.
  if not exists (
    select 1 from weekly_goals w
     where w.goal_id = p_goal_id
       and w.cycle_start_date = p_cycle_start_date
       and w.status = 'missed'
  ) then
    return false;
  end if;

  -- ⚠️ Telt de week al mee, dan is er niets te redden.
  if exists (
    select 1 from weekly_goals w
     where w.goal_id = p_goal_id
       and w.cycle_start_date = p_cycle_start_date
       and w.status = 'approved'
  ) then
    return false;
  end if;

  select coalesce(sum(case when e.event = 'spent' then -1 else 1 end), 0)
    into voorraad
    from week_pass_events e
   where e.user_id = p_user_id
     and e.goal_id = p_goal_id;

  if voorraad < 1 then
    return false;
  end if;

  insert into week_pass_events (user_id, goal_id, event, cycle_start_date)
  values (p_user_id, p_goal_id, 'spent', p_cycle_start_date)
  on conflict do nothing;

  get diagnostics gezet = row_count;
  return gezet > 0;
end;
$$;

revoke all on function public.verbruik_weekpas(uuid, uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. herbereken_reeks(): een open venster is neutraal
-- ---------------------------------------------------------------------------
--
-- ⚠️ Het lichaam is dat van 0074 (de laatste definitie); alleen de vensterbranch is nieuw.

create or replace function public.herbereken_reeks(p_user_id uuid, p_goal_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  huidig   integer := 0;
  beste    integer := 0;
  loopt    integer := 0;
  laatste  date;
  r        record;
begin
  -- ⚠️ **Eén rij per cyclus, en `approved` wint.** Dat is het hele besluit van
  --    A37 in één `group by`. De oude vorm groepeerde óók op status en leverde
  --    daarmee twee rijen voor dezelfde week.
  for r in
    select w.cycle_start_date,
           bool_or(w.status = 'approved')              as gehaald,
           bool_or(w.status in ('missed', 'carried'))  as gemist
    from weekly_goals w
    where w.goal_id = p_goal_id
    group by w.cycle_start_date
    order by w.cycle_start_date
  loop
    if r.gehaald then
      loopt := loopt + 1;
      if loopt > beste then beste := loopt; end if;
      laatste := r.cycle_start_date;

    elsif r.gemist then
      if exists (
        select 1 from week_pass_events p
        where p.user_id = p_user_id
          and p.goal_id = p_goal_id
          and p.event = 'spent'
          and p.cycle_start_date = r.cycle_start_date
      ) then
        -- Een weekpas beschermt de reeks, niet het punt (domeinregel 10).
        laatste := r.cycle_start_date;
      elsif exists (
        select 1 from weekpas_vensters v
        where v.goal_id = p_goal_id
          and v.cycle_start_date = r.cycle_start_date
          and v.venster_tot > now()
      ) then
        -- ⚠️ QS8-756, besluit ⚑2b: zolang het achteraf-venster open is, **bevriest**
        --    de reeks op de stand van vóór deze week: niet breken, en ook niets wat
        --    erna komt optellen. De rollover rekent opnieuw zodra het venster verlopen
        --    is; dan pas tellen de latere weken mee.
        --
        -- ⚠️⚠️ **`exit` en niet `null`** (security-review op QS8-756, H1, gemeten). Met
        --    `null` liep de lus door: werd de volgende week binnen de 48 uur
        --    goedgekeurd, dan telde de reeks er doorheen, kreeg `best_streak` een week
        --    die nooit gehaald is, en hield `greatest()` hieronder die vast, mét de
        --    badge en de XP die eraan hangen. Een gemiste week zonder pas was zo een
        --    gratis pas voor de beste reeks (domeinregel 10). Een open venster is
        --    altijd de laatst gesloten week (48 uur is korter dan een cyclus), dus wat
        --    erna komt is hoogstens de lopende week.
        exit;
      else
        loopt := 0;
      end if;
    end if;

    -- `todo`, `pending`, `excused` en `cancelled` doen niets: een lopende week
    -- breekt niets, en een adempauze is geen gemiste week.
  end loop;

  huidig := loopt;

  insert into user_streaks (user_id, goal_id, current_streak, best_streak, last_cycle_start, total_points, updated_at)
  values (
    p_user_id,
    p_goal_id,
    huidig,
    beste,
    laatste,
    coalesce((select sum(delta) from points_ledger where user_id = p_user_id and goal_id = p_goal_id), 0),
    now()
  )
  on conflict (user_id, goal_id) do update
    set current_streak   = excluded.current_streak,
        best_streak      = greatest(user_streaks.best_streak, excluded.best_streak),
        last_cycle_start = excluded.last_cycle_start,
        total_points     = excluded.total_points,
        updated_at       = now();
end;
$$;

comment on function public.herbereken_reeks(uuid, uuid) is
  'Herberekent de reeks van één doel uit weekly_goals. Eén rij per cyclus, '
  'waarbij een gehaald weekdoel de week redt (QS8-127 / A37). Een weekpas '
  'beschermt de reeks maar niet het punt. Een gemiste week met een open '
  'achteraf-venster (weekpas_vensters, QS8-756) telt neutraal; leest dus now().';

-- ---------------------------------------------------------------------------
-- 4. sluit_verstreken_weken_af(): het venster openen en verlopen vensters meenemen
-- ---------------------------------------------------------------------------
--
-- ⚠️ Het lichaam is dat van 0335 (de enige definitie); de twee vensterblokken zijn nieuw.

create or replace function public.sluit_verstreken_weken_af(
  p_owner_id uuid,
  p_grens    date
)
returns table (
  gemist           integer,
  vrijgesteld      integer,
  gered            integer,
  geraakte_doelen  uuid[],
  mislukt          integer
)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  week      record;
  v_gemist  integer := 0;
  v_vrij    integer := 0;
  v_gered   integer := 0;
  v_mislukt integer := 0;
  v_doelen  uuid[]  := '{}';
  v_pauze   boolean;
  v_pas     boolean;
  v_doel    uuid;
begin
  -- ⚠️ QS8-756: een verlopen achteraf-venster verandert de reeks (de week telde
  --    neutraal en telt nu als gemist, of als gered als er intussen een pas op staat).
  --    `herberekend_op` maakt het eenmalig, zodat een tweede run niets meer vindt.
  for v_doel in
    update public.weekpas_vensters v
       set herberekend_op = now()
     where v.user_id = p_owner_id
       and v.herberekend_op is null
       and v.venster_tot <= now()
    returning v.goal_id
  loop
    if not (v_doel = any (v_doelen)) then
      v_doelen := v_doelen || v_doel;
    end if;
  end loop;

  -- ⚠️ Oudste eerst, zoals de edge function: bij meer gemiste weken dan er
  --    passen bepaalt de volgorde welke week een pas krijgt, en dezelfde data
  --    moet twee keer hetzelfde antwoord geven.
  for week in
    select w.id, w.goal_id, w.cycle_start_date, w.points_miss
      from public.weekly_goals w
      join public.goals g on g.id = w.goal_id
     where g.owner_id = p_owner_id
       -- ⚠️ `cancelled` hoort er net zo goed bij als `todo` — A40, migratie 0045.
       and w.status in ('todo', 'cancelled')
       and w.cycle_start_date < p_grens
     order by w.cycle_start_date asc, w.id asc
  loop
    -- Ook een vrijgestelde of mislukte week verandert de reeks: de lijst met
    -- geraakte doelen komt uit alles wat open stond, niet uit wat slaagde.
    if not (week.goal_id = any (v_doelen)) then
      v_doelen := v_doelen || week.goal_id;
    end if;

    begin
      select exists (
        select 1 from public.breathers b
         where b.user_id = p_owner_id
           and b.goal_id = week.goal_id
           and b.starts_cycle <= week.cycle_start_date
           and b.ends_cycle   >= week.cycle_start_date
      ) into v_pauze;

      -- ⚠️ `and status in (…)` op beide updates (security-review M2): de lus leest
      --    een momentopname, en dient de eigenaar intussen een voltooiing in
      --    (`todo` wordt `pending`), dan zou een update op alleen `id` die week
      --    alsnog op `missed` zetten, mét minpunt. Geen rij geraakt = overslaan.
      if v_pauze then
        update public.weekly_goals set status = 'excused'
         where id = week.id and status in ('todo', 'cancelled');
        if found then
          v_vrij := v_vrij + 1;
        end if;
      else
        update public.weekly_goals set status = 'missed'
         where id = week.id and status in ('todo', 'cancelled');
        if found then
          insert into public.points_ledger (user_id, goal_id, delta, reason, ref_type, ref_id)
          values (p_owner_id, week.goal_id, week.points_miss, 'cycle_missed', 'weekly_goal', week.id)
          on conflict do nothing;

          select public.verbruik_weekpas(p_owner_id, week.goal_id, week.cycle_start_date)
            into v_pas;

          v_gemist := v_gemist + 1;
          if v_pas is true then
            v_gered := v_gered + 1;
          elsif not exists (
            select 1 from public.weekly_goals a
             where a.goal_id = week.goal_id
               and a.cycle_start_date = week.cycle_start_date
               and a.status = 'approved'
          ) then
            -- ⚠️ QS8-756: geen pas, en de week is niet door een ander weekdoel gered.
            --    Dan gaat het achteraf-venster open: 48 uur vanaf nu, het werkelijke
            --    sluitmoment. Een tweede gemist weekdoel in dezelfde cyclus botst op
            --    de sleutel en verlengt niets.
            insert into public.weekpas_vensters (goal_id, cycle_start_date, user_id, venster_tot)
            values (week.goal_id, week.cycle_start_date, p_owner_id, now() + interval '48 hours')
            on conflict do nothing;
          end if;
        end if;
      end if;
    exception when others then
      -- De subtransactie van dit blok is teruggedraaid: deze week staat weer
      -- open en komt bij de volgende run opnieuw aan bod. Geen gebruikerstekst
      -- in de melding, alleen het weekdoel en de SQLSTATE.
      --
      -- ⚠️ **En het getal gaat terug naar de aanroeper** (security-review M1): een
      --    week die elke run faalt blijft anders stil `todo`, zonder minpunt, en
      --    de eigenaar kan er dan nog een voltooiing voor indienen. `raise
      --    warning` komt alleen in het Postgres-log, niet bij supabase-js.
      v_mislukt := v_mislukt + 1;
      raise warning 'QS8-687: week % niet afgesloten (SQLSTATE %)', week.id, sqlstate;
    end;
  end loop;

  return query select v_gemist, v_vrij, v_gered, v_doelen, v_mislukt;
end;
$$;

revoke all on function public.sluit_verstreken_weken_af(uuid, date) from public, anon, authenticated;
grant execute on function public.sluit_verstreken_weken_af(uuid, date) to service_role;

comment on function public.sluit_verstreken_weken_af(uuid, date) is
  'Sluit de verstreken weken van één eigenaar af in de database (QS8-687): '
  'vrijstellen bij adempauze, anders missed + minpunt + weekpas, per week één '
  'subtransactie. Zonder pas opent hij een achteraf-venster van 48 uur, en een '
  'verlopen venster komt in geraakte_doelen (QS8-756). p_grens komt uit '
  'shared/time. Alleen service_role.';

-- ---------------------------------------------------------------------------
-- 5. zet_weekpas_achteraf_in(): de enige weg voor de gebruiker
-- ---------------------------------------------------------------------------

-- ⚠️ **Eén toets, twee aanroepers** (critical-user-ronde op QS8-827). Het scherm toont het
--    aanbod alleen als de inzet ook zou lukken: na een adempauze achteraf of een late
--    goedkeuring hoort het aanbod te verdwijnen, en bij een weekbelofte of een lopende keuring
--    hoort het er niet te staan. Twee kopieën van dezelfde toetsen lopen uit elkaar; daarom
--    staan ze hier één keer en lezen `zet_weekpas_achteraf_in()` en `open_weekpasvensters()`
--    allebei deze functie.
create or replace function public.weekpas_achteraf_belet(
  p_uid              uuid,
  p_goal_id          uuid,
  p_cycle_start_date date
)
  returns text
  language plpgsql
  stable
  security definer
  set search_path to 'public', 'pg_temp'
as $$
begin
  -- ⚠️ Het venster is van deze eigenaar en dit doel; een rij van een ander doel of
  --    een verlopen rij telt niet. `now()` tegen een tijdstip dat de database zelf
  --    vastlegde: geen moment van de client (de vorm die 0294 weghaalde).
  if not exists (
    select 1 from weekpas_vensters v
     where v.goal_id = p_goal_id
       and v.cycle_start_date = p_cycle_start_date
       and v.user_id = p_uid
       and v.venster_tot > now()
  ) then
    return 'buiten_venster';
  end if;

  -- ⚠️⚠️ Besluit ⚑3a van Quinten (06-12-2026): een weekbelofte op deze week leest
  --    precies de `spent`-rij die de inzet zou schrijven (0313), en zou dan van
  --    gebroken naar gehouden gaan. Een commitment gaat nooit stilzwijgend losser
  --    (domeinregel 5). Hetzelfde predicaat als `beslis_weekbeloftes()`, en in elke
  --    status: ook een al beslist of ingetrokken belofte laat deze week met rust.
  if exists (
    select 1 from commitments c
     where c.goal_id = p_goal_id
       and c.type = 'penalty'
       and c.periode_start is not null
       and p_cycle_start_date >= c.periode_start
       and p_cycle_start_date <  c.periode_einde
  ) then
    return 'weekbelofte_op_deze_week';
  end if;

  -- Een weekdoel dat nog op goedkeuring wacht kan de week alsnog redden; dan is er
  -- (nog) niets te beschermen, en een pas die daarna overbodig blijkt is weg.
  if exists (
    select 1 from weekly_goals w
     where w.goal_id = p_goal_id
       and w.cycle_start_date = p_cycle_start_date
       and w.status = 'pending'
  ) then
    return 'keuring_loopt';
  end if;

  if exists (
    select 1 from week_pass_events e
     where e.goal_id = p_goal_id
       and e.user_id = p_uid
       and e.event = 'spent'
       and e.cycle_start_date = p_cycle_start_date
  ) then
    return 'al_beschermd';
  end if;

  if not exists (
    select 1 from weekly_goals w
     where w.goal_id = p_goal_id
       and w.cycle_start_date = p_cycle_start_date
       and w.status = 'missed'
  ) or exists (
    select 1 from weekly_goals w
     where w.goal_id = p_goal_id
       and w.cycle_start_date = p_cycle_start_date
       and w.status = 'approved'
  ) then
    -- Bijvoorbeeld een adempauze achteraf (0330) die de week op `excused` zette.
    return 'niet_gemist';
  end if;

  if (select coalesce(sum(case when e.event = 'spent' then -1 else 1 end), 0)
        from week_pass_events e
       where e.user_id = p_uid
         and e.goal_id = p_goal_id) < 1 then
    return 'geen_weekpas';
  end if;

  return null;
end;
$$;

-- ⚠️ Geen recht voor `authenticated`: de functie neemt een willekeurige `p_uid` en zou
--    anders de toestand van andermans week verraden. Alleen de twee definers hieronder.
revoke all on function public.weekpas_achteraf_belet(uuid, uuid, date) from public, anon, authenticated;

create or replace function public.zet_weekpas_achteraf_in(
  p_goal_id          uuid,
  p_cycle_start_date date
)
  returns jsonb
  language plpgsql
  security definer
  set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid   uuid := auth.uid();
  v_reden text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  -- ⚠️ Het slot vóór elke toets: de rollover zet in dezelfde week misschien net een
  --    pas, en dan moeten de toetsen hieronder dat al zien.
  perform 1 from goals g
   where g.id = p_goal_id and g.owner_id = v_uid
   for no key update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_owner');
  end if;

  v_reden := weekpas_achteraf_belet(v_uid, p_goal_id, p_cycle_start_date);
  if v_reden is not null then
    return jsonb_build_object('ok', false, 'reason', v_reden);
  end if;

  -- ⚠️ Dezelfde functie als de rollover: één regel voor wat een pas mag, en de unieke
  --    index `week_pass_events_uniek` als laatste slot (AC 3).
  if not verbruik_weekpas(v_uid, p_goal_id, p_cycle_start_date) then
    return jsonb_build_object('ok', false, 'reason', 'geen_weekpas');
  end if;

  perform herbereken_reeks(v_uid, p_goal_id);

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.zet_weekpas_achteraf_in(uuid, date) from public, anon, authenticated;
grant execute on function public.zet_weekpas_achteraf_in(uuid, date) to authenticated;

comment on function public.zet_weekpas_achteraf_in(uuid, date) is
  'Zet een weekpas achteraf in op een gemiste week, binnen het venster van '
  'weekpas_vensters (QS8-756). Alleen de eigenaar; faalt dicht met {ok, reason}. '
  'De redenen komen uit weekpas_achteraf_belet(). Boekt geen punt: een pas '
  'beschermt de reeks, niet het punt.';

-- ---------------------------------------------------------------------------
-- 6. open_weekpasvensters(): wat het scherm mag aanbieden
-- ---------------------------------------------------------------------------
--
-- ⚠️ Alleen de eigen vensters (`auth.uid()`), en alleen die waar de inzet nu zou lukken.
--    Hoogstens één open venster per doel (48 uur is korter dan een cyclus), dus de
--    bovengrens is het aantal doelen van één persoon; de `limit` maakt dat expliciet.
create or replace function public.open_weekpasvensters()
  returns table (goal_id uuid, cycle_start_date date, venster_tot timestamptz)
  language sql
  stable
  security definer
  set search_path to 'public', 'pg_temp'
as $$
  select v.goal_id, v.cycle_start_date, v.venster_tot
    from weekpas_vensters v
    join goals g on g.id = v.goal_id and g.owner_id = v.user_id
   where v.user_id = auth.uid()
     and v.herberekend_op is null
     and v.venster_tot > now()
     and weekpas_achteraf_belet(v.user_id, v.goal_id, v.cycle_start_date) is null
   order by v.venster_tot, v.goal_id
   limit 200;
$$;

revoke all on function public.open_weekpasvensters() from public, anon, authenticated;
grant execute on function public.open_weekpasvensters() to authenticated;

comment on function public.open_weekpasvensters() is
  'De achteraf-vensters van de ingelogde gebruiker waar een weekpas nu ingezet kan '
  'worden (QS8-756/827): dezelfde toets als zet_weekpas_achteraf_in(). Alleen eigen rijen.';
