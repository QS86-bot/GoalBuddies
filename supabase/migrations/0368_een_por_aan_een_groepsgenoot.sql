-- 0368_een_por_aan_een_groepsgenoot.sql — QS8-928 deel A.
--
-- ⚠️ Nummer 0368 uit `npm run migratie:nieuw`, gestapeld op 0367 (QS8-925). Landt pas na QS8-925 en na prompt E; wie
--    als tweede merget, hernummert.
--
-- ROLLBACK-PAD (de rijen zijn vluchtig, na zeven dagen weg; geen dump nodig):
--   select cron.unschedule('porren-opruimen');   -- alleen waar pg_cron staat
--   drop function if exists public.por(uuid, uuid);
--   drop function if exists public.porbare_leden(uuid);
--   drop function if exists public.mijn_porren();
--   drop function if exists public.porren_gezien(uuid[]);
--   drop table if exists public.porren;
--
-- ---------------------------------------------------------------------------
-- Wat dit doet
-- ---------------------------------------------------------------------------
--
-- Een vaste por zonder tekst aan een groepsgenoot. Alleen de ontvanger ziet hem. De groep ziet niets: geen teller,
-- geen systeembericht. Geen push; die komt apart, achter een vlag.
--
-- ⚠️ **Wie porbaar is komt uit één bron: `groep_deelleden()` (0367).** Die eist een levende groep zonder organisatie
--    en zonder onbekenden, een ja van de ontvanger en geen blokkade in een van beide richtingen. Hier staat er niets
--    naast; een tweede lezing van die regels zou gaan afwijken.
--
-- ⚠️ **Niets leest iemands week.** Geen functie hieronder kijkt naar weekdoelen, punten of reeksen (domeinregel 7).
--
-- ⚠️ **Eén vage weigering.** Geen ja, een blokkade, geen lid en een volle ontvanger geven alle `nu_niet`. Wie ze
--    uitsplitst, vertelt de gever wie wie geblokkeerd heeft en hoeveel anderen al porden.
--
-- ⚠️ **Geen grants op de tabel.** De gever zou anders `gezien_op` kunnen lezen, en dat is een leesbevestiging die
--    niemand heeft toegezegd. Lezen loopt via `mijn_porren()`.

begin;

create table if not exists public.porren (
  id              uuid        primary key default gen_random_uuid(),
  gever_id        uuid        not null references public.profiles (id) on delete cascade,
  ontvanger_id    uuid        not null references public.profiles (id) on delete cascade,
  group_id        uuid        not null references public.groups (id) on delete cascade,
  gever_datum     date        not null,
  ontvanger_datum date        not null,
  gezien_op       timestamptz,
  created_at      timestamptz not null default now(),
  constraint porren_niet_jezelf check (gever_id <> ontvanger_id),
  constraint porren_een_per_paar_per_dag unique (gever_id, ontvanger_id, ontvanger_datum)
);

create index if not exists porren_ontvanger_idx on public.porren (ontvanger_id, created_at);
create index if not exists porren_gever_idx on public.porren (gever_id, created_at);
create index if not exists porren_groep_idx on public.porren (group_id);

comment on table public.porren is
  'Wie wie gepord heeft (QS8-928). Alleen de ontvanger leest het, via mijn_porren(); alleen por() schrijft.';

alter table public.porren enable row level security;

drop policy if exists porren_select on public.porren;
create policy porren_select on public.porren
  for select to authenticated using (ontvanger_id = (select auth.uid()));
drop policy if exists porren_insert on public.porren;
create policy porren_insert on public.porren
  for insert to authenticated with check (false);
drop policy if exists porren_update on public.porren;
create policy porren_update on public.porren
  for update to authenticated using (false);
drop policy if exists porren_delete on public.porren;
create policy porren_delete on public.porren
  for delete to authenticated using (false);

revoke all on table public.porren from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- por()
-- ---------------------------------------------------------------------------
--
-- Limieten: 1 per paar en 3 per ontvanger op de datum van de ontvanger; 5 per gever op de datum van de gever, en
-- hoogstens 10 per 24 uur zodat van tijdzone wisselen geen nieuwe voorraad geeft.

