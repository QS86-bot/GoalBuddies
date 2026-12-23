-- 0372_een_nieuwe_dagzet_is_zichtbaar_in_een_gekozen_groep.sql — een nieuwe Dagzet is te lezen in één gekozen groep, en in
-- geen enkele andere (QS8-956)
--
-- ROLLBACK-PAD (⚠️ gooit weg in welke groep een Dagzet gedeeld is; de Dagzetten zelf blijven staan, en zijn dan privé):
--   drop function if exists public.trek_dagzet_terug(uuid);
--   drop function if exists public.zet_dagzet_voorkeur(uuid);
--   drop function if exists public.groep_dagzetten(uuid, uuid, integer);
--   drop trigger if exists dagzetten_zichtbaar on public.daily_moves;
--   drop function if exists public.bewaak_dagzet_groep();
--   drop table if exists public.dagzet_voorkeur;
--   drop index if exists public.daily_moves_groep_idx;
--   alter table public.daily_moves drop column if exists group_id;
--   (vóór het droppen van de kolom: zet `daily_moves_write` terug op de vorm van 0122, zonder de regel over `group_id`)
--   Zet `daily_moves_select` NIET terug op de vorm van 0001: die toonde een Dagzet aan elke groep van het doel.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluit van 21-12-2026 (domeinregel 9): een nieuwe Dagzet is standaard zichtbaar voor de groep. 📏 Vandaag kan geen enkele
-- groep er een lezen: de client schrijft `weekly_goal_id = null` en de groepstak van `daily_moves_select` eist een weekdoel.
-- Die tak gaat hier dicht. Een Dagzet mét weekdoel en `visibility = 'group'` was leesbaar in élke groep van dat doel, zonder
-- toestemming (QS8-925) en zonder gekozen groep.
--
-- Besluiten van 22-12-2026 op QS8-956:
--   V1  terugtrekken van de groep naar alleen ik mag; andersom nooit. `authenticated` heeft geen UPDATE (0197), dus
--       `trek_dagzet_terug()` is de enige weg.
--   V2  wie zijn ja intrekt of vertrekt en later opnieuw ja zegt, deelt alles weer wat hij ooit met die groep deelde. Daarom
--       blijft `group_id` staan en beslist de poort bij elke lezing.
--   V3  een lid ziet alleen Dagzetten van na zijn eigen aansluiting (`group_members.joined_at`).
--   V4  de groep ziet de laatste zeven dagen: naam, dag en tekst.
--
-- ⚠️ Bestaande rijen krijgen geen groep: ze zijn geschreven onder een andere belofte.
-- ⚠️ Geen punt, geen goedkeuring, geen systeembericht en geen melding (domeinregel 9). Er is geen telling: de groep leest
--    wat er is, nooit wie er niets schreef.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. De gekozen groep op de Dagzet
-- ---------------------------------------------------------------------------

alter table public.daily_moves
  add column if not exists group_id uuid references public.groups (id) on delete set null;

create index if not exists daily_moves_groep_idx
  on public.daily_moves (group_id, created_at desc, id desc)
  where group_id is not null;

comment on column public.daily_moves.group_id is
  'De ene groep die deze Dagzet mag lezen (QS8-956); leeg is alleen de schrijver. Blijft staan als het ja vervalt: '
  'groep_dagzetten() beslist bij elke lezing.';

grant insert (group_id) on table public.daily_moves to authenticated;

-- De tabel is van de eigenaar. De groep leest uitsluitend via groep_dagzetten().
drop policy if exists daily_moves_select on public.daily_moves;
create policy daily_moves_select on public.daily_moves
  for select to authenticated using (user_id = (select auth.uid()));

-- De vorm van 0122 met de groep erbij: zonder die toets zou alleen de trigger een gearchiveerde of vreemde groep weigeren, en
-- `archiefleesgat()` noemt een schrijfpolicy zonder archieftoets op een tabel met `group_id` terecht een gat.
drop policy if exists daily_moves_write on public.daily_moves;
create policy daily_moves_write on public.daily_moves
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (weekly_goal_id is null or exists (
      select 1 from public.weekly_goals w
      join public.goals g on g.id = w.goal_id
      where w.id = daily_moves.weekly_goal_id and g.owner_id = (select auth.uid())
    ))
    and (group_id is null or public.is_group_member(group_id))
  );

-- Een groep mag er alleen op staan als de schrijver daar nu ja zegt. `visibility` volgt uit de groep, zodat de twee
-- kolommen niet uiteen kunnen lopen; een oude client die alleen `group` stuurt, schrijft dus privé.
-- De naam sorteert ná `dagzetten_rem`: de goedkope rem gaat voor.
create or replace function public.bewaak_dagzet_groep()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.group_id is null then
    new.visibility := 'private';
    return new;
  end if;

  if new.user_id is distinct from auth.uid()
     or not public.lid_deelt_met_groep(new.group_id, new.user_id) then
    raise exception 'dagzet_groep_mag_niet' using errcode = '42501';
  end if;

  -- De groep leest de dag als "wanneer". Een dag speling, want om middernacht lopen scherm en server uiteen.
  if (new.local_date between public.mijn_datum() - 1 and public.mijn_datum() + 1) is not true then
    raise exception 'dagzet_dag_klopt_niet' using errcode = '22023';
  end if;

  new.visibility := 'group';
  return new;
end;
$$;

revoke all on function public.bewaak_dagzet_groep() from public, anon, authenticated;

drop trigger if exists dagzetten_zichtbaar on public.daily_moves;
create trigger dagzetten_zichtbaar
  before insert on public.daily_moves
  for each row execute function public.bewaak_dagzet_groep();

-- ---------------------------------------------------------------------------
-- 2. De voorkeursgroep
-- ---------------------------------------------------------------------------

