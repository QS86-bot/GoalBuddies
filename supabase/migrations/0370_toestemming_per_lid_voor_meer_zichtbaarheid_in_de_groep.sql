-- 0370_toestemming_per_lid_voor_meer_zichtbaarheid_in_de_groep.sql — QS8-925 (optie b van QS8-923).
--
-- ⚠️ Nummer 0370 uit `npm run migratie:nieuw`, op sein van Orchestrator B (22-12-2026). Landt pas na prompt E en
--    QS8-947; wie als tweede merget, hernummert.
--
-- ROLLBACK-PAD (eerst `pg_dump`: beide tabellen bevatten na livegang antwoorden van leden, en die zijn niet terug te
-- halen; wie ze weggooit moet daarna iedereen opnieuw vragen):
--   drop trigger if exists groups_toestemming_beginstand on public.groups;
--   drop trigger if exists groups_toestemming_vast on public.groups;
--   drop trigger if exists groups_toestemming_vervalt on public.groups;
--   drop trigger if exists group_members_toestemming_vervalt on public.group_members;
--   drop function if exists public.lid_deelt_met_groep(uuid, uuid);
--   drop function if exists public.groep_deelleden(uuid);
--   drop function if exists public.zet_groepstoestemming(uuid, text, integer, text);
--   drop function if exists public.mijn_groepstoestemmingen(uuid);
--   drop function if exists public.toestemming_beginstand();
--   drop function if exists public.toestemming_vast();
--   drop function if exists public.toestemming_vervalt_bij_groep();
--   drop function if exists public.toestemming_vervalt_bij_vertrek();
--   drop table if exists public.groep_toestemming;          -- neemt zijn trigger mee
--   drop function if exists public.toestemming_vervallen_spoor();
--   drop table if exists public.groep_toestemming_events;
--   alter table public.groups drop constraint if exists groups_ruim_standaard_alleen_bekenden;
--   alter table public.groups drop column if exists ruim_standaard;
--   alter table public.groups drop column if exists ooit_vindbaar;
--   en `invite_preview(text)` terug op het lichaam van 0368 (zonder de twee regels `'ruim_standaard', …`).
--
-- ---------------------------------------------------------------------------
-- Wat dit doet
-- ---------------------------------------------------------------------------
--
-- Besluit Quinten 22-12-2026 (QS8-925, q1-q3 alle drie (a)):
--   * een NIEUWE groep zonder organisatie en zonder onbekenden heeft Habit Huddle-niveau als standaard, met uitleg bij
--     het aanmaken en bij lid worden;
--   * in een BESTAANDE groep (beschermd of open) krijgt elk lid één keer de vraag, en één ja geldt voor alles;
--   * nooit in een teamgroep, nooit standaard bij onbekenden (vindbaar of automatisch gevormd).
--
-- Deze migratie legt alleen de toestemming vast. Zij opent géén oppervlak: de vier verruimingen (QS8-927 t/m 929)
-- lezen haar via `groep_deelleden()` / `lid_deelt_met_groep()`.
--
-- ⚠️ **Eén bron voor "mag de groep meer van dit lid zien": een rij met antwoord `ja`.** De standaard van een nieuwe
--    groep is geen tweede tak in de helper: de app schrijft bij aanmaken en aansluiten een gewone ja-rij
--    (herkomst `standaard`), en alleen als het lid de uitleg op zijn scherm had. Wie via een oudere app binnenkomt,
--    heeft geen rij en krijgt de vraag. Zwijgen is geen ja.
--
-- ⚠️ **Eigen tabellen en geen kolom op `group_members`.** Die rij leest elke groepsgenoot, en dan ziet de groep wie
--    nee zei. Alle leespolicies hier zijn `user_id = auth.uid()`, en er is geen schrijfrecht voor een client.
--
-- ⚠️ **De helpers hebben geen grant aan `authenticated`.** Met een grant vraagt elk lid met één verzoek per persoon op
--    wie geen ja gaf. Latere RPC's roepen ze binnen hun eigen `security definer` aan; ze horen niet in een policy.
--
-- ⚠️ **Intrekken werkt vanaf de volgende lezing.** Wat iemand al gezien heeft is niet terug te halen; daarom maken de
--    latere oppervlakken er geen kopie van (geen bericht, geen melding met de gegevens erin).

begin;

-- ---------------------------------------------------------------------------
-- 1. De nieuwe-groepstandaard
-- ---------------------------------------------------------------------------

