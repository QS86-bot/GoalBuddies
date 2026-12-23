-- 0371_het_klassement_telt_vanaf_je_ja.sql — QS8-959 (929-E): in een omgezette groep telt het klassement per lid vanaf zijn ja
--
-- ⚠️ Leunt op 0367 van QS8-925 (`groep_deelleden()`, `groups.ooit_vindbaar`) en landt erna. Wie als tweede merget,
--    hernummert.
--
-- ROLLBACK-PAD:
--   -- `groep_klassement()` en `zet_groepszichtbaarheid()` terug op 0333, `zet_groepsklassement()` en
--   -- `zet_klassement_beginstand()` op 0336, `mijn_klassementen()` op 0358; daarna:
--   alter table public.groups drop constraint if exists groups_vindbaar_geen_klassement;
--   drop trigger if exists groups_vindbaar_klassement_uit on public.groups;
--   drop function if exists public.vindbaar_zet_klassement_uit();
--   drop function if exists public.klassement_standen(uuid);
--   drop function if exists public.klassement_boekingen(uuid);
--   alter table public.groups drop column if exists klassement_vanaf_ja;
--   -- ⚠️ Daarna staan in elke groep met een klassement weer álle leden met ál hun punten, ook wie geen ja gaf. Zet dus
--   --    eerst `klassement_aan` uit waar `klassement_vanaf_ja` waar is.
--
-- laat bewust vallen: greatest(coalesce((
-- laat bewust vallen: select sum(pl.delta)
-- laat bewust vallen: greatest(coalesce(s.totaal, 0), 0)::integer as punten
-- laat bewust vallen: and not new.automatisch;
-- laat bewust vallen: from points_ledger pl
-- laat bewust vallen: where pl.group_id = p_group_id
-- laat bewust vallen: and pl.user_id = m.user_id
-- laat bewust vallen: ), 0), 0)::integer as punten
-- laat bewust vallen: from group_members m
-- laat bewust vallen: sommen as (
-- laat bewust vallen: -- eén aggregaat voor alle paginagroepen, per (groep, lid): alleen de punten die in díe groep verdiend zijn.
-- laat bewust vallen: select pl.group_id as gid, pl.user_id as uid, sum(pl.delta) as totaal
-- laat bewust vallen: where pl.group_id in (select gid from mijn)
-- laat bewust vallen: group by pl.group_id, pl.user_id
-- laat bewust vallen: join group_members lm on lm.group_id = mj.gid and lm.status <> 'inactive'
-- laat bewust vallen: left join sommen s on s.gid = mj.gid and s.uid = lm.user_id
-- laat bewust vallen: select g.klassement_aan, g.status into v_oud, v_status
-- (de som staat sinds deze migratie op één plek, in `klassement_standen()`; de beginstand kreeg er een voorwaarde bij, dus de
--  puntkomma schoof een regel op.)
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluiten van Quinten op QS8-929 (22-12-2026): q8 (a) punten van vóór het omzetten tellen niet, h9 (a) per lid vanaf zijn
-- ja, h10 (a) bestaande klassementen worden niet teruggezet. En op QS8-959 (23-12-2026, doorgegeven door Orchestrator B):
--   MC1 (a) het startmoment is het ja, ook als het klassement pas later aangaat; uit en weer aan kost niemand punten;
--   MC2 (a) ook in een nieuwe groep staat alleen wie ja zei erin;
--   MC3 (a) een groep die vindbaar is of was, kan geen klassement meer hebben (vervangt het besluit van 21-11-2026);
--   MC4 (a) wie geen ja gaf, ziet de lijst van wie dat wel deed.
--
-- 📏 Productie, 23-12-2026 (alleen gelezen): 3 groepen, 2 met een klassement, 0 boekingen met een groep, 0 groepen ooit
--    vindbaar. De backfill hieronder raakt daar dus 2 rijen, en de CHECK geen enkele.
--
-- ⚠️ Een ingetrokken en opnieuw gegeven ja begint opnieuw: `groep_toestemming.beantwoord_op` is het laatste ja.
-- ⚠️ `groep_deelleden()` laat een geblokkeerd paar over en weer weg. In een groep die per ja telt kan de lijst (en dus een
--    plek) daarom per kijker verschillen.
--
-- ---------------------------------------------------------------------------
-- 1. Sinds wanneer telt een boeking
-- ---------------------------------------------------------------------------
--
-- Een gewone boeking telt op haar eigen moment. Een correctie telt op het moment van de boeking die ze terugdraait, in
-- dezelfde groep: anders laat een intrekking ná het startmoment een lid zakken om punten die nooit meetelden.
-- Vindt ze haar oorspronkelijke boeking niet (het weekdoel is weg, of het punt viel in een andere groep), dan is
-- `telt_op` null en telt ze niet mee.
--
-- ⚠️ **Twee soorten correcties, twee wegen terug** (`trek_goedkeuring_in()`, 0266):
--      weekpunt         ref 'weekly_goal' op beide rijen; van meer rondes geldt de laatste goedkeuring vóór de correctie.
--      beoordelingspunt de correctie draagt de voltooiing, het punt zelf (0094) de buddy en de week. Via de voltooiing.
create or replace function public.klassement_boekingen(p_group_id uuid)
returns table (user_id uuid, delta integer, telt_op timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select pl.user_id,
         pl.delta,
         case
           when pl.reason <> 'correction' then pl.created_at
           when pl.ref_type = 'weekly_goal' then (
             select max(o.created_at)
             from points_ledger o
             where o.user_id = pl.user_id
               and o.group_id = pl.group_id
               and o.ref_type = 'weekly_goal'
               and o.ref_id = pl.ref_id
               and o.reason in ('completion_approved_floor', 'completion_approved_ceiling')
               and o.created_at <= pl.created_at
           )
           when pl.ref_type = 'completion' then (
             select max(o.created_at)
             from completions c
             join weekly_goals w on w.id = c.weekly_goal_id
             join goals d on d.id = w.goal_id
             join points_ledger o
               on o.user_id = pl.user_id
              and o.group_id = pl.group_id
              and o.reason = 'review_given'
              and o.ref_type = 'buddy_cycle'
              and o.ref_id = d.owner_id
              and o.cycle_start_date = w.cycle_start_date
             where c.id = pl.ref_id
           )
         end
  from points_ledger pl
  where pl.group_id = p_group_id;
$$;

revoke all on function public.klassement_boekingen(uuid) from public, anon, authenticated;

comment on function public.klassement_boekingen(uuid) is
  'De boekingen van een groep met het moment waarop ze voor het klassement tellen (QS8-959). Een correctie telt op het '
  'moment van haar oorspronkelijke boeking, of niet als die er niet is. Geen client-grant: dit zijn delta''s met een datum, '
  'precies wat A54/A57 een groep nooit geeft.';

-- ---------------------------------------------------------------------------
-- 2. Welke groepen tellen per ja
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'groups' and column_name = 'klassement_vanaf_ja'
  ) then
    alter table public.groups add column klassement_vanaf_ja boolean not null default true;
    -- h10: wat vandaag aanstaat, houdt zijn leden en zijn punten. Binnen de `if`, zodat een tweede run geen groep raakt
    -- die daarna is omgezet.
    -- ⚠️ `not ruim_standaard`: een groep van tussen 0367 en deze migratie kreeg de uitleg "vanaf het moment dat je dit deelt"
    --    al te lezen, en hoort dus bij de nieuwe regel (security-review).
    update public.groups set klassement_vanaf_ja = false where klassement_aan and not ruim_standaard;
  end if;
end;
$$;

comment on column public.groups.klassement_vanaf_ja is
  'Staat in het klassement alleen wie ja zei (groep_toestemming), met de punten vanaf dat ja (QS8-959)? False alleen voor een '
  'groep die bij deze migratie al een klassement had. Voor geen client schrijfbaar.';

revoke insert (klassement_vanaf_ja), update (klassement_vanaf_ja)
  on public.groups from public, anon, authenticated;

-- MC3. Eerst uit, dan de CHECK.
update public.groups set klassement_aan = false where (ontdekbaar or ooit_vindbaar) and klassement_aan;
alter table public.groups drop constraint if exists groups_vindbaar_geen_klassement;
alter table public.groups
  add constraint groups_vindbaar_geen_klassement
  check (not (ontdekbaar or ooit_vindbaar) or not klassement_aan);

create or replace function public.zet_klassement_beginstand()
returns trigger
language plpgsql
set search_path = public, pg_catalog, pg_temp
as $$
begin
  -- Besluit 42/43 (A57): elke nieuwe groep zonder organisatie, niet automatisch gevormd, begint met het klassement aan.
  -- MC3 (QS8-959): een groep die vindbaar begint niet.
  new.klassement_aan := new.organization_id is null
                        and not new.automatisch
                        and not new.ontdekbaar;
  return new;
end;
$$;

-- Wie een groep vindbaar maakt buiten `zet_groepsontdekbaarheid()` om (de servicerol), zet het klassement in dezelfde
-- schrijfactie uit in plaats van op de CHECK te stuiten. Alleen bij de overgang: een klassement aanzetten in een groep die
-- al vindbaar was, blijft een weigering.
-- ⚠️ De naam sorteert ná `groups_toestemming_vast` (0367): die zet `ooit_vindbaar`, en triggers draaien op naam.
create or replace function public.vindbaar_zet_klassement_uit()
returns trigger
language plpgsql
set search_path = public, pg_catalog, pg_temp
as $$
begin
  if new.ooit_vindbaar and not old.ooit_vindbaar then
    new.klassement_aan := false;
  end if;
  return new;
end;
$$;

revoke all on function public.vindbaar_zet_klassement_uit() from public, anon, authenticated;

drop trigger if exists groups_vindbaar_klassement_uit on public.groups;
create trigger groups_vindbaar_klassement_uit
  before update on public.groups
  for each row execute function public.vindbaar_zet_klassement_uit();

-- ---------------------------------------------------------------------------
-- 3. Wie staat erin, en met hoeveel punten
-- ---------------------------------------------------------------------------
--
-- De enige plek met deze regel; `groep_klassement()` en `mijn_klassementen()` lezen hem allebei. De poort (lidmaatschap,
-- schakelaar, teamgroep) blijft in die twee staan.
create or replace function public.klassement_standen(p_group_id uuid)
returns table (user_id uuid, punten integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with erin as (
    -- De oude regel: elk actief lid, al zijn punten.
    select m.user_id, null::timestamptz as sinds
    from groups g
    join group_members m on m.group_id = g.id and m.status <> 'inactive'
    where g.id = p_group_id and not g.klassement_vanaf_ja
    union all
    -- Per ja: alleen wie de kijker ruimer mag zien, vanaf zijn ja.
    select d.user_id, d.sinds
    from groups g
    cross join lateral groep_deelleden(g.id) d
    where g.id = p_group_id and g.klassement_vanaf_ja
  )
  select e.user_id,
         greatest(coalesce(sum(b.delta) filter (where e.sinds is null or b.telt_op >= e.sinds), 0), 0)::integer
  from erin e
  left join klassement_boekingen(p_group_id) b on b.user_id = e.user_id
  group by e.user_id;
$$;

revoke all on function public.klassement_standen(uuid) from public, anon, authenticated;

comment on function public.klassement_standen(uuid) is
  'Wie in het klassement van een groep staat en met hoeveel punten (QS8-959). Zonder poort en dus zonder client-grant: '
  'groep_klassement() en mijn_klassementen() toetsen lidmaatschap, schakelaar en teamgroep.';

-- ---------------------------------------------------------------------------
-- 4. De twee klassementen (lichamen van 0333 en 0358, met de som uit klassement_standen())
-- ---------------------------------------------------------------------------

create or replace function public.groep_klassement(p_group_id uuid, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
 RETURNS TABLE(user_id uuid, display_name text, punten integer, positie bigint, total_members bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with standen as (
    select
      m.user_id                                   as user_id,
      p.display_name                              as display_name,
      s.punten                                    as punten
    -- QS8-959: wie erin staat en met hoeveel punten beslist `klassement_standen()`, voor beide klassementen dezelfde.
    from klassement_standen(p_group_id) s
    join group_members m on m.user_id = s.user_id
    join profiles p on p.id = m.user_id
    where m.group_id = p_group_id
      and m.status <> 'inactive'
  ),
  gerangschikt as (
    select
      s.user_id,
      s.display_name,
      s.punten,
      rank() over (order by s.punten desc)        as positie,
      count(*) over ()                            as total_members
    from standen s
  )
  select
    g.user_id,
    g.display_name,
    g.punten,
    g.positie,
    g.total_members
  from gerangschikt g
  where lid_van_levende_groep(p_group_id)
    -- ⚠️ A57 (QS8-666): het klassement hangt aan een eigen schakelaar op de groep en niet
    --    meer aan de zichtbaarheid. Drie voorwaarden naast elkaar, elk zichtbaar:
    --    lidmaatschap en archief (hierboven), de schakelaar, en de teamgroep hieronder.
    and exists (select 1 from groups gr
                 where gr.id = p_group_id and gr.klassement_aan)
    -- QS8-661, besluit 22 en 25: nooit een klassement in een teamgroep. Een eigen
    -- voorwaarde, ook naast de CHECK `groups_team_geen_klassement`, zodat hij niet
    -- stil verdwijnt als de poort of de kolom verandert.
    and not exists (select 1 from groups gr
                     where gr.id = p_group_id and gr.organization_id is not null)
  -- ⚠️ Dezelfde volgorde als `positie`, plus twee tiebreakers. Zonder een
  --    deterministische volgorde kan één lid op twee pagina's staan en een
  --    ander op geen enkele — dat is niet cosmetisch maar een verkeerd
  --    klassement.
  order by g.punten desc, g.display_name asc, g.user_id asc
  limit greatest(0, least(coalesce(p_limit, 20), 50))
  offset greatest(0, coalesce(p_offset, 0));
$function$;

create or replace function public.mijn_klassementen(
  p_limit integer DEFAULT 10,
  p_na_at timestamptz DEFAULT NULL,
  p_na_id uuid DEFAULT NULL
)
 RETURNS TABLE(group_id uuid, group_name text, user_id uuid, display_name text, punten integer, positie bigint, total_members bigint, total_groups bigint, cursor_at timestamptz)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with alle as (
    select
      g.id                                         as gid,
      g.name                                       as gnaam,
      m.joined_at                                  as sinds
    from group_members m
    join groups g on g.id = m.group_id
    where m.user_id = auth.uid()
      and lid_van_levende_groep(g.id)
      -- A57 (QS8-666): het klassement hangt aan een eigen schakelaar op de groep. Dezelfde drie voorwaarden als
      -- `groep_klassement()` (0333): lidmaatschap en archief hierboven, de schakelaar, en de teamgroep.
      and g.klassement_aan
      -- QS8-661, besluit 22 en 25: nooit een klassement in een teamgroep.
      and g.organization_id is null
      -- Hier expliciet, waar `groep_klassement()` op de CHECK leunt: een automatisch gevormde groep heeft nooit een klassement.
      and not g.automatisch
      -- QS8-959: een groep waar nog niemand ja zei, heeft geen kaart. Hij hoort ook niet in `total_groups` en niet op de
      -- bladzijde: de client leest een bladzijde met minder groepen dan gevraagd als de laatste.
      and (not g.klassement_vanaf_ja or exists (select 1 from groep_deelleden(g.id)))
  ),
  mijn as (
    select
      a.gid,
      a.gnaam,
      a.sinds,
      (select count(*) from alle)                  as aantal_groepen
    from alle a
    -- QS8-869: een cursor op een waarde, niet op een plek. Zonder cursor (of met een halve) de eerste bladzijde, zoals 0121 en 0125.
    where p_na_at is null
       or p_na_id is null
       or (a.sinds, a.gid) > (p_na_at, p_na_id)
    order by a.sinds asc, a.gid asc
    limit greatest(0, least(coalesce(p_limit, 10), 20))
  ),
  standen as (
    select
      mj.gid,
      mj.gnaam,
      mj.sinds,
      mj.aantal_groepen,
      lm.user_id                                    as uid,
      p.display_name                                as naam,
      s.punten                                      as punten
    from mijn mj
    -- QS8-959: dezelfde bron als `groep_klassement()`, één aanroep per groep op de bladzijde.
    cross join lateral klassement_standen(mj.gid) s
    join group_members lm on lm.group_id = mj.gid and lm.user_id = s.user_id and lm.status <> 'inactive'
    join profiles p on p.id = lm.user_id
  ),
  gerangschikt as (
    select
      st.*,
      rank() over (partition by st.gid order by st.punten desc)                                          as positie,
      -- Dezelfde volgorde en tiebreakers als `groep_klassement()`: zonder deterministische volgorde kan één lid op de
      -- vijf staan en een ander met dezelfde stand niet.
      row_number() over (partition by st.gid order by st.punten desc, st.naam asc, st.uid asc)             as volgnr,
      count(*) over (partition by st.gid)                                                                 as ledental
    from standen st
  )
  select
    gr.gid, gr.gnaam, gr.uid, gr.naam, gr.punten, gr.positie, gr.ledental, gr.aantal_groepen, gr.sinds
  from gerangschikt gr
  where gr.volgnr <= 5 or gr.uid = auth.uid()
  order by gr.sinds asc, gr.gid asc, gr.volgnr asc;
$function$;

-- ---------------------------------------------------------------------------
-- 5. MC3: aanzetten kan niet in een groep die vindbaar is of was (lichamen van 0333 en 0336)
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

create or replace function public.zet_groepsklassement(p_group_id uuid, p_aan boolean, p_bevestigd boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_oud    boolean;
  v_status text;
  v_vindbaar boolean;
begin
  if auth.uid() is null then
    raise exception 'Niet ingelogd';
  end if;

  if p_aan is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_state');
  end if;

  -- Teamgroep en automatisch gevormde groep eerst: zie de kop. ⚠️ Alleen voor wie de groep mag lezen (bevinding
  -- security-review): een buitenstaander met een groeps-uuid leert hier anders welk soort groep het is, en krijgt
  -- `not_admin` zoals bij elke andere groep.
  if mag_groep_lezen(p_group_id) then
    if exists (select 1 from groups g2 where g2.id = p_group_id and g2.organization_id is not null) then
      return jsonb_build_object('ok', false, 'reason', 'teamgroep');
    end if;

    if exists (select 1 from groups g2 where g2.id = p_group_id and g2.automatisch) then
      return jsonb_build_object('ok', false, 'reason', 'automatisch');
    end if;
  end if;

  -- P6: een gearchiveerde groep weigert met zijn eigen reden. `is_group_admin()` is onwaar voor een archief, dus deze toets
  -- staat vóór de beheerderstoets, en alleen voor wie de groep mag lezen: een buitenstaander leert hier niets over een groep.
  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.status = 'archived')
     and mag_groep_lezen(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'archived');
  end if;

  if not is_group_admin(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_admin');
  end if;

  -- ⚠️ Nogmaals, nu zonder ledentoets: `is_group_admin()` is sinds 0317 ook waar voor een organisatiebeheerder die geen lid
  --    is van de teamgroep. Die komt hier, en krijgt dan de reden en geen 23514 van de CHECK `groups_team_geen_klassement`.
  --    Wie hier komt is beheerder, dus de reden lekt niets.
  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.organization_id is not null) then
    return jsonb_build_object('ok', false, 'reason', 'teamgroep');
  end if;

  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.automatisch) then
    return jsonb_build_object('ok', false, 'reason', 'automatisch');
  end if;

  -- MC3 (QS8-959): een groep die vindbaar is of ooit was. Na de beheerderstoets: alleen een beheerder leert de reden.
  if p_aan and exists (select 1 from groups g2 where g2.id = p_group_id and (g2.ontdekbaar or g2.ooit_vindbaar)) then
    return jsonb_build_object('ok', false, 'reason', 'vindbaar');
  end if;

  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  -- ⚠️ `for update`: twee beheerders die tegelijk omzetten zouden anders allebei "was uit" lezen en allebei een bericht
  --    plaatsen, en het spoor zou twee keer dezelfde overgang tonen terwijl er één was.
  select g.klassement_aan, g.status, g.ontdekbaar or g.ooit_vindbaar into v_oud, v_status, v_vindbaar
  from groups g
  where g.id = p_group_id
  for update;

  if v_oud is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_group');
  end if;

  -- P6 (besluit Quinten 21-11-2026): een gearchiveerde groep is niet te wijzigen.
  if v_status = 'archived' then
    return jsonb_build_object('ok', false, 'reason', 'archived');
  end if;

  -- Nogmaals onder het slot: maakte iemand de groep intussen vindbaar, dan de reden en geen 23514 van de CHECK.
  if p_aan and v_vindbaar then
    return jsonb_build_object('ok', false, 'reason', 'vindbaar');
  end if;

  if v_oud = p_aan then
    return jsonb_build_object('ok', false, 'reason', 'unchanged');
  end if;

  -- ⚠️ `current_user` is hier de eigenaar van deze functie en niet `authenticated`, dus `pin_groepsklassement()` laat
  --    de kolom staan: één route naar deze kolom, en die toetst zelf.
  update groups set klassement_aan = p_aan where id = p_group_id;

  insert into group_events (group_id, actor_id, event_type, old_value, new_value)
  values (
    p_group_id,
    auth.uid(),
    'leaderboard_changed',
    jsonb_build_object('klassement', v_oud),
    jsonb_build_object('klassement', p_aan)
  );

  -- Geen titel en geen punten in de tekst: het gaat over de groep (domeinregel 7, tweede slot).
  perform plaats_systeembericht(
    p_group_id,
    case when p_aan then 'leaderboard_enabled' else 'leaderboard_disabled' end,
    case when p_aan
         then 'Het klassement staat aan in deze groep.'
         else 'Het klassement staat uit in deze groep.'
    end,
    p_subject_id => auth.uid()
  );

  return jsonb_build_object('ok', true, 'klassement', p_aan);
end;
$function$;

-- `create or replace` laat bestaande rechten staan. Ze staan hier herhaald, zodat dit bestand zelf zegt wie erbij mag.
revoke all on function public.groep_klassement(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.groep_klassement(uuid, integer, integer) to authenticated;
drop function if exists public.mijn_klassementen(integer, integer);  -- de offsetvorm van vóór 0358
revoke all on function public.mijn_klassementen(integer, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.mijn_klassementen(integer, timestamptz, uuid) to authenticated;
revoke all on function public.zet_groepszichtbaarheid(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.zet_groepszichtbaarheid(uuid, text, boolean) to authenticated;
revoke all on function public.zet_groepsklassement(uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public.zet_groepsklassement(uuid, boolean, boolean) to authenticated;
revoke all on function public.zet_klassement_beginstand() from public, anon, authenticated;
