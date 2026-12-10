-- 0349_de_matcher_probeert_hoogstens_tien_startrijen_en_stopt_binnen_zes_seconden.sql — de
-- worstcase van de buddymatcher is begrensd: tien startrijen per bak, en een run stopt na 6 s
-- en houdt wat hij gevormd heeft (QS8-854, QS8-862).
--
-- ROLLBACK-PAD:
--   -- `vorm_een_buddygroep(uuid[])` woordelijk terug uit 0348 en
--   -- `vorm_buddygroepen(date, integer)` woordelijk terug uit 0347. Twee keer
--   -- `create or replace` met dezelfde handtekening; er verandert geen tabel,
--   -- kolom, grant of index. Daarna kost een onvormbare bak weer tot 50 pogingen
--   -- en breekt de `statement_timeout` van PostgREST (8 s) een lange run af.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 07-12-2026, alleen lokaal (Postgres 16.15, 4 vCPU): 336 bakken ×
--    50 wachtenden, binnen elke bak driehoekvrij geblokkeerd (K25,25), zodat er
--    nooit een groep vormt en elke poging zoveel mogelijk kost. Op 0348 duurde
--    `vorm_buddygroepen(current_date, 20)` **40,5 s** (1.226.400 aanroepen van
--    `blokkade_tussen()`); met alleen de tien startrijen hieronder **13,5 s**.
--
-- 📏 **De grens die telt is 8 s** (QS8-862, gemeten door B28): op productie heeft
--    `authenticator` `statement_timeout = 8s`, en `koppelen` roept deze functie via
--    PostgREST aan. Lokaal nagebootst (PostgREST 12.2.12, dezelfde rolinstelling):
--    een eerdere versie van deze migratie met een grens van 60 s gaf na **8,0 s**
--    een `500` met 57014, en alles draaide terug. Elke run in de worstcase zou zo
--    falen, en dan vormt er niemand meer een groep.
--
-- ---------------------------------------------------------------------------
-- Wat er verandert — besluit Orchestrator B (optie A, bijgesteld in QS8-862)
-- ---------------------------------------------------------------------------
--
-- 1. **`vorm_een_buddygroep()` probeert hoogstens tien startrijen.** De eerste
--    poging is nog steeds rij 1, dus wie op 0348 vanaf startrij 1 t/m 10 gekoppeld
--    werd, wordt dat nog steeds, met dezelfde mensen. **De prijs:** een bak die
--    alleen vanaf startrij 11 of later kan vormen, wacht tot de wachtrij verschuift.
--
-- 2. **`vorm_buddygroepen()` stopt na 6 s en houdt wat er staat.** De klok begint
--    bij `statement_timestamp()`, hetzelfde moment als de time-out van PostgREST.
--    De toets staat tussen twee bakken, dus er blijft nooit een half gevormde groep
--    achter; het antwoord zegt `tijd_op: true`. 📏 Via PostgREST met de 8 s op de
--    rol, in de worstcase hierboven: drie runs van **6,0 s**, `200`, en **197 tot
--    208 van de 336 bakken** bekeken.
--    **De prijs:** staan er meer onvormbare bakken vooraan dan er in 6 s passen
--    (lokaal ~200, op een tragere machine minder), dan bereikt geen run de
--    vormbare bakken erachter tot de wachtrij verschuift: de verhongering van
--    0347, nu pas boven die drempel. Een `raise` zou erger zijn: dan vormt niemand.
--
-- ⚠️ `alter function … set statement_timeout` werkt hier niet: Postgres zet de
--    timer bij het begin van het buitenste statement. 📏 Lokaal: een functie met
--    `set statement_timeout = '1s'` sliep 3 s en gaf gewoon antwoord.
--
-- Afgewogen en niet gekozen: alleen een budget met `raise` (B, en de eerste vorm
-- van deze migratie: in de worstcase faalt elke run) en niets bouwen (D). Uitleg in
-- `docs/decisions/2026-12-06-een-geblokkeerde-start-houdt-de-bak-niet-tegen.md`.
--
-- Beide lichamen komen van `main` zoals 0347 en 0348 ze definiëren (registerdrift,
-- QS8-358); alleen de regels hierboven zijn nieuw.
--
-- laat bewust vallen: for v_start in 1 .. v_n loop
--   -- De lus over startrijen stopt na tien pogingen.
-- laat bewust vallen: 'bakken', v_bakken, 'gevormd', v_gevormd, 'leden', coalesce(v_leden, 0)
--   -- Het slotantwoord krijgt `tijd_op` erbij (QS8-862); de drie tellingen blijven.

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
    and q.expires_at > now();

  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 3 then
    return null;
  end if;

  -- ⚠️⚠️ **Een startrij per poging, en de eerste poging is rij 1** (0348). Op
  --    0302 was er alleen die eerste poging, en dan hield wie de rest blokkeert
  --    de hele bak tegen.
  -- ⚠️⚠️ **Hoogstens tien pogingen** (0349, QS8-854). Op 0348 waren het er `v_n`,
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
$function$

;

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
    -- ⚠️ Vergrendelen en ontdubbelen zijn twee stappen, en dat moet ook:
    --    Postgres staat `for update` niet toe naast `distinct on`. De CTE neemt
    --    het slot op de wachtrijrijen, de laag erboven houdt er één per persoon
    --    over. Andersom — eerst ontdubbelen, dan vergrendelen — zou het slot
    --    leggen op rijen die je daarna alsnog weggooit.
    with vergrendeld as (
      select q.id, q.user_id, q.created_at
      from goal_match_queue q
      join goals    g on g.id = q.goal_id
      join profiles p on p.id = q.user_id
      where q.status = 'wachtend'
        and q.expires_at > now()
        and g.status = 'active'
        and g.category = v_bak.category
        and public.doelperiode(g.target_date, p_vandaag) = v_bak.band
        and p.week_start_day = v_bak.week_start_day
        and (
          select count(*) from group_members m
          where m.user_id = q.user_id and m.status <> 'inactive'
        ) < 10
      order by q.created_at
      limit 50
      for update of q skip locked
    )
    select array_agg(k.id order by k.created_at) into v_rijen
    from (
      select distinct on (v.user_id) v.id, v.created_at
      from vergrendeld v
      order by v.user_id, v.created_at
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
$function$

;

revoke all on function public.vorm_buddygroepen(date, integer) from public, anon, authenticated;
