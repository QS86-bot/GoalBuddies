-- 0442_een_uitnodiging_vanaf_een_profiel.sql — een beheerder nodigt vanaf een profiel iemand uit voor een beschermde
-- groep; de ontvanger ziet de groepsnaam en een voornaam en zegt ja of nee (QS8-1065, K39; besluit Quinten 24-12).
--
-- ROLLBACK-PAD:
--   drop function if exists public.uitnodigbare_groepen_voor(uuid);
--   drop function if exists public.nodig_uit_voor_groep(uuid, uuid, boolean);
--   drop function if exists public.mijn_groepsuitnodigingen();
--   drop function if exists public.beantwoord_groepsuitnodiging(uuid, boolean);
--   drop function if exists public.groepsuitnodiging_geldig(uuid);
--   drop function if exists public.groep_kan_uitnodigen(uuid);
--   drop table if exists public.groepsuitnodigingen;   -- ⚠️ openstaande uitnodigingen gaan verloren
--   -- `toestemming_vast()` en de trigger `groups_toestemming_vervalt` terug naar 0370;
--   -- `zet_groepszichtbaarheid()` terug naar 0377.
--   ⚠️ `groups.ooit_vindbaar` die een uitnodiging zette, blijft staan. Terugzetten is een eigen besluit: er kan
--      dan al een onbekende in de groep zitten. Ingetrokken toestemmingen komen niet terug.
--
-- ⚠️ `toestemming_vast()` laat bewust de regel van 0370 vallen die een expliciete `true` overschreef:
-- laat bewust vallen: new.ooit_vindbaar := old.ooit_vindbaar or new.automatisch or new.ontdekbaar;
--
-- ---------------------------------------------------------------------------
-- Keuzes
-- ---------------------------------------------------------------------------
--
-- * **Alleen in de app.** Geen push, geen mail, geen nieuw soort bericht.
-- * **De groep ligt vanaf de eerste uitnodiging vast als "met onbekenden"** (`ooit_vindbaar`), ook als niemand
--   ja zegt. Daardoor: klassement uit, gegeven toestemmingen vervallen en `open` kan niet meer.
-- * **Goedkeuren moet aan staan** (besluit Quinten 24-12-2026, M4). Anders `goedkeuring_uit`, vóór de bevestiging
--   en de dagteller; 0444 maakt het een CHECK op de groep.
-- * **Alleen een beheerder** (besluit Quinten 24-12-2026, optie a). Eén uitnodiging legt de groep voorgoed vast,
--   en dat is een gevolg voor iedereen. Een gewoon lid krijgt `group_not_eligible`, hetzelfde antwoord als een groep
--   die niet in aanmerking komt, en een uitnodiging vervalt zodra wie haar stuurde geen beheerder meer is.
-- * **De uitnodiger leest niets terug.** Na een nee blijft de rij staan en geeft opnieuw uitnodigen hetzelfde `ok`,
--   zodat een nee niet af te leiden is. Een nee geldt voor die groep voorgoed. Elke verzonden uitnodiging die alle
--   weigeringen passeert, kost een plek in de dagteller, ook een herhaling: anders verraadt de teller het nee.
-- * **Een blokkade tussen de ontvanger en een ánder lid weigert de uitnodiging niet.** Ze wordt gewoon
--   opgeslagen en de ontvanger ziet haar niet. Een weigering zou de uitnodiger die blokkade verraden.
-- * **Aannemen loopt door `join_group_with_code()`**, met dezelfde limieten, plafonds en weigeringen. Een
--   ingetrokken uitnodigingslink sluit dus ook deze weg.

-- ---------------------------------------------------------------------------
-- 1. De tabel: niemand leest of schrijft haar rechtstreeks
-- ---------------------------------------------------------------------------

