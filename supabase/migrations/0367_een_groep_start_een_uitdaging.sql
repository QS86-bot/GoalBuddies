-- 0367_een_groep_start_een_uitdaging.sql — een beheerder start een uitdaging van 4 tot 13 weken (QS8-935)
--
-- ROLLBACK-PAD:
--   drop function if exists public.groepsuitdaging(uuid);
--   drop function if exists public.stop_groepsuitdaging(uuid, boolean);
--   drop function if exists public.start_groepsuitdaging(uuid, date, integer, text, boolean);
--   drop table if exists public.group_challenges;
--   delete from public.group_events where event_type in ('challenge_started', 'challenge_stopped');
--   alter table public.group_events drop constraint group_events_type_valid;
--   -- en daarna de constraint van 0333 terug, zonder de twee nieuwe waarden.
--   ⚠️ De tabel en de spoorregels zijn gebruikersgegevens: eerst een pg_dump.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- QS8-923, functie 8, variant (a): "een beheerder zet een seizoen met start, einde en regels". 📏 "Seizoen" bestaat
-- al (`groups.season_cadence`, 0112: kalendermaanden, automatisch); dit is een tweede ding met een eigen naam.
--
-- ⚠️⚠️ **Domeinregel 7, de twee vragen.** (1) Uit de uitslag is geen gemiste week af te leiden: hij is één
--    groepstotaal van goedgekeurde weekdoelen, dezelfde telling als `seizoensrecap_cijfers()`, zonder naam, zonder
--    doel ("n van m") en zonder tussenstand. Zolang de uitdaging loopt geeft de database geen getal terug, en een
--    uitslag van nul komt terug als "afgerond" zonder getal. (2) De tabel is met één API-verzoek niet te lezen: geen
--    grant, vier policies op `false`; de enige lezer is `groepsuitdaging()`. Rij in 002.
--
-- ⚠️ **De app houdt de regels niet bij.** `regels` is vrije tekst van de beheerder. Er hangt geen punt, geen straf en
--    geen stand aan (domeinregel 5). Aanname tot Quinten beslist: zie het beslisdocument van 22-12-2026.
--
-- ⚠️ **De periodestart komt van de client** (correctheidsregel 7: de groepsklok woont in `shared/time`) en wordt hier
--    getoetst op de huddledag en op `groepsdatum()`, zoals `zet_huddledag()` (0208) dat doet.
--
-- ---------------------------------------------------------------------------
-- 1. De tabel
-- ---------------------------------------------------------------------------

create table if not exists public.group_challenges (
  id           uuid        primary key default gen_random_uuid(),
  group_id     uuid        not null references public.groups(id) on delete cascade,
  starts_on    date        not null,
  -- De laatste dag telt mee.
  ends_on      date        not null,
  regels       text,
  stopped_at   timestamptz,
  result_weken integer,
  result_at    timestamptz,
  created_at   timestamptz not null default now(),
  constraint group_challenges_hele_weken
    check ((ends_on - starts_on + 1) between 28 and 91 and (ends_on - starts_on + 1) % 7 = 0),
  constraint group_challenges_regels_len
    check (regels is null or char_length(regels) between 1 and 280),
  constraint group_challenges_regels_geen_bidi
    check (regels is null or regels = public.zonder_bidi(regels)),
  constraint group_challenges_regels_geen_onzichtbaar
    check (regels is null or regels = public.zonder_onzichtbaar_middenin(regels)),
  constraint group_challenges_uitslag_compleet
    check ((result_at is null) = (result_weken is null) and (result_weken is null or result_weken >= 0)),
  constraint group_challenges_gestopt_heeft_geen_uitslag
    check (stopped_at is null or result_at is null)
);

comment on table public.group_challenges is
  'Een uitdaging die een beheerder voor zijn groep start (QS8-935). Geen enkele client leest of schrijft hier: de weg '
  'erin is start_groepsuitdaging() en stop_groepsuitdaging(), de weg eruit groepsuitdaging(). Wie hem startte staat '
  'in group_events en niet hier.';

