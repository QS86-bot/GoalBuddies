-- 0370_zelf_een_notitie_of_bewijsfoto_van_een_week_met_een_groep_delen.sql — QS8-962 (929-H)
--
-- ⚠️ Leunt op 0367 (QS8-954), 0368 (QS8-925) en 0369 (QS8-955). Zonder die drie mislukt hij.
--
-- ⚠️ Uitrolvolgorde: eerst deze migratie, dan de web-app. De nieuwe app roept de RPC's hieronder aan.
--
-- ROLLBACK-PAD (na livegang staan er deelkeuzes in; weg is weg, en dan is er niets meer gedeeld):
--   draai `mag_bewijsfoto_lezen()` uit 0367 opnieuw, en daarna:
--   drop trigger if exists weekly_goals_deling_zichtbaar on public.weekly_goals;
--   drop function if exists public.deling_wordt_zichtbaar();
--   drop function if exists public.gedeeld_in_groep(uuid, integer, timestamptz, uuid);
--   drop function if exists public.zet_weekdeling(uuid, uuid, boolean, boolean, uuid);
--   drop function if exists public.mijn_weekdelingen(uuid);
--   drop function if exists public.foto_gedeeld_met_mij(uuid);
--   drop function if exists public.zichtbare_delingen(uuid);
--   drop table if exists public.week_delingen;
--
-- laat bewust vallen: and mag_bewijs_zien(c.id)
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 0367 sloot `note` en `attachment_url` voor de groep. Domeinregel 4 ("half", QS8-923) zegt: notities en foto's alleen
-- als je ze deelt. Besluit Quinten 23-12-2026 (QS8-962, vragen 1 t/m 9, alle (a)):
--   * notitie en foto apart, per groep, standaard uit, en later aan te passen;
--   * zichtbaar pas na goedkeuring, 7 dagen, daarna sluit ook de database;
--   * wie later lid wordt ziet alleen wat na zijn aansluiting zichtbaar werd; na een nieuw ja is het oude weer zichtbaar.
--
-- ⚠️ **Geen rij is niet gedeeld.** Er is geen kolom die "uit" zegt en geen standaard die iemand kan omzetten. Intrekken
--    wist de rij, en opnieuw indienen is een nieuwe voltooiing zonder rijen.
--
-- ⚠️ **Eén voorwaarde, in `zichtbare_delingen()`.** De lijst en de opslagpolicy van de foto lezen haar allebei. Een
--    tweede kopie zou bij de volgende wijziging achterlopen, en dan is de foto open terwijl de lijst dicht is.
--
-- ⚠️ **De groep kan niet zien wíé niets deelt en ook niet dat er iets verlopen of ingetrokken is.** Alleen de eigenaar
--    leest de tabel; er is geen aantal, geen systeembericht en geen melding (domeinregel 7).
--
-- ---------------------------------------------------------------------------

begin;

create table if not exists public.week_delingen (
  completion_id    uuid        not null,
  group_id         uuid        not null,
  soort            text        not null,
  user_id          uuid        not null,
  goal_id          uuid        not null,
  -- Het moment waarop de groep het voor het eerst kan zien: bij het delen als de week al goedgekeurd is, anders bij de
  -- goedkeuring. NULL is: nog niet goedgekeurd.
  zichtbaar_vanaf  timestamptz,
  gedeeld_op       timestamptz not null default now(),

  primary key (completion_id, group_id, soort),
  constraint week_delingen_soort_bekend check (soort in ('notitie', 'foto')),
  constraint week_delingen_eigen_voltooiing
    foreign key (completion_id, user_id) references public.completions (id, user_id) on delete cascade,
  -- Ontkoppelen trekt de toestemming in: de rij gaat mee, en opnieuw koppelen begint bij niets.
  constraint week_delingen_gekoppeld_doel
    foreign key (goal_id, group_id) references public.goal_group_links (goal_id, group_id) on delete cascade,
  constraint week_delingen_lid_van_groep
    foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade
);

create index if not exists week_delingen_voltooiing_idx on public.week_delingen (completion_id, user_id);
create index if not exists week_delingen_koppeling_idx on public.week_delingen (goal_id, group_id);
create index if not exists week_delingen_lid_idx on public.week_delingen (group_id, user_id);
create index if not exists week_delingen_groep_vers_idx on public.week_delingen (group_id, zichtbaar_vanaf desc);