-- Bestaande groepen houden `false`: die vragen elk lid. Geen grant om te schrijven: `authenticated` heeft op `groups`
-- alleen kolomgrants voor UPDATE, en een nieuwe kolom valt daar niet onder.
alter table public.groups
  add column if not exists ruim_standaard boolean not null default false;

-- ⚠️ Een groep die weer onvindbaar wordt, heeft de onbekenden er nog in (of hun openstaande verzoeken, die een
--    beheerder daarna alsnog goedkeurt). Daarom telt "ooit vindbaar of automatisch gevormd", en dat gaat nooit terug.
alter table public.groups
  add column if not exists ooit_vindbaar boolean not null default false;

update public.groups g set ooit_vindbaar = true
where not g.ooit_vindbaar
  and (g.ontdekbaar or g.automatisch or exists (
    select 1 from public.group_events e
    where e.group_id = g.id and e.event_type = 'discoverable_changed'
      and (e.new_value ->> 'ontdekbaar' = 'true' or e.old_value ->> 'ontdekbaar' = 'true')));

comment on column public.groups.ooit_vindbaar is
  'Stond deze groep ooit open voor onbekenden (vindbaar of automatisch gevormd)? Dan is er geen vraag en telt geen ja '
  '(QS8-925). Gaat nooit terug naar false.';

alter table public.groups drop constraint if exists groups_ruim_standaard_alleen_bekenden;
alter table public.groups
  add constraint groups_ruim_standaard_alleen_bekenden
  check (not ruim_standaard or (organization_id is null and not automatisch and not ontdekbaar and not ooit_vindbaar));

comment on column public.groups.ruim_standaard is
  'Is deze groep na QS8-925 aangemaakt zonder organisatie en zonder onbekenden? Dan leest wie aanmaakt of aansluit de '
  'uitleg, en legt de app zijn ja vast. Zegt niets over een bestaand lid: dat staat in groep_toestemming.';

-- Een eigen trigger en geen herschrijving van create_group() (registerdrift, zelfde keuze als 0333).
create or replace function public.toestemming_beginstand()
returns trigger
language plpgsql
set search_path = public, pg_catalog, pg_temp
as $$
begin
  new.ooit_vindbaar := new.automatisch or new.ontdekbaar;
  new.ruim_standaard := new.organization_id is null and not new.ooit_vindbaar;
  return new;
end;
$$;

drop trigger if exists groups_toestemming_beginstand on public.groups;
create trigger groups_toestemming_beginstand
  before insert on public.groups
  for each row execute function public.toestemming_beginstand();

-- Wordt een groep vindbaar, automatisch of van een organisatie, dan gaat de standaard uit en komt hij niet terug.
create or replace function public.toestemming_vast()
returns trigger
language plpgsql
set search_path = public, pg_catalog, pg_temp
as $$
begin
  new.ooit_vindbaar := old.ooit_vindbaar or new.automatisch or new.ontdekbaar;
  if new.organization_id is not null or new.ooit_vindbaar then
    new.ruim_standaard := false;
  end if;
  return new;
end;
$$;

drop trigger if exists groups_toestemming_vast on public.groups;
create trigger groups_toestemming_vast
  before update on public.groups
  for each row execute function public.toestemming_vast();

-- ---------------------------------------------------------------------------
-- 2. De stand en het spoor
-- ---------------------------------------------------------------------------

-- Geen rij = nog niet geantwoord. De FK op het lidmaatschap (vorm van 0340) neemt de rij mee bij accountverwijdering.
create table if not exists public.groep_toestemming (
  user_id        uuid        not null,
  group_id       uuid        not null,
  antwoord       text        not null,
  tekstversie    smallint    not null,
  beantwoord_op  timestamptz not null default now(),

  primary key (user_id, group_id),
  constraint groep_toestemming_antwoord_bekend check (antwoord in ('ja', 'nee')),
  constraint groep_toestemming_lid_van_groep
    foreign key (group_id, user_id)
    references public.group_members (group_id, user_id)
    on delete cascade
);

create index if not exists groep_toestemming_groep_idx
  on public.groep_toestemming (group_id, user_id);

comment on table public.groep_toestemming is
  'Mag deze groep meer van dit lid zien (QS8-925)? Alleen het lid leest zijn rij; alleen zet_groepstoestemming() '
  'schrijft haar.';