-- Geen rij: nog niet gekozen, en dan is een Dagzet privé. Een rij zonder groep: gekozen voor alleen ik.
-- Niet op `gebruikersvoorkeuren`: daar zet elke wijziging `bijgewerkt_op`, en daarop verzoent de app het uiterlijk.
create table if not exists public.dagzet_voorkeur (
  user_id     uuid        primary key references public.profiles (id) on delete cascade,
  group_id    uuid        references public.groups (id) on delete set null,
  gekozen_op  timestamptz not null default now()
);

create index if not exists dagzet_voorkeur_groep_idx
  on public.dagzet_voorkeur (group_id) where group_id is not null;

comment on table public.dagzet_voorkeur is
  'De groep die bij een nieuwe Dagzet voorgeselecteerd staat (QS8-956). Alleen de eigenaar leest hem; alleen '
  'zet_dagzet_voorkeur() schrijft hem. Geeft zelf geen toegang.';

alter table public.dagzet_voorkeur enable row level security;

drop policy if exists dagzet_voorkeur_select on public.dagzet_voorkeur;
create policy dagzet_voorkeur_select on public.dagzet_voorkeur
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists dagzet_voorkeur_insert on public.dagzet_voorkeur;
create policy dagzet_voorkeur_insert on public.dagzet_voorkeur
  for insert to authenticated with check (false);
drop policy if exists dagzet_voorkeur_update on public.dagzet_voorkeur;
create policy dagzet_voorkeur_update on public.dagzet_voorkeur
  for update to authenticated using (false);
drop policy if exists dagzet_voorkeur_delete on public.dagzet_voorkeur;
create policy dagzet_voorkeur_delete on public.dagzet_voorkeur
  for delete to authenticated using (false);

revoke all on table public.dagzet_voorkeur from public, anon, authenticated;
grant select on table public.dagzet_voorkeur to authenticated;

create or replace function public.zet_dagzet_voorkeur(p_group_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ik uuid := auth.uid();
begin
  if v_ik is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;

  if p_group_id is not null and not public.lid_deelt_met_groep(p_group_id, v_ik) then
    return jsonb_build_object('ok', false, 'reason', 'not_shareable');
  end if;

  insert into dagzet_voorkeur (user_id, group_id, gekozen_op)
  values (v_ik, p_group_id, now())
  on conflict (user_id) do update
    set group_id = excluded.group_id,
        gekozen_op = excluded.gekozen_op;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.zet_dagzet_voorkeur(uuid) from public, anon, authenticated;
grant execute on function public.zet_dagzet_voorkeur(uuid) to authenticated;

comment on function public.zet_dagzet_voorkeur(uuid) is
  'Je eigen standaardgroep voor een nieuwe Dagzet; null is alleen ik (QS8-956). Alleen een groep waar je ja zei.';

-- ---------------------------------------------------------------------------
-- 3. Lezen door de groep
-- ---------------------------------------------------------------------------

-- `groep_deelleden()` is de poort: actief lid, levende groep, ja gegeven, geen team, niet automatisch, nooit vindbaar,
-- geen blokkade. `p_na` is het laatste id van de vorige pagina en geen tijdstip: hoe laat iemand schreef gaat niet mee.
-- De cursor zoekt alleen in wat de kijker mag zien: anders verraadt hij of iemand één Dagzet terugtrok of zijn ja introk.
-- Je eigen rij valt buiten de grens van je aansluiting: na terugkomen leest de groep hem weer, dus jij ook.
create or replace function public.groep_dagzetten(
  p_group_id uuid,
  p_na       uuid    default null,
  p_limiet   integer default 20
)
returns table (
  id          uuid,
  naam        text,
  local_date  date,
  body        text,
  van_mij     boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with zichtbaar as (
    select d.id, d.user_id, d.local_date, d.body, d.created_at
    from daily_moves d
    join public.groep_deelleden(p_group_id) l on l.user_id = d.user_id
    join group_members ik on ik.group_id = d.group_id and ik.user_id = auth.uid()
    where d.group_id = p_group_id
      and (d.user_id = auth.uid() or d.created_at >= ik.joined_at)
      and d.created_at > now() - interval '7 days'
  )
  select d.id, p.display_name, d.local_date, d.body, d.user_id = auth.uid()
  from zichtbaar d
  join profiles p on p.id = d.user_id
  where p_na is null
     or (d.created_at, d.id) < (select v.created_at, v.id from zichtbaar v where v.id = p_na)
  order by d.created_at desc, d.id desc
  limit least(greatest(coalesce(p_limiet, 20), 1), 50);
$$;

revoke all on function public.groep_dagzetten(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.groep_dagzetten(uuid, uuid, integer) to authenticated;

comment on function public.groep_dagzetten(uuid, uuid, integer) is
  'De Dagzetten van de laatste zeven dagen die met deze groep gedeeld zijn (QS8-956), via groep_deelleden() en alleen '
  'van na de aansluiting van de kijker. Naam, dag en tekst; geen tijdstip, geen weekdoel.';

-- ---------------------------------------------------------------------------
-- 4. Terugtrekken
-- ---------------------------------------------------------------------------

create or replace function public.trek_dagzet_terug(p_dagzet_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;

  update daily_moves d
  set group_id = null,
      visibility = 'private'
  where d.id = p_dagzet_id
    and d.user_id = auth.uid()
    and d.group_id is not null;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.trek_dagzet_terug(uuid) from public, anon, authenticated;
grant execute on function public.trek_dagzet_terug(uuid) to authenticated;

comment on function public.trek_dagzet_terug(uuid) is
  'Maakt je eigen gedeelde Dagzet weer alleen van jou (QS8-956, V1). Eén richting: er is geen weg terug naar de groep.';
