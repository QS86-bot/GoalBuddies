-- 0391_een_week_telt_haar_dagen_ook_zonder_plafond.sql — een vloer in dagen zonder plafond wordt op de vloer beoordeeld (QS8-991)
--
-- ROLLBACK-PAD, in deze volgorde:
--   Zet `niveau_uit_dagen()` terug naar de vorige versie (0140 §7, of die van QS8-983 als die geland is),
--   `recalc_goal_max_points()` naar 0002 §5 en `weekplanstap_heeft_dagen()` naar 0367 §2 (create or replace).
--   Zet `herbereken_risico()` terug naar 0163.
--   Zet de trigger `weekly_goals_recalc_max_points` terug naar `update of points_ceiling, status, goal_id`.
--   Zet de CHECK `weekly_plan_steps_dagen_geordend` terug naar 0367 §1.
--   ⚠️ Die laatste stap faalt zolang er planstappen met een vloer zonder plafond zijn. Laat `weekly_goals_dagen_geordend`
--      staan: de vorm uit 0140 is ruimer en liet ook vloer 99 door.
--   ⚠️ Met de oude `niveau_uit_dagen()` is elke week met vloer zonder plafond weer +2 waard zonder afvinking.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 23-12-2026 met echte JWT's: een week met vloer 3 en een leeg plafond kwam door de CHECK van 0140, want
-- `null between 1 and 7` is NULL en een CHECK keurt NULL goed. `niveau_uit_dagen()` keek alleen naar het plafond en
-- deed dus niets: nul dagen afvinken, plafond claimen, goedkeuren, +2. Vloer 99 kwam er ook door. Op productie stonden
-- die dag nul zulke rijen.
--
-- Besluit Quinten, 23-12-2026: zo'n week mág, en wordt op de vloer beoordeeld. Onder de vloer valt er niets in te
-- dienen, vanaf de vloer is het `floor` (+1), en het plafond is niet te halen. Ook in het weekplan.
-- Uitleg in docs/decisions/2026-12-23-een-vloer-zonder-plafond.md.
--
-- ⚠️ **Eerst deze migratie, dan de webversie.** Andersom biedt het formulier de keuze aan terwijl de database nog +2
--    geeft zonder afvinking.
--
-- Idempotent: `drop … if exists`, `create or replace`.
--
-- Laat bewust vallen: if w.ceiling_days is null then
-- Laat bewust vallen: new.achieved_level := case when gehaald >= w.ceiling_days then 'ceiling' else 'floor' end;
-- Laat bewust vallen: select sum(w.points_ceiling)
-- Laat bewust vallen: if new.ceiling_days is not null then return new; end if;
-- Laat bewust vallen: hint = 'Vul ceiling_days (en eventueel floor_days); zie 0367.';
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. De CHECK zegt nu wat hij toelaat
-- ---------------------------------------------------------------------------
--
-- ⚠️ Elk veld apart en zonder een vergelijking met NULL die per ongeluk goedkeurt. De derde regel is pas aan de beurt
--    als beide gevuld zijn.

alter table public.weekly_goals drop constraint if exists weekly_goals_dagen_geordend;
alter table public.weekly_goals add constraint weekly_goals_dagen_geordend check (
  (floor_days is null or floor_days between 1 and 7)
  and (ceiling_days is null or ceiling_days between 1 and 7)
  and (floor_days is null or ceiling_days is null or floor_days <= ceiling_days)
);

alter table public.weekly_plan_steps drop constraint if exists weekly_plan_steps_dagen_geordend;
alter table public.weekly_plan_steps add constraint weekly_plan_steps_dagen_geordend check (
  (floor_days is null or floor_days between 1 and 7)
  and (ceiling_days is null or ceiling_days between 1 and 7)
  and (floor_days is null or ceiling_days is null or floor_days <= ceiling_days)
);

comment on column public.weekly_goals.ceiling_days is
  'Het aantal dagen dat deze week op zijn best oplevert. NULL met een gevulde floor_days: een week zonder plafond, die '
  'op de vloer wordt beoordeeld (QS8-991). Allebei NULL: een gewoon weekdoel dat op tekst wordt beoordeeld.';