comment on table public.week_delingen is
  'Wat de eigenaar van één week zelf met één groep deelt: zijn notitie of zijn bewijsfoto (QS8-962). Geen rij is niet '
  'gedeeld. Alleen de eigenaar leest; alleen zet_weekdeling() schrijft.';

alter table public.week_delingen enable row level security;

drop policy if exists week_delingen_select on public.week_delingen;
create policy week_delingen_select on public.week_delingen
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists week_delingen_insert on public.week_delingen;
create policy week_delingen_insert on public.week_delingen
  for insert to authenticated with check (false);
drop policy if exists week_delingen_update on public.week_delingen;
create policy week_delingen_update on public.week_delingen
  for update to authenticated using (false);
drop policy if exists week_delingen_delete on public.week_delingen;
create policy week_delingen_delete on public.week_delingen
  for delete to authenticated using (false);

revoke all on table public.week_delingen from public, anon, authenticated;
grant select on table public.week_delingen to authenticated;

-- ---------------------------------------------------------------------------
-- De week wordt goedgekeurd: nu begint de termijn
-- ---------------------------------------------------------------------------
--
-- ⚠️ Alleen waar nog niets staat. Wordt een goedkeuring ingetrokken en daarna opnieuw gegeven, dan loopt de eerste
--    termijn door en begint er geen nieuwe.

create or replace function public.deling_wordt_zichtbaar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update week_delingen d
     set zichtbaar_vanaf = now()
    from completions c
   where c.weekly_goal_id = new.id
     and c.superseded_by is null
     and d.completion_id = c.id
     and d.zichtbaar_vanaf is null;
  return null;
end;
$$;

revoke all on function public.deling_wordt_zichtbaar() from public, anon, authenticated;

drop trigger if exists weekly_goals_deling_zichtbaar on public.weekly_goals;
create trigger weekly_goals_deling_zichtbaar
  after update of status on public.weekly_goals
  for each row
  when (new.status = 'approved' and old.status is distinct from 'approved')
  execute function public.deling_wordt_zichtbaar();

-- ---------------------------------------------------------------------------
-- De ene voorwaarde
-- ---------------------------------------------------------------------------
--
-- `groep_deelleden()` (0368) draagt: de kijker is actief lid van een levende groep, de eigenaar gaf ja, nooit een
-- teamgroep, automatische of ooit vindbare groep, en geen blokkade tussen die twee.

create or replace function public.zichtbare_delingen(p_group_id uuid)
returns table (completion_id uuid, soort text, zichtbaar_vanaf timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select d.completion_id, d.soort, d.zichtbaar_vanaf
    from week_delingen d
    join public.groep_deelleden(p_group_id) l on l.user_id = d.user_id
    join completions c on c.id = d.completion_id and c.superseded_by is null
    join weekly_goals w on w.id = c.weekly_goal_id and w.goal_id = d.goal_id
    join group_members ik on ik.group_id = d.group_id and ik.user_id = (select auth.uid())
   where d.group_id = p_group_id
     and w.status = 'approved'
     and d.zichtbaar_vanaf > now() - interval '7 days'
     and (d.user_id = ik.user_id or d.zichtbaar_vanaf >= ik.joined_at);
$$;

revoke all on function public.zichtbare_delingen(uuid) from public, anon, authenticated;

comment on function public.zichtbare_delingen(uuid) is
  'Wat de kijker in deze groep nu mag zien (QS8-962). Geen grant aan authenticated: alleen binnen gedeeld_in_groep() en '
  'mag_bewijsfoto_lezen().';

create or replace function public.foto_gedeeld_met_mij(p_completion_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from week_delingen d
      cross join lateral public.zichtbare_delingen(d.group_id) z
     where d.completion_id = p_completion_id
       and d.soort = 'foto'
       and z.completion_id = d.completion_id
       and z.soort = 'foto'
  );
$$;

revoke all on function public.foto_gedeeld_met_mij(uuid) from public, anon, authenticated;

-- Het lichaam van 0367 met één tak erbij. Een gedeelde notitie opent de foto dus niet.
create or replace function public.mag_bewijsfoto_lezen(pad text)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1 from completions c
     where c.attachment_url = pad
       and (mag_bewijs_zien(c.id) or foto_gedeeld_met_mij(c.id))
  );
