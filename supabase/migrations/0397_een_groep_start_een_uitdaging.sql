-- 0397_een_groep_start_een_uitdaging.sql — een beheerder start een uitdaging van 4 tot 13 weken (QS8-935)
--
-- ROLLBACK-PAD:
--   select cron.unschedule('dagjob-uitdagingen');  -- alleen waar pg_cron draait
--   drop function if exists public.ruim_uitdagingen_op();
--   drop function if exists public.groepsuitdaging(uuid);
--   drop function if exists public.stop_groepsuitdaging(uuid, boolean);
--   drop function if exists public.start_groepsuitdaging(uuid, date, integer, text, boolean);
--   drop table if exists public.group_challenges;
--   delete from public.group_events where event_type in ('challenge_started', 'challenge_stopped');
--   alter table public.group_events drop constraint group_events_type_valid;
--   -- en daarna de constraint van 0387 terug (in de batch; vóór de batch die van 0333), zonder de twee nieuwe waarden.
--   ⚠️ De tabel en de spoorregels zijn gebruikersgegevens: eerst een pg_dump.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- QS8-923, functie 8, variant (a): "een beheerder zet een seizoen met start, einde en regels". 📏 "Seizoen" bestaat
-- al (`groups.season_cadence`, 0112: kalendermaanden, automatisch); dit is een tweede ding met een eigen naam.
--
-- ⚠️⚠️ **Domeinregel 7, de twee vragen.** (1) De uitslag noemt niemand: hij is één
--    groepstotaal van goedgekeurde weekdoelen, zonder naam, zonder doel ("n van m") en zonder
--    tussenstand. Zolang de uitdaging loopt geeft de database geen getal terug, en een uitslag van nul komt terug als
--    "afgerond" zonder getal. ⚠️ Wie dat weet te lezen, weet dan dat niemand iets haalde, en in een groep van twee
--    dus ook de ander niet. Dat restrisico staat in rij 88 van 002 en ligt bij Quinten. (2) De tabel is met één API-verzoek niet te lezen: geen
--    grant, vier policies op `false`; de enige lezer is `groepsuitdaging()`. Rij in 002.
--
-- ⚠️ **De app houdt de regels niet bij.** `regels` is vrije tekst van de beheerder. Er hangt geen punt, geen straf en
--    geen stand aan (domeinregel 5). Besluit Quinten 22-12: zie het beslisdocument van 22-12-2026.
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
  -- `zonder_bidi()` laat de richtingsmarkeringen (U+061C, U+200E, U+200F) met opzet door: midden in Arabische of
  -- Hebreeuwse tekst horen ze. Vooraan, ook achter witruimte, draaien ze de hele regel om, dus daar weigeren we ze.
  constraint group_challenges_regels_geen_richting_vooraan
    check (regels is null or regels !~ (U&'^[[:space:]\00A0\1680\2000-\200A\202F\205F\2800\3000\3164]*[\061C\200E\200F]')),
  -- Een tekst die als niets rendert, en een tekst die met regeleinden de groepspagina wegduwt.
  constraint group_challenges_regels_leesbaar
    check (regels is null or (public.schone_naam(regels) <> ''
      and char_length(regels) - char_length(translate(regels, U&'\000A\000B\000C\000D\0085\2028\2029', '')) <= 10)),
  constraint group_challenges_uitslag_compleet
    check ((result_at is null) = (result_weken is null) and (result_weken is null or result_weken >= 0))
);

comment on table public.group_challenges is
  'Een uitdaging die een beheerder voor zijn groep start (QS8-935). Geen enkele client leest of schrijft hier: de weg '
  'erin is start_groepsuitdaging() en stop_groepsuitdaging(), de weg eruit groepsuitdaging(). Wie hem startte staat '
  'in group_events en niet hier.';

create unique index if not exists group_challenges_een_per_start
  on public.group_challenges (group_id, starts_on);
