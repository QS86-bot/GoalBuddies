-- 0352_een_organisatie_archiveren.sql — een beheerder archiveert de organisatie,
-- en haar teams, teamdoelen en aandelen gaan in dezelfde transactie mee
-- (QS8-880, besluit 13).
--
-- ⚠️ **Het nummer is voorlopig.** Deze migratie bouwt op 0349, 0350 en 0351
--    (QS8-878, QS8-884 en QS8-888, draft-PR's #899, #902 en #904). Wie als
--    tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD (alles hieronder voegt toe of verruimt een allowlist; met een
-- organisatie die al gearchiveerd is, is terugdraaien grens 2 en vraagt het de
-- `pg_dump` van vóór de migratie):
--   drop function if exists public.archiveer_organisatie(uuid, boolean);
--   drop function if exists public.organisatie_is_gearchiveerd(uuid);
--   -- `archief_blijft_archief()` terug uit 0265, `is_aandeel_van_een_ander()`
--   -- terug uit 0321 en `aandeel_blijft_in_teamgroep()` terug uit 0319;
--   -- de allowlist `chat_messages_system_event_bekend` terug uit 0333 en
--   -- `organization_role_events_type_geldig` terug uit 0318. Rijen met
--   -- 'organisatie_gearchiveerd' moeten dan eerst weg: dat is grens 2.
--   -- ⚠️ Een organisatie, team of teamdoel op `archived` gaat niet vanzelf
--   --    terug, en een vervallen koppeling of afrondaanvraag ook niet.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 `organizations.status = 'archived'` bestond sinds 0316 zonder schrijver.
--    Gelezen in 0316–0326: wie de status zou zetten, liet teams achter die
--    doorlopen. Ze hadden dan geen beheerder (`is_teambeheerder()` is onwaar,
--    0317), geen nieuwe leden (`actief_organisatielid()`), en niemand kon ze nog
--    sluiten. In een gearchiveerd team kan niemand een aandeel goedkeuren
--    (`aandeel_wacht_op_teamgenoot()`, 0321), en het aandeel kon niet naar een
--    andere groep (`aandeel_blijft_in_teamgroep()`, 0319).
--
-- **Besluiten van Quinten, 10-12-2026, V1–V5 telkens A**
-- (`docs/decisions/2026-12-10-een-organisatie-archiveren.md`):
--   V1  de teams gaan in dezelfde transactie mee het archief in (zoals 0153);
--   V2  het aandeel blijft van de eigenaar, de koppeling aan het team vervalt en
--       het doel kan weer aan een eigen buddygroep;
--   V3  een openstaande afrondaanvraag vervalt, zonder teambonus;
--   V4  definitief: geen weg terug in de app, er wordt niets gewist;
--   V5  één systeembericht per team, geen pushmelding.
--
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. Twee allowlists
-- ---------------------------------------------------------------------------
--
-- ⚠️ Gekopieerd uit 0333 en 0318 en alleen aangevuld met de gemarkeerde regel
--    (QS8-358: een allowlist die je herdefinieert, verliest anders stil wat een
--    andere tak erbij zette).

alter table public.chat_messages drop constraint if exists chat_messages_system_event_bekend;
alter table public.chat_messages
  add constraint chat_messages_system_event_bekend
  check (
    system_event is null
    or system_event = any (array[
      'chain_milestone', 'commitment_due', 'commitment_unlocked',
      'completion_approved', 'completion_pending', 'deadline_requested',
      'goal_completed', 'group_opened', 'group_protected', 'group_sleeping',
      'member_joined', 'milestone_done', 'season_recap', 'group_discoverable',
      'huddle_day_changed', 'prestatie_gedeeld',
      'team_goal_created', 'team_goal_completed',
      -- QS8-666 (A57). Geen persoon en geen titel in de tekst: het gaat over de groep.
      'leaderboard_enabled', 'leaderboard_disabled',
      -- QS8-880 (V5). De beheerder en de gebeurtenis, nooit een naam van de
      -- organisatie, een aantal of iets over een aandeel.
      'organisatie_gearchiveerd'
    ])
  );

-- Het spoor op organisatieniveau. `organization_role_events` is voor niemand
-- leesbaar (0318); de RPC hieronder is de enige schrijver van dit type.
alter table public.organization_role_events drop constraint if exists organization_role_events_type_geldig;
alter table public.organization_role_events
  add constraint organization_role_events_type_geldig
  check (event_type = any (array[
    'beheerder_benoemd', 'beheerder_teruggetreden',
    -- QS8-880: wie de organisatie archiveerde, en wanneer.
    'organisatie_gearchiveerd'
  ]));

-- ---------------------------------------------------------------------------
-- 2. Een los aandeel: het teamdoel is gearchiveerd (V2)
-- ---------------------------------------------------------------------------
--
-- ⚠️ **Eén begrip, op twee plekken.** Een aandeel is "los" zodra zijn teamdoel
--    op `archived` staat. Alleen `archiveer_organisatie()` schrijft die waarde,
--    en altijd samen met het archiveren van de teamgroep. Een los aandeel
--    gedraagt zich als een gewoon persoonlijk doel:
--    - `is_aandeel_van_een_ander()` sluit het niet meer uit. Die helper drijft
--      de uitsluiting in `shares_group_with_goal()`, `deelt_open_groep_met_doel()`,
--      het groepsoverzicht (0327) en de teamcode (0342). Een buddy ziet het dus
--      weer, en kan de weken goedkeuren;
--    - `aandeel_blijft_in_teamgroep()` laat het weer aan een andere groep koppelen.
--
-- ⚠️ **Wat bewust niet meegaat**, en dat faalt dicht:
--    - `meld_goedkeuring()` en `plaats_systeembericht_in_doelgroepen()` (0321)
--      zwijgen nog over een los aandeel. In de buddygroep komt dus geen
--      positief bericht bij een bevestigde week. Die lichamen zijn groot; ze
--      hier herdefiniëren is een registerdrift-kans voor een cosmetisch verschil.
--      Rij in `docs/ENGINEER-REVIEW.md`;
--    - `aandeel_niet_in_buddywachtrij()` (0319): een los aandeel zoekt nog steeds
--      geen onbekenden. Werk en vreemden blijven twee werelden;
--    - `verwijder_doel()` (0332) weigert nog steeds `is_aandeel`. Het doel blijft
--      bestaan, net als de teamteller die erop telde.

-- Gekopieerd uit 0321 (de enige definitie), aangevuld met de gemarkeerde regels.
create or replace function public.is_aandeel_van_een_ander(g uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from team_goal_shares s
      -- QS8-880 (0352): een aandeel van een gearchiveerd teamdoel is los.
      join team_goals t on t.id = s.team_goal_id and t.status <> 'archived'
     where s.goal_id = g
       and s.user_id is distinct from (select auth.uid())
  );
$$;
revoke all on function public.is_aandeel_van_een_ander(uuid) from public, anon, authenticated;
grant execute on function public.is_aandeel_van_een_ander(uuid) to authenticated;

-- Gekopieerd uit 0319 (de enige definitie), aangevuld met de gemarkeerde regel.
create or replace function public.aandeel_blijft_in_teamgroep()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not exists (
    select 1
      from team_goal_shares s
      join team_goals t on t.id = s.team_goal_id
     where s.goal_id = new.goal_id
       and t.group_id is distinct from new.group_id
       -- QS8-880 (0352): een aandeel van een gearchiveerd teamdoel is los.
       and t.status <> 'archived'
  ) then
    return new;
  end if;

  -- ⚠️ **Een niet-eigenaar krijgt de melding van de policy, woordelijk, en
  --    geen doorgang.** Een `before`-trigger antwoordt vóór de policy, en een
  --    eigen melding zou een vreemde laten zien dat dit doel een aandeel is.
  --    `weekdoel_cyclus_klopt()` (0198) zwijgt daarom en laat de policy weigeren.
  --    Hier kan dat niet: de securityreview van QS8-654 (M1) liet zien dat zwijgen
  --    de grendel opent voor elke context zónder policy erachter, zoals een
  --    definer-functie die namens een ander koppelt. Dus weigeren, met precies
  --    de code en de tekst die `goal_group_links_insert` geeft. Een test
  --    vergelijkt beide antwoorden.
  if v_uid is not null
     and not exists (select 1 from goals g where g.id = new.goal_id and g.owner_id = v_uid) then
    raise exception 'new row violates row-level security policy for table "goal_group_links"'
      using errcode = '42501';
  end if;

  raise exception 'Een aandeel hangt alleen aan zijn teamgroep'
    using errcode = 'check_violation',
          hint = 'Een vriend mag een werkaandeel niet kunnen goedkeuren (besluit 5).';
end;
$$;
revoke all on function public.aandeel_blijft_in_teamgroep() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Een team van een gearchiveerde organisatie blijft in het archief (V4)
-- ---------------------------------------------------------------------------
--
-- 📏 `heropen_groep()` (0153) kijkt alleen of de aanroeper groepsbeheerder is
--    (rechtstreeks in `group_members`). Een team kan een eigen groepsbeheerder
--    hebben, en die kon het team dus terughalen terwijl de organisatie weg is:
--    een team zonder organisatiebeheerder en zonder weg naar nieuwe leden.
--    De grendel zit in de trigger en niet in `heropen_groep()`, zodat ook een
--    toekomstige route langs dezelfde plek moet.

create or replace function public.organisatie_is_gearchiveerd(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from organizations o
     where o.id = p_organization_id and o.status = 'archived'
  );
$$;
revoke all on function public.organisatie_is_gearchiveerd(uuid) from public, anon, authenticated;

-- Gekopieerd uit 0265 (de laatste definitie, nagelezen met
-- `pg_get_functiondef()` op de lokale stack), aangevuld met de gemarkeerde tak.
create or replace function public.archief_blijft_archief()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.status = 'archived' and new.status is distinct from 'archived' then
    if nullif(current_setting('app.heropent_groep', true), '') is distinct from old.id::text then
      raise exception 'Een gearchiveerde groep wordt heropend met heropen_groep(), niet met een wijziging van status'
        using errcode = 'check_violation';
    end if;
    -- QS8-880 (0352, V4): een team van een gearchiveerde organisatie gaat niet
    -- terug, ook niet met de sleutel van `heropen_groep()`.
    if old.organization_id is not null
       and public.organisatie_is_gearchiveerd(old.organization_id) then
      raise exception 'Een team van een gearchiveerde organisatie blijft gearchiveerd'
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. archiveer_organisatie()
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **Niet via `archiveer_groep()`.** Die vraagt `is_group_admin()`, en een
--    organisatiebeheerder is groepsbeheerder via `is_teambeheerder()`, die
--    `is_organisatiebeheerder()` vraagt, die een actieve organisatie eist. De
--    volgorde hieronder is daarom: eerst de autorisatie, dan de teams, en de
--    organisatie als laatste.
--
-- ⚠️ **Eén antwoord voor wie niets mag** (eigenschap 1 van 0316): een verzonnen
--    id, een vreemde organisatie, een lid zonder beheerdersrol en een organisatie
--    die al gearchiveerd is, geven allemaal `niet_toegestaan`. De autorisatie
--    komt vóór de bevestiging, zodat `niet_bevestigd` niets verraadt.
--
-- ⚠️ **De lockvolgorde is die van `verlaat_organisatie()` (0316) en
--    `verwijder_mijn_account()` (0322):** eerst de organisatie, dan de teams op
--    volgorde van id. `maak_teamgroep()` vergrendelt dezelfde organisatierij
--    (0317), dus er kan geen team tussendoor ontstaan; en
--    `benoem_organisatiebeheerder()` (0318) ook.
--
-- ⚠️ **Geen aantallen terug.** Hoeveel teamdoelen of aanvragen er vervielen, zou
--    de beheerder iets laten zien van teams waar hij geen lid van is (besluit 6).
--
-- ⚠️ **Het systeembericht vóór het archiveren van het team.** `plaats_systeembericht()`
--    heeft geen archieftoets (0153 noemt dat), maar zo hangt dit niet af van
--    die omissie.

create or replace function public.archiveer_organisatie(
  p_organization_id uuid,
  p_bevestigd boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_team record;
begin
  if v_uid is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;

  perform 1 from organizations o where o.id = p_organization_id for update;
  if not found or not public.is_organisatiebeheerder(p_organization_id) then
    return jsonb_build_object('ok', false, 'reason', 'niet_toegestaan');
  end if;

  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'niet_bevestigd');
  end if;

  for v_team in
    select g.id, g.status
      from groups g
     where g.organization_id = p_organization_id
       and g.status <> 'archived'
     order by g.id
       for update
  loop
    -- V5: de beheerder en de gebeurtenis. `actor_id` en geen `subject_id`: het
    -- gaat over een handeling en niet over iemand anders.
    perform plaats_systeembericht(
      v_team.id,
      'organisatie_gearchiveerd',
      'Een beheerder heeft de organisatie gearchiveerd.',
      null,
      v_uid,
      null
    );

    -- V3: een lopend teamdoel gaat het archief in, en een openstaande
    -- afrondaanvraag vervalt mee (dezelfde stand als bij QS8-888, 0351). Een
    -- afgerond teamdoel blijft afgerond; `keur_teamdoel_goed()` weigert alles
    -- wat niet `active` is, dus er komt geen teambonus meer.
    update team_goals t
       set status                  = 'archived',
           afronding_gevraagd_door = null,
           afronding_gevraagd_op   = null
     where t.group_id = v_team.id
       and t.status   = 'active';

    -- V2: de koppeling van elk aandeel aan dit team vervalt. Het doel en de
    -- rij in `team_goal_shares` blijven staan (besluit 14, en de teamteller).
    -- ⚠️ Alleen de koppeling aan díe teamgroep: een los aandeel kan elders al
    --    hangen niet, want de grendel liet dat tot nu toe niet toe.
    delete from goal_group_links l
     using team_goal_shares s
      join team_goals t on t.id = s.team_goal_id
     where l.goal_id  = s.goal_id
       and l.group_id = v_team.id
       and t.group_id = v_team.id;

    -- V1: het team gaat het archief in, leesbaar zoals elke gearchiveerde
    -- groep (0153).
    update groups set status = 'archived' where id = v_team.id;

    insert into group_events (group_id, actor_id, event_type, old_value, new_value)
    values (
      v_team.id,
      v_uid,
      'group_archived',
      jsonb_build_object('status', v_team.status),
      jsonb_build_object('status', 'archived', 'via', 'organisatie')
    );
  end loop;

  -- De code gaat dicht als tweede slot: de statustoets in
  -- `word_organisatielid()` geeft al `invalid`.
  update organizations
     set status = 'archived',
         invite_revoked = true
   where id = p_organization_id;

  insert into organization_role_events (organization_id, actor_id, subject_id, event_type)
  values (p_organization_id, v_uid, null, 'organisatie_gearchiveerd');

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.archiveer_organisatie(uuid, boolean) from public, anon, authenticated;
grant execute on function public.archiveer_organisatie(uuid, boolean) to authenticated;

comment on function public.archiveer_organisatie(uuid, boolean) is
  'Een beheerder archiveert de organisatie, definitief (V4). Haar teams gaan het '
  'archief in met één systeembericht (V1, V5), lopende teamdoelen worden '
  'gearchiveerd en een openstaande afrondaanvraag vervalt zonder teambonus (V3), '
  'en de koppeling van elk aandeel aan het team vervalt (V2). Wie niets mag, krijgt '
  'niet_toegestaan — QS8-880.';
