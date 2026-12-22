-- 0368_een_gevoelig_doel_deel_je_pas_na_bevestiging_per_groep.sql — QS8-977: een gezondheids- of verslavingsdoel komt pas bij een groep na een uitdrukkelijke bevestiging voor díe groep, en nooit bij een teamgroep
--
-- ⚠️ **Draait na 0367 en direct ná de webclient die de vraag stelt** (besluit Quinten 22-12-2026). Zie `docs/DEPLOY.md`
--    §2.5f voor wat er in het venster ertussen niet werkt.
--
-- ROLLBACK-PAD (na uitrol staan er toestemmingen van gebruikers in `doel_deelbevestiging`, dus eerst `pg_dump`):
--   drop trigger if exists goal_group_links_gevoelig_bewaakt on public.goal_group_links;
--   drop function if exists public.bewaak_gevoelige_koppeling();
--   drop function if exists public.bevestig_delen(uuid, uuid, text, boolean);
--   drop table if exists public.doel_deelbevestiging;
--   -- `vorm_een_buddygroep(uuid[])` woordelijk terug uit 0352 en `vorm_buddygroepen(date, integer)` uit 0355.
--   -- `drop function if exists public.neem_aandeel(uuid, text, text);` en dan `neem_aandeel(uuid, text)` uit 0319, met
--   -- zijn revoke en grant. `zoek_buddies_aan(uuid, boolean)` en `buddyzoek_stand(uuid)` uit 0306 en `invite_preview(text)` uit 0342.
--   -- Trigger eerst: zonder het matcherfilter en mét de trigger draait elke koppelronde terug.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluiten van Quinten, 22-12-2026 (op QS8-955): h18 (b), h17 (a), h12 (a), en het besluit van 12:55 over het later
-- "ja" en de teamgroep. 0367 bewaart het antwoord; hier dwingt de database het af.
--
-- | Antwoord | Gewone groep | Teamgroep |
-- |---|---|---|
-- | geen | geweigerd | geweigerd |
-- | ja | alleen na bevestiging voor die groep | geweigerd, tot de jurist geantwoord heeft (QS8-973) |
-- | nee of "liever niet" | door | door |
--
-- ⚠️ **Een bestaande koppeling blijft staan**, ook zonder antwoord en ook na een later "ja". De vraag of dat zo mag
--    blijven is afgeleid (gevoelig, gekoppeld, geen bevestiging) en wordt nergens opgeslagen.
-- ⚠️ **Een trigger en geen policy:** de matcher en `neem_aandeel()` koppelen als definer en gaan langs RLS.
-- ⚠️ **Trigger en matcherfilter in één migratie:** `vorm_buddygroepen()` heeft geen exception-blok, dus één geweigerd
--    doel in de wachtrij draait elke ronde voor alle bakken terug (dezelfde klasse als 0319, 3b).
--
--
-- Besluiten van Quinten, 22-12-2026 (op QS8-977), over wat de gebruiker merkt:
--   V1  een later "ja" in een teamgroep: de koppeling blijft en de enige keuze is "niet meer delen".
--   V8  wie geen lid is, ziet op de uitnodigingskaart nooit een doeltitel, ook een collega met de teamcode niet (7).
--       Voor teams wijkt dat af van besluit d2 (b) in QS8-947.
--   V2  "ja" bij het nemen van een teamaandeel: er komt geen aandeel (5).
--   V3  buddy's zoeken kan nog niet met een gevoelig doel (6).
--   V5  gaat de groep na de bevestiging open, dan vraagt de app het opnieuw. Daarom legt de bevestiging vast bij
--       welke zichtbaarheid ze gegeven is.
--
-- ⚠️⚠️ **`invite_preview()` staat ook in QS8-947 (PR #956).** Wie als tweede landt, neemt het lichaam van de ander over
--    mét zijn eigen regel. Vergeet hij dat, dan wordt `doel-deelbevestiging.test.ts` of `uitnodiging-niet-lid.test.ts`
--    rood.
--
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. doel_deelbevestiging
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **De foreign key naar de koppeling is het vervallen (h17).** Ontkoppelen, verlaten, verwijderd worden, een
--    organisatie archiveren: elke route die de koppeling wist, wist de bevestiging mee, ook een route die er later
--    bij komt. Uitgesteld, want de bevestiging moet er staan vóór de trigger op de koppeling kijkt. Een bevestiging
--    zonder koppeling overleeft de transactie dus niet.
create table if not exists public.doel_deelbevestiging (
  goal_id      uuid        not null,
  group_id     uuid        not null,
  user_id      uuid        not null references public.profiles (id) on delete cascade,
  -- Hoe de groep stond toen de eigenaar bevestigde (V5): bevestigd bij "beschermd" zegt niets over een open groep.
  zichtbaarheid text       not null constraint doel_deelbevestiging_zichtbaarheid_bekend
                           check (zichtbaarheid in ('beschermd', 'open')),
  bevestigd_op timestamptz not null default now(),
  primary key (goal_id, group_id),
  constraint doel_deelbevestiging_hoort_bij_koppeling
    foreign key (goal_id, group_id) references public.goal_group_links (goal_id, group_id)
    on delete cascade deferrable initially deferred
);

create index if not exists doel_deelbevestiging_user_idx on public.doel_deelbevestiging (user_id);

comment on table public.doel_deelbevestiging is
  'Uitdrukkelijke bevestiging van de eigenaar dat een gezondheids- of verslavingsdoel met déze groep gedeeld mag worden '
  '(QS8-977, AVG art. 9). Alleen de eigenaar leest; schrijven kan alleen via bevestig_delen(). Vervalt met de koppeling.';

alter table public.doel_deelbevestiging enable row level security;

drop policy if exists doel_deelbevestiging_select on public.doel_deelbevestiging;
create policy doel_deelbevestiging_select on public.doel_deelbevestiging
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists doel_deelbevestiging_insert on public.doel_deelbevestiging;
create policy doel_deelbevestiging_insert on public.doel_deelbevestiging
  for insert to authenticated
  with check (false);

drop policy if exists doel_deelbevestiging_update on public.doel_deelbevestiging;
create policy doel_deelbevestiging_update on public.doel_deelbevestiging
  for update to authenticated
  using (false) with check (false);

drop policy if exists doel_deelbevestiging_delete on public.doel_deelbevestiging;
create policy doel_deelbevestiging_delete on public.doel_deelbevestiging
  for delete to authenticated
  using (false);

revoke all on table public.doel_deelbevestiging from public, anon, authenticated;
grant select on table public.doel_deelbevestiging to authenticated;

-- ---------------------------------------------------------------------------
-- 2. De grendel op de koppeling
-- ---------------------------------------------------------------------------
--
-- ⚠️ De reden gaat mee in `detail`, zodat de client haar leest zonder op een zin te vergelijken.
create or replace function public.bewaak_gevoelige_koppeling()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_gevoelig boolean;
begin
  -- ⚠️⚠️ **Eerst de policyfout, woordelijk.** Een `before`-trigger antwoordt vóór de policy. Zonder deze tak leert een
  --    groepsgenoot of beheerder uit de eigen meldingen hieronder of andermans doel gevoelig is, en een niet-lid of
  --    een groep van een organisatie is. Zwijgen opent de grendel voor een definer (0364), dus weigeren.
  if v_uid is not null
     and not (public.is_group_member(new.group_id)
              and exists (select 1 from goals g where g.id = new.goal_id and g.owner_id = v_uid)) then
    raise exception 'new row violates row-level security policy for table "goal_group_links"'
      using errcode = '42501';
  end if;

  -- ⚠️ De knop doet een upsert met `ignoreDuplicates`, en ook dan vuurt deze trigger. Een koppeling die er al staat is
  --    geen nieuwe. Het slot laat een gelijktijdige ontkoppeling voorgaan.
  perform 1 from goal_group_links l
   where l.goal_id = new.goal_id and l.group_id = new.group_id
     for key share;
  if found then
    return new;
  end if;

  -- ⚠️ `for share`: een gelijktijdige wijziging naar "ja" wacht tot deze koppeling er staat, en dan vraagt de app het
  --    alsnog; was "ja" eerst, dan leest deze regel dat.
  select d.gevoelig into v_gevoelig
  from doel_gevoeligheid d
  where d.goal_id = new.goal_id
  for share;

  if v_gevoelig is null then
    raise exception 'De gevoeligheidsvraag van dit doel is nog niet beantwoord'
      using errcode = 'check_violation', detail = 'gevoelig_niet_beantwoord';
  end if;

  if not v_gevoelig then
    return new;
  end if;

  -- ⚠️⚠️ Ook mét een bevestiging: dicht tot de jurist geantwoord heeft over DPIA en OR (QS8-973).
  if exists (select 1 from groups gr where gr.id = new.group_id and gr.organization_id is not null) then
    raise exception 'Dit doel kan niet met een teamgroep gedeeld worden'
      using errcode = 'check_violation', detail = 'gevoelig_teamgroep';
  end if;

  if not exists (
    select 1 from doel_deelbevestiging b where b.goal_id = new.goal_id and b.group_id = new.group_id
  ) then
    raise exception 'Dit doel delen vraagt een uitdrukkelijke bevestiging voor deze groep'
      using errcode = 'check_violation', detail = 'gevoelig_niet_bevestigd';
  end if;

  return new;
end;
$$;
revoke all on function public.bewaak_gevoelige_koppeling() from public, anon, authenticated;

drop trigger if exists goal_group_links_gevoelig_bewaakt on public.goal_group_links;
create trigger goal_group_links_gevoelig_bewaakt
  before insert or update on public.goal_group_links
  for each row execute function public.bewaak_gevoelige_koppeling();

-- ---------------------------------------------------------------------------
-- 3. bevestig_delen()
-- ---------------------------------------------------------------------------
--
-- Bevestigt en koppelt in één transactie. Hangt het doel al aan de groep, dan legt hij alleen de bevestiging vast:
-- dat is "zo houden" na een later "ja", of opnieuw nadat de groep open is gegaan.
--
-- ⚠️ `p_zichtbaarheid` is de stand die het scherm liet zien. Ging de groep ertussen open, dan las de eigenaar een
--    andere tekst dan waar hij nu ja op zegt, en dan is het geen toestemming.
create or replace function public.bevestig_delen(
  p_goal_id uuid, p_group_id uuid, p_zichtbaarheid text, p_bevestigd boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_gevoelig boolean;
  v_team     boolean;
  v_stand    text;
begin
  if v_uid is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;

  -- ⚠️ Eén antwoord voor "niet jouw doel", "niet jouw groep" en "bestaat niet": elk verschil is een orakel.
  if not exists (select 1 from goals g where g.id = p_goal_id and g.owner_id = v_uid)
     or not coalesce(public.is_group_member(p_group_id), false) then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  -- De groep vóór het lidmaatschap, in dezelfde volgorde als `verlaat_groep()`: andersom is een deadlock mogelijk.
  select gr.organization_id is not null, gr.zichtbaarheid into v_team, v_stand
  from groups gr
  where gr.id = p_group_id
  for share;

  -- Het eigen lidmaatschap vast: anders ruimt een gelijktijdig vertrek de koppelingen op vóór deze er staat (0319, L1).
  perform 1 from group_members m
   where m.group_id = p_group_id and m.user_id = v_uid and m.status <> 'inactive'
     for share;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select d.gevoelig into v_gevoelig from doel_gevoeligheid d where d.goal_id = p_goal_id for share;
  if v_gevoelig is null then
    return jsonb_build_object('ok', false, 'reason', 'niet_beantwoord');
  end if;
  if not v_gevoelig then
    return jsonb_build_object('ok', false, 'reason', 'niet_nodig');
  end if;

  if v_team then
    return jsonb_build_object('ok', false, 'reason', 'teamgroep');
  end if;

  -- ⚠️ `is not true` en niet `= false`: `null` is geen toestemming.
  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  if p_zichtbaarheid is distinct from v_stand then
    return jsonb_build_object('ok', false, 'reason', 'zichtbaarheid_gewijzigd');
  end if;

  insert into doel_deelbevestiging (goal_id, group_id, user_id, zichtbaarheid)
  values (p_goal_id, p_group_id, v_uid, v_stand)
  on conflict (goal_id, group_id) do update
    set zichtbaarheid = excluded.zichtbaarheid, bevestigd_op = excluded.bevestigd_op;

  -- Alleen invoegen als de koppeling er niet is: een insert die niets doet, telt anders mee voor de rem van 0207.
  perform 1 from goal_group_links l
   where l.goal_id = p_goal_id and l.group_id = p_group_id
     for key share;
  if not found then
    insert into goal_group_links (goal_id, group_id) values (p_goal_id, p_group_id)
    on conflict (goal_id, group_id) do nothing;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.bevestig_delen(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.bevestig_delen(uuid, uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. De matcher slaat onbeantwoorde en gevoelige doelen over
-- ---------------------------------------------------------------------------
--
-- Het voorstel dat zo iemand per groep laat bevestigen, is een eigen vervolgissue. Tot dat er is, vormt de matcher
-- alleen groepen uit doelen die niemand hoeft te bevestigen.
--
-- Lichamen woordelijk uit 0352 en 0355 (registerdrift, QS8-358), met alleen de regels die 0368 noemen erbij.

create or replace function public.vorm_een_buddygroep(p_rijen uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_ids     uuid[];
  v_users   uuid[];
  v_cats    text[];
  v_dagen   smallint[];
  v_n       integer;
  v_start   integer;
  v_i       integer;
  v_gekozen uuid[] := '{}';
  v_leden   uuid[] := '{}';
  v_cat     text;
  v_dag     smallint;
  v_tz      text;
  v_groep   uuid;
begin
  -- ⚠️⚠️ **Eerst het antwoord vastzetten, dan pas kiezen** (0368, QS8-977). Zegt iemand "ja" tussen deze keuze
  --    en de koppeling, dan weigert de trigger op `goal_group_links`, en omdat `vorm_buddygroepen()` geen
  --    exception-blok heeft draait dan de hele ronde terug, voor alle bakken. Met dit slot wacht die wijziging.
  perform 1
  from doel_gevoeligheid d
  where d.goal_id in (select q.goal_id from goal_match_queue q where q.id = any(p_rijen))
  order by d.goal_id
  for share;

  select array_agg(q.id order by q.created_at, q.id),
         array_agg(q.user_id order by q.created_at, q.id),
         array_agg(g.category order by q.created_at, q.id),
         array_agg(p.week_start_day order by q.created_at, q.id)
    into v_ids, v_users, v_cats, v_dagen
  from goal_match_queue q
  join goals    g on g.id = q.goal_id
  join profiles p on p.id = q.user_id
  where q.id = any(p_rijen)
    and q.status = 'wachtend'
    -- ⚠️ QS8-977 (0368): alleen een beantwoord doel dat niet gevoelig is. Zie de kop.
    and exists (select 1 from doel_gevoeligheid d where d.goal_id = q.goal_id and not d.gevoelig)
    and q.expires_at > now();

  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 3 then
    return null;
  end if;

  -- ⚠️⚠️ **Een startrij per poging, en de eerste poging is rij 1** (0348). Op
  --    0302 was er alleen die eerste poging, en dan hield wie de rest blokkeert
  --    de hele bak tegen.
  -- ⚠️⚠️ **Hoogstens tien pogingen** (0352, QS8-854). Op 0348 waren het er `v_n`,
  --    tot 50, en een bak die nooit vormt kostte zo tot ~3.650 aanroepen van
  --    `blokkade_tussen()`. 📏 Lokaal: 336 van zulke bakken 40,5 s, met deze
  --    grens 14,7 s. De prijs: een bak die alleen vanaf startrij 11 of later
  --    kan vormen, vormt pas als de wachtrij verschuift (een oudere rij
  --    verloopt of wordt gekoppeld).
  for v_start in 1 .. least(v_n, 10) loop
    v_gekozen := array[v_ids[v_start]];
    v_leden   := array[v_users[v_start]];
    v_cat     := v_cats[v_start];
    v_dag     := v_dagen[v_start];

    for v_i in 1 .. v_n loop
      exit when array_length(v_leden, 1) >= 5;
      continue when v_i = v_start;

      -- ⚠️⚠️ **Deze toetsen stonden in 0302 en staan er in elke poging.** De
      --    harde eisen zaten eerst uitsluitend in de bakquery van
      --    `vorm_buddygroepen()`; deze functie nam élke lijst aan. 📏 Gemeten
      --    in 0302: drie verschillende week-startdagen gaven één groep, twee
      --    rijen van dezelfde gebruiker een `group_members_pkey`-botsing, en twee
      --    keer dezelfde lijst twee groepen.
      continue when v_users[v_i] = any(v_leden);
      continue when v_cats[v_i] is distinct from v_cat;
      continue when v_dagen[v_i] is distinct from v_dag;
      continue when exists (
        select 1 from unnest(v_leden) as gekozen(u)
        where public.blokkade_tussen(gekozen.u, v_users[v_i])
      );

      v_gekozen := v_gekozen || v_ids[v_i];
      v_leden   := v_leden   || v_users[v_i];
    end loop;

    exit when array_length(v_leden, 1) >= 3;
  end loop;

  if coalesce(array_length(v_leden, 1), 0) < 3 then
    return null;
  end if;

  -- ⚠️ De tijdzone die de meeste leden delen; bij gelijkspel alfabetisch, zodat
  --    de uitkomst niet van rijvolgorde afhangt en een herhaalde run hetzelfde
  --    doet.
  select p.tz into v_tz
  from profiles p
  where p.id = any(v_leden) and p.tz is not null
  group by p.tz
  order by count(*) desc, p.tz
  limit 1;

  -- ⚠️ De naam komt uit een vaste catalogus en nooit uit gebruikerstekst: hij
  --    moet door alle zeven naam-CHECKs van `groups` en een vast punt van
  --    `schone_naam()` zijn. `create_group()` doet die normalisatie, en dit pad
  --    komt daar niet langs.
  insert into groups (name, created_by, invite_code, invite_revoked,
                      huddle_day, tz, zichtbaarheid, ontdekbaar, automatisch)
  values ('Buddygroep ' || initcap(replace(coalesce(v_cat, 'other'), '_', ' ')),
          null, generate_invite_code(), true,
          coalesce(v_dag, 0), coalesce(v_tz, 'Europe/Amsterdam'),
          'beschermd', false, true)
  returning id into v_groep;

  insert into group_members (group_id, user_id, role, status)
  select v_groep, u, 'member', 'active' from unnest(v_leden) as l(u);

  insert into goal_group_links (goal_id, group_id)
  select q.goal_id, v_groep from goal_match_queue q where q.id = any(v_gekozen);

  update goal_match_queue
  set status = 'gekoppeld', group_id = v_groep, decided_at = now()
  where id = any(v_gekozen);

  return v_groep;
end;
$function$;

revoke all on function public.vorm_een_buddygroep(uuid[]) from public, anon, authenticated;

create or replace function public.vorm_buddygroepen(p_vandaag date, p_max_groepen integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_bak      record;
  v_rijen    uuid[];
  v_groep    uuid;
  v_bakken   integer := 0;
  v_gevormd  integer := 0;
  v_leden    integer := 0;
  v_begin    timestamptz;
  v_budget   interval;
  v_tijd_op  boolean := false;
begin
  -- ⚠️ `hashtextextended(…, 0)` en niet `hashtext(…)`: de rest van dit project
  --    gebruikt de 64-bits variant, en twee sleutelruimtes door elkaar is een
  --    botsing die je nooit terugvindt.
  -- ⚠️ De klok start bij het begin van het statement en niet bij het slot
  --    (`statement_timestamp()`, security-review QS8-854 L1 en QS8-862): dat is
  --    hetzelfde moment waarop de `statement_timeout` van PostgREST begint te
  --    lopen. Wachten op een lopende run telt dus mee.
  v_begin := statement_timestamp();
  perform pg_advisory_xact_lock(hashtextextended('vorm_buddygroepen', 0));

  -- ⚠️⚠️ **Een tijdsbudget van 6 s, ruim onder de 8 s van PostgREST** (QS8-854,
  --    QS8-862). 📏 Op productie heeft `authenticator` een `statement_timeout`
  --    van 8 s (gemeten door B28), en `koppelen` roept deze functie via
  --    PostgREST aan. Een grens erboven wordt nooit bereikt: de echte time-out
  --    valt eerst, en dan draait alles terug. De 2 s marge dekt de laatste bak
  --    (begrensd door de tien startrijen: lokaal ~40 ms, op een trage machine
  --    een veelvoud), de commit en het antwoord.
  --    `alter function … set statement_timeout` in het lichaam werkt niet: de
  --    timer van het buitenste statement loopt al. Daarom de klok zelf.
  -- ⚠️⚠️ **Op is op: stoppen en houden wat er staat** (besluit Orchestrator B,
  --    QS8-862). De controle staat tussen twee bakken, dus er blijft nooit een
  --    half gevormde groep achter: `vorm_een_buddygroep()` maakt een groep in
  --    één aanroep, of niet. Het antwoord zegt `tijd_op: true`.
  --    ⚠️ De prijs: zitten er meer onvormbare bakken vooraan dan er in 6 s
  --    passen, dan bereikt geen run de bakken erachter (de verhongering van
  --    0347, nu pas boven die drempel). Zie de kop.
  -- ⚠️ `goalbuddies.matcher_budget_s` mag het budget alleen **verlagen**
  --    (`least`). Hij bestaat voor de test; een hogere waarde telt niet.
  v_budget := make_interval(secs => least(
    6, coalesce(nullif(current_setting('goalbuddies.matcher_budget_s', true), '')::numeric, 6)
  ));

  -- ⚠️ Null of kleiner dan één vormt niets (0347 punt 4): een run zonder grens
  --    is wat regel 10 uitsluit.
  if coalesce(p_max_groepen, 0) < 1 then
    return jsonb_build_object('bakken', 0, 'gevormd', 0, 'leden', 0);
  end if;

  for v_bak in
    select g.category, public.doelperiode(g.target_date, p_vandaag) as band, p.week_start_day
    from goal_match_queue q
    join goals    g on g.id = q.goal_id
    join profiles p on p.id = q.user_id
    where q.status = 'wachtend'
      -- ⚠️⚠️ **Een verlopen wachtopdracht hoort in geen enkele bak.** Dit stond
      --    er niet, en de veertiendagenbelofte leunde volledig op de
      --    aanroepvolgorde in de Edge Function — twee aparte HTTP-rondes, dus een
      --    echt venster, en een losse aanroep van deze functie sloeg de
      --    verloopstap over. 📏 Gemeten: drie rijen met `expires_at` zestien
      --    dagen in het verleden gaven `{"gevormd": 1}`. Regel 18 vraag 1: beide
      --    onderdelen klopten, de belofte zat op de naad.
      and q.expires_at > now()
      and g.status = 'active'
      and g.target_date >= p_vandaag
      -- ⚠️ QS8-977 (0368): alleen een beantwoord doel dat niet gevoelig is. Zonder deze regel telt een doel dat
      --    toch niet gekoppeld wordt mee om een bak op drie te krijgen.
      and exists (select 1 from doel_gevoeligheid d where d.goal_id = q.goal_id and not d.gevoelig)
      -- ⚠️ Dezelfde tien-groepengrens als de binnenquery (0347 punt 3): wie vol
      --    zit, telt niet mee om een bak op drie te krijgen.
      and (
        select count(*) from group_members m
        where m.user_id = q.user_id and m.status <> 'inactive'
      ) < 10
    group by g.category, public.doelperiode(g.target_date, p_vandaag), p.week_start_day
    having count(distinct q.user_id) >= 3
    -- ⚠️⚠️ **Wie het langst wacht eerst, en géén `limit`** (0347 punt 1 en 2).
    --    De grens zit in de `exit` hieronder en telt gevormde groepen; een
    --    `limit` hier telde bekeken bakken, en daar verhongerde een vormbare bak
    --    achter twintig onvormbare. De sleutels erachter maken de volgorde
    --    deterministisch bij gelijke tijdstempels.
    order by min(q.created_at), g.category,
             public.doelperiode(g.target_date, p_vandaag), p.week_start_day
  loop
    exit when v_gevormd >= p_max_groepen;
    if clock_timestamp() - v_begin > v_budget then
      v_tijd_op := true;
      exit;
    end if;
    v_bakken := v_bakken + 1;

    -- ⚠️ Hoogstens één rij per gebruiker: iemand met drie wachtende doelen in
    --    dezelfde bak mag die bak niet in zijn eentje vullen.
    -- ⚠️⚠️ **Eerst per persoon de oudste rij, dán de grens van 50** (0355,
    --    QS8-870). Op 0347, 0348 en 0352 pakte de CTE de oudste 50 rijen en ontdubbelde
    --    daarna. De wachtrij staat één wachtende rij per doel toe, niet per
    --    persoon, dus één persoon met 50 doelen in dezelfde bak vulde die 50 in
    --    zijn eentje: na het ontdubbelen bleef er één over, de bak werd elk uur
    --    overgeslagen, en de mensen erachter kwamen nooit aan de beurt.
    -- ⚠️ Vergrendelen en ontdubbelen zijn nog steeds twee stappen: Postgres staat
    --    `for update` niet toe naast `distinct on` of een aggregaat. Nu is de
    --    volgorde omgekeerd: `per_persoon` en `oudste` kiezen zonder slot, en de
    --    subquery onder `array_agg` vergrendelt precies die rijen (`skip locked`)
    --    en toetst status en verloop opnieuw. Zo ligt er geen slot op een rij die
    --    daarna wordt weggegooid. Is de oudste rij van iemand op dat moment door
    --    een andere transactie vergrendeld, dan doet die persoon deze ronde niet
    --    mee; de advisory lock maakt een tweede matcher onmogelijk, dus dat is
    --    alleen een gelijktijdige afmelding.
    with per_persoon as (
      select distinct on (q.user_id) q.id, q.created_at
      from goal_match_queue q
      join goals    g on g.id = q.goal_id
      join profiles p on p.id = q.user_id
      where q.status = 'wachtend'
        and q.expires_at > now()
        and g.status = 'active'
        and g.category = v_bak.category
        and public.doelperiode(g.target_date, p_vandaag) = v_bak.band
        and p.week_start_day = v_bak.week_start_day
        -- ⚠️ QS8-977 (0368): dezelfde eis als de bakquery, en vóór `distinct on`: anders is iemands oudste rij
        --    zijn gevoelige doel en doet zijn gewone doel erachter nooit mee.
        and exists (select 1 from doel_gevoeligheid d where d.goal_id = q.goal_id and not d.gevoelig)
        and (
          select count(*) from group_members m
          where m.user_id = q.user_id and m.status <> 'inactive'
        ) < 10
      order by q.user_id, q.created_at, q.id
    ), oudste as (
      select pp.id
      from per_persoon pp
      order by pp.created_at, pp.id
      limit 50
    )
    select array_agg(k.id order by k.created_at, k.id) into v_rijen
    from (
      select q.id, q.created_at
      from goal_match_queue q
      where q.id in (select o.id from oudste o)
        and q.status = 'wachtend'
        and q.expires_at > now()
      for update of q skip locked
    ) k;

    continue when coalesce(array_length(v_rijen, 1), 0) < 3;

    v_groep := public.vorm_een_buddygroep(v_rijen);
    continue when v_groep is null;

    v_gevormd := v_gevormd + 1;
    select v_leden + count(*) into v_leden from group_members where group_id = v_groep;
  end loop;

  return jsonb_build_object(
    'bakken', v_bakken, 'gevormd', v_gevormd, 'leden', coalesce(v_leden, 0),
    'tijd_op', v_tijd_op
  );
end;
$function$;

revoke all on function public.vorm_buddygroepen(date, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. neem_aandeel(): de vraag komt vóór het aandeel
-- ---------------------------------------------------------------------------
--
-- Lichaam uit 0319, met de regels die 0368 noemen erbij. ⚠️ Een derde argument maakt een tweede functie, dus de oude
-- gaat eerst weg. Een oude client roept de nieuwe zonder antwoord aan en krijgt `niet_beantwoord`.
drop function if exists public.neem_aandeel(uuid, text);

create or replace function public.neem_aandeel(p_team_goal_id uuid, p_titel text default '', p_antwoord text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_team   team_goals%rowtype;
  v_titel  text;
  v_doel   uuid;
begin
  if v_uid is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;

  select * into v_team from team_goals where id = p_team_goal_id;
  -- ⚠️ Hetzelfde antwoord als bij een onbekend id: een niet-lid leest het
  --    teamdoel niet, dus hoort hij ook niet te horen dat het bestaat.
  if not found or not public.is_group_member(v_team.group_id) then
    return jsonb_build_object('ok', false, 'reason', 'niet_toegestaan');
  end if;
  -- ⚠️ **Het eigen lidmaatschap vastzetten** (securityreview, L1). Zonder lock kan
  --    een gelijktijdig vertrek de koppelingen opruimen vóór deze functie de
  --    hare legt, en dan hangt het aandeel aan een groep waar de eigenaar geen
  --    lid meer van is. Dezelfde vorm als `bewaak_teamlidmaatschap()` (0317).
  perform 1 from group_members m
   where m.group_id = v_team.group_id and m.user_id = v_uid and m.status <> 'inactive'
     for share;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'niet_toegestaan');
  end if;
  if v_team.status <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'niet_actief');
  end if;
  if exists (select 1 from team_goal_shares
              where team_goal_id = p_team_goal_id and user_id = v_uid) then
    return jsonb_build_object('ok', false, 'reason', 'al_aandeel');
  end if;
  -- Het aandeel neemt de datum over (besluit 20), en die moet voor de eigenaar
  -- nog niet voorbij zijn: dezelfde eis als `goals_insert`.
  if v_team.target_date < public.mijn_datum() then
    return jsonb_build_object('ok', false, 'reason', 'streefdatum_verstreken');
  end if;

  v_titel := btrim(coalesce(p_titel, ''));
  if v_titel = '' then
    v_titel := v_team.title;
  end if;
  if char_length(v_titel) > 200 then
    return jsonb_build_object('ok', false, 'reason', 'ongeldige_titel');
  end if;
  -- ⚠️ **Vooraf toetsen en geen `exception when check_violation` om de insert**
  --    (securityreview, L4). Het dagplafond op `goals` is een statement-trigger
  --    die ook `check_violation` gooit; gevangen werd dat `ongeldige_tekst`, en
  --    dat stuurt de gebruiker naar de verkeerde oorzaak. Dit zijn de drie
  --    CHECK's op `goals.title`; het plafond gaat nu ongevangen naar de client,
  --    met zijn eigen melding.
  if v_titel <> public.zonder_regelovergang(v_titel)
     or v_titel <> public.zonder_bidi(v_titel)
     or v_titel <> public.zonder_onzichtbaar_middenin(v_titel) then
    return jsonb_build_object('ok', false, 'reason', 'ongeldige_tekst');
  end if;

  -- ⚠️ QS8-977 (0368): een aandeel hangt meteen aan een teamgroep, dus de vraag komt vóór het doel bestaat. Bij "ja"
  --    komt er niets: geen doel, geen aandeel en ook geen opgeslagen antwoord (besluit Quinten 22-12, V2).
  if p_antwoord is null or p_antwoord not in ('ja', 'nee', 'liever_niet') then
    return jsonb_build_object('ok', false, 'reason', 'niet_beantwoord');
  end if;
  if p_antwoord = 'ja' then
    return jsonb_build_object('ok', false, 'reason', 'gevoelig');
  end if;

  insert into goals (owner_id, title, target_date, category)
  values (v_uid, v_titel, v_team.target_date, 'business')
  returning id into v_doel;

  insert into doel_gevoeligheid (goal_id, user_id, antwoord) values (v_doel, v_uid, p_antwoord);

  -- ⚠️ Eerst het aandeel en dan de koppeling: zo staat de grendel al op het doel
  --    vóór het aan een groep hangt. Twee gelijktijdige aanroepen botsen op
  --    `team_goal_shares_een_per_persoon`; de tweede krijgt `al_aandeel`.
  begin
    insert into team_goal_shares (goal_id, team_goal_id, user_id)
    values (v_doel, p_team_goal_id, v_uid);
  exception when unique_violation then
    -- Het subblok draait alleen zijn eigen insert terug. Het doel van hierboven
    -- staat erbuiten en moet dus expliciet weg.
    delete from goals where id = v_doel;
    return jsonb_build_object('ok', false, 'reason', 'al_aandeel');
  end;

  insert into goal_group_links (goal_id, group_id) values (v_doel, v_team.group_id);

  return jsonb_build_object('ok', true, 'goal_id', v_doel);
end;
$$;

revoke all on function public.neem_aandeel(uuid, text, text) from public, anon, authenticated;
grant execute on function public.neem_aandeel(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. zoek_buddies_aan(): geen plek in de rij die de matcher toch overslaat
-- ---------------------------------------------------------------------------
--
-- Lichaam uit 0306, met de regels die 0368 noemen erbij.

create or replace function public.zoek_buddies_aan(p_goal_id uuid, p_bevestigd boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_status  text;
  v_target  date;
  v_wacht   integer;
  v_groepen integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Niet ingelogd';
  end if;

  -- ⚠️⚠️ **Eén slot per gebruiker, vóór élke telling.** De drie plafonds eronder
  --    zijn lees-dan-schrijf, en PostgREST geeft elk verzoek zijn eigen
  --    transactie: gelijktijdige aanroepen lezen alle hetzelfde oude getal. De
  --    partiële unieke index remt alleen een tweede rij op hetzelfde dóel, dus
  --    twaalf verschillende doelen komen er langs.
  --
  --    📏 Gemeten vóór dit slot, twaalf aanroepen op twaalf doelen van één
  --    gebruiker met een gedeeld startsignaal (werkelijke spreiding 9 ms):
  --    **10** rijen `wachtend`, waar het plafond 3 gelijktijdig en 5 per dag is.
  --    Beide grenzen doorbroken met één burst; mét het slot 3 rijen en negen
  --    keer `too_many_queued`.
  --
  --    ⚠️ Een eerdere meting gaf 8, en een derde gaf 3 — die laatste zónder het
  --    slot, en dus een uitslag die niets bewees. Daar startten de twaalf
  --    psql-processen niet samen: elk moest nog verbinden, dus ze liepen achter
  --    elkaar en de race trad niet op. **Een uitslag die zonder de reparatie
  --    hetzelfde is, meet de reparatie niet** — zelfde klasse als de rode die
  --    niet jouw rode is.
  --
  --    Dit is woordelijk de klasse die QS8-296 in `vraag_ai_job()` sloot (0182),
  --    en dezelfde vorm: `hashtextextended(auth.uid()::text, 0)`. CLAUDE.md bij
  --    regel 19: *fouten worden gekopieerd*.
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 0));

  -- ⚠️⚠️ **QS8-643: een verstreken rij is verlopen, ook als de matcher hem nog
  --    niet heeft omgezet.** Alleen `verloop_buddyzoekopdrachten()` zette
  --    `wachtend` op `verlopen`, en die draait alleen in de Edge Function
  --    `koppelen`. Draait die niet — 📏 hij staat vandaag niet op productie
  --    (`list_edge_functions`, QS8-641) — dan blijft een rij van vijftien dagen
  --    oud `wachtend`, en dan:
  --
  --      * gaf de tak hieronder `already_queued` terug: "opnieuw zoeken" meldde
  --        succes en deed niets;
  --      * telde de rij mee voor het plafond van drie gelijktijdige
  --        zoekopdrachten.
  --
  --    Hier, onder het slot en vóór elke telling, en alleen voor de eigen rijen
  --    van de aanroeper. Dezelfde overgang en dezelfde `decided_at` als
  --    `verloop_buddyzoekopdrachten()`: één betekenis van `verlopen`, twee
  --    plekken die hem mogen zetten.
  update goal_match_queue
  set status = 'verlopen', decided_at = now()
  where user_id = (select auth.uid())
    and status = 'wachtend'
    and expires_at <= now();

  if buddyzoekopdrachten_over() <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  select g.status, g.target_date into v_status, v_target
  from goals g
  where g.id = p_goal_id and g.owner_id = (select auth.uid());

  if v_status is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  if v_status <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'not_active');
  end if;

  -- ⚠️ QS8-977 (0368): de matcher slaat deze doelen over, dus veertien dagen laten wachten zou een belofte zijn die
  --    niemand nakomt (besluit Quinten 22-12, V3).
  if not exists (select 1 from doel_gevoeligheid d where d.goal_id = p_goal_id) then
    return jsonb_build_object('ok', false, 'reason', 'niet_beantwoord');
  end if;
  if exists (select 1 from doel_gevoeligheid d where d.goal_id = p_goal_id and d.gevoelig) then
    return jsonb_build_object('ok', false, 'reason', 'gevoelig');
  end if;

  -- ⚠️⚠️ **De klok van de eigenaar en niet die van de server** — en hier stond
  --    `current_date`. Dat is de dag van de database (📏 `show timezone` geeft
  --    `Etc/UTC` op dit project), en deze tak **weigert** een aanmelding met
  --    `datum_verstreken`. Iemand in een tijdzone vóór of achter UTC kreeg rond
  --    middernacht dus te horen dat zijn streefdatum voorbij was terwijl dat bij
  --    hém niet zo was — domeinregel 2 zegt dat "vandaag" in de tijdzone van de
  --    gebruiker hoort, en een weigering is precies de plek waar dat telt.
  --
  --    `eigenaarsdatum()` is de bestaande helper daarvoor en geen nieuwe
  --    berekening: `(now() at time zone profiles.tz)::date`. `authenticated` mag
  --    hem niet aanroepen; deze functie is definer en komt er wel langs.
  if v_target is null or v_target < public.eigenaarsdatum((select auth.uid())) then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  -- Idempotent: geen fout, maar ook geen tweede rij. De partiële unieke index
  -- is de tweede grendel, voor het geval twee verzoeken elkaar kruisen.
  if exists (
    select 1 from goal_match_queue q
    where q.goal_id = p_goal_id and q.status = 'wachtend'
  ) then
    return jsonb_build_object('ok', true, 'reason', 'already_queued');
  end if;

  select count(*)::integer into v_wacht
  from goal_match_queue q
  where q.user_id = (select auth.uid()) and q.status = 'wachtend';

  if v_wacht >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'too_many_queued');
  end if;

  -- ⚠️ Hetzelfde plafond als `create_group()` en `join_group_with_code()`. Drie
  --    tellingen van één limiet die verschillend rekenen, is een limiet die van
  --    je route afhangt — 0287 waarschuwt daar zelf voor.
  select count(*)::integer into v_groepen
  from group_members m
  where m.user_id = (select auth.uid()) and m.status <> 'inactive';

  if v_groepen >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'too_many_groups');
  end if;

  insert into goal_match_queue (goal_id, user_id, expires_at)
  values (p_goal_id, (select auth.uid()), now() + interval '14 days');

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.zoek_buddies_aan(uuid, boolean) from public, anon, authenticated;
grant execute on function public.zoek_buddies_aan(uuid, boolean) to authenticated;

-- `buddyzoek_stand()` telt wie er nog nodig is, en hoort dus dezelfde rijen te tellen als de matcher.

create or replace function public.buddyzoek_stand(p_goal_id uuid)
  returns table (
    status    text,
    nog_nodig smallint,
    sinds     timestamptz,
    verloopt  timestamptz,
    group_id  uuid
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  with peil as (
    select public.eigenaarsdatum((select auth.uid())) as dag
  ),
  mijn as (
    select
      -- ⚠️ `wachtend` met een verstreken `expires_at` ís verlopen, ook als de
      --    matcher hem nog niet omzette. Zie de kop.
      case
        when q.status = 'wachtend' and q.expires_at <= now() then 'verlopen'
        else q.status
      end as status,
      q.created_at, q.expires_at, q.group_id,
      g.category, public.doelperiode(g.target_date, (select dag from peil)) as band,
      p.week_start_day
    from goal_match_queue q
    join goals    g on g.id = q.goal_id
    join profiles p on p.id = q.user_id
    where q.goal_id = p_goal_id
      and g.owner_id = (select auth.uid())
    -- ⚠️⚠️ **Eerst de nieuwste rij, over élke status, en pas daarna filteren**
    --    (security-review op QS8-643). Met het statusfilter hier viel een
    --    `vertrokken`-rij weg en kwam een oudere `verlopen` boven: zocht je
    --    tevergeefs, zocht je opnieuw en stopte je zelf, dan las je "we hebben
    --    tot … gezocht". 📏 Gereproduceerd door de reviewer in een teruggedraaide
    --    transactie; de toets staat in `tests/rls/buddywachtrij-verlopen.test.ts`.
    order by q.created_at desc
    limit 1
  )
  select
    m.status,
    -- ⚠️ Alleen voor een wachtende rij. Voor `verlopen` en `gekoppeld` zegt het
    --    getal niets, en een telling die niets betekent is nog steeds een
    --    telling van andermans wachtopdrachten.
    (case when m.status = 'wachtend' then
      least(2, greatest(0, 3 - (
        select count(distinct q2.user_id)::integer
        from goal_match_queue q2
        join goals    g2 on g2.id = q2.goal_id
        join profiles p2 on p2.id = q2.user_id
        where q2.status = 'wachtend'
          and q2.expires_at > now()
          -- ⚠️ QS8-977 (0368): dezelfde eis als de matcher. Anders zegt het scherm "genoeg mensen" over rijen die
          --    nooit gekoppeld worden.
          and exists (select 1 from doel_gevoeligheid d where d.goal_id = q2.goal_id and not d.gevoelig)
          and g2.status = 'active'
          and g2.category = m.category
          and public.doelperiode(g2.target_date, (select dag from peil)) = m.band
          and p2.week_start_day = m.week_start_day
      )))
    else 0 end)::smallint as nog_nodig,
    m.created_at as sinds,
    m.expires_at as verloopt,
    m.group_id
  from mijn m
  where m.status in ('wachtend', 'gekoppeld', 'verlopen');
$$;

revoke all on function public.buddyzoek_stand(uuid) from public, anon, authenticated;
grant execute on function public.buddyzoek_stand(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. invite_preview(): doeltitels alleen voor een lid
-- ---------------------------------------------------------------------------
--
-- Lichaam uit 0342, met de regels die 0368 noemen erbij.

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
    'member_count',  aantal,
    'detailed',      ingelogd,
    'members',       leden
  );
end;
$function$;