comment on column public.weekly_goals.floor_days is
  'Vanaf hoeveel dagen deze week telt. Mag zonder ceiling_days bestaan (QS8-991).';
comment on column public.weekly_plan_steps.ceiling_days is
  'Op hoeveel dagen de eigenaar mikt in deze geplande week. Gaat ongewijzigd mee naar weekly_goals. Op een ritme-doel '
  'is deze of floor_days verplicht (QS8-990, QS8-991).';
comment on column public.weekly_plan_steps.floor_days is
  'De vloer in dagen van deze geplande week. Mag zonder ceiling_days bestaan (QS8-991).';

-- ---------------------------------------------------------------------------
-- 2. Het niveau komt uit de dagen, ook zonder plafond
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **QS8-983 herdefinieert deze functie ook**, en git ziet daar geen conflict. Die laat haar zwijgen tegen wie niet
--    de eigenaar is: een before-trigger antwoordt vóór de policy, en "2 van de 3 dagen" is fijnmazige tegenslag van een
--    ander (domeinregel 7). Die toets staat hier daarom ook in, zodat deze versie het lek niet heropent. Landt QS8-983
--    ná deze migratie, dan moet dát lichaam de regel over een leeg plafond overnemen; `tests/rls/vloer-zonder-plafond.test.ts`
--    wordt anders rood.
--
-- ⚠️ De toets staat bij elke `raise` en niet bovenaan: deze trigger vult ook `achieved_level`, en dat moet ook gebeuren
--    als er met verhoogde rechten onder andermans sessie geschreven wordt.

create or replace function public.niveau_uit_dagen()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  w          weekly_goals%rowtype;
  gehaald    integer;
  ondergrens integer;
  v_ander    boolean;
begin
  select * into w from weekly_goals where id = new.weekly_goal_id;

  -- Er is een sessie, en het weekdoel is niet van die gebruiker of bestaat niet.
  v_ander := (select auth.uid()) is not null
    and not exists (
      select 1 from goals g where g.id = w.goal_id and g.owner_id = (select auth.uid())
    );

  if w.id is null then
    if v_ander then return new; end if;
    raise exception 'Weekdoel % bestaat niet', new.weekly_goal_id;
  end if;

  -- Een gewoon weekdoel: niets aan de hand, de gebruiker kiest zelf.
  if w.floor_days is null and w.ceiling_days is null then
    return new;
  end if;

  select count(*)::integer into gehaald
  from day_checkins d
  where d.weekly_goal_id = new.weekly_goal_id;

  -- ⚠️ Zonder vloer is het plafond de ondergrens. Dat is geen strengheid maar
  -- wat "geen vloer" betekent: er is één niveau, en dat haal je of niet.
  ondergrens := coalesce(w.floor_days, w.ceiling_days);

  if gehaald < ondergrens then
    if v_ander then return new; end if;
    raise exception
      'Deze week staat op % van de % dagen en haalt de vloer niet',
      gehaald, ondergrens
      using errcode = 'check_violation';
  end if;

  -- ⚠️ Zonder plafond is `gehaald >= null` NULL en valt `case` op `else`. Dat staat hier met zoveel woorden, want een
  --    vergelijking met NULL die toevallig goed uitvalt, is de fout waar deze migratie voor bestaat.
  new.achieved_level := case
    when w.ceiling_days is not null and gehaald >= w.ceiling_days then 'ceiling'
    else 'floor'
  end;

  return new;
end;
$$;

comment on function public.niveau_uit_dagen() is
  'Telt een week dagen (floor_days of ceiling_days gevuld), dan komt achieved_level uit het aantal afgevinkte dagen en '
  'niet uit het formulier. Onder de vloer wordt geweigerd. Zonder plafond is floor het hoogste niveau (QS8-991). '
  'Zwijgt tegen wie niet de eigenaar is: dan weigert de policy.';

revoke all on function public.niveau_uit_dagen() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Het puntenplafond van het doel telt wat er te halen valt
-- ---------------------------------------------------------------------------
--
-- Domeinregel 10: het plafond van een doel is de som van wat zijn weken op hun best opleveren. Een week zonder plafond
-- in dagen levert op haar best `points_floor` op.