-- Voor de dagelijkse opruiming.
create index if not exists group_challenges_einde_idx on public.group_challenges (ends_on);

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
-- De lijst van 0333 (de laatste herdefinitie op main op 22-12-2026, nagelezen met pg_get_constraintdef) plus twee. In de
-- batch (M) staat 0387 ervoor, dus ook zijn `approval_required_changed` (QS8-926).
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
      -- QS8-926 (0387), in de batch erbij: die lijst was de laatste vóór deze.
      'approval_required_changed',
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
       or v_regels ~ (U&'^[[:space:]\00A0\1680\2000-\200A\202F\205F\2800\3000\3164]*[\061C\200E\200F]')
       or schone_naam(v_regels) = ''
       or char_length(v_regels) - char_length(translate(v_regels, U&'\000A\000B\000C\000D\0085\2028\2029', '')) > 10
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
  where c.group_id = p_group_id
  order by c.starts_on desc
  limit 1;

  if v_id is null then
    return jsonb_build_object('ok', false, 'reason', 'none_running');
  end if;

  -- ⚠️ Na de laatste dag niet meer: anders wist een beheerder de uitslag van zijn groep.
  if v_einde < groepsdatum(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'already_ended');
  end if;

  -- ⚠️ De rij gaat echt weg, met de tekst van de afspraak: die kan over een persoon gaan, en na het stoppen toont niets
  --    hem meer (AVG: geen gegevens zonder doel). Dat er gestopt is, staat in het spoor hieronder.
  delete from group_challenges where id = v_id;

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
     set result_weken = (
           -- ⚠️ Niet `seizoensrecap_cijfers()`: die telt elke week van een doel dat nú gekoppeld is, ook van wie na
           --    afloop lid werd. Hier telt een week alleen als het doel uiterlijk op haar laatste dag gekoppeld was.
           select count(*)::integer
             from weekly_goals w
             join goal_group_links l on l.goal_id = w.goal_id
             join groups g on g.id = l.group_id
            where l.group_id = c.group_id
              and w.status = 'approved'
              and w.cycle_start_date between c.starts_on and c.ends_on
              and (l.linked_at at time zone g.tz)::date <= w.cycle_start_date + 6),
         result_at    = now()
   where c.group_id = p_group_id
     and c.result_at is null
     and c.ends_on + 14 < v_vandaag;

  -- Een tweede net naast `ruim_uitdagingen_op()`: valt die taak uit, dan wist de eerste lezer de afspraak.
  update group_challenges c set regels = null
   where c.group_id = p_group_id and c.regels is not null and c.ends_on < v_vandaag;

  select jsonb_build_object('starts_on', c.starts_on, 'ends_on', c.ends_on, 'regels', c.regels)
    into v_actief
  from group_challenges c
  where c.group_id = p_group_id and c.ends_on >= v_vandaag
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
  where c.group_id = p_group_id and c.ends_on < v_vandaag and c.ends_on + 42 >= v_vandaag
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

-- ---------------------------------------------------------------------------
-- 6. Opruimen
-- ---------------------------------------------------------------------------
--
-- ⚠️ **De afspraak is vrije tekst van een mens en kan over een ander gaan.** Na de laatste dag toont niets hem meer, dus
--    dan gaat hij weg; na de zes weken waarin de uitslag te zien is, gaat de hele rij weg. Niet alleen in de lezer: een
--    groep die niemand opent, of een archief, zou zijn tekst dan houden.

create or replace function public.ruim_uitdagingen_op()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  delete from group_challenges c where c.ends_on + 42 < groepsdatum(c.group_id);
  update group_challenges c set regels = null where c.regels is not null and c.ends_on < groepsdatum(c.group_id);
end;
$function$;

revoke all on function public.ruim_uitdagingen_op() from public, anon, authenticated;
grant execute on function public.ruim_uitdagingen_op() to service_role;

comment on function public.ruim_uitdagingen_op() is
  'Wist dagelijks de afspraak van elke afgelopen uitdaging, en na 42 dagen de hele rij (QS8-935). Draait via pg_cron; '
  'geen client mag hem aanroepen.';

-- Op 03:20 UTC: naast de uurjobs van :00, :15, :30 en :45. `cron.schedule()` met een naam werkt een bestaande job bij.
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('dagjob-uitdagingen', '20 3 * * *', $c$select public.ruim_uitdagingen_op()$c$);
  end if;
end
$$;