create table if not exists public.groepsuitnodigingen (
  id            uuid        primary key default gen_random_uuid(),
  group_id      uuid        not null references public.groups (id) on delete cascade,
  uitnodiger_id uuid        not null references public.profiles (id) on delete cascade,
  ontvanger_id  uuid        not null references public.profiles (id) on delete cascade,
  status        text        not null default 'open',
  created_at    timestamptz not null default now(),

  constraint groepsuitnodigingen_status_bekend check (status in ('open', 'afgewezen')),
  constraint groepsuitnodigingen_niet_jezelf check (uitnodiger_id <> ontvanger_id),
  constraint groepsuitnodigingen_een_per_persoon unique (group_id, ontvanger_id)
);

-- `group_id` heeft de unieke index hierboven.
create index if not exists groepsuitnodigingen_uitnodiger_idx on public.groepsuitnodigingen (uitnodiger_id);
create index if not exists groepsuitnodigingen_ontvanger_idx
  on public.groepsuitnodigingen (ontvanger_id, created_at desc);

comment on table public.groepsuitnodigingen is
  'Uitnodigingen vanaf een profiel (QS8-1065). Geen client leest of schrijft deze tabel; alles loopt via de RPC''s.';

alter table public.groepsuitnodigingen enable row level security;
revoke all on table public.groepsuitnodigingen from public, anon, authenticated;

drop policy if exists groepsuitnodigingen_select on public.groepsuitnodigingen;
create policy groepsuitnodigingen_select on public.groepsuitnodigingen
  for select to authenticated using (false);
drop policy if exists groepsuitnodigingen_insert on public.groepsuitnodigingen;
create policy groepsuitnodigingen_insert on public.groepsuitnodigingen
  for insert to authenticated with check (false);
drop policy if exists groepsuitnodigingen_update on public.groepsuitnodigingen;
create policy groepsuitnodigingen_update on public.groepsuitnodigingen
  for update to authenticated using (false) with check (false);
drop policy if exists groepsuitnodigingen_delete on public.groepsuitnodigingen;
create policy groepsuitnodigingen_delete on public.groepsuitnodigingen
  for delete to authenticated using (false);

-- ---------------------------------------------------------------------------
-- 2. Een uitnodiging zet de groep vast als "met onbekenden"
-- ---------------------------------------------------------------------------

-- ⚠️ 0370 overschreef `ooit_vindbaar` met de oude waarde, dus zetten kon alleen via vindbaar maken. Nu blijft een
--    expliciet `true` staan; terug naar `false` kan nog steeds niet. Geen client heeft een grant op de kolom.
create or replace function public.toestemming_vast()
returns trigger
language plpgsql
set search_path = public, pg_catalog, pg_temp
as $$
begin
  new.ooit_vindbaar := old.ooit_vindbaar or new.ooit_vindbaar or new.automatisch or new.ontdekbaar;
  if new.organization_id is not null or new.ooit_vindbaar then
    new.ruim_standaard := false;
  end if;
  return new;
end;
$$;

drop trigger if exists groups_toestemming_vervalt on public.groups;
create trigger groups_toestemming_vervalt
  after update on public.groups
  for each row
  when ((new.ontdekbaar and not old.ontdekbaar)
     or (new.ooit_vindbaar and not old.ooit_vindbaar)
     or (new.automatisch and not old.automatisch)
     or (new.organization_id is not null and old.organization_id is null)
     or (new.status = 'archived' and old.status <> 'archived'))
  execute function public.toestemming_vervalt_bij_groep();

-- ---------------------------------------------------------------------------
-- 3. Zo'n groep kan niet meer open (herdefinitie van 0377 met een toets erbij)
-- ---------------------------------------------------------------------------