$$;

revoke all on function public.mag_bewijsfoto_lezen(text) from public, anon, authenticated;
grant execute on function public.mag_bewijsfoto_lezen(text) to authenticated;

-- ---------------------------------------------------------------------------
-- De eigen keuze lezen en zetten
-- ---------------------------------------------------------------------------
--
-- Alleen de groepen waar delen kán: niet gearchiveerd, geen organisatie, niet automatisch, nooit vindbaar geweest.
-- Een verlopen deling telt als uit: de groep ziet haar niet meer, en opnieuw aanzetten begint opnieuw.

create or replace function public.mijn_weekdelingen(p_weekly_goal_id uuid)
returns table (
  group_id       uuid,
  group_name     text,
  mag_delen      boolean,
  heeft_notitie  boolean,
  heeft_foto     boolean,
  deelt_notitie  boolean,
  deelt_foto     boolean,
  gevoelig       boolean,
  completion_id  uuid
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with mijn as (
    select w.goal_id, c.id as completion_id, c.note, c.attachment_url
      from weekly_goals w
      join goals g on g.id = w.goal_id
      left join completions c on c.weekly_goal_id = w.id and c.superseded_by is null
     where w.id = p_weekly_goal_id
       and g.owner_id = (select auth.uid())
  ),
  lopend as (
    select d.group_id, d.soort
      from week_delingen d
      join mijn on mijn.completion_id = d.completion_id
     where d.zichtbaar_vanaf is null or d.zichtbaar_vanaf > now() - interval '7 days'
  )
  select gr.id,
         gr.name,
         coalesce(t.antwoord = 'ja', false),
         coalesce(btrim(mijn.note) <> '', false),
         mijn.attachment_url is not null,
         exists (select 1 from lopend l where l.group_id = gr.id and l.soort = 'notitie'),
         exists (select 1 from lopend l where l.group_id = gr.id and l.soort = 'foto'),
         exists (select 1 from doel_gevoeligheid v where v.goal_id = mijn.goal_id and v.gevoelig),
         mijn.completion_id
    from mijn
    join goal_group_links k on k.goal_id = mijn.goal_id
    join groups gr on gr.id = k.group_id
    join group_members m on m.group_id = gr.id and m.user_id = (select auth.uid()) and m.status <> 'inactive'
    left join groep_toestemming t on t.group_id = gr.id and t.user_id = m.user_id
   where gr.status <> 'archived'
     and gr.organization_id is null
     and not gr.automatisch
     and not gr.ooit_vindbaar
   order by gr.name, gr.id
   limit 50;
$$;

revoke all on function public.mijn_weekdelingen(uuid) from public, anon, authenticated;
grant execute on function public.mijn_weekdelingen(uuid) to authenticated;

comment on function public.mijn_weekdelingen(uuid) is
  'Wat je van één eigen week met welke groep deelt (QS8-962). Voor de week van een ander: nul rijen.';

-- ⚠️ **Intrekken gaat altijd door**, ook zonder ja, in een gearchiveerde groep of na een afgekeurde week. Alleen
--    aanzetten kent voorwaarden, en die staan ná het wissen.
-- ⚠️ **`null` is "niet aanraken", nooit "uit" of "aan"** (security-review M1). Stuurt een scherm de stand van beide
--    schakelaars mee, dan zet een paneel dat nog openstond een elders ingetrokken foto weer aan.
-- ⚠️ `for share` op de week: een goedkeuring die tegelijk loopt, zou haar trigger draaien voordat deze rij bestaat, en
--    dan kreeg de deling nooit een begin.

create or replace function public.zet_weekdeling(
  p_weekly_goal_id uuid,
  p_group_id       uuid,
  p_notitie        boolean,
  p_foto           boolean,
  p_completion_id  uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ik      uuid := auth.uid();
  v_status  text;
  v_doel    uuid;
  v_week    completions%rowtype;
  v_nieuw   text[];
begin
  if v_ik is null then
    raise exception 'Niet ingelogd';
  end if;

  select w.status, w.goal_id into v_status, v_doel
    from weekly_goals w join goals g on g.id = w.goal_id
   where w.id = p_weekly_goal_id and g.owner_id = v_ik
     for share of w;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select * into v_week from completions c
   where c.weekly_goal_id = p_weekly_goal_id and c.superseded_by is null;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'nothing_submitted');
  end if;

  -- Uitgezet of verlopen: weg.
  delete from week_delingen d
   where d.completion_id = v_week.id and d.group_id = p_group_id
     and ((d.soort = 'notitie' and p_notitie is false)
       or (d.soort = 'foto' and p_foto is false)
       or d.zichtbaar_vanaf <= now() - interval '7 days');

  -- Het paneel toonde een andere indiening: niets aanzetten van een notitie of foto die daar niet stond.
  if (p_notitie or p_foto) and p_completion_id is not null and p_completion_id <> v_week.id then
    return jsonb_build_object('ok', false, 'reason', 'stale');
  end if;

  if (p_notitie and btrim(coalesce(v_week.note, '')) = '') or (p_foto and v_week.attachment_url is null) then
    return jsonb_build_object('ok', false, 'reason', 'nothing_to_share');
  end if;

  select array_agg(s) into v_nieuw
    from unnest(array[
      case when p_notitie then 'notitie' end,
      case when p_foto then 'foto' end]) s
   where s is not null
     and not exists (select 1 from week_delingen d
                      where d.completion_id = v_week.id and d.group_id = p_group_id and d.soort = s);
  if v_nieuw is null then
    return jsonb_build_object('ok', true);
  end if;

  if v_status not in ('pending', 'approved') then
    return jsonb_build_object('ok', false, 'reason', 'not_submitted');
  end if;
  if not exists (select 1 from goal_group_links k where k.goal_id = v_doel and k.group_id = p_group_id)
     or not public.lid_deelt_met_groep(p_group_id, v_ik) then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;

  insert into week_delingen (completion_id, group_id, soort, user_id, goal_id, zichtbaar_vanaf)
  select v_week.id, p_group_id, s, v_ik, v_doel, case when v_status = 'approved' then now() end
    from unnest(v_nieuw) s
  on conflict (completion_id, group_id, soort) do nothing;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.zet_weekdeling(uuid, uuid, boolean, boolean, uuid) from public, anon, authenticated;
grant execute on function public.zet_weekdeling(uuid, uuid, boolean, boolean, uuid) to authenticated;

comment on function public.zet_weekdeling(uuid, uuid, boolean, boolean, uuid) is
  'Deel je notitie of foto van één eigen week met één groep, of trek dat in (QS8-962). Aanzetten alleen met je ja op '
  '"mag de groep meer van je zien"; uitzetten altijd.';

-- ---------------------------------------------------------------------------
-- Wat de groep ziet
-- ---------------------------------------------------------------------------

create or replace function public.gedeeld_in_groep(
  p_group_id uuid,
  p_limit    integer default 20,
  p_voor     timestamptz default null,
  p_voor_id  uuid default null
)
returns table (
  weekly_goal_id  uuid,
  user_id         uuid,
  display_name    text,
  avatar_url      text,
  weekly_title    text,
  gedeeld_op      timestamptz,
  note            text,
  attachment_url  text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with per_week as (
    select z.completion_id,
           max(z.zichtbaar_vanaf)      as vanaf,
           bool_or(z.soort = 'notitie') as notitie,
           bool_or(z.soort = 'foto')    as foto
      from public.zichtbare_delingen(p_group_id) z
     group by z.completion_id
  )
  select w.id, p.id, p.display_name, p.avatar_url, w.title, v.vanaf,
         case when v.notitie then c.note end,
         case when v.foto then c.attachment_url end
    from per_week v
    join completions c on c.id = v.completion_id
    join weekly_goals w on w.id = c.weekly_goal_id
    join profiles p on p.id = c.user_id
   where p_voor is null or p_voor_id is null or (v.vanaf, w.id) < (p_voor, p_voor_id)
   order by v.vanaf desc, w.id desc
   limit greatest(0, least(coalesce(p_limit, 20), 50));
$$;

revoke all on function public.gedeeld_in_groep(uuid, integer, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.gedeeld_in_groep(uuid, integer, timestamptz, uuid) to authenticated;

comment on function public.gedeeld_in_groep(uuid, integer, timestamptz, uuid) is
  'De notities en bewijsfoto''s die leden zelf deelden, van goedgekeurde weken, 7 dagen lang (QS8-962). Alleen voor een '
  'actief lid; zegt niets over wie niets deelt.';

commit;