-- Append-only spoor: wat, wanneer, op welke tekst en langs welke weg. Gaat weg met het account (wisrecht).
create table if not exists public.groep_toestemming_events (
  id           uuid        primary key default gen_random_uuid(),
  user_id      uuid        not null references public.profiles (id) on delete cascade,
  group_id     uuid        not null references public.groups (id) on delete cascade,
  soort        text        not null,
  tekstversie  smallint    not null,
  herkomst     text,
  created_at   timestamptz not null default clock_timestamp(),

  constraint groep_toestemming_events_soort_bekend
    check (soort in ('gegeven', 'geweigerd', 'ingetrokken', 'vervallen')),
  constraint groep_toestemming_events_herkomst_bekend
    check (herkomst is null or herkomst in ('vraag', 'standaard', 'instellingen'))
);

create index if not exists groep_toestemming_events_lid_idx
  on public.groep_toestemming_events (user_id, group_id, created_at);
create index if not exists groep_toestemming_events_groep_idx
  on public.groep_toestemming_events (group_id);

comment on table public.groep_toestemming_events is
  'Het spoor van groep_toestemming (QS8-925). Alleen het lid leest het; niemand schrijft het behalve de database.';

alter table public.groep_toestemming enable row level security;
alter table public.groep_toestemming_events enable row level security;

drop policy if exists groep_toestemming_select on public.groep_toestemming;
create policy groep_toestemming_select on public.groep_toestemming
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists groep_toestemming_insert on public.groep_toestemming;
create policy groep_toestemming_insert on public.groep_toestemming
  for insert to authenticated with check (false);
drop policy if exists groep_toestemming_update on public.groep_toestemming;
create policy groep_toestemming_update on public.groep_toestemming
  for update to authenticated using (false);
drop policy if exists groep_toestemming_delete on public.groep_toestemming;
create policy groep_toestemming_delete on public.groep_toestemming
  for delete to authenticated using (false);

drop policy if exists groep_toestemming_events_select on public.groep_toestemming_events;
create policy groep_toestemming_events_select on public.groep_toestemming_events
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists groep_toestemming_events_insert on public.groep_toestemming_events;
create policy groep_toestemming_events_insert on public.groep_toestemming_events
  for insert to authenticated with check (false);
drop policy if exists groep_toestemming_events_update on public.groep_toestemming_events;
create policy groep_toestemming_events_update on public.groep_toestemming_events
  for update to authenticated using (false);
drop policy if exists groep_toestemming_events_delete on public.groep_toestemming_events;
create policy groep_toestemming_events_delete on public.groep_toestemming_events
  for delete to authenticated using (false);

revoke all on table public.groep_toestemming from public, anon, authenticated;
revoke all on table public.groep_toestemming_events from public, anon, authenticated;
grant select on table public.groep_toestemming to authenticated;
grant select on table public.groep_toestemming_events to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Vervallen
-- ---------------------------------------------------------------------------

-- Verlaten of uitgezet: het ja is weg. Wie terugkomt, wordt opnieuw gevraagd.
create or replace function public.toestemming_vervalt_bij_vertrek()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from groep_toestemming t where t.group_id = new.group_id and t.user_id = new.user_id;
  return null;
end;
$$;

drop trigger if exists group_members_toestemming_vervalt on public.group_members;
create trigger group_members_toestemming_vervalt
  after update of status on public.group_members
  for each row
  when (new.status = 'inactive')
  execute function public.toestemming_vervalt_bij_vertrek();

-- Komen er onbekenden of een organisatie bij, of gaat de groep het archief in, dan vervalt elk antwoord in die groep.
create or replace function public.toestemming_vervalt_bij_groep()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from groep_toestemming t where t.group_id = new.id;
  return null;
end;
$$;

drop trigger if exists groups_toestemming_vervalt on public.groups;
create trigger groups_toestemming_vervalt
  after update on public.groups
  for each row
  when ((new.ontdekbaar and not old.ontdekbaar)
     or (new.automatisch and not old.automatisch)
     or (new.organization_id is not null and old.organization_id is null)
     -- Na heropenen wordt opnieuw gevraagd: in het archief kon niemand intrekken.
     or (new.status = 'archived' and old.status <> 'archived'))
  execute function public.toestemming_vervalt_bij_groep();