create or replace function public.recalc_goal_max_points()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  target uuid := coalesce(new.goal_id, old.goal_id);
begin
  update goals g
  set max_points = coalesce((
    select sum(
      case when w.floor_days is not null and w.ceiling_days is null then w.points_floor else w.points_ceiling end
    )
    from weekly_goals w
    where w.goal_id = target
      and w.status <> 'excused'
  ), 0)
  where g.id = target;

  return coalesce(new, old);
end;
$$;

revoke all on function public.recalc_goal_max_points() from public, anon, authenticated;

drop trigger if exists weekly_goals_recalc_max_points on public.weekly_goals;
create trigger weekly_goals_recalc_max_points
  after insert or update of points_ceiling, points_floor, floor_days, ceiling_days, status, goal_id or delete
  on public.weekly_goals
  for each row execute function public.recalc_goal_max_points();

-- ---------------------------------------------------------------------------
-- 4. Een planstap op een ritme-doel heeft een vloer óf een plafond
-- ---------------------------------------------------------------------------
--
-- Woordelijk 0367 §2; alleen de eerste regel is anders.

create or replace function public.weekplanstap_heeft_dagen()
  returns trigger
  language plpgsql
  security invoker
  set search_path = public, pg_temp
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_eigenaar uuid;
  v_ritme    text;
begin
  if new.floor_days is not null or new.ceiling_days is not null then return new; end if;

  select g.owner_id, g.ritme into v_eigenaar, v_ritme
  from goals g
  where g.id = new.goal_id;

  if v_uid is not null and v_eigenaar is distinct from v_uid then return new; end if;

  -- ⚠️ De client herkent deze zin (`meldingZonderDagen()` in `src/modules/goals/weekplan-schemas.ts`).
  if v_ritme is not null and v_ritme <> 'weekly' then
    raise exception 'Een planstap op een ritme-doel heeft dagen nodig'
      using errcode = 'check_violation',
            hint = 'Vul floor_days of ceiling_days; zie 0391.';
  end if;

  return new;
end;
$$;

comment on function public.weekplanstap_heeft_dagen() is
  'Weigert een planstap zonder floor_days én zonder ceiling_days op een doel met ritme times_per_week of daily '
  '(QS8-990, QS8-991). Zwijgt als de invoerder niet de eigenaar is: dan weigert de policy.';

revoke all on function public.weekplanstap_heeft_dagen() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. De Risico-radar ziet een gehaalde week zonder plafond niet als "alleen de vloer"
-- ---------------------------------------------------------------------------
--
-- 📏 Vier gehaalde weken met vloer 3 en zonder plafond gaven `at_risk`, met de tekst "Alleen schuift je plafond zo wel
-- steeds verder weg". Die gebruiker heeft geen plafond. Besluit Quinten, 23-12-2026 (R1): zo'n week telt daar niet mee.
--
-- Woordelijk 0163; alleen de `having` van de vloerteller heeft een voorwaarde erbij.

