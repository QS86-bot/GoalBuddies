-- 0349_een_adempauze_geeft_een_verbruikte_weekpas_terug.sql — QS8-861: een adempauze op een week met een verbruikte weekpas geeft die pas terug
--
-- ⚠️ NIET MERGEN vóór de uitrol van 0344–0348. Bij het landen wordt dit **0353** (na 0349 #868,
--    0350 #869, 0351 #864 en 0352 #880, volgorde van Orchestrator B op 07-12-2026): hernummer met
--    `npm run migratie:hernummer` (QS8-318).
--
-- ROLLBACK-PAD:
--   -- `plan_adempauze()` terug naar het lichaam van 0330, `weekpas_standen()` terug naar de
--   -- vorige vorm (zonder het `not exists`-blok) en `verdien_weekpassen()` terug naar 0042
--   -- (`if not exists` in plaats van het slot): alle drie `create or replace`, dus grants en
--   -- comments blijven staan.
--   -- De `returned`-rijen blijven staan (append-only, domeinregel 6); laat de CHECK ze toe zolang
--   -- ze er zijn. Wil je ze echt kwijt, dan is dat een besluit onder grens 2 en geen rollback:
--   --   delete from public.week_pass_events where event = 'returned';   -- pas na een dump
--   -- en daarna de oude CHECK:
--   --   alter table public.week_pass_events drop constraint week_pass_events_valid;
--   --   alter table public.week_pass_events add constraint week_pass_events_valid
--   --     check (event in ('earned', 'granted', 'spent'));
--   -- Dump vooraf: `week_pass_events` krijgt rijen van een nieuw soort; de rest is functiecode.
--
-- Wat de herdefinities bewust laten vallen (registerdrift-controle):
-- laat bewust vallen: return jsonb_build_object('ok', true, 'id', v_id, 'hersteld', v_hersteld);
-- laat bewust vallen: if not exists (
-- laat bewust vallen: select 1 from goals g where g.id = p_goal_id and g.owner_id = p_user_id
-- laat bewust vallen: ) then
--   De eerste wordt dezelfde return met `teruggegeven` erbij; de andere drie zijn de bestaanstoets
--   van `verdien_weekpassen()`, die een `perform … for no key update` met `if not found` wordt.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- QS8-848 (milestone-review 06-12-2026): wie eerst een weekpas achteraf inzet en daarna een
-- adempauze over dezelfde week legt, krijgt het minpunt terug maar de pas niet. 📏 Nagemeten in
-- de lokale RLS-stack op 0348: na `zet_weekpas_achteraf_in()` en `plan_adempauze()` staat de week
-- op `excused`, de `cycle_missed` is gecorrigeerd, en `weekpas_standen().voorraad` blijft één lager
-- (`tests/rls/weekpas-teruggave.test.ts`: met het teruggaveblok weggehaald, dus het lichaam van 0330, vallen zes van de tien gevallen om). Quinten koos op
-- 07-12-2026 06:30 UTC optie A: eerst waarschuwen (#879), daarna de pas teruggeven (dit).
--
-- De omgekeerde volgorde was al dicht: na een adempauze geeft de inzet `niet_gemist` (0346).
--
-- ---------------------------------------------------------------------------
-- Wat er verandert
-- ---------------------------------------------------------------------------
--
-- 1. **`week_pass_events_valid`** laat `returned` toe. Geen client kan in deze tabel schrijven
--    (0101); alleen definer-functies doen dat.
-- 2. **`plan_adempauze()`** schrijft per week die hij vrijstelt en waarop een `spent` ligt een
--    `returned`-rij, en geeft `teruggegeven` terug. Zie het blok in de functie.
-- 3. **`weekpas_standen()`**: `laatst_verbruikt` slaat een teruggegeven pas over. Anders blijft
--    Vandaag zeggen dat een weekpas die week redde (`weekpas.gered`), terwijl de adempauze dat deed.
-- 4. **`verdien_weekpassen()`** neemt het doelslot (`for no key update`), net als
--    `verbruik_weekpas()` en `plan_adempauze()`. Uit de security-review (L1): een goedkeuring en een
--    adempauze tegelijk konden anders samen één pas boven het maximum schrijven.
--
-- ⚠️ **Wat er níet verandert, en waarom dat klopt** (`grep week_pass_events` op de lokale stack,
--    zeven functies):
--    - `verbruik_weekpas()`, `verdien_weekpassen()` en het saldo in `weekpas_standen()` tellen
--      `spent` als −1 en al het andere als +1: de teruggave telt vanzelf. `verdien_weekpassen()`
--      telt als uitgegeven recht alleen `earned`/`granted`, dus een teruggave geeft geen extra recht.
--    - `herbereken_reeks()` leest `spent` alleen voor een **gemiste** week; een week met een
--      adempauze is `excused` en komt daar niet.
--    - `beslis_weekbeloftes()`, `weekpas_achteraf_belet()` en `zet_weekpas_achteraf_in()` gaan
--      over `missed`-weken; ook daar komt een `excused`-week niet.
--
-- ⚠️ **Eén keuze: nooit boven `weekpas_maximum()`.** Zit de voorraad vol op het moment van de
--    adempauze (alleen als er sinds de inzet een pas verdiend is), dan komt de pas niet terug.
--    Dat is nooit slechter dan vóór deze migratie, en het houdt de invariant van
--    `verdien_weekpassen()` heel. Het alternatief (altijd teruggeven, ook boven het maximum) is
--    voorgelegd aan Orchestrator B.
--
-- ---------------------------------------------------------------------------

alter table public.week_pass_events drop constraint if exists week_pass_events_valid;
alter table public.week_pass_events add constraint week_pass_events_valid
  check (event in ('earned', 'granted', 'spent', 'returned'));

CREATE OR REPLACE FUNCTION public.plan_adempauze(p_goal_id uuid, p_starts_cycle date, p_ends_cycle date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid        uuid := auth.uid();
  v_tz         text;
  v_startdag   smallint;
  v_id         uuid;
  v_week       record;
  v_hersteld   integer := 0;
  -- Hoogstens een jaar. Zie de kop.
  c_max_cycli  constant integer := 52;
  -- Het venster waarbinnen een pauze mag *beginnen* — QS8-373, zie de kop van
  -- 0216. Zelfde breedte als `weekdoel_cyclus_klopt()` (0198) en om dezelfde
  -- reden een aannemelijkheidsgrens, geen afgeleide.
  c_venster    constant integer := 52;
  v_vandaag    date;
  v_huidig     date;
  -- QS8-861: de teruggave van een verbruikte weekpas.
  v_pas        record;
  v_voorraad   integer;
  v_rij        integer;
  v_terug      integer := 0;
begin
  -- ⚠️ De NULL-controle staat vooraan en niet impliciet in een vergelijking.
  --    `x = auth.uid()` met een lege `auth.uid()` is geen bewering maar een
  --    derde antwoord dat zich als "niet waar" gedraagt — dat gaf ooit de
  --    weekpasvoorraad van elk willekeurig doel terug.
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  select p.tz, p.week_start_day into v_tz, v_startdag
  from profiles p where p.id = v_uid;

  if v_tz is null then
    return jsonb_build_object('ok', false, 'reason', 'geen_profiel');
  end if;

  if not exists (
    select 1 from goals g where g.id = p_goal_id and g.owner_id = v_uid
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_owner');
  end if;

  -- Beide datums moeten cyclusstarts van déze gebruiker zijn.
  if extract(dow from p_starts_cycle)::smallint <> v_startdag
     or extract(dow from p_ends_cycle)::smallint <> v_startdag then
    return jsonb_build_object('ok', false, 'reason', 'geen_cyclusstart');
  end if;

  if p_ends_cycle < p_starts_cycle then
    return jsonb_build_object('ok', false, 'reason', 'omgekeerde_periode');
  end if;

  -- ⚠️⚠️ **Hoe ver vooruit een pauze mag beginnen, en dat stond nergens**
  --    (QS8-373). De drie bestaande toetsen zijn alle drie juist en gaan alle
  --    drie over iets anders: `te_lang` over de **lengte** van één pauze, de
  --    overlaptoets over twee pauzes op dezelfde cyclus, en de advisory lock over
  --    gelijktijdigheid. Cyclus 1, 2, 3 … tot in het jaar 3000 overlappen elkaar
  --    niet, dus ze kwamen er stuk voor stuk doorheen.
  --
  -- 📏 Gemeten: 200 aanroepen met `v_start + i * 7` gaven 200 rijen in
  --    `breathers`, in één transactie, zonder één weigering — de verste pauze
  --    begon in 2030.
  --
  -- Met dit venster liggen er hoogstens 105 cyclusstarts binnen bereik, en omdat
  -- pauzes elkaar niet mogen overlappen is dát meteen de bovengrens per doel.
  -- Een echt getal in plaats van geen.
  --
  -- ⚠️ **Op de kalender van de eigenaar en niet die van de server**, net als
  --    `weekdoel_cyclus_klopt()`. Een gebruiker in Auckland zit een dag verder
  --    dan de server, en die dag zou hier een willekeurige weigering worden.
  --
  -- ⚠️ **Dit doorkruist de redenering achter `te_lang` niet.** Die bestaat omdat
  --    een pauze die in het verleden begint niet meer te annuleren is; dit venster
  --    zegt alleen dat "in het verleden" niet verder terug reikt dan een jaar, en
  --    "in de toekomst" niet verder dan een jaar. Wie een pauze plant die hij
  --    daarna nog wil annuleren, zit er ruim binnen.
  v_vandaag := coalesce(eigenaarsdatum(v_uid), current_date);

  if p_starts_cycle < v_vandaag - (c_venster - 1) * 7
     or p_starts_cycle > v_vandaag + c_venster * 7 then
    return jsonb_build_object('ok', false, 'reason', 'buiten_venster');
  end if;

  -- ⚠️⚠️ **De rem op een pauze achteraf (QS8-770, besluit Quinten, 20-11-2026, vorm A).**
  --    Een pauze die je achteraf zet, dekt hoogstens de laatst gesloten week: de
  --    cyclus vlak vóór de lopende. Verder terug blijft gemist. De rem leunt niet op
  --    de groep (die ziet niets, sinds 0307).
  --
  --    De lopende cyclus is die van de eigenaar: `week_start_day` en `tz` van dit
  --    profiel, via `v_vandaag` (zelfde klok als het venster hierboven). Dit is de
  --    SQL-kant van `currentUserCycle` (domeinregel 1); `tests/rls/adempauze-rem.test.ts`
  --    legt hem naast `userCycle()` uit `shared/time`, met twee week-starts.
  --
  --    ⚠️ **Alleen `starts_cycle` telt, en dat is genoeg:** de pauze mag niet beginnen
  --    vóór de laatst gesloten week; wat later begint, ligt per definitie niet verder terug.
  --    De 52-cycli-grens van het venster hierboven blijft de ruimere vangnetgrens.
  v_huidig := v_vandaag - ((extract(dow from v_vandaag)::int - v_startdag + 7) % 7);

  if p_starts_cycle < v_huidig - 7 then
    return jsonb_build_object('ok', false, 'reason', 'te_ver_terug');
  end if;

  -- ⚠️ **`niet_vooraf` is hier weg — besluit van 30-08-2026, QS8-227.** Er stond
  --    een eis dat een pauze vóór de lopende cyclus aangekondigd werd, tegen een
  --    zondagavondontsnapping: wie zijn week niet gaat halen, kondigt een pauze
  --    aan en de rollover schrijft `excused` in plaats van `missed`.
  --
  --    Dat gevaar is niet weggeredeneerd maar aanvaard. De onderbouwing én de
  --    tegenspraak staan in
  --    `docs/decisions/2026-09-06-de-adempauze-wordt-vrij.md`; de korte versie is
  --    dat de reeks en het minpunt hiermee vrijwillig worden, en dat dat een
  --    keuze van de eigenaar is en geen omissie.
  --
  -- ⚠️ **`te_lang` bestaat nog, maar betekent iets anders.** De grens van twee
  --    cycli is weg; er staat er een van een jaar voor in de plaats, en om een
  --    andere reden. Zie hieronder.

  -- ⚠️ **Een jaar, en dat is een bewuste afwijking van "elke lengte".** Niet
  --    tegen misbruik — die deur staat met dit besluit open en dat is de keuze —
  --    maar omdat een pauze die in het verleden begint volgens
  --    `annuleer_adempauze()` nooit meer te annuleren is. Zonder plafond maakt
  --    één verkeerd getypt jaartal het doel permanent onbruikbaar voor elke
  --    volgende adempauze, want die overlapt er dan mee. Reden en afweging in
  --    `docs/decisions/2026-09-06-de-adempauze-wordt-vrij.md` §7.
  if p_ends_cycle > p_starts_cycle + (c_max_cycli - 1) * 7 then
    return jsonb_build_object('ok', false, 'reason', 'te_lang');
  end if;

  -- ⚠️ **Het slot vóór de controle, en niet erna.** Zonder deze regel zijn de
  --    `if exists` hieronder en de `insert` erop twee losse statements: twee
  --    gelijktijdige aanroepen zien elkaars ongecommitte rij niet en leggen
  --    allebei een adempauze neer. Gemeten met twee parallelle sessies (06-09).
  --    Het slot hangt aan het doel, dus twee verschillende doelen wachten niet
  --    op elkaar, en `xact` laat hem los bij commit én bij rollback.
  perform pg_advisory_xact_lock(hashtextextended(p_goal_id::text, 0));

  -- ⚠️ **QS8-861: het doelslot hier, vóór de weekdoelen, en niet pas bij de teruggave.** Dezelfde
  --    `for no key update` als `verbruik_weekpas()` en (sinds 0349) `verdien_weekpassen()`, zodat
  --    tellen en schrijven in `week_pass_events` één stap is tegenover een gelijktijdige inzet of
  --    goedkeuring. Vooraan, omdat een goedkeuring eerst zijn eigen weekdoelrij en dan dit slot
  --    neemt: zo nemen beide paden het doelslot vóór `user_streaks` en raken ze verschillende
  --    weekdoelrijen (een adempauze raakt alleen `missed`/`carried`), en is er geen cyclus.
  perform 1 from goals g where g.id = p_goal_id for no key update;

  -- Geen overlap met een adempauze die er al ligt op ditzelfde doel.
  if exists (
    select 1 from breathers b
    where b.user_id = v_uid
      and b.goal_id = p_goal_id
      and b.starts_cycle <= p_ends_cycle
      and b.ends_cycle   >= p_starts_cycle
  ) then
    return jsonb_build_object('ok', false, 'reason', 'overlapt');
  end if;

  insert into breathers (user_id, goal_id, starts_cycle, ends_cycle)
  values (v_uid, p_goal_id, p_starts_cycle, p_ends_cycle)
  returning id into v_id;

  -- ⚠️ **Terugwerkende kracht — het meeste werk van QS8-227 en het makkelijkst
  --    over het hoofd te zien.** Een pauze mag nu over een week liggen die de
  --    rollover al heeft afgesloten. Die week staat dan op `missed` met een
  --    minpunt eronder, en zonder dit blok verandert er niets: het scherm zegt
  --    "je pauzeert" en de score zegt het tegendeel.
  --
  -- ⚠️ **Het minpunt wordt teruggedraaid met een correctie en niet met een
  --    delete.** Domeinregel 6 zegt dat de geschiedenis append-only is; een
  --    `cycle_missed`-rij weghalen zou precies dat breken. Er komt dus een
  --    `correction`-rij bij met de tegengestelde delta, en de oude rij blijft
  --    staan. Het saldo klopt en het spoor ook.
  --
  -- ⚠️ **Per weekdoel en niet één keer per pauze.** `points_miss` staat op het
  --    wéékdoel, dus twee weekdoelen in dezelfde cyclus dragen elk hun eigen
  --    minpunt. Eén vaste `+1` zou daar te weinig of te veel terugdraaien.
  --
  -- ⚠️ **`missed` én `carried`, en die tweede stond hier eerst niet.** De
  --    motivering luidde dat `carried` "als nieuwe rij in een latere cyclus
  --    staat en geen minpunt heeft om terug te draaien". Dat is nagemeten en het
  --    klopt niet: `schuif_weekdoel_door()` weigert alles wat niet `missed` is
  --    en zet díe rij dan op `carried`, zónder het al geboekte `cycle_missed`
  --    aan te raken. Een `carried`-rij ís dus een gemiste week mét minpunt, en
  --    `herbereken_reeks()` telt hem ook als gemist
  --    (`w.status in ('missed', 'carried')`).
  --
  --    Zonder deze status deed een adempauze over een doorgeschoven week niets
  --    en zei het scherm toch dat het gelukt was. Gevonden in de
  --    security-review van 06-09-2026.
  --
  -- ⚠️ **`cancelled` blijft er wél buiten.** Die heeft de gebruiker zelf
  --    ingetrokken; er staat geen minpunt onder en er valt niets vrij te
  --    stellen.
  for v_week in
    select w.id, w.points_miss
      from weekly_goals w
     where w.goal_id = p_goal_id
       and w.status in ('missed', 'carried')
       and w.cycle_start_date >= p_starts_cycle
       and w.cycle_start_date <= p_ends_cycle
  loop
    update weekly_goals set status = 'excused' where id = v_week.id;

    -- ⚠️ De tegengestelde delta van wat er geboekt is, en niet van wat er nú op
    --    het weekdoel staat: `points_miss` is onveranderlijk na de rollover.
    --    Alleen boeken als er werkelijk iets geboekt is — een week die al
    --    beschermd was door een weekpas draagt geen `cycle_missed`.
    insert into points_ledger (user_id, goal_id, delta, reason, ref_type, ref_id)
    select v_uid, p_goal_id, -sum(pl.delta), 'correction', 'weekly_goal', v_week.id
      from points_ledger pl
     where pl.ref_type = 'weekly_goal'
       and pl.ref_id = v_week.id
       and pl.reason = 'cycle_missed'
       -- ⚠️ De som telt op wat er voor **deze** gebruiker geboekt is, terwijl de
       --    correctie op `v_uid` landt. Vandaag onbereikbaar — `weekly_goals`
       --    heeft geen eigen `user_id` en eigendom van een doel is niet over te
       --    dragen — maar zonder deze regel is die twee-eenheid een aanname en
       --    geen voorwaarde. Uit de security-review van 06-09-2026.
       and pl.user_id = v_uid
    having sum(pl.delta) is not null and sum(pl.delta) <> 0;

    v_hersteld := v_hersteld + 1;
  end loop;

  -- ⚠️⚠️ **De verbruikte weekpas komt terug — QS8-861, besluit Quinten 07-12-2026 (optie A van
  --    QS8-848).** Wie eerst een weekpas op een gemiste week inzette en daarna toch een adempauze
  --    over die week legt, kreeg hierboven het minpunt terug maar de pas niet: deze functie keek
  --    niet naar `week_pass_events`. De week is nu `excused`, dus de pas beschermt niets meer.
  --
  -- ⚠️ **Append-only (domeinregel 6).** De `spent`-rij blijft staan; er komt een `returned`-rij
  --    voor dezelfde week bij. Elk saldo telt `spent` als −1 en al het andere als +1
  --    (`weekpas_standen()`, `verbruik_weekpas()`, `verdien_weekpassen()`), dus de teruggave telt
  --    vanzelf mee. `verdien_weekpassen()` telt alleen `earned`/`granted` als uitgegeven recht,
  --    dus een teruggave is geen nieuw verdiende pas.
  --
  -- ⚠️ **Nooit twee keer.** `week_pass_events_uniek` (user, doel, event, week) laat per week één
  --    `returned`-rij toe, en `not exists` slaat een al teruggegeven pas over. Een tweede adempauze
  --    over dezelfde week kan niet (`overlapt`), en een pauze die over een gemiste week ligt is
  --    begonnen en dus niet meer te annuleren (`al_begonnen`, 0048).
  --
  -- ⚠️ **Nooit boven het maximum (`weekpas_maximum()`).** Zit de voorraad intussen vol, dan komt
  --    de pas niet terug, net als vóór deze migratie. Dat houdt de invariant van
  --    `verdien_weekpassen()` heel; de afweging staat in de kop.
  --
  -- ⚠️ **Het doelslot is al genomen**, bovenaan (zie daar): tellen en schrijven zijn één stap.
  --
  -- ⚠️ In de praktijk ligt er hoogstens één verbruikte pas in de periode: een adempauze achteraf
  --    begint niet vóór de laatst gesloten week (`te_ver_terug`), en een pas ligt alleen op een
  --    gesloten, gemiste week. De lus is er voor de vorm, niet omdat er meer kunnen zijn.
  --
  -- ⚠️ Alleen weken die nu `excused` zijn. Een weekpas ligt alleen op een gemiste week
  --    (`verbruik_weekpas()` eist `missed`), en een week die de lus hierboven niet vrijstelde,
  --    houdt zijn pas.
  if v_hersteld > 0 then
    for v_pas in
      select e.cycle_start_date
        from week_pass_events e
       where e.user_id = v_uid
         and e.goal_id = p_goal_id
         and e.event = 'spent'
         and e.cycle_start_date >= p_starts_cycle
         and e.cycle_start_date <= p_ends_cycle
         and exists (
           select 1 from weekly_goals w
            where w.goal_id = p_goal_id
              and w.cycle_start_date = e.cycle_start_date
              and w.status = 'excused'
         )
         and not exists (
           select 1 from week_pass_events r
            where r.user_id = e.user_id
              and r.goal_id = e.goal_id
              and r.event = 'returned'
              and r.cycle_start_date = e.cycle_start_date
         )
       order by e.cycle_start_date
    loop
      select coalesce(sum(case when x.event = 'spent' then -1 else 1 end), 0)
        into v_voorraad
        from week_pass_events x
       where x.user_id = v_uid
         and x.goal_id = p_goal_id;

      exit when v_voorraad >= weekpas_maximum();

      insert into week_pass_events (user_id, goal_id, event, cycle_start_date)
      values (v_uid, p_goal_id, 'returned', v_pas.cycle_start_date)
      on conflict do nothing;

      get diagnostics v_rij = row_count;
      v_terug := v_terug + v_rij;
    end loop;
  end if;

  -- ⚠️ Eén keer ná de lus. `herbereken_reeks()` leest de hele geschiedenis van
  --    dit doel, dus hem per week aanroepen is hetzelfde antwoord maal N.
  if v_hersteld > 0 then
    perform herbereken_reeks(v_uid, p_goal_id);
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'hersteld', v_hersteld, 'teruggegeven', v_terug);
end;
$function$;

CREATE OR REPLACE FUNCTION public.weekpas_standen(p_goal_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(goal_id uuid, voorraad integer, maximum integer, voltooide_cycli integer, tot_volgende integer, laatst_verbruikt date)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select
    g.id,
    coalesce((
      select sum(case when e.event = 'spent' then -1 else 1 end)::integer
        from week_pass_events e
       where e.user_id = g.owner_id and e.goal_id = g.id
    ), 0),
    weekpas_maximum(),
    coalesce(v.voltooid, 0)::integer,
    (case when coalesce(v.voltooid, 0) = 0 then 1 else 6 - (v.voltooid % 6) end)::integer,
    (
      select max(e.cycle_start_date)
        from week_pass_events e
       where e.user_id = g.owner_id and e.goal_id = g.id and e.event = 'spent'
         -- QS8-861: een teruggegeven pas heeft die week niet gered; de adempauze deed dat.
         and not exists (
           select 1 from week_pass_events r
            where r.user_id = e.user_id
              and r.goal_id = e.goal_id
              and r.event = 'returned'
              and r.cycle_start_date = e.cycle_start_date
         )
    )
  from goals g
  left join lateral (
    select count(distinct w.cycle_start_date) as voltooid
      from weekly_goals w
     where w.goal_id = g.id and w.status = 'approved'
  ) v on true
  where auth.uid() is not null
    and g.owner_id = auth.uid()
    and (p_goal_ids is null or g.id = any (p_goal_ids));
$function$;

CREATE OR REPLACE FUNCTION public.verdien_weekpassen(p_user_id uuid, p_goal_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  voltooid    integer;
  recht       integer;
  uitgegeven  integer;
  voorraad    integer;
  ordinaal    integer;
  mijlpaal    date;
  soort       text;
begin
  -- ⚠️ Het paar moet bij elkaar horen. Alleen `service_role` komt hier binnen,
  --    dus dit is geen autorisatiegrens maar een vangnet tegen een aanroeper
  --    die twee losse id's doorgeeft.
  --
  -- ⚠️ **QS8-861 (security-review L1): met het doelslot.** Sinds 0349 schrijft `plan_adempauze()`
  --    een `returned` en verhoogt zo de voorraad. Zonder dit slot konden een goedkeuring en een
  --    adempauze tegelijk voorraad 1 lezen en allebei +1 schrijven: één boven `weekpas_maximum()`.
  --    Zelfde `for no key update` als `verbruik_weekpas()` en `plan_adempauze()`.
  perform 1 from goals g
   where g.id = p_goal_id and g.owner_id = p_user_id
   for no key update;
  if not found then
    return;
  end if;

  -- Voltooide cycli, niet voltooide weekdoelen: twee weekdoelen in dezelfde week
  -- zijn samen één week. `herbereken_reeks()` telt op dezelfde manier.
  select count(distinct w.cycle_start_date)
    into voltooid
    from weekly_goals w
   where w.goal_id = p_goal_id
     and w.status = 'approved';

  if coalesce(voltooid, 0) = 0 then
    return;
  end if;

  -- Eén cadeau na de eerste voltooide cyclus, daarna één per zes.
  recht := 1 + (voltooid / 6);

  select count(*)
    into uitgegeven
    from week_pass_events e
   where e.user_id = p_user_id
     and e.goal_id = p_goal_id
     and e.event in ('earned', 'granted');

  select coalesce(sum(case when e.event = 'spent' then -1 else 1 end), 0)
    into voorraad
    from week_pass_events e
   where e.user_id = p_user_id
     and e.goal_id = p_goal_id;

  -- ⚠️ Een lus en geen enkele insert: loopt de gebruiker meerdere mijlpalen
  --    tegelijk in (bijvoorbeeld doordat oude weken alsnog goedgekeurd worden),
  --    dan krijgt hij ze allemaal in plaats van één per aanroep. De lus stopt
  --    altijd: `uitgegeven` gaat elke ronde met één omhoog richting `recht`.
  while uitgegeven < recht and voorraad < weekpas_maximum() loop
    -- De mijlpaal waar deze pas bij hoort: de eerste, de zesde, de twaalfde …
    ordinaal := case when uitgegeven = 0 then 1 else uitgegeven * 6 end;

    -- ⚠️ De n-de goedgekeurde cyclus op datum, en niet `max(...)`. Zo hoort bij
    --    elke mijlpaal precies één datum en botsen twee mijlpalen nooit op
    --    dezelfde sleutel.
    select c.cycle_start_date into mijlpaal
      from (
        select distinct w.cycle_start_date
          from weekly_goals w
         where w.goal_id = p_goal_id
           and w.status = 'approved'
         order by 1
      ) c
     offset (ordinaal - 1) limit 1;

    exit when mijlpaal is null;

    soort := case when uitgegeven = 0 then 'granted' else 'earned' end;

    insert into week_pass_events (user_id, goal_id, event, cycle_start_date)
    values (p_user_id, p_goal_id, soort, mijlpaal)
    on conflict do nothing;

    uitgegeven := uitgegeven + 1;
    voorraad   := voorraad + 1;
  end loop;
end;
$function$;
