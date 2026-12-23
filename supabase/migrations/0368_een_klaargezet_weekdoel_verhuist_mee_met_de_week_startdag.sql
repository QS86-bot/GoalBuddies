-- 0368_een_klaargezet_weekdoel_verhuist_mee_met_de_week_startdag.sql — een open weekdoel dat al voor volgende week
-- klaarstaat, verhuist mee als je je week-startdag verzet (QS8-1009, besluit Quinten 23-12-2026).
--
-- ROLLBACK-PAD:
--   Speel het lichaam van `zet_week_startdag(smallint, date, date)` uit 0367
--   opnieuw af (`create or replace`, plus de revoke en grant eronder). Weekdoelen die
--   al meeverhuisd zijn blijven op hun nieuwe datum staan en blijven geldig.
--
-- 📏 Gemeten vóór deze migratie, op alle 42 wissels van startdag: het weekdoel bleef 42 keer op de oude weekdag
--    staan, viel buiten elke week die Vandaag opvraagt, en werd daarna `missed`: een minpunt en een gebroken reeks.
--
-- Alleen `zet_week_startdag()` verandert, op twee plekken (`v_blijft` en de `update` van `weekly_goals`); de rest van
-- het lichaam is woordelijk dat van 0367. Uitleg en grenzen in
-- `docs/decisions/2026-12-23-een-klaargezet-weekdoel-verhuist-mee-met-je-startdag.md`.
--
-- Deze regels uit 0367 gaan bewust weg; ze kenden alleen de lopende week:
-- laat bewust vallen: -- elk open weekdoel dat hieronder niet meeverhuist (`pending`, `cancelled`,
-- laat bewust vallen: -- of al klaargezet voor volgende week). ⚠️ Ook een van vóór de lopende week:
-- laat bewust vallen: -- na een eerdere wissel staat die naast het raster, en `p_oude_start - 7` dekt
-- laat bewust vallen: -- hem dan niet.
-- laat bewust vallen: and not (w.status = 'todo' and w.cycle_start_date = p_oude_start)
-- laat bewust vallen: set cycle_start_date = p_nieuwe_start
-- laat bewust vallen: and w.cycle_start_date = p_oude_start
-- laat bewust vallen: -- Alleen `todo`. Zie de kop voor de reden per status.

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
    -- De adempauze verhuist mee — QS8-978 (0367)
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

    -- ⚠️ De lopende week én de volgende (QS8-1009, 0368), elk naar haar eigen nieuwe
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
  end if;

  return jsonb_build_object('ok', true, 'verzet', v_verzet);
end;
$function$;

revoke all on function public.zet_week_startdag(smallint, date, date) from public, anon, authenticated;
grant execute on function public.zet_week_startdag(smallint, date, date) to authenticated;


comment on function public.zet_week_startdag(smallint, date, date) is
  'Verzet je week-startdag en verhuist de todo-weekdoelen van de lopende en de volgende cyclus mee (QS8-138, QS8-1009), '
  'net als een lopende of geplande adempauze (QS8-978). Weigert als de cycli vandaag niet bevatten, als een datum niet '
  'op zijn startdag valt, of zolang een weekbelofte loopt.';
