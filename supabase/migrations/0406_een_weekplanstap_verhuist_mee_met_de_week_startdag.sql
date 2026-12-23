-- 0406_een_weekplanstap_verhuist_mee_met_de_week_startdag.sql — na het verzetten van je startdag komt er geen
-- tweede weekplanstap in dezelfde week (QS8-1010, besluit Quinten 23-12-2026).
--
-- ROLLBACK-PAD:
--   Speel `zet_week_startdag(smallint, date, date)` uit 0405 en `weekplanstap_naar_weekdoel(uuid, date)` uit 0390 (batch M; vóór de batch 0185)
--   opnieuw af (`create or replace`, plus de revokes en de grant eronder). Merktekens die al meeverhuisd zijn
--   blijven geldig.
--
-- 📏 Gemeten vóór deze migratie, op alle 42 wissels van startdag: stap 1 stond open, en 42 keer zette
--    `activeer_weekplanstap()` stap 2 in dezelfde week. Liep die week af, dan kostte dat 42 keer twee punten.
--    `activated_cycle` bleef op de oude datum staan, en de grendel vergelijkt op die datum.
--
-- Het merkteken schuift ook mee als de stap al ingediend, goedgekeurd of weggegooid is: de volgende stap komt aan het
-- begin van de volgende week, net als zonder verzetten.
--
-- Twee functies veranderen, de rest van elk lichaam is woordelijk dat van 0405 en 0390 (in de batch: M2 nam 0185, en de dagen van QS8-990 kwamen er weer bij). Uitleg en ijking in
-- `docs/decisions/2026-12-23-een-weekplanstap-verhuist-mee-met-je-startdag.md`.