create unique index if not exists group_challenges_een_per_start
  on public.group_challenges (group_id, starts_on) where stopped_at is null;
create index if not exists group_challenges_groep_idx
  on public.group_challenges (group_id, starts_on desc);

alter table public.group_challenges enable row level security;

revoke all on table public.group_challenges from public, anon, authenticated;

drop policy if exists group_challenges_select on public.group_challenges;
create policy group_challenges_select on public.group_challenges
  for select to authenticated using (false);
drop policy if exists group_challenges_insert on public.group_challenges;
create policy group_challenges_insert on public.group_challenges
  for insert to authenticated with check (false);
drop policy if exists group_challenges_update on public.group_challenges;
create policy group_challenges_update on public.group_challenges
  for update to authenticated using (false) with check (false);
drop policy if exists group_challenges_delete on public.group_challenges;
create policy group_challenges_delete on public.group_challenges
  for delete to authenticated using (false);

-- ---------------------------------------------------------------------------
-- 2. Het spoor
-- ---------------------------------------------------------------------------
--
-- De lijst van 0333 (de laatste herdefinitie op main op 22-12-2026, nagelezen met pg_get_constraintdef) plus twee.
-- 📏 `groepsgebeurtenissen_telt_mee()` telt een onbekend type mee, dus beide vallen onder het dagplafond van 500 per
-- persoon. Dat begrenst ook hoe vaak iemand kan starten en stoppen, en dus deze tabel.

alter table public.group_events drop constraint if exists group_events_type_valid;
alter table public.group_events
  add constraint group_events_type_valid
  check (
    event_type = any (array[
      'admin_transferred', 'group_archived', 'member_left', 'visibility_changed',
      'discoverable_changed', 'join_request_decided', 'member_removed',
      'group_reopened',
      'huddle_day_changed',
      'leaderboard_changed',
      'challenge_started', 'challenge_stopped'
    ])
  );

-- ---------------------------------------------------------------------------
-- 3. Starten
-- ---------------------------------------------------------------------------