create or replace function public.por(p_group_id uuid, p_ontvanger uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ik        uuid := auth.uid();
  v_mijn_dag  date;
  v_zijn_dag  date;
begin
  if v_ik is null then
    return 'not_signed_in';
  end if;
  if p_ontvanger is null or p_ontvanger = v_ik or not public.lid_deelt_met_groep(p_group_id, p_ontvanger) then
    return 'nu_niet';
  end if;

  -- In vaste volgorde, anders zetten twee mensen die elkaar tegelijk porren elkaar vast.
  perform pg_advisory_xact_lock(hashtextextended('por:' || least(v_ik, p_ontvanger)::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('por:' || greatest(v_ik, p_ontvanger)::text, 0));

  v_mijn_dag := public.eigenaarsdatum(v_ik);
  v_zijn_dag := public.eigenaarsdatum(p_ontvanger);

  if exists (
    select 1 from porren p
    where p.gever_id = v_ik and p.ontvanger_id = p_ontvanger and p.ontvanger_datum = v_zijn_dag
  ) then
    return 'al_gepord';
  end if;

  if (select count(*) from porren p where p.gever_id = v_ik and p.gever_datum = v_mijn_dag) >= 5
     or (select count(*) from porren p
         where p.gever_id = v_ik and p.created_at > now() - interval '1 day') >= 10 then
    return 'dagmax';
  end if;

  if (select count(*) from porren p
      where p.ontvanger_id = p_ontvanger and p.ontvanger_datum = v_zijn_dag) >= 3 then
    return 'nu_niet';
  end if;

  insert into porren (gever_id, ontvanger_id, group_id, gever_datum, ontvanger_datum)
  values (v_ik, p_ontvanger, p_group_id, v_mijn_dag, v_zijn_dag);
  return 'ok';
end;
$$;

revoke all on function public.por(uuid, uuid) from public, anon, authenticated;
grant execute on function public.por(uuid, uuid) to authenticated;
comment on function public.por(uuid, uuid) is
  'Por een groepsgenoot die ja zei (QS8-928). Antwoord: ok, al_gepord, dagmax, nu_niet of not_signed_in.';

-- ---------------------------------------------------------------------------
-- porbare_leden()
-- ---------------------------------------------------------------------------

create or replace function public.porbare_leden(p_group_id uuid)
returns table (user_id uuid, al_gepord boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select d.user_id,
         exists (
           select 1 from porren p
           where p.gever_id = auth.uid()
             and p.ontvanger_id = d.user_id
             and p.ontvanger_datum = public.eigenaarsdatum(d.user_id)
         )
  from public.groep_deelleden(p_group_id) d
  where d.user_id <> auth.uid()
    -- Een volle ontvanger valt weg, tenzij jij al porde: "in de lijst en toch nu_niet" zou vertellen dat anderen porden.
    and (
      (select count(*) from porren p
       where p.ontvanger_id = d.user_id and p.ontvanger_datum = public.eigenaarsdatum(d.user_id)) < 3
      or exists (
        select 1 from porren p
        where p.gever_id = auth.uid() and p.ontvanger_id = d.user_id
          and p.ontvanger_datum = public.eigenaarsdatum(d.user_id))
    )
  order by d.user_id
  limit 100;
$$;

revoke all on function public.porbare_leden(uuid) from public, anon, authenticated;
grant execute on function public.porbare_leden(uuid) to authenticated;
comment on function public.porbare_leden(uuid) is
  'Wie je in deze groep kunt porren en wie je vandaag al porde (QS8-928). Niets over iemands week.';

-- ---------------------------------------------------------------------------
-- mijn_porren() en porren_gezien()
-- ---------------------------------------------------------------------------

create or replace function public.mijn_porren()
returns table (id uuid, gever_id uuid, display_name text, avatar_url text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.gever_id, pr.display_name, pr.avatar_url
  from porren p
  join profiles pr on pr.id = p.gever_id
  join group_members m on m.group_id = p.group_id and m.user_id = p.gever_id and m.status <> 'inactive'
  join group_members ik on ik.group_id = p.group_id and ik.user_id = p.ontvanger_id and ik.status <> 'inactive'
  -- Intrekken werkt ook op wat al klaarstond. 0367 wist de ja-rij bij archiveren, vindbaar worden en vertrek.
  join groep_toestemming t on t.group_id = p.group_id and t.user_id = p.ontvanger_id and t.antwoord = 'ja'
  where p.ontvanger_id = auth.uid()
    and p.gezien_op is null
    and p.created_at > now() - interval '48 hours'
    and not exists (
      select 1 from user_blocks b
      where (b.blocker_id = p.gever_id and b.blocked_id = p.ontvanger_id)
         or (b.blocker_id = p.ontvanger_id and b.blocked_id = p.gever_id)
    )
  order by p.created_at desc, p.id
  limit 10;
$$;

revoke all on function public.mijn_porren() from public, anon, authenticated;
grant execute on function public.mijn_porren() to authenticated;
comment on function public.mijn_porren() is
  'Je eigen ongeziene porren van de laatste 48 uur (QS8-928), zonder wie vertrok of geblokkeerd is.';

-- ⚠️ Met de id's die op het scherm stonden: een por die ondertussen binnenkwam, mag niet ongelezen verdwijnen.
create or replace function public.porren_gezien(p_ids uuid[])
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update porren set gezien_op = now()
  where ontvanger_id = auth.uid() and gezien_op is null and id = any (p_ids);
$$;

revoke all on function public.porren_gezien(uuid[]) from public, anon, authenticated;
grant execute on function public.porren_gezien(uuid[]) to authenticated;
comment on function public.porren_gezien(uuid[]) is 'Zet je eigen getoonde porren op gezien (QS8-928).';

-- ---------------------------------------------------------------------------
-- Opruimen
-- ---------------------------------------------------------------------------
--
-- ⚠️ Een geplande taak en niet in `por()`: opruimen daar vergrendelde oude rijen vóór het profiel, andersom dan
--    accountverwijdering, en die liep daarop vast (deadlock, gemeten in de security-review van 22-12-2026).

do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('porren-opruimen', '17 3 * * *',
      $c$delete from public.porren where created_at < now() - interval '7 days'$c$);
  end if;
end
$$;

commit;
