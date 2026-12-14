-- 0355_de_matcher_ontdubbelt_per_persoon_voor_hij_een_bak_begrenst.sql — de
-- matcher neemt per bak eerst één rij per persoon en pas dan de oudste 50 (QS8-870).
--
-- ⚠️ Hernummerd op 13-12-2026 van 0350 naar 0355: deze migratie stapelt op #880
--    (0352) en komt ná 0353 (#885) en 0354 (#901).
--
-- ROLLBACK-PAD:
--   -- `vorm_buddygroepen(date, integer)` woordelijk terug uit de migratie van
--   -- #880 (nu 0352_de_matcher_probeert_hoogstens_tien_startrijen_en_stopt_binnen_zes_seconden.sql).
--   -- Eén `create or replace` met dezelfde handtekening; er verandert geen
--   -- tabel, kolom, grant of index. Daarna houdt één persoon met veel doelen
--   -- weer een bak tegen.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- QS8-870, gevonden in de audit van 08-12-2026 (code-critic). De binnenste query
-- van `vorm_buddygroepen()` pakte per bak de oudste 50 wachtende rijen en hield er
-- pas daarna één per persoon over. De wachtrij begrenst per doel
-- (`goal_match_queue_een_wachtende_per_doel`), niet per persoon.
-- 📏 `tests/rls/buddymatcher-per-persoon.test.ts` bouwt het geval: één persoon met
--    55 wachtende doelen in één bak, drie anderen erachter. Op het lichaam van #880
--    is dat `gevormd: 0`, run na run; met deze migratie vormt de bak.
--
-- ---------------------------------------------------------------------------
-- Wat er verandert
-- ---------------------------------------------------------------------------
--
-- Alleen de binnenste query: eerst per persoon de oudste rij (`distinct on`),
-- dan de oudste 50 daarvan, en dan pas het slot op precies die rijen. De rest van
-- het lichaam (het slot, het budget van 6 s, de bakquery, `vorm_een_buddygroep()`,
-- het antwoord) is woordelijk gekopieerd uit #880 (registerdrift, QS8-358).
--
-- ⚠️⚠️ **De echte grens is 8 s, en het budget dekt niet alles** (QS8-862, nagekeken
--    op 14-12-2026, alleen commentaar toegevoegd). Een service_role-RPC via PostgREST
--    houdt de `statement_timeout` van `authenticator`, 8 s; het budget van 6 s ligt
--    daaronder. 📏 Lokaal, via PostgREST: 16.800 wachtenden in de worstcase geven op
--    dit lichaam `200` na 6,0 s, waar de 60 s van de eerste vorm van #880 na 8,0 s
--    een 57014 gaf (al vanaf ~13.000). Wat de klok níét onderbreekt is de bakquery
--    vóór de eerste toets: die leest de hele wachtrij, en boven ~1,4 miljoen
--    wachtenden (lokaal, 4 vCPU) valt de 57014 alsnog. Boven ~1,1 miljoen bekijkt een
--    run al nul bakken. Meting en aannames in
--    `docs/decisions/2026-12-14-het-budget-dekt-niet-wat-voor-de-eerste-toets-gebeurt.md`.
--
-- ⚠️ Wat dit níét is: een grens op het aantal wachtende doelen per persoon.
--    Iemand mag veel doelen laten wachten; hij telt per bak nog maar één keer.
--
-- laat bewust vallen: -- ⚠️ vergrendelen en ontdubbelen zijn twee stappen, en dat moet ook:
-- laat bewust vallen: -- postgres staat `for update` niet toe naast `distinct on`. de cte neemt
-- laat bewust vallen: -- het slot op de wachtrijrijen, de laag erboven houdt er één per persoon
-- laat bewust vallen: -- over. andersom — eerst ontdubbelen, dan vergrendelen — zou het slot
-- laat bewust vallen: -- leggen op rijen die je daarna alsnog weggooit.
-- laat bewust vallen: with vergrendeld as (
-- laat bewust vallen: select q.id, q.user_id, q.created_at
-- laat bewust vallen: order by q.created_at
-- laat bewust vallen: select array_agg(k.id order by k.created_at) into v_rijen
-- laat bewust vallen: select distinct on (v.user_id) v.id, v.created_at
-- laat bewust vallen: from vergrendeld v
-- laat bewust vallen: order by v.user_id, v.created_at
--   -- De oude CTE (eerst 50, dan ontdubbelen) en zijn uitleg; vervangen door per_persoon en oudste.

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
$function$

;

revoke all on function public.vorm_buddygroepen(date, integer) from public, anon, authenticated;