CREATE OR REPLACE FUNCTION public.herbereken_risico(p_goal_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  -- De drempels, met naam en op één plek.
  -- Een doel loopt "achter" zodra je meer dan anderhalf keer je recente tempo
  -- nodig hebt; "oppassen" zodra je er überhaupt bovenuit moet.
  c_achterstand_factor  constant numeric := 1.5;
  c_venster             constant integer := 4;   -- cycli waarover het tempo telt
  c_vloer_aandeel       constant numeric := 0.75; -- structureel alleen de vloer
  c_min_geschiedenis    constant integer := 3;   -- minder is geen patroon

  v_doel            record;
  v_vandaag         date;
  v_weken_over      integer;
  v_open_mijlpalen  integer;
  v_afgerond        integer;
  v_venster_start   date;
  v_recent_totaal   integer;
  v_recent_goed     integer;
  v_recent_vloer    integer;
  v_recent_deels    integer;
  v_gehaalde_cycli  date[];
  v_tempo           numeric;
  v_benodigd        numeric;
  v_vloerdeel       numeric;
  v_stand           text;
  v_reden           jsonb;
begin
  select g.id, g.owner_id, g.target_date, g.status
    into v_doel
    from goals g
   where g.id = p_goal_id;

  if v_doel.id is null then
    return null;
  end if;

  -- Een gearchiveerd of afgerond doel heeft geen risico meer. De rij blijft
  -- staan met 'on_track' in plaats van te verdwijnen: een ontbrekende rij zou
  -- straks "nog niet berekend" moeten betekenen, en dat verschil wil je niet
  -- hoeven raden (zie de valkuil over lege tabellen).
  if v_doel.status <> 'active' then
    insert into goal_risk (goal_id, status, reason, computed_at)
    values (p_goal_id, 'on_track', jsonb_build_object('reden', 'niet_actief'), now())
    on conflict (goal_id) do update
      set status = excluded.status, reason = excluded.reason, computed_at = excluded.computed_at;
    return 'on_track';
  end if;

  -- ⚠️ **"Vandaag" is hier de dag van de éigenaar en niet die van de server.**
  --    Dit is een privéberekening over één mens (`goal_risk` is sinds 0050
  --    eigenaar-only), en dan is "vandaag" per domeinregel 1 zijn kalender.
  --    `eigenaarsdatum()` staat er sinds 0134 voor precies dit doel.
  --
  -- ⚠️ **De coalesce is de terugval en niet de grens**, net als in
  --    `wikkel_commitments_af`. Hij is vandaag onbereikbaar — `goals.owner_id`
  --    is NOT NULL en cascadeert op `profiles`, dus bij een doel dat bestaat
  --    bestaat het profiel — maar hij draagt wél gewicht als die foreign key ooit
  --    verandert. Gemeten: `greatest(0, null)` is in Postgres `0` en niet null,
  --    dus een null-datum zou hier stil `v_weken_over = 0` opleveren, en dat is
  --    met openstaande mijlpalen meteen `unreachable` — het hárdste oordeel dat
  --    deze functie kent, uitgesproken op een ontbrekend profiel.
  v_vandaag := coalesce(eigenaarsdatum(v_doel.owner_id), current_date);

  v_weken_over := greatest(0, floor((v_doel.target_date - v_vandaag) / 7.0)::integer);

  select count(*) filter (where m.status = 'todo'),
         count(*) filter (where m.status = 'done')
    into v_open_mijlpalen, v_afgerond
    from milestones m
   where m.goal_id = p_goal_id and m.status <> 'dropped';

  -- Het tempo over de laatste vier cycli. `cycle_start_date` is de sleutel, want
  -- een cyclus kan meer dan één weekdoel bevatten.
  v_venster_start := v_vandaag - (c_venster * 7);

  -- ⚠️ **`+ 6 <` en niet `<`, en dat is de correctie van 0157.** Een cyclus loopt
  --    van `cycle_start_date` tot en met `+ 6` — die vorm staat als grendel in
  --    `afvinking_binnen_de_cyclus()`. `cycle_start_date < v_vandaag` betekent
  --    dus niet "de cyclus is afgelopen" maar "de cyclus is niet vandáág
  --    begonnen", en dat dekt één dag van de zeven.
  --
  --    Gemeten wat dat kostte: drie weken op het plafond met het weekdoel van
  --    déze week nog op `todo` gaf `tempo = 0.75` en `at_risk` zodra de week
  --    één of meer dagen geleden begon — en `tempo = 1.00` met `on_track` als
  --    hij vandaag begon. Een lopende week telde in de noemer terwijl hij nog
  --    niet goedgekeurd kán zijn.
  --
  --    Met deze grens vallen precies de cyclusstarts op `-28`, `-21`, `-14` en
  --    `-7` in het venster: vier afgesloten cycli, en `c_venster` betekent
  --    eindelijk wat hij belooft.
  -- ⚠️ **De noemer telt alleen cycli die een óórdeel gekregen hebben**, en dat is
  --    de reparatie van 0159. Hij telde élke status, dus ook `excused`
  --    (adempauze, weekpas), `cancelled` (je hebt de week zelf afgesloten) en
  --    `carried` (het weekdoel is naar een latere cyclus verplaatst en staat
  --    dáár als nieuwe rij). Die drie zaten wél in de noemer en niet in de
  --    teller, en drukten het tempo precies zo hard als een gemiste week.
  --
  --    Gemeten — drie plafondweken plus één vierde afgesloten cyclus:
  --
  --      vierde cyclus = geen      -> on_track  (tempo 1.00)
  --      vierde cyclus = excused   -> at_risk   (tempo 0.75)
  --      vierde cyclus = cancelled -> at_risk   (tempo 0.75)
  --      vierde cyclus = carried   -> at_risk   (tempo 0.75)
  --      vierde cyclus = missed    -> at_risk   (tempo 0.75)
  --
  -- ⚠️ **De lijst komt niet uit een oordeel maar uit het puntenmodel.** Gemeten
  --    over het hele schema en de Edge Functions: alléén `missed` levert een
  --    `cycle_missed`-boeking op (`rollover/index.ts` zet daar de status en het
  --    minpunt in één handeling). De andere drie boeken niets. De Risico-radar
  --    was het enige onderdeel dat een adempauze als een gemiste week behandelde,
  --    terwijl domeinregel 10 hem op `0` zet.
  --
  -- ⚠️ **Eén oordeel per cyclus, en dát is de correctie van 0163.** Beide helften
  --    telden `count(distinct w.cycle_start_date)` over dezelfde rijen met een
  --    ánder filter, en een cyclus met zowel een `approved` als een `missed`
  --    weekdoel valt in béide. Teller en noemer kregen er allebei één bij, dus
  --    `tempo` bleef 1,00 hoeveel weekdoelen je in die week ook miste. Gemeten,
  --    drie afgesloten cycli met telkens één goedgekeurd plafond ernaast:
  --
  --      0 gemiste weekdoelen per cyclus -> on_track  tempo=1.00 bekeken=3 gehaald=3
  --      1 gemist  weekdoel  per cyclus  -> on_track  tempo=1.00 bekeken=3 gehaald=3
  --      5 gemiste weekdoelen per cyclus -> on_track  tempo=1.00 bekeken=3 gehaald=3
  --
  --    De groepering geeft nu één uitslag per cyclus en de twee tellers lezen
  --    diezelfde rij. Een cyclus is gehaald als er geen beoordeeld weekdoel in
  --    staat dat gemist is — `bool_and`, dezelfde vorm en dezelfde eenheid als de
  --    vloerteller hieronder. Welke van de drie lezingen dat is en waarom, staat
  --    in `docs/decisions/2026-09-05-wanneer-is-een-cyclus-gehaald.md`.
  --
  -- ⚠️ **De `coalesce` op de array is verdediging en geen grendel.** Gemeten:
  --    `array_agg(...) filter (...)` is null precies wanneer `count(*) filter
  --    (...)` nul is, en dan is `v_recent_goed = 0` en `v_vloerdeel` sowieso
  --    null; `= any (null)` en `= any ('{}')` geven allebei nul rijen. Hij weg
  --    halen maakt geen enkele test rood, en dat is terecht — schrijf er dus ook
  --    geen test op die niets bewaakt.
  --
  -- ⚠️ **`v_gehaalde_cycli` is er zodat de vloerteller niet zijn eigen antwoord
  --    op dezelfde vraag hoeft te geven.** Dat is de naad, en die is hier al
  --    tweemaal gescheurd: 0157 (ander venster) en 0162 (andere eenheid). Twee
  --    where-clausules die op elkaar lijken zijn geen gedeelde definitie; deze
  --    array is dat wel.
  select count(*),
         count(*) filter (where b.gehaald),
         count(*) filter (where b.iets),
         coalesce(array_agg(b.cyclus) filter (where b.gehaald), '{}'::date[])
    into v_recent_totaal, v_recent_goed, v_recent_deels, v_gehaalde_cycli
    from (
      select w.cycle_start_date as cyclus,
             bool_and(w.status = 'approved') as gehaald,
             bool_or(w.status = 'approved') as iets
        from weekly_goals w
       where w.goal_id = p_goal_id
         and w.status in ('approved', 'missed')
         and w.cycle_start_date >= v_venster_start
         and w.cycle_start_date + 6 < v_vandaag
       group by w.cycle_start_date
    ) b;

  -- Structureel alleen de vloer halen is een vroeg signaal, en het is er een dat
  -- je alléén ziet als je ernaar kijkt: de weken tellen gewoon mee, de reeks
  -- loopt door, en toch schuift het plafond steeds verder weg.
  -- ⚠️ **Teller en noemer over hetzelfde venster en in dezelfde eenheid.**
  --    Vóór 0157 telde deze query `count(*)` over wéékdoelen en miste hij de
  --    bovengrens `< v_vandaag` die `v_recent_goed` hierboven wél heeft. Twee
  --    fouten van dezelfde soort, allebei één kant op: de lopende cyclus telde
  --    mee in de teller en niet in de noemer, en een cyclus met twee weekdoelen
  --    telde dubbel. `v_vloerdeel` kon daardoor boven 1 uitkomen.
  --
  -- ⚠️ **Het venster staat hier sinds 0163 niet meer.** `= any (v_gehaalde_cycli)`
  --    is niet dezelfde grens nóg een keer opgeschreven, maar de uitslag van de
  --    noemer zelf: de teller kan geen cyclus meer tellen die de noemer niet
  --    telt, en `v_vloerdeel` kan dus niet boven 1 uitkomen — niet omdat de twee
  --    grenzen toevallig gelijk zijn, maar omdat het er één is.
  --
  --    Gemeten wat er zonder deze helft gebeurt: drie cycli met elk een
  --    goedgekeurde vloer náást een gemist weekdoel, plus één cyclus met alleen
  --    een goedgekeurd plafond. Met alleen de noemer gerepareerd geeft dat
  --    `cycli_gehaald = 1` en `vloeraandeel = 3.00` — een verhouding boven 1 in
  --    de onderbouwing die de UI toont. Met deze regel erbij: `vloeraandeel =
  --    0.00`, want geen van die drie cycli is gehaald.
  --
  -- ⚠️ **`bool_and` en niet `exists`, en dát is de correctie van 0162.** Tot hier
  --    vroeg deze query *"bestáát er een vloervoltooiing in deze cyclus"* terwijl
  --    de regel erboven *"structureel alléén de vloer"* belooft. Dat verschil is
  --    onzichtbaar zolang een cyclus precies één weekdoel heeft — en er staat
  --    geen unieke sleutel op `(goal_id, cycle_start_date)`;
  --    `weekly_goals_goal_cycle_idx` is een gewone index.
  --
  --    Gemeten, vier afgesloten cycli met een tempo van 1.00 en tien weken tot de
  --    streefdatum:
  --
  --      alleen vloer   -> at_risk   vloeraandeel 1.00
  --      twee vloeren   -> at_risk   vloeraandeel 1.00   (de reparatie van 0157)
  --      gemengd        -> at_risk   vloeraandeel 1.00   <- deze
  --      alleen plafond -> on_track  vloeraandeel 0.00
  --
  --    "Gemengd" is elke cyclus met twéé weekdoelen, één op het plafond gehaald
  --    en één op de vloer. Vier weken je plafond gehaald, en de radar zegt dat je
  --    structureel op de vloer zit — precies de onterecht zwaardere stand waar de
  --    dossierrij van 20-08 voor waarschuwt.
  --
  -- ⚠️ **De join draagt de `bool_and`.** Elke groep heeft door de join minstens
  --    één rij, dus het aggregaat loopt nooit over een lege verzameling en kan
  --    geen null opleveren. Bij één weekdoel per cyclus is de uitkomst identiek
  --    aan de vorm hierboven; het verschil zit uitsluitend in de gemengde cyclus.
  --
  -- ⚠️ **Maar de join néémt ook rijen weg, en dat hoort erbij te staan.** Een
  --    weekdoel dat `approved` is zonder actieve voltooiing valt stil uit de
  --    `bool_and`, dus "alléén de vloer" is strikt gelezen "alléén de vloer, voor
  --    zover er iets van bekend is". Gemeten: drie cycli met elk een goedgekeurde
  --    vloer plus zo'n weekdoel geven `vloeraandeel = 1.00` en `at_risk`.
  --
  --    Een `left join` repareert dat níet — aggregaten slaan null-invoer over, dus
  --    `bool_and(true, null)` is `true` en de teller komt op hetzelfde uit
  --    (gemeten). Het is bovendien drift en geen bereikbare toestand: `authenticated`
  --    heeft UPDATE alleen op `title`, `ceiling_text`, `floor_text` en
  --    `milestone_id`, dus geen client kan `status` op `approved` zetten. Dát pad
  --    wordt al bewaakt door `weekdoelstatus_afwijkingen()` uit 0096, en dat is de
  --    juiste plek — niet hier.
  --
  -- ⚠️ **Een plafond dat nog op goedkeuring wacht, telt niet als plafond.** Een
  --    cyclus met een goedgekeurde vloer naast een `pending` plafond geldt dus als
  --    "alléén de vloer" (gemeten: `vloeraandeel = 1.00`). Dat is met opzet: de
  --    teller telt dezelfde eenheid als de noemer, en `v_recent_goed` telt
  --    uitsluitend goedgekeurde weken. De prijs staat erbij — een trage buddy
  --    duwt je richting `at_risk` terwijl je je plafond wél aanraakte. De
  --    goedkeuringstermijn is zeven dagen en `keur_vastgelopen_goedkeuringen_goed()`
  --    ruimt de rest op, dus dat venster is smal; wordt het breder, dan is dit de
  --    regel om te herzien.
  select count(*)
    into v_recent_vloer
    from (
      select w.cycle_start_date
        from weekly_goals w
        join completions c on c.weekly_goal_id = w.id and c.superseded_by is null
       where w.goal_id = p_goal_id
         and w.status = 'approved'
         and w.cycle_start_date = any (v_gehaalde_cycli)
       group by w.cycle_start_date
      having bool_and(c.achieved_level = 'floor')
         -- ⚠️ QS8-991: een week met een vloer in dagen en zonder plafond heeft niets hogers te halen. Zo'n week zegt dus
         --    niet "alleen de vloer". Stond er die week ook een weekdoel mét een plafond op de vloer, dan wel.
         and bool_or(w.floor_days is null or w.ceiling_days is not null)
    ) vloercyclus;

  v_tempo := case when v_recent_totaal = 0 then null
                  else v_recent_goed::numeric / v_recent_totaal end;

  v_benodigd := case when v_weken_over = 0 then null
                     else v_open_mijlpalen::numeric / v_weken_over end;

  v_vloerdeel := case when v_recent_goed = 0 then null
                      else v_recent_vloer::numeric / v_recent_goed end;

  -- -----------------------------------------------------------------------
  -- De vier standen, van streng naar mild. De eerste die past, wint.
  -- -----------------------------------------------------------------------

  if v_open_mijlpalen > 0 and v_weken_over = 0 then
    -- De streefdatum is er, en er ligt nog werk. Dit is de enige stand die
    -- geen schatting is maar een feit.
    v_stand := 'unreachable';

  elsif v_open_mijlpalen > v_weken_over then
    -- Zelfs in een perfecte week-per-mijlpaal loopt dit niet af vóór de datum.
    v_stand := 'unreachable';

  elsif v_tempo is null then
    -- ⚠️ Acceptatiecriterium 4: een nieuw doel zonder geschiedenis staat op "op
    --    koers" en niet op "onbekend". Iemand die net begint, hoort geen
    --    waarschuwing te zien over een patroon dat nog niet bestaat.
    v_stand := 'on_track';

  elsif v_recent_totaal >= c_min_geschiedenis
        and v_benodigd is not null
        and v_tempo > 0
        and v_benodigd > v_tempo * c_achterstand_factor then
    v_stand := 'behind';

  elsif v_recent_totaal >= c_min_geschiedenis and v_tempo = 0 then
    -- ⚠️ **`v_tempo = 0` betekende "er is niets afgerond" en dat is sinds 0163
    --    niet meer waar.** Deze tak stond er voor vier cycli op rij waarin
    --    niemand iets goedgekeurd kreeg, en dat was onder de oude noemer
    --    hetzelfde als een tempo van nul. Met "gehaald = élk beoordeeld weekdoel
    --    goedgekeurd" is een tempo van nul óók de stand van iemand die elke week
    --    van alles afvinkt en er telkens één laat liggen.
    --
    --    Gemeten op de nieuwe noemer, vier afgesloten cycli met twee open
    --    mijlpalen en tien weken tot de streefdatum:
    --
    --      5 goedgekeurde plafonds + 1 gemist weekdoel per cyclus -> tempo 0.00
    --      1 goedgekeurde vloer    + 1 gemist weekdoel per cyclus -> tempo 0.00
    --      niets goedgekeurd, alles gemist                        -> tempo 0.00
    --
    --    Alle drie kregen `behind` — de op één na zwaarste stand die dit systeem
    --    kent, met de tekst "geen week afgerond" en het advies je doel kleiner te
    --    maken. De eerste haalde twintig van zijn vierentwintig weekdoelen.
    --
    -- ⚠️ **`v_recent_deels` draagt het verschil, en dat is geen verzachting.**
    --    De strengere noemer blijft precies zoals hij is: geen van deze drie
    --    heeft een hele week afgerond en geen van de drie staat op koers. Wat
    --    hersteld wordt is de vóórwaarde van deze tak — hij is geschreven voor
    --    "er komt niets af", en dat geval bestaat nog steeds en krijgt nog steeds
    --    `behind`. Wie wél elke week iets afrondt, krijgt een waarschuwing en
    --    niet het zwaarste oordeel.
    --
    -- ⚠️ **Domeinregel 8 raakt dit niet, en dat is de moeite van het opschrijven
    --    waard omdat het er wél op lijkt.** De vloer van een weekdoel telt
    --    onverkort: dat weekdoel is `approved`, de reeks loopt door, de
    --    goedkeuring verloopt identiek. Wat hier meetelt is een ánder weekdoel in
    --    dezelfde week dat blééf liggen. De regel gaat over de lat van één
    --    weekdoel, niet over hoeveel weekdoelen je die week nog meer had.
    if v_recent_deels > 0 then
      v_stand := 'at_risk';
    else
      v_stand := case when v_open_mijlpalen > 0 then 'behind' else 'at_risk' end;
    end if;

  elsif v_benodigd is not null and v_tempo > 0 and v_benodigd > v_tempo then
    v_stand := 'at_risk';

  elsif v_recent_goed >= c_min_geschiedenis
        and v_vloerdeel is not null
        and v_vloerdeel >= c_vloer_aandeel then
    v_stand := 'at_risk';

  else
    v_stand := 'on_track';
  end if;

  -- ⚠️ De onderbouwing gaat mee, want de UI moet kunnen tonen wáárom
  --    (acceptatiecriterium 5). Ruwe getallen en geen zinnen: de tekst hoort in
  --    de app, waar hij vertaald en bijgeschaafd kan worden zonder migratie.
  v_reden := jsonb_build_object(
    'weken_over',       v_weken_over,
    'open_mijlpalen',   v_open_mijlpalen,
    'mijlpalen_af',     v_afgerond,
    'cycli_bekeken',    v_recent_totaal,
    'cycli_gehaald',    v_recent_goed,
    'cycli_deels',      v_recent_deels,
    'tempo',            v_tempo,
    'benodigd_tempo',   v_benodigd,
    'vloeraandeel',     v_vloerdeel
  );

  insert into goal_risk (goal_id, status, reason, computed_at)
  values (p_goal_id, v_stand, v_reden, now())
  on conflict (goal_id) do update
    set status = excluded.status, reason = excluded.reason, computed_at = excluded.computed_at;

  return v_stand;
end;
$function$;

revoke all on function public.herbereken_risico(uuid) from public, anon, authenticated;

commit;