-- Elke verdwenen rij laat een spoor na, tenzij het account of de groep zelf verdwijnt: dan bestaat het doel van de
-- foreign key niet meer en zou de insert de accountverwijdering laten mislukken.
create or replace function public.toestemming_vervallen_spoor()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into groep_toestemming_events (user_id, group_id, soort, tekstversie)
  select old.user_id, old.group_id, 'vervallen', old.tekstversie
  where exists (select 1 from profiles p where p.id = old.user_id)
    and exists (select 1 from groups g where g.id = old.group_id);
  return null;
end;
$$;

drop trigger if exists groep_toestemming_vervallen on public.groep_toestemming;
create trigger groep_toestemming_vervallen
  after delete on public.groep_toestemming
  for each row execute function public.toestemming_vervallen_spoor();

revoke all on function public.toestemming_beginstand() from public, anon, authenticated;
revoke all on function public.toestemming_vast() from public, anon, authenticated;
revoke all on function public.toestemming_vervalt_bij_vertrek() from public, anon, authenticated;
revoke all on function public.toestemming_vervalt_bij_groep() from public, anon, authenticated;
revoke all on function public.toestemming_vervallen_spoor() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Antwoorden en de eigen stand lezen
-- ---------------------------------------------------------------------------

-- Alleen voor jezelf: er is geen parameter voor een ander lid. Geen systeembericht en geen group_events-rij, want de
-- groep hoort niet te weten wat je antwoordde.
--
-- Tekstversie 1 = wie deze week bezig is, de reeks (ook een terugval), pauze, XP en rang, titel/vloer/plafond, een
-- nieuwe Dagzet, het klassement en porren. Een nieuwe versie breidt een oud ja nooit uit.
create or replace function public.zet_groepstoestemming(
  p_group_id    uuid,
  p_antwoord    text,
  p_tekstversie integer,
  p_herkomst    text default 'vraag'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ik      uuid := auth.uid();
  v_groep   groups%rowtype;
  v_oud     text;
  v_versie  smallint;
begin
  if v_ik is null then
    raise exception 'Niet ingelogd';
  end if;
  if p_antwoord is null or p_antwoord not in ('ja', 'nee') then
    return jsonb_build_object('ok', false, 'reason', 'unknown_answer');
  end if;
  if p_tekstversie is distinct from 1 then
    return jsonb_build_object('ok', false, 'reason', 'unknown_version');
  end if;
  if p_herkomst is null or p_herkomst not in ('vraag', 'standaard', 'instellingen') then
    return jsonb_build_object('ok', false, 'reason', 'unknown_origin');
  end if;

  -- Eerst de groep, dan het lidmaatschap: dezelfde volgorde als 0199. `for share` op de groep houdt een gelijktijdig
  -- vindbaar maken tegen tot dit antwoord vaststaat.
  select * into v_groep from groups where id = p_group_id for share;

  perform 1 from group_members m
  where m.group_id = p_group_id and m.user_id = v_ik and m.status <> 'inactive'
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  if p_antwoord = 'ja' and (
    v_groep.status = 'archived' or v_groep.organization_id is not null
    or v_groep.automatisch or v_groep.ooit_vindbaar
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_eligible');
  end if;

  select antwoord, tekstversie into v_oud, v_versie
  from groep_toestemming where user_id = v_ik and group_id = p_group_id;

  -- De standaard schrijft nooit over een eigen antwoord heen, en niet na een eerder nee of een intrekking.
  if p_herkomst = 'standaard' then
    if p_antwoord <> 'ja' or not v_groep.ruim_standaard then
      return jsonb_build_object('ok', false, 'reason', 'not_eligible');
    end if;
    if v_oud is not null or exists (
      select 1 from groep_toestemming_events e
      where e.user_id = v_ik and e.group_id = p_group_id and e.soort in ('geweigerd', 'ingetrokken')
    ) then
      return jsonb_build_object('ok', false, 'reason', 'unchanged');
    end if;
  end if;

  if v_oud = p_antwoord and v_versie = p_tekstversie then
    return jsonb_build_object('ok', false, 'reason', 'unchanged');
  end if;

  -- Een rem op heen en weer schakelen; intrekken wordt nooit geremd.
  if p_antwoord = 'ja' and (
    select count(*) from groep_toestemming_events e
    where e.user_id = v_ik and e.group_id = p_group_id and e.soort = 'gegeven'
      and e.created_at > clock_timestamp() - interval '1 day'
  ) >= 20 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  insert into groep_toestemming (user_id, group_id, antwoord, tekstversie, beantwoord_op)
  values (v_ik, p_group_id, p_antwoord, p_tekstversie, now())
  on conflict (user_id, group_id) do update
    set antwoord = excluded.antwoord,
        tekstversie = excluded.tekstversie,
        beantwoord_op = excluded.beantwoord_op;

  insert into groep_toestemming_events (user_id, group_id, soort, tekstversie, herkomst)
  values (
    v_ik,
    p_group_id,
    case when p_antwoord = 'ja' then 'gegeven' when v_oud = 'ja' then 'ingetrokken' else 'geweigerd' end,
    p_tekstversie,
    p_herkomst
  );

  return jsonb_build_object('ok', true, 'antwoord', p_antwoord);
end;
$$;

revoke all on function public.zet_groepstoestemming(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.zet_groepstoestemming(uuid, text, integer, text) to authenticated;

comment on function public.zet_groepstoestemming(uuid, text, integer, text) is
  'Je eigen antwoord op "mag deze groep meer van je zien" (QS8-925). Ja alleen in een levende groep zonder '
  'organisatie die niet vindbaar of automatisch is; nee mag altijd.';

-- Je eigen groepen met je antwoord. `kan_vragen`: zou een ja hier mogen? `ruim_standaard`: toont de app hier uitleg
-- in plaats van een vraag bij aanmaken en aansluiten?
create or replace function public.mijn_groepstoestemmingen(p_group_id uuid default null)
returns table (
  group_id       uuid,
  group_name     text,
  antwoord       text,
  beantwoord_op  timestamptz,
  kan_vragen     boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select g.id,
         g.name,
         t.antwoord,
         t.beantwoord_op,
         g.organization_id is null and not g.automatisch and not g.ooit_vindbaar
  from group_members m
  join groups g on g.id = m.group_id
  left join groep_toestemming t on t.user_id = m.user_id and t.group_id = m.group_id
  where m.user_id = auth.uid()
    and m.status <> 'inactive'
    and g.status <> 'archived'
    and (p_group_id is null or g.id = p_group_id)
  order by g.name, g.id
  limit 50;
$$;

revoke all on function public.mijn_groepstoestemmingen(uuid) from public, anon, authenticated;
grant execute on function public.mijn_groepstoestemmingen(uuid) to authenticated;

comment on function public.mijn_groepstoestemmingen(uuid) is
  'De eigen groepen met het eigen antwoord op de toestemming (QS8-925). Nooit dat van een ander.';

-- ---------------------------------------------------------------------------
-- 5. De enige poort voor latere oppervlakken (QS8-927 t/m 929)
-- ---------------------------------------------------------------------------

-- Wie mag de kijker ruimer zien? De kijker is actief lid van een levende groep; het subject is actief lid met een ja;
-- de groep heeft geen organisatie, is niet automatisch en niet vindbaar; en tussen de twee staat geen blokkade.
-- Zonder auth.uid() is de uitkomst leeg.
create or replace function public.groep_deelleden(p_group_id uuid)
returns table (user_id uuid, sinds timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select t.user_id, t.beantwoord_op
  from groups g
  join groep_toestemming t on t.group_id = g.id and t.antwoord = 'ja'
  join group_members m on m.group_id = t.group_id and m.user_id = t.user_id and m.status <> 'inactive'
  where g.id = p_group_id
    and public.lid_van_levende_groep(p_group_id)
    and g.organization_id is null
    and not g.automatisch
    and not g.ooit_vindbaar
    and not exists (
      select 1 from user_blocks b
      where (b.blocker_id = t.user_id and b.blocked_id = auth.uid())
         or (b.blocker_id = auth.uid() and b.blocked_id = t.user_id)
    );
$$;

revoke all on function public.groep_deelleden(uuid) from public, anon, authenticated;

comment on function public.groep_deelleden(uuid) is
  'De leden die de kijker ruimer mag zien, met sinds wanneer (QS8-925). Geen grant aan authenticated: dan zou een lid '
  'kunnen opvragen wie geen ja gaf. Aanroepen binnen een security definer-RPC, niet in een policy.';

create or replace function public.lid_deelt_met_groep(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.groep_deelleden(p_group_id) d where d.user_id = p_user_id);
$$;

revoke all on function public.lid_deelt_met_groep(uuid, uuid) from public, anon, authenticated;

comment on function public.lid_deelt_met_groep(uuid, uuid) is
  'Staat p_user_id in groep_deelleden(p_group_id)? Zelfde bron, zelfde regels, zonder client-grant (QS8-925).';

-- ---------------------------------------------------------------------------
-- 6. De uitnodigingskaart noemt de standaard
-- ---------------------------------------------------------------------------
--
-- Lichaam van 0368 (0342 plus de `mag_groep_lezen()`-poort op de doeltitel, V8), met twee regels erbij:
-- `'ruim_standaard'`. Eén boolean over de groep, niet over een lid. Zelfde
-- handtekening, dus de grant van 0131 (anon, authenticated) blijft.

CREATE OR REPLACE FUNCTION public.invite_preview(code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  g          groups%rowtype;
  aantal     integer;
  leden      jsonb;
  teller     integer;
  ingelogd   boolean := auth.uid() is not null;
  -- QS8-807 (0342): wie mag de leden van deze groep zien? Zie de kop.
  teamlid    boolean;
  kaal       boolean;
begin
  select * into g
  from groups
  where invite_code = code
    and invite_revoked = false
    and status <> 'archived';

  if g.id is null then
    return null;
  end if;

  -- ⚠️⚠️ **Wie eruit gezet is of geblokkeerd, krijgt dezelfde `null` — 0277,
  --    QS8-502.** `join_group_with_code()` draagt deze twee toetsen al (blokkade
  --    -> `invalid`, `inactive` -> `removed`); alleen de lééskant miste ze, en
  --    dat is de naad: toetreden was dicht, de kaart erboven niet.
  --
  --    📏 Gemeten vóór deze migratie, met een lid op `inactive` én geblokkeerd
  --    door de eigenaar: `invite_preview()` gaf `goal_title` = 'Stoppen met
  --    drinken' en de volledige `display_name`, in een groep op `beschermd`.
  --
  -- ⚠️ **`null` en niet een eigen antwoord, en dat is de vorm van dit huis.**
  --    0019 maakte `null` één antwoord voor "ingetrokken, verlopen of nooit
  --    bestaan", juist zodat deze functie geen orakel is; QS8-232 voegde bij
  --    `vraag_lidmaatschap_aan()` de blokkade toe aan één bestaand antwoord om
  --    dezelfde reden. Een eigen `reason` hier zou van blokkeren — dat stil
  --    hoort te zijn (0145: *"hij krijgt geen bericht en kan het nergens zien"*)
  --    — iets maken dat je kunt aflezen.
  --
  -- ⚠️⚠️ **En de toets staat vóór de teller, niet erna — om de teller zelf geen
  --    orakel te laten zijn.** Een ongeldige code keert terug vóór de
  --    `insert … on conflict` en laat dus géén tellerrij achter. Stond de
  --    wachttak eráchter, dan liet een géldige code wél een rij achter, ook voor
  --    wie uitgesloten is — en dan is het verschil tussen *"deze code bestaat
  --    niet"* en *"jij bent eruit"* af te lezen aan de teller. Nu lijken die twee
  --    ook in wat ze achterlaten op elkaar, en dat is de hele bedoeling van het
  --    ééne antwoord hierboven.
  --
  --    ⚠⚠ **Hier stond een ánder argument, en dat was aantoonbaar onwaar.** Er
  --    stond dat een weggestuurd lid anders de teller van 0131 zou kunnen
  --    volstoken en zo het uitnodigen van de hele groep een uur kon stilleggen.
  --    📏 Gemeten in de security-review: dat kan hij nog steeds — hij logt uit.
  --    De wachttak begint met `auth.uid() is not null`, en `invite_preview()` is
  --    `anon`-uitvoerbaar (over HTTP bevestigd: 200 zonder `Authorization`).
  --    Dezelfde persoon, uitgelogd, krijgt de kaart én hoogt de teller op.
  --
  --    Die DoS is dus echt maar niet van deze migratie: hij hoort bij 0131 en
  --    bestaat voor íedereen met de code. Hij staat als rij in
  --    `docs/ENGINEER-REVIEW.md`. De volgorde blijft staan om de reden hierboven,
  --    die wél houdt.
  -- ⚠⚠ **`not mag_groep_lezen()` staat er om een gemeten reden en niet uit
  --    voorzichtigheid.** Zonder die voorwaarde sluit deze tak ook **actieve
  --    leden** buiten hun éégen groep, en dat is met één stille handeling over de
  --    hele groep af te dwingen:
  --
  --    📏 Gemeten (gevonden in de security-review): Anna is actief admin met
  --    `mag_groep_lezen() = t` en `status = 'active'`. Bram, ook actief lid,
  --    roept `blokkeer(anna)` aan. Daarna geeft `invite_preview()` aan Anna
  --    `null` voor de code van haar éigen groep.
  --
  --    De oorzaak is dat `blokkade_met_groep()` niet vraagt *"is deze persoon
  --    eruit gezet"* maar *"zit er ergens in deze groep een blokkade tussen deze
  --    persoon en een actief lid"* — symmetrisch en groepsbreed. En blokkeren
  --    beéindigt geen lidmaatschap (0145; `blokkeerLid()` en `zetEruit()` zijn in
  --    `app/groep/leden/[id].tsx` twee knoppen), dus twee leden van dézelfde
  --    groep kúnnen een blokkade tussen zich hebben.
  --
  --    ⚠️ Het misbruikpad is gewoon hoofdgedrag: één lid blokkeert in het
  --    ledenscherm de andere elf — geen beheerdersrecht nodig, en
  --    `blokkades_plafond()` staat op 500 per dag — waarna niemand in die groep
  --    zijn eigen uitnodigingskaart nog ziet. Het scherm meldt dan dat de
  --    uitnodiging is ingetrokken, wat onwaar is, en blokkeren is stil, dus de
  --    oorzaak is niet te vinden. Alleen de blokkeerder kan het opheffen.
  --
  --    Een actief lid dat de kaart wél krijgt lekt niets: alles erop — namen en
  --    doeltitels van zijn groepsgenoten — leest hij toch al via de gewone,
  --    `mag_groep_lezen()`-afgeschermde oppervlakken.
  if (select auth.uid()) is not null
     and not mag_groep_lezen(g.id)
     and (
       blokkade_met_groep(g.id, (select auth.uid()))
       or exists (
         select 1 from group_members m
         where m.group_id = g.id
           and m.user_id = (select auth.uid())
           and m.status = 'inactive'
       )
     )
  then
    return null;
  end if;

  -- ⚠️ Eén statement, en dat is de hele afdwinging. Lezen-dan-schrijven laat
  --    twee gelijktijdige aanroepen allebei dezelfde stand zien en allebei
  --    doorlopen; `on conflict do update` neemt de rijvergrendeling en telt
  --    daarbinnen op. Het venster schuift in dezelfde uitdrukking mee, zodat er
  --    geen tweede statement is dat ertussen kan vallen.
  insert into invite_preview_limits as l (group_id, venster_start, aantal)
  values (g.id, now(), 1)
  on conflict (group_id) do update
    set venster_start = case
          when l.venster_start < now() - interval '1 hour' then now()
          else l.venster_start
        end,
        aantal = case
          when l.venster_start < now() - interval '1 hour' then 1
          else l.aantal + 1
        end
  returning l.aantal into teller;

  -- ⚠️ Een eigen antwoord, en niet `null`. `null` betekent hier sinds 0019
  --    "ingetrokken, verlopen of nooit bestaan" — dat is met opzet één antwoord
  --    voor drie gevallen, zodat de functie geen orakel is. Zou een bereikte
  --    limiet óók `null` geven, dan krijgt een échte genodigde te horen dat zijn
  --    uitnodiging niet meer geldt, terwijl hij morgen gewoon werkt. Dat is een
  --    ander soort fout dan het orakel dat 0019 wilde voorkomen: het verraadt
  --    niets over welke codes bestaan, want je bent hier alleen als je code
  --    klopte.
  if teller > 60 then
    return jsonb_build_object('limiet_bereikt', true);
  end if;

  select count(*) into aantal
  from group_members
  where group_id = g.id and status <> 'inactive';

  -- ⚠️⚠️ QS8-807 (0342), besluit Quinten 23-11-2026. Bij een teamcode krijgt
  --    alleen een ingelogd, actief lid van díe organisatie namen en doelen. Anon
  --    en elke ingelogde buitenstaander (ook een uitgezet organisatielid) krijgen
  --    een kale kaart: dezelfde sleutels, `members` leeg, `detailed` false.
  --    `actief_organisatielid(org, null)` is false, dus anon valt er vanzelf onder.
  --    Een gewone groep (`organization_id is null`) verandert niet.
  teamlid := g.organization_id is not null
             and ingelogd
             and public.actief_organisatielid(g.organization_id, (select auth.uid()));
  kaal := g.organization_id is not null and not teamlid;

  if kaal then
    return jsonb_build_object(
      'group_id',       g.id,
      'group_name',     g.name,
      'icon',           g.icon,
      'huddle_day',     g.huddle_day,
      'zichtbaarheid',  g.zichtbaarheid,
      'klassement_aan', g.klassement_aan,
      -- QS8-925: een teamgroep heeft deze standaard nooit.
      'ruim_standaard', false,
      'teamgroep',      false,
      'member_count',   aantal,
      'detailed',       false,
      'members',        '[]'::jsonb
    );
  end if;

  select coalesce(jsonb_agg(rij), '[]'::jsonb) into leden
  from (
    select jsonb_build_object(
      'display_name', case
        when ingelogd then p.display_name
        else split_part(btrim(p.display_name), ' ', 1)
      end,
      -- ⚠️ Altijd null, ook voor een ingelogde aanroeper — migratie 0128.
      --    Sinds 0126 is dit een pad waarvan het eerste segment de auth.uid()
      --    van dat lid is. Een uitnodigingslink verloopt nooit en wordt
      --    doorgestuurd; hem meesturen geeft de interne id's van acht mensen weg
      --    aan iemand die geen lid is. Ondertekenen helpt niet — het pad zit in
      --    de signed URL. Het scherm toont initialen, en dat is de terugval waar
      --    `Avatar` voor gemaakt is.
      'avatar_url', null,
      -- ⚠️⚠️ QS8-977 (0368), besluit Quinten 22-12 (V8): wie geen lid van de groep is, krijgt nooit een doeltitel, van
      --    geen enkel doel, ook een collega met de teamcode niet. Alleen de gevoelige titel weglaten verried juist welk
      --    doel gevoelig is. Zet hier dus nooit een voorwaarde op `doel_gevoeligheid`.
      'goal_title', case
        when not public.mag_groep_lezen(g.id) then null
        when ingelogd then (
          select gg.title
          from goals gg
          join goal_group_links l on l.goal_id = gg.id
          where l.group_id = g.id
            and gg.owner_id = m.user_id
            and gg.status = 'active'
            -- ⚠️ QS8-807 (0342), besluit Quinten 23-11 (optie A): nooit de titel van
            --    andermans aandeel, ook niet voor een actief organisatielid of medelid.
            --    RLS verbergt die titel al (`goals_select` → `is_aandeel_van_een_ander()`,
            --    QS8-661, besluit 21); deze definer sloeg die regel over. Binnen de
            --    definer is `auth.uid()` de aanroeper, dus je eigen aandeel blijft staan.
            and not public.is_aandeel_van_een_ander(gg.id)
          order by gg.target_date asc
          limit 1
        )
        else null
      end
    ) as rij
    from group_members m
    join profiles p on p.id = m.user_id
    where m.group_id = g.id and m.status <> 'inactive'
    order by m.joined_at asc
    limit 8
  ) t;

  return jsonb_build_object(
    'group_id',      g.id,
    'group_name',    g.name,
    'icon',          g.icon,
    'huddle_day',    g.huddle_day,
    'zichtbaarheid', g.zichtbaarheid,
    -- QS8-801 (0341): staat het klassement in díe groep aan? Eén boolean over
    -- de groep, ook zonder account; zie de kop van 0341 voor de twee vragen
    -- van domeinregel 7.
    'klassement_aan', g.klassement_aan,
    -- QS8-801 (0341), besluit Quinten 23-11: een teamgroep krijgt een eigen tekst
    -- ("heeft geen klassement"). ⚠️ Alleen `true` voor een ingelogd, actief lid
    -- van díe organisatie; voor anon en elk ander `false`. Zie de kop: anders
    -- bevestigt de kaart wat `join_group_with_code()` (0317) met `invalid` verbergt.
    -- Sinds 0342 dezelfde uitkomst via `teamlid`: hier is de groep gewoon of is de
    -- aanroeper een actief organisatielid, dus `teamlid` is precies het veld.
    'teamgroep', teamlid,
    -- QS8-925: krijgt een nieuw lid hier de uitleg van de ruimere standaard? Eén boolean over de groep.
    'ruim_standaard', g.ruim_standaard,
    'member_count',  aantal,
    'detailed',      ingelogd,
    'members',       leden
  );
end;
$function$;

commit;