CREATE OR REPLACE FUNCTION public.zet_week_startdag(p_dag smallint, p_oude_start date, p_nieuwe_start date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid      uuid := auth.uid();
  v_vandaag  date;
  v_verzet   integer := 0;
  v_oude_dag smallint;
  v_delta    integer := p_nieuwe_start - p_oude_start;
  v_pauze    breathers;
  v_eerste   date;
  v_laatste  date;
  v_blijft   date;
  v_nieuwe   breathers[] := '{}';
begin
  -- ⚠️ Expliciet op null toetsen en niet op `<> `. Zonder sessie is `auth.uid()`
  --    NULL, en `null <> x` is NULL en dus niet waar — de val die veertig regels
  --    kostte en in elke definer-functie sindsdien zo staat.
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'not_logged_in');
  end if;

  if p_dag is null or p_dag < 0 or p_dag > 6 then
    return jsonb_build_object('ok', false, 'reason', 'ongeldige_dag');
  end if;

  if p_oude_start is null or p_nieuwe_start is null then
    return jsonb_build_object('ok', false, 'reason', 'ongeldige_cyclus');
  end if;

  -- De eigen datum van deze gebruiker, uit de gedeelde helper van 0137. Niet
  -- `current_date`: die is UTC, en dan verschilt de grens per woonplaats.
  v_vandaag := eigenaarsdatum(v_uid);

  -- ⚠️ Een ontbrekend profiel is hier **weigeren** en niet doorlaten. Bij
  --    `wikkel_commitments_af()` viel de terugval de milde kant op omdat de
  --    twijfel daar een beloning kostte; hier zou doorlaten de grens hieronder
  --    uitschakelen, en dat is de kant die geld kost.
  if v_vandaag is null then
    return jsonb_build_object('ok', false, 'reason', 'geen_profiel');
  end if;

  -- ---------------------------------------------------------------------
  -- De grendel, en dit is het deel dat ertoe doet
  -- ---------------------------------------------------------------------
  --
  -- ⚠️ **Een RPC die een cliënt-berekende datum aanneemt, is een route naar een
  --    weggepoetste week.** Zonder deze toets kon je een `todo` die op het punt
  --    staat gemist te worden naar de huidige cyclus schuiven, en dan komt het
  --    minpunt nooit. Dat is dezelfde klasse als de vier routes die 0043 t/m
  --    0046 hebben dichtgezet.
  --
  -- ⚠️ **De toets is een datumbereik en geen weekberekening**, en dat is met
  --    opzet: zo ontstaat er geen tweede opvatting van "welke week is het" in
  --    SQL. Beide cycli moeten vandáág bevatten. Daarmee is het legitieme geval
  --    precies gekarakteriseerd — je verhuist van de cyclus waar je nú in zit
  --    naar de cyclus waar je onder de nieuwe dag nú in zit — en een `todo` uit
  --    een écht voorbije week haalt hem nooit.
  if v_vandaag < p_oude_start or v_vandaag >= p_oude_start + 7
     or v_vandaag < p_nieuwe_start or v_vandaag >= p_nieuwe_start + 7 then
    return jsonb_build_object('ok', false, 'reason', 'cyclus_bevat_vandaag_niet');
  end if;

  -- ---------------------------------------------------------------------
  -- De tweede grendel: een cyclus begint op de week-startdag — QS8-357
  -- ---------------------------------------------------------------------
  --
  -- ⚠️⚠️ **De venstertoets hierboven zegt niets over de dag waarop een cyclus
  --    begint**, en dat is precies wat 0198 als invariant vestigt. Die migratie
  --    doet dat met een -trigger op `weekly_goals`, en deze
  --    functie schrijft met een `update` — waar die trigger niet vuurt.
  --
  -- 📏 Gemeten vóór deze reparatie: `zet_week_startdag(4, <maandag>, <dinsdag>)`
  --    gaf `{ok: true, verzet: 1}` en zette `cycle_start_date` op een dinsdag,
  --    terwijl `week_start_day` op donderdag kwam te staan. Beide datums lagen
  --    binnen het venster, dus de toets hierboven zag er niets van.
  --
  -- ⚠️ **De vorm is die van `weekdoel_cyclus_klopt()`**, met opzet:
  --    `extract(dow from ...)::smallint`. Een tweede opvatting van "welke dag is
  --    dit" in SQL is precies wat correctheidsregel 7 verbiedt.
  if extract(dow from p_nieuwe_start)::smallint <> p_dag then
    return jsonb_build_object('ok', false, 'reason', 'cyclus_valt_niet_op_startdag');
  end if;

  -- ⚠️ **En de óude cyclus tegen de óude dag.** Zonder deze toets verhuist de
  --    RPC een rij die zelf al scheef stond: de uitkomst is dan recht, maar de
  --    selectie (`where w.cycle_start_date = p_oude_start`) niet — en dan
  --    verplaatst hij een weekdoel dat helemaal niet in de lopende cyclus hoorde.
  --
  -- ⚠️ Dit moet vóór de `update profiles` staan. Erna is `week_start_day` al de
  --    níeuwe dag en toetst deze regel zichzelf.
  -- ⚠️⚠️ **`for update`, en dat is geen overdaad — het is de reparatie van een
  --    gemeten race.** Zonder rijvergrendeling lezen twee gelijktijdige
  --    aanroepen dezelfde oude dag, komen ze allebei door beide toetsen heen, en
  --    schrijven ze daarna in willekeurige volgorde. 📏 Nagemeten met twaalf keer
  --    twee parallelle verzoeken: **elf keer** eindigde het met
  --    `week_start_day` ≠ `dow(cycle_start_date)` — precies de toestand die deze
  --    migratie zegt te sluiten.
  --
  --    Met de vergrendeling leest de tweede aanroeper de níeuwe dag en wordt hij
  --    correct geweigerd met `oude_cyclus_valt_niet_op_startdag`.
  --
  -- ⚠️ De race bestond al vóór deze migratie. Hij staat hier omdat dít de
  --    migratie is die beweert dat het gat dicht is, en een bewering die maar
  --    voor één verzoek tegelijk geldt, is geen grendel.
  select p.week_start_day into v_oude_dag
    from profiles p where p.id = v_uid
     for update;

  -- ⚠️ QS8-759 (0313): **een lopende weekbelofte houdt de startdag vast.** De
  --    startdag verschuift de lopende cyclus, en de week van de belofte is
  --    bevroren op de oude: weekdoelen zouden dan buiten haar periode vallen en
  --    de beslissing ziet ze niet meer. Zelfde vorm als `straf_staat_open` bij
  --    `zet_streefdatum()` (0184). Ná de `for update` hierboven, zodat de
  --    insertgrendel van x.3 (die `week_start_day` leest) hier niet langs kan.
  if exists (
    select 1
      from commitments c
      join goals g on g.id = c.goal_id
     where g.owner_id = v_uid
       and c.type = 'penalty'
       and c.status = 'set'
       and c.periode_start is not null
  ) then
    return jsonb_build_object('ok', false, 'reason', 'weekbelofte_loopt');
  end if;

  -- ⚠️ `week_start_day` is `not null` met default 1, en een ontbrekend profiel is
  --    hierboven al afgevangen op `v_vandaag`. Deze `is not null` kán vandaag dus
  --    niet vuren; hij staat er defensief, en dat is met zoveel woorden gezegd in
  --    plaats van dat de tekst gedrag beschrijft dat niet bestaat.
  if v_oude_dag is not null
     and extract(dow from p_oude_start)::smallint <> v_oude_dag then
    return jsonb_build_object('ok', false, 'reason', 'oude_cyclus_valt_niet_op_startdag');
  end if;

  update profiles set week_start_day = p_dag where id = v_uid;

  -- ⚠️ Alleen als er iets te verhuizen valt. Bij gelijke data (de onboarding
  --    zet zijn dag terwijl er nog geen weekdoel bestaat) is dit een no-op, en
  --    dan hoort er geen lege `update` te draaien die `updated_at` aanraakt.
  if p_nieuwe_start <> p_oude_start then
    -- ---------------------------------------------------------------------
    -- De adempauze verhuist mee — QS8-978 (0392)
    -- ---------------------------------------------------------------------
    --
    -- Lopend én gepland (besluit Quinten 23-12-2026). Geen weekberekening: alles
    -- telt in stappen van 7 vanaf `p_oude_start`, die `shared/time` uitrekende.
    --
    -- ⚠️ Vóór de weekdoelen hieronder: `v_blijft` moet nog kunnen zien welke
    --    weekdoelen níet verhuizen. En in twee fasen (eerst alle oude rijen weg
    --    of korter, dan pas de nieuwe erin), anders botst een nieuwe rij met een
    --    oude die nog aan de beurt moet komen.
    for v_pauze in
      select b.* from breathers b
       where b.user_id = v_uid and b.ends_cycle >= p_oude_start
       order by b.starts_cycle, b.id
         for update
    loop
      -- De eerste en de laatste week vanaf de lopende die deze pauze dekt.
      v_eerste  := p_oude_start
                   + 7 * ceil(greatest(v_pauze.starts_cycle - p_oude_start, 0) / 7.0)::integer;
      v_laatste := p_oude_start + 7 * ((v_pauze.ends_cycle - p_oude_start) / 7);
      continue when v_laatste < v_eerste;

      -- Wat op de oude datums gedekt moet blijven: de weken vóór de lopende, en
      -- elk open weekdoel dat hieronder niet meeverhuist (`pending` of `cancelled`).
      -- ⚠️ Ook een van vóór de lopende week: na een eerdere wissel staat die naast het
      -- raster, en `p_oude_start - 7` dekt hem dan niet.
      select max(d) into v_blijft from (
        select p_oude_start - 7 as d where v_pauze.starts_cycle < p_oude_start
        union all
        select w.cycle_start_date from weekly_goals w
         where w.goal_id = v_pauze.goal_id
           and w.cycle_start_date between v_pauze.starts_cycle and v_pauze.ends_cycle
           and w.status in ('todo', 'pending', 'cancelled')
           and not (w.status = 'todo' and w.cycle_start_date in (p_oude_start, p_oude_start + 7))
           -- Valt hij binnen de verhuisde pauze, dan is er geen rest nodig.
           and w.cycle_start_date not between v_eerste + v_delta and v_laatste + v_delta
      ) resten;

      if v_blijft is null then
        delete from breathers where id = v_pauze.id;
      else
        -- Naar boven afgerond op het raster van de rij zelf (`breathers_hele_cycli`).
        update breathers
           set ends_cycle = starts_cycle + 7 * ceil(greatest(v_blijft - starts_cycle, 0) / 7.0)::integer
         where id = v_pauze.id;
        v_pauze.id := gen_random_uuid();
      end if;

      -- ⚠️ `announced_at` gaat ongewijzigd mee: het scherm leidt er "Achteraf
      --    ingesteld" uit af, en deze pauze is niet nu pas ingesteld.
      v_pauze.starts_cycle := v_eerste + v_delta;
      v_pauze.ends_cycle   := v_laatste + v_delta;
      v_nieuwe := v_nieuwe || v_pauze;
    end loop;

    -- ⚠️ De botsing ontstaat bij heen en terug verzetten in dezelfde week: de
    --    rest op de oude datums begint dan op dezelfde dag. De langste wint.
    foreach v_pauze in array v_nieuwe loop
      insert into breathers (id, user_id, goal_id, starts_cycle, ends_cycle, announced_at)
      values (v_pauze.id, v_pauze.user_id, v_pauze.goal_id,
              v_pauze.starts_cycle, v_pauze.ends_cycle, v_pauze.announced_at)
      on conflict (user_id, goal_id, starts_cycle) do update
        set ends_cycle = greatest(breathers.ends_cycle, excluded.ends_cycle);
    end loop;

    -- ⚠️ De lopende week én de volgende (QS8-1009, 0405), elk naar haar eigen nieuwe
    --    week: evenveel dagen verder, dus nooit twee weken op een hoop. Verder dan de
    --    volgende week bestaat niet (`weekdoel_cyclus_klopt()`, 0198). ⚠️ Deze twee
    --    datums horen gelijk te zijn aan die in `v_blijft` hierboven.
    update weekly_goals w
       set cycle_start_date = w.cycle_start_date + v_delta
      from goals g
     where g.id = w.goal_id
       and g.owner_id = v_uid
       and w.cycle_start_date in (p_oude_start, p_oude_start + 7)
       -- Alleen `todo`. De reden per status staat in de kop van 0139.
       and w.status = 'todo';

    get diagnostics v_verzet = row_count;

    -- Het merkteken "in deze week is al een stap gestart" schuift mee (QS8-1010, 0406).
    -- ⚠️ Ongeacht wat er met die stap gebeurde: ook na indienen, goedkeuren of weggooien
    --    komt de volgende pas in de volgende week (besluit Quinten 23-12-2026).
    -- ⚠️ De `not exists` is er voor merktekens die vóór 0406 zijn blijven staan: ligt
    --    er al een op de nieuwe datum, dan is die week al gemerkt, en botsen op
    --    `weekly_plan_steps_een_per_cyclus` zou het hele verzetten laten mislukken.
    update weekly_plan_steps s
       set activated_cycle = s.activated_cycle + v_delta
      from goals g
     where g.id = s.goal_id
       and g.owner_id = v_uid
       and s.activated_cycle in (p_oude_start, p_oude_start + 7)
       and not exists (
         select 1 from weekly_plan_steps ander
          where ander.goal_id = s.goal_id
            and ander.activated_cycle = s.activated_cycle + v_delta
       );
  end if;

  return jsonb_build_object('ok', true, 'verzet', v_verzet);