create or replace function public.zet_groepszichtbaarheid(p_group_id uuid, p_naar text, p_bevestigd boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_oud    text;
  v_recent integer;
  v_aan    boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Niet ingelogd';
  end if;

  if p_naar is null or p_naar not in ('beschermd', 'open') then
    return jsonb_build_object('ok', false, 'reason', 'unknown_visibility');
  end if;

  -- ⚠️⚠️ **Vóór de beheerderstoets, en dat was de bug.** Deze tak stond eronder,
  --    en een automatisch gevormde groep heeft per constructie géén beheerder:
  --    `is_group_admin()` is er altijd onwaar. 📏 Gemeten: een lid kreeg
  --    `not_admin` en nooit `automatisch`, dus de tak was onbereikbaar voor
  --    precies de groepen waarvoor hij geschreven is. Een grendel die zijn eigen
  --    geval niet haalt bewaakt niets — en de kop van 0300 beweerde dat de
  --    gebruiker hier een zin leest die niemand ooit gezien heeft.
  --
  --    ⚠️ Dit verruimt niets: het antwoord was al "nee". Wat verandert is wélke
  --    reden de gebruiker leest, en of de i18n-sleutel ervoor bereikbaar is.
  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.automatisch) then
    return jsonb_build_object('ok', false, 'reason', 'automatisch');
  end if;

  if not is_group_admin(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_admin');
  end if;

  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  -- ⚠️ `for update` en niet een kale select. Twee beheerders die tegelijk
  --    omzetten, zouden anders allebei "was beschermd" lezen en allebei een
  --    bericht plaatsen — en het auditspoor zou twee keer dezelfde overgang
  --    tonen terwijl er één was.
  select g.zichtbaarheid into v_oud
  from groups g
  where g.id = p_group_id
  for update;

  if v_oud is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_group');
  end if;

  if v_oud = p_naar then
    return jsonb_build_object('ok', false, 'reason', 'unchanged');
  end if;

  -- QS8-1065, K39: een groep waar een onbekende in kan zitten, blijft beschermd. Vindbaar geweest telt mee (0370).
  -- Een weigering in de functie en geen CHECK: een rij die al open en ooit vindbaar is, blijft zo staan.
  if p_naar = 'open' and exists (select 1 from groups g2 where g2.id = p_group_id and g2.ooit_vindbaar) then
    return jsonb_build_object('ok', false, 'reason', 'met_onbekenden');
  end if;

  if p_naar = 'open' then
    select count(*) into v_recent
    from group_events e
    where e.group_id   = p_group_id
      and e.event_type = 'visibility_changed'
      and e.new_value ->> 'zichtbaarheid' = 'open'
      and e.created_at > now() - interval '1 day';

    if v_recent > 0 then
      return jsonb_build_object('ok', false, 'reason', 'too_soon');
    end if;
  end if;

  -- ⚠️ `current_user` is hier de eigenaar van deze functie en niet
  --    `authenticated`, dus `guard_group_update()` laat de kolom staan. Dat is
  --    geen omweg om het slot heen maar precies waar het slot voor bedoeld is:
  --    één route naar deze kolom, en die route toetst zelf.
  update groups set zichtbaarheid = p_naar where id = p_group_id;

  -- ⚠️ A57, besluit 45 (QS8-666): een groep die open wordt, krijgt het klassement erbij als
  --    het nog uit stond. Een teamgroep en een automatisch gevormde groep nooit; die hebben
  --    het klassement per constructie niet (CHECK's). `found` zegt of het echt omsloeg, zodat
  --    er alleen een rij en een bericht komen als er iets veranderd is.
  if p_naar = 'open' then
    update groups
       set klassement_aan = true
     where id = p_group_id
       and organization_id is null
       and not automatisch
       -- MC3 (QS8-959): een groep die vindbaar is of was, krijgt het klassement ook hier niet.
       and not ooit_vindbaar
       and not klassement_aan;
    v_aan := found;
  end if;

  insert into group_events (group_id, actor_id, event_type, old_value, new_value)
  values (
    p_group_id,
    auth.uid(),
    'visibility_changed',
    jsonb_build_object('zichtbaarheid', v_oud),
    jsonb_build_object('zichtbaarheid', p_naar)
  );

  perform plaats_systeembericht(
    p_group_id,
    case when p_naar = 'open' then 'group_opened' else 'group_protected' end,
    case
      when p_naar = 'open'
      then 'Deze groep staat vanaf nu open: leden zien ook elkaars tegenslag.'
      else 'Deze groep is weer beschermd: tegenslag van een ander is niet zichtbaar.'
    end,
    p_subject_id => auth.uid()
  );

  if v_aan then
    insert into group_events (group_id, actor_id, event_type, old_value, new_value)
    values (
      p_group_id,
      auth.uid(),
      'leaderboard_changed',
      jsonb_build_object('klassement', false),
      jsonb_build_object('klassement', true, 'reden', 'opened')
    );

    -- P5 (besluit Quinten 21-11-2026): ook een bericht als het klassement automatisch aangaat.
    -- Geen persoon, geen titel; het gaat over de groep (domeinregel 7, tweede slot).
    perform plaats_systeembericht(
      p_group_id,
      'leaderboard_enabled',
      'Het klassement staat aan in deze groep.',
      p_subject_id => auth.uid()
    );
  end if;

  return jsonb_build_object('ok', true, 'van', v_oud, 'naar', p_naar);
end;
$function$;

revoke all on function public.zet_groepszichtbaarheid(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.zet_groepszichtbaarheid(uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Wie mag, en wanneer een uitnodiging nog geldt: elk op een plek
-- ---------------------------------------------------------------------------

-- Mag er in deze groep vanaf een profiel uitgenodigd worden? Zegt niets over wie het vraagt.
create or replace function public.groep_kan_uitnodigen(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from groups g
    where g.id = p_group_id
      and g.zichtbaarheid = 'beschermd'
      and g.organization_id is null
      and not g.automatisch
      and g.status <> 'archived'
      and not g.invite_revoked
  );
$$;

revoke all on function public.groep_kan_uitnodigen(uuid) from public, anon, authenticated;

create or replace function public.groepsuitnodiging_geldig(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from groepsuitnodigingen u
    where u.id = p_id
      and u.status = 'open'
      and u.created_at > now() - interval '14 days'
      and public.groep_kan_uitnodigen(u.group_id)
      -- Besluit Quinten 24-12-2026 (optie a): een uitnodiging geldt zolang wie hem stuurde nog beheerder is.
      and exists (select 1 from group_members m
                  where m.group_id = u.group_id and m.user_id = u.uitnodiger_id and m.status <> 'inactive'
                    and m.role = 'admin')
      -- Elke rij: wie al lid is heeft niets te beantwoorden, en wie weg is of gezet werd komt zo niet terug.
      and not exists (select 1 from group_members m
                      where m.group_id = u.group_id and m.user_id = u.ontvanger_id)
      -- Dekt ook een blokkade met de uitnodiger zelf: die is hierboven als actief lid getoetst.
      and not public.blokkade_met_groep(u.group_id, u.ontvanger_id)
  );
$$;

revoke all on function public.groepsuitnodiging_geldig(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. De uitnodiger
-- ---------------------------------------------------------------------------

-- Voor welke van mijn groepen mag ik deze persoon uitnodigen? Niets als hij voor mij niet vindbaar is. Een open
-- of afgewezen uitnodiging haalt een groep niet uit de lijst: dat zou het nee verraden.
create or replace function public.uitnodigbare_groepen_voor(p_ontvanger uuid)
returns table (group_id uuid, naam text, legt_vast boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select g.id, g.name, not g.ooit_vindbaar
  from group_members ik
  join groups g on g.id = ik.group_id
  where ik.user_id = (select auth.uid())
    and ik.status <> 'inactive'
    and ik.role = 'admin'   -- alleen een beheerder (besluit Quinten 24-12-2026, optie a)
    and p_ontvanger <> (select auth.uid())
    and public.vindbaar_voor_mij(p_ontvanger)
    and public.groep_kan_uitnodigen(g.id)
    and not exists (select 1 from group_members m where m.group_id = g.id and m.user_id = p_ontvanger)
    and (select count(*) from group_members m where m.group_id = g.id and m.status <> 'inactive')
        < public.ledenplafond(g.id)
  order by lower(g.name), g.id
  limit 50;
$$;

revoke all on function public.uitnodigbare_groepen_voor(uuid) from public, anon, authenticated;
grant execute on function public.uitnodigbare_groepen_voor(uuid) to authenticated;

create or replace function public.nodig_uit_voor_groep(
  p_ontvanger uuid,
  p_group_id uuid,
  p_bevestigd boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ik       uuid := (select auth.uid());
  v_groep    groups%rowtype;
  v_bestaand groepsuitnodigingen%rowtype;
  v_lid      text;
begin
  if v_ik is null then
    raise exception 'Niet ingelogd' using errcode = 'insufficient_privilege';
  end if;

  if p_ontvanger = v_ik then
    return jsonb_build_object('ok', false, 'reason', 'self');
  end if;

  -- ⚠️ Alleen een beheerder (besluit Quinten 24-12-2026, optie a): één uitnodiging legt de groep voorgoed vast,
  --    zet het klassement uit en laat elke toestemming vervallen. Een gewoon lid krijgt hetzelfde antwoord als een
  --    groep die niet in aanmerking komt.
  if not exists (select 1 from group_members m
                 where m.group_id = p_group_id and m.user_id = v_ik and m.status <> 'inactive'
                   and m.role = 'admin') then
    return jsonb_build_object('ok', false, 'reason', 'group_not_eligible');
  end if;

  -- De groepsrij eerst, ook bij het beantwoorden: een volgorde, dus geen deadlock.
  select * into v_groep from groups where id = p_group_id for update;

  if not public.groep_kan_uitnodigen(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'group_not_eligible');
  end if;

  -- Niet vindbaar, geblokkeerd (beide kanten) en onbestaand geven een en hetzelfde antwoord (0272).
  if p_ontvanger is null or not public.vindbaar_voor_mij(p_ontvanger) then
    return jsonb_build_object('ok', false, 'reason', 'not_available');
  end if;

  select m.status into v_lid from group_members m where m.group_id = p_group_id and m.user_id = p_ontvanger;
  if v_lid is not null then
    return jsonb_build_object('ok', false, 'reason', case when v_lid = 'inactive' then 'removed' else 'already_member' end);
  end if;

  if (select count(*) from group_members m where m.group_id = p_group_id and m.status <> 'inactive')
     >= public.ledenplafond(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'group_full');
  end if;

  -- M4, besluit Quinten 24-12-2026: een groep met onbekenden vraagt altijd bevestiging (CHECK
  -- `groups_vindbaar_goedkeuring_verplicht`, 0444). Staat goedkeuren uit, dan eerst aanzetten; dezelfde reden als
  -- `zet_groepsontdekbaarheid()` (0387).
  if not v_groep.goedkeuring_verplicht then
    return jsonb_build_object('ok', false, 'reason', 'goedkeuring_uit');
  end if;

  -- De uitnodiger leest dit vóór het verzenden: de groep ligt daarna voorgoed vast.
  if not v_groep.ooit_vindbaar and p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'needs_confirmation');
  end if;

  -- ⚠️ Altijd tellen, ook als er al een rij ligt (security-review 24-12, M1). Telde de tak hieronder niet, dan las
  --    een afzender met een volle teller aan `ok` of `rate_limited` af of de ander nee zei, en een ander lid of
  --    iemand anders hem al had uitgenodigd. Na alle weigeringen hierboven, dus die kosten niets; een volle teller
  --    rolt zichzelf terug.
  begin
    perform tel_dagteller('groepsuitnodiging', 'gebruiker', v_ik::text, 5, interval '1 day', 'uitnodigingen');
  exception
    when check_violation then
      return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end;

  select * into v_bestaand from groepsuitnodigingen u
  where u.group_id = p_group_id and u.ontvanger_id = p_ontvanger
  for update;

  -- Er ligt er al een die nog telt, en het antwoord is hetzelfde. ⚠️ Een nee geldt voor deze groep voorgoed
  -- (security-review 24-12, M3): anders mag dezelfde groep het na veertien dagen opnieuw vragen.
  if v_bestaand.id is not null
     and (v_bestaand.status = 'afgewezen'
          or v_bestaand.created_at > now() - interval '14 days' and exists (select 1 from group_members m
                     where m.group_id = p_group_id and m.user_id = v_bestaand.uitnodiger_id
                       and m.status <> 'inactive' and m.role = 'admin')) then
    return jsonb_build_object('ok', true);
  end if;

  insert into groepsuitnodigingen (group_id, uitnodiger_id, ontvanger_id)
  values (p_group_id, v_ik, p_ontvanger)
  on conflict (group_id, ontvanger_id) do update
    -- Een nieuw id, zodat een oud antwoord niet op de nieuwe vraag landt.
    set id = gen_random_uuid(), uitnodiger_id = excluded.uitnodiger_id, status = 'open', created_at = now();

  if not v_groep.ooit_vindbaar then
    -- `klassement_aan` staat met opzet in de SET: `klassementuitnodiging_terug` vuurt alleen dan.
    update groups set ooit_vindbaar = true, klassement_aan = false where id = p_group_id;

    -- Zelfde spoor en hetzelfde bestaande bericht als bij vindbaar maken (0377).
    if v_groep.klassement_aan then
      insert into group_events (group_id, actor_id, event_type, old_value, new_value)
      values (p_group_id, v_ik, 'leaderboard_changed',
              jsonb_build_object('klassement', true), jsonb_build_object('klassement', false));
      perform plaats_systeembericht(
        p_group_id, 'leaderboard_disabled', 'Het klassement staat uit in deze groep.', p_subject_id => v_ik
      );
    end if;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.nodig_uit_voor_groep(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.nodig_uit_voor_groep(uuid, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. De ontvanger
-- ---------------------------------------------------------------------------

-- Een groepsnaam en een voornaam, en verder niets: geen leden, geen ledental, geen doelen, geen groeps-id.
create or replace function public.mijn_groepsuitnodigingen()
returns table (id uuid, groepsnaam text, uitnodiger_voornaam text, created_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select u.id, g.name, split_part(btrim(p.display_name), ' ', 1), u.created_at
  from groepsuitnodigingen u
  join groups g   on g.id = u.group_id
  join profiles p on p.id = u.uitnodiger_id
  where u.ontvanger_id = (select auth.uid())
    and public.groepsuitnodiging_geldig(u.id)
  order by u.created_at desc, u.id
  limit 50;
$$;

revoke all on function public.mijn_groepsuitnodigingen() from public, anon, authenticated;
grant execute on function public.mijn_groepsuitnodigingen() to authenticated;

create or replace function public.beantwoord_groepsuitnodiging(p_id uuid, p_ja boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ik    uuid := (select auth.uid());
  v_groep uuid;
  v_code  text;
  v_uit   jsonb;
begin
  if v_ik is null then
    raise exception 'Niet ingelogd' using errcode = 'insufficient_privilege';
  end if;

  if p_ja is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_decision');
  end if;

  select u.group_id into v_groep from groepsuitnodigingen u where u.id = p_id and u.ontvanger_id = v_ik;
  if v_groep is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select g.invite_code into v_code from groups g where g.id = v_groep for update;
  perform 1 from groepsuitnodigingen u where u.id = p_id and u.ontvanger_id = v_ik for update;

  -- Verlopen, al beantwoord of niet meer geldig is een en hetzelfde antwoord: de reden is niet van de ontvanger.
  if not public.groepsuitnodiging_geldig(p_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if not p_ja then
    update groepsuitnodigingen set status = 'afgewezen' where id = p_id;
    return jsonb_build_object('ok', true);
  end if;

  -- De bestaande toetredingsweg, met de sessie van de ontvanger. Weigert die, dan blijft de vraag staan.
  v_uit := public.join_group_with_code(v_code);
  if (v_uit ->> 'ok')::boolean then
    delete from groepsuitnodigingen where id = p_id;
  end if;

  return v_uit;
end;
$$;

revoke all on function public.beantwoord_groepsuitnodiging(uuid, boolean) from public, anon, authenticated;
grant execute on function public.beantwoord_groepsuitnodiging(uuid, boolean) to authenticated;