create or replace function public.start_groepsuitdaging(
  p_group_id  uuid,
  p_start     date,
  p_weken     integer,
  p_regels    text default null,
  p_bevestigd boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_huddledag smallint;
  v_status    text;
  v_vandaag   date;
  v_regels    text := nullif(btrim(p_regels, E' \t\n\r'), '');
  v_id        uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Niet ingelogd';
  end if;

  -- Teamgroep, automatische groep en archief hebben een eigen reden, maar alleen voor wie de groep mag lezen: een
  -- buitenstaander met een groeps-uuid krijgt `not_admin` en leert niets over de groep (zoals 0336).
  if mag_groep_lezen(p_group_id) then
    if exists (select 1 from groups g where g.id = p_group_id and g.organization_id is not null) then
      return jsonb_build_object('ok', false, 'reason', 'team_group');
    end if;
    if exists (select 1 from groups g where g.id = p_group_id and g.automatisch) then
      return jsonb_build_object('ok', false, 'reason', 'automatic_group');
    end if;
    if exists (select 1 from groups g where g.id = p_group_id and g.status = 'archived') then
      return jsonb_build_object('ok', false, 'reason', 'archived');
    end if;
  end if;

  if not is_group_admin(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_admin');
  end if;

  -- ⚠️ Nogmaals zonder ledentoets: `is_group_admin()` is sinds 0317 ook waar voor een organisatiebeheerder die geen
  --    lid is van de teamgroep.
  if exists (select 1 from groups g where g.id = p_group_id and g.organization_id is not null) then
    return jsonb_build_object('ok', false, 'reason', 'team_group');
  end if;
  if exists (select 1 from groups g where g.id = p_group_id and g.automatisch) then
    return jsonb_build_object('ok', false, 'reason', 'automatic_group');
  end if;

  if p_weken is null or p_weken not between 4 and 13 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_length');
  end if;

  if v_regels is not null and (
       char_length(v_regels) > 280
       or v_regels <> zonder_bidi(v_regels)
       or v_regels <> zonder_onzichtbaar_middenin(v_regels)
     ) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_rules');
  end if;

  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  -- ⚠️ `for update`: twee beheerders die tegelijk starten, zouden anders allebei "er loopt niets" lezen. Hetzelfde
  --    slot houdt `zet_huddledag()` buiten, dus de huddledag hieronder is die van dit moment.
  select g.huddle_day, g.status into v_huddledag, v_status
  from groups g
  where g.id = p_group_id
  for update;

  if v_huddledag is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_group');
  end if;
  if v_status = 'archived' then
    return jsonb_build_object('ok', false, 'reason', 'archived');
  end if;

  -- Precies twee data komen hier door: het begin van de lopende groepsweek en dat van de volgende.
  v_vandaag := groepsdatum(p_group_id);
  if p_start is null
     or extract(dow from p_start)::smallint <> v_huddledag
     or p_start < v_vandaag - 6
     or p_start > v_vandaag + 7 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_start');
  end if;

  if exists (
    select 1 from group_challenges c
    where c.group_id = p_group_id
      and c.stopped_at is null
      and c.ends_on >= least(p_start, v_vandaag)
  ) then
    return jsonb_build_object('ok', false, 'reason', 'already_running');
  end if;

  insert into group_challenges (group_id, starts_on, ends_on, regels)
  values (p_group_id, p_start, p_start + p_weken * 7 - 1, v_regels)
  returning id into v_id;

  -- ⚠️ De tekst van de regels gaat niet mee: `group_events` is een spoor dat blijft, en leden lezen het.
  insert into group_events (group_id, actor_id, event_type, old_value, new_value)
  values (p_group_id, (select auth.uid()), 'challenge_started', null,
          jsonb_build_object('uitdaging', v_id, 'start', p_start, 'einde', p_start + p_weken * 7 - 1));

  return jsonb_build_object('ok', true, 'starts_on', p_start, 'ends_on', p_start + p_weken * 7 - 1);
end;
$function$;

revoke all on function public.start_groepsuitdaging(uuid, date, integer, text, boolean) from public, anon, authenticated;
grant execute on function public.start_groepsuitdaging(uuid, date, integer, text, boolean) to authenticated;

comment on function public.start_groepsuitdaging(uuid, date, integer, text, boolean) is
  'Start een uitdaging van 4 tot 13 groepsweken (QS8-935): alleen een actieve beheerder, met bevestiging en een rij in '
  'group_events. Nooit in een teamgroep, een automatisch gevormde groep of een archief, en nooit twee tegelijk. De '
  'periodestart komt van de client en wordt getoetst op de huddledag en op vandaag.';

-- ---------------------------------------------------------------------------
-- 4. Stoppen
-- ---------------------------------------------------------------------------

create or replace function public.stop_groepsuitdaging(p_group_id uuid, p_bevestigd boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_id     uuid;
  v_einde  date;
  v_status text;
begin
  if (select auth.uid()) is null then
    raise exception 'Niet ingelogd';
  end if;

  if mag_groep_lezen(p_group_id)
     and exists (select 1 from groups g where g.id = p_group_id and g.status = 'archived') then
    return jsonb_build_object('ok', false, 'reason', 'archived');
  end if;

  if not is_group_admin(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_admin');
  end if;

  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  select g.status into v_status from groups g where g.id = p_group_id for update;
  if v_status = 'archived' then
    return jsonb_build_object('ok', false, 'reason', 'archived');
  end if;

  select c.id, c.ends_on into v_id, v_einde
  from group_challenges c
  where c.group_id = p_group_id and c.stopped_at is null
  order by c.starts_on desc
  limit 1;

  if v_id is null then
    return jsonb_build_object('ok', false, 'reason', 'none_running');
  end if;

  -- ⚠️ Na de laatste dag niet meer: anders wist een beheerder de uitslag van zijn groep.
  if v_einde < groepsdatum(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'already_ended');
  end if;

  update group_challenges set stopped_at = now() where id = v_id;

  insert into group_events (group_id, actor_id, event_type, old_value, new_value)
  values (p_group_id, (select auth.uid()), 'challenge_stopped', jsonb_build_object('uitdaging', v_id), null);

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.stop_groepsuitdaging(uuid, boolean) from public, anon, authenticated;
grant execute on function public.stop_groepsuitdaging(uuid, boolean) to authenticated;

comment on function public.stop_groepsuitdaging(uuid, boolean) is
  'Stopt de lopende of geplande uitdaging van een groep (QS8-935): alleen een actieve beheerder, met bevestiging. Er '
  'komt dan geen uitslag. Na de laatste dag weigert hij, zodat een uitslag niet te wissen is.';

-- ---------------------------------------------------------------------------
-- 5. Lezen
-- ---------------------------------------------------------------------------
--
-- ⚠️ `volatile`: de eerste lezer na de telperiode legt de uitslag vast. Veertien dagen na de laatste dag, zodat een
--    week die nog op goedkeuring wacht, meetelt. Daarna staat het getal vast en kan het niet meer dalen
--    (domeinregel 10: een teller die alleen optelt). Eén `update` met `result_at is null` in de `where`: een tweede
--    lezer wacht op het rijslot en vindt daarna niets meer.

create or replace function public.groepsuitdaging(p_group_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $function$
declare
  v_vandaag date;
  v_actief  jsonb;
  v_laatste jsonb;
begin
  -- Niet-lid, uitgezet lid, archief, teamgroep en automatische groep: hetzelfde lege antwoord, dus niets te leren.
  if not lid_van_levende_groep(p_group_id)
     or exists (select 1 from groups g
                where g.id = p_group_id and (g.organization_id is not null or g.automatisch)) then
    return jsonb_build_object('actief', null, 'laatste', null);
  end if;

  v_vandaag := groepsdatum(p_group_id);

  update group_challenges c
     set result_weken = (select s.weken from seizoensrecap_cijfers(c.group_id, c.starts_on, c.ends_on) s),
         result_at    = now()
   where c.group_id = p_group_id
     and c.stopped_at is null
     and c.result_at is null
     and c.ends_on + 14 < v_vandaag;

  select jsonb_build_object('starts_on', c.starts_on, 'ends_on', c.ends_on, 'regels', c.regels)
    into v_actief
  from group_challenges c
  where c.group_id = p_group_id and c.stopped_at is null and c.ends_on >= v_vandaag
  order by c.starts_on desc
  limit 1;

  -- ⚠️ Een uitslag van nul wordt bewaard maar niet genoemd: "0 weekdoelen" is een publieke mislukking.
  select jsonb_build_object(
           'starts_on', c.starts_on,
           'ends_on',   c.ends_on,
           'stand',     case when c.result_at is null then 'wordt_geteld' else 'afgerond' end,
           'weken',     nullif(c.result_weken, 0))
    into v_laatste
  from group_challenges c
  where c.group_id = p_group_id and c.stopped_at is null and c.ends_on < v_vandaag
  order by c.starts_on desc
  limit 1;

  return jsonb_build_object('actief', v_actief, 'laatste', v_laatste);
end;
$function$;

revoke all on function public.groepsuitdaging(uuid) from public, anon, authenticated;
grant execute on function public.groepsuitdaging(uuid) to authenticated;

comment on function public.groepsuitdaging(uuid) is
  'De lopende of geplande uitdaging van een groep en de laatst afgelopen (QS8-935), voor een lid van een levende groep. '
  'Geen naam, geen tussenstand en geen doelaantal; de uitslag is een groepstotaal dat veertien dagen na de laatste '
  'dag eenmalig vastgelegd wordt. Alle anderen krijgen hetzelfde lege antwoord.';
