-- 0350_een_adempauze_achteraf_die_niets_vrijstelt_wordt_geweigerd.sql — QS8-875: plan_adempauze() zegt geen ok meer op een pauze in het verleden die niets vrijstelt
--
-- ⚠️ Voorlopig nummer. Bij het landen hernummer je na 0354 (`npm run migratie:hernummer`, QS8-318).
--    Gestapeld op QS8-861 (0349 op die tak): het lichaam van `plan_adempauze()` komt daarvan.
--
-- ROLLBACK-PAD:
--   -- `plan_adempauze()` terug naar het lichaam van 0349 (zonder het blok `niets_vrij`):
--   -- `create or replace`, dus grants en comments blijven staan. Er worden geen rijen geschreven.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- QS8-875, uit de naadreview van de weekpasketen (08-12-2026). `zet_week_startdag()` (0139/0313)
-- verhuist alleen de `todo`-weekdoelen van de lopende cyclus; een gemist weekdoel blijft op het
-- oude raster staan. Een adempauze achteraf op het nieuwe raster dekt dat weekdoel niet:
-- `plan_adempauze()` zocht `cycle_start_date` tussen start en eind, vond niets, en gaf `ok` met
-- `hersteld: 0`. De pauze was daarna `al_begonnen` en niet te annuleren. 📏 Gemeten in
-- `tests/rls/adempauze-niets-vrij.test.ts` (raster maandag, daarna donderdag).
--
-- ---------------------------------------------------------------------------
-- Wat er verandert
-- ---------------------------------------------------------------------------
--
-- `plan_adempauze()` weigert met `niets_vrij` een pauze die helemaal voorbij is en in zijn bereik
-- geen weekdoel heeft dat nog vrij te stellen valt (`todo`, `cancelled`, `pending`, `missed`,
-- `carried`). Vóór de insert, dus er blijft geen pauze achter. ⚠️ Niet alleen `missed`/`carried`:
-- binnen de coulance na een cyclusstart staat de vorige week nog op `todo` (security-review).
--
-- ⚠️ **Keuze: weigeren, niet het oude raster dekken.** Het alternatief (een pauze stelt elk weekdoel
--    vrij waarvan de week in zijn dagen valt, ook op een ander raster) laat een pauze iets anders
--    doen dan de week die hij noemt. Weigeren belooft niets nieuws en is nooit slechter dan vóór
--    deze migratie, want toen deed de pauze ook niets.
--
-- ⚠️ **De rollover langs dezelfde naad** (`b.starts_cycle <= w.cycle_start_date <= b.ends_cycle`):
--    nagelezen, niet veranderd. Een vooruit geplande pauze op het nieuwe raster dekt een weekdoel
--    op het oude raster niet. Na een wijziging van de week-startdag staan alleen de weekdoelen van
--    vóór die wijziging op het oude raster, en die zijn dan al gesloten; de lopende `todo`-doelen
--    verhuist `zet_week_startdag()` mee. Dat is een aanname uit het lezen, niet gemeten.
--
-- ---------------------------------------------------------------------------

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

  -- ⚠️⚠️ **Een pauze die helemaal voorbij is en niets vrijstelt, wordt geweigerd — QS8-875.**
  --    Zo'n pauze is al begonnen en dus niet meer te annuleren (`al_begonnen`, 0048), maar hij
  --    deed niets: geen week werd `excused`, geen minpunt kwam terug. De gebruiker kreeg `ok`.
  --
  --    📏 Het geval dat dit vond (naadreview 08-12-2026): na een wijziging van de week-startdag
  --    blijft een gemist weekdoel op het oude raster staan (`zet_week_startdag()` verhuist alleen
  --    de lopende `todo`-weekdoelen). Een pauze op het nieuwe raster dekt het dan niet; zie
  --    `tests/rls/adempauze-niets-vrij.test.ts`.
  --
  --    ⚠️ **Weigeren, en niet het oude raster alsnog dekken.** Dat tweede zou een pauze een
  --    andere week laten vrijstellen dan hij noemt. Weigeren belooft niets nieuws; de keuze staat
  --    in de kop.
  --
  --    ⚠️ Alleen voor een pauze die **helemaal** voorbij is (`p_ends_cycle < v_huidig`). Een pauze
  --    die nog loopt of komt, plant vooruit: dat er nu nog niets te vrijstellen valt, is dan juist
  --    de bedoeling.
  --
  --    ⚠️⚠️ **`todo`, `cancelled` en `pending` tellen mee, niet alleen `missed` en `carried`**
  --    (security-review van QS8-875). In de eerste uren van een nieuwe cyclus heeft de rollover de
  --    vorige week nog niet gesloten (`GRACE_HOURS`, `closableUserCycle()`): die week staat dan nog
  --    op `todo` of `cancelled`, en een pauze erover is precies wat de gebruiker wil. De rollover
  --    zet de week daarna op `excused` in plaats van `missed`. Een `pending` week kan nog alle kanten
  --    op. Geweigerd wordt alleen een bereik waarin elk weekdoel al `approved` of `excused` is, of
  --    waarin er geen staat.
  if p_ends_cycle < v_huidig and not exists (
    select 1 from weekly_goals w
     where w.goal_id = p_goal_id
       and w.status in ('todo', 'cancelled', 'pending', 'missed', 'carried')
       and w.cycle_start_date >= p_starts_cycle
       and w.cycle_start_date <= p_ends_cycle
  ) then
    return jsonb_build_object('ok', false, 'reason', 'niets_vrij');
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