end;
$function$;

revoke all on function public.zet_week_startdag(smallint, date, date) from public, anon, authenticated;
grant execute on function public.zet_week_startdag(smallint, date, date) to authenticated;


comment on function public.zet_week_startdag(smallint, date, date) is
  'Verzet je week-startdag en verhuist de todo-weekdoelen van de lopende en de volgende cyclus mee (QS8-138, QS8-1009), '
  'net als een lopende of geplande adempauze (QS8-978) en het merkteken van een gestarte weekplanstap (QS8-1010). Weigert als de cycli vandaag niet bevatten, als een datum niet '
  'op zijn startdag valt, of zolang een weekbelofte loopt.';

CREATE OR REPLACE FUNCTION public.weekplanstap_naar_weekdoel(p_step_id uuid, p_cycle_start_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
set search_path = public, pg_temp
AS $function$
declare
  stap  weekly_plan_steps%rowtype;
  nieuw weekly_goals%rowtype;
  v_startdag smallint;
begin
  if p_cycle_start_date is null then
    return jsonb_build_object('ok', false, 'reason', 'ongeldige_cyclus');
  end if;

  -- ⚠️ QS8-1010 (0406): de sloten in deze volgorde, doel, profiel, stap. Het doel vóór het
  --    profiel zoals `bevries_belofteperiode()`, het profiel vóór de stap zoals
  --    `zet_week_startdag()`. Andersom wachten twee handelingen op elkaar (40P01).
  perform 1 from goals g
    where g.id = (select s.goal_id from weekly_plan_steps s where s.id = p_step_id)
      for no key update;

  select p.week_start_day into v_startdag
    from weekly_plan_steps s
    join goals g on g.id = s.goal_id
    join profiles p on p.id = g.owner_id
   where s.id = p_step_id
     for share of p;

  -- ⚠️ `for update` en niet een kale select. Twee rollover-rondes die elkaar
  --    overlappen — en die overlappen, want de job draait elk uur en kan
  --    uitlopen — lezen anders allebei dezelfde onverbruikte stap. De unieke
  --    index vangt dat alsnog, maar dan als een storingsmelding in het log in
  --    plaats van als een nette `al_geactiveerd`.
  select * into stap
  from weekly_plan_steps
  where id = p_step_id
  for update;

  if stap.id is null then
    return jsonb_build_object('ok', false, 'reason', 'onbekend');
  end if;

  if stap.activated_cycle is not null then
    return jsonb_build_object('ok', false, 'reason', 'al_verbruikt');
  end if;

  -- Een ronde die het profiel las vlak vóór het verzetten, stuurt nog de oude week mee.
  -- Het merkteken is dan al verhuisd, dus `al_geactiveerd` hieronder ziet niets.
  if extract(dow from p_cycle_start_date)::smallint is distinct from v_startdag then
    return jsonb_build_object('ok', false, 'reason', 'ongeldige_cyclus');
  end if;

  -- De grendel uit de kop, hier als vraag in plaats van als botsing. Twee
  -- stappen van hetzelfde doel in dezelfde cyclus is precies wat dit hele
  -- ontwerp voorkomt.
  if exists (
    select 1 from weekly_plan_steps
    where goal_id = stap.goal_id and activated_cycle = p_cycle_start_date
  ) then
    return jsonb_build_object('ok', false, 'reason', 'al_geactiveerd');
  end if;

  -- ⚠️ Alleen voor een lopend doel. Een gearchiveerd of afgerond doel dat nog
  --    een plan heeft liggen, zou anders elke week een weekdoel krijgen dat de
  --    eigenaar nooit gevraagd heeft — en dat kost hem een minpunt zodra de week
  --    verstrijkt.
  if not exists (
    select 1 from goals g where g.id = stap.goal_id and g.status = 'active'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'doel_niet_actief');
  end if;

  insert into weekly_goals (
    goal_id, milestone_id, title, floor_text, ceiling_text,
    -- QS8-990 (0390), in de batch erbij: een stap draagt zijn eigen dagen.
    floor_days, ceiling_days,
    cycle_start_date, ai_generated
  )
  values (
    stap.goal_id, stap.milestone_id, stap.title, stap.floor_text, stap.ceiling_text,
    stap.floor_days, stap.ceiling_days,
    p_cycle_start_date, stap.ai_generated
  )
  returning * into nieuw;

  update weekly_plan_steps
     set weekly_goal_id  = nieuw.id,
         activated_cycle = p_cycle_start_date
   where id = stap.id;

  return jsonb_build_object('ok', true, 'weekdoel', to_jsonb(nieuw));
end;
$function$;

revoke all on function public.weekplanstap_naar_weekdoel(uuid, date)
  from public, anon, authenticated, service_role;
