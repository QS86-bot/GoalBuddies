-- 0349_een_venster_telt_pas_als_afgehandeld_als_de_reeks_herrekend_is.sql — een
-- verlopen achteraf-venster krijgt zijn stempel pas als de reeks herrekend is, zodat
-- een haperende herberekening bij de volgende rollover opnieuw komt (QS8-867).
--
-- ROLLBACK-PAD:
--   -- `herbereken_reeks(uuid, uuid)` en `sluit_verstreken_weken_af(uuid, date)`
--   -- woordelijk terug uit 0346 §3 en §4. Twee keer `create or replace` met dezelfde
--   -- handtekening; er verandert geen tabel, kolom, grant of index, dus grants en
--   -- comments blijven staan. Daarna stempelt de afsluiting weer vóór de herberekening.
--   -- Een venster dat in de tussentijd door `herbereken_reeks()` gestempeld is, blijft
--   -- gestempeld; dat is dezelfde eindtoestand als onder 0346.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Wekelijkse audit van 08-12-2026 (security-review op `main` `8378dcc3`), nagemeten in
-- de code: `sluit_verstreken_weken_af()` (0346) zet bij een verlopen venster eerst
-- `weekpas_vensters.herberekend_op = now()` en geeft het doel terug; daarna roept de
-- rollover `herbereken_reeks()` aan zonder naar de fout te kijken. Eén hapering
-- (time-out, verbroken verbinding, een gekilde run tussen de twee aanroepen) en het
-- venster is afgehandeld zonder dat de reeks herrekend is. De reeks blijft dan op de
-- bevroren stand van vóór de gemiste week staan, en de groep ziet die (A15), tot iets
-- anders de reeks herrekent.
--
-- 📏 `tests/rls/weekpas-venster-herkansing.test.ts` bouwt dat geval: een verlopen
--    venster, een afsluiting, en géén of een falende herberekening. Met de
--    afsluitlus van 0346 vindt de volgende afsluiting het doel niet meer; op 0349 wel.
--
-- ---------------------------------------------------------------------------
-- Wat er verandert
-- ---------------------------------------------------------------------------
--
-- **Optie 2 uit het issue, plus optie 1 in de edge function.** Alleen melden (optie 1)
-- maakt de fout zichtbaar maar herstelt hem niet: het venster blijft afgehandeld. Deze
-- migratie laat de volgende run het opnieuw proberen.
--
-- 1. `sluit_verstreken_weken_af()` **leest** de verlopen, ongestempelde vensters en
--    stempelt ze niet meer. Verder woordelijk het lichaam van 0346.
-- 2. `herbereken_reeks()` stempelt aan het eind de verlopen vensters van dit doel, in
--    dezelfde transactie als de reeks. Verder woordelijk het lichaam van 0346.
--
-- ⚠️ **Ook een andere aanroeper stempelt**, bijvoorbeeld de trigger op een goedkeuring.
--    Dat is juist: dan is de reeks met het venster dicht herrekend, en meer belooft de
--    stempel niet. De rollover hoeft dat venster daarna niet nog eens te doen.
--
-- ⚠️ **Wat dit kost:** een herberekening die blijvend faalt, komt elk uur terug, en de
--    rollover meldt hem dan elk uur (`rollover_reeks_fout`). Dat is de bedoeling: een
--    stille stilstand werd een zichtbare. De index `weekpas_vensters_user_idx`
--    (`user_id, venster_tot` waar `herberekend_op is null`) dekt de leesvraag.
--
-- ⚠️ **Geen punt, geen bericht, geen grant.** Er verandert niets aan `points_ledger`,
--    aan wie wat mag lezen of aan wie deze functies mag aanroepen
--    (`herbereken_reeks`: alleen `service_role` en definer-aanroepers;
--    `sluit_verstreken_weken_af`: alleen `service_role`).
--
-- De stempel verhuist; deze vier regels uit de eerste lus van `sluit_verstreken_weken_af()`
-- (0346 §4) gaan daarom bewust weg. Wat ze deden, staat nu aan het eind van
-- `herbereken_reeks()`.
-- laat bewust vallen: -- `herberekend_op` maakt het eenmalig, zodat een tweede run niets meer vindt.
-- laat bewust vallen: update weekpas_vensters v
-- laat bewust vallen: set herberekend_op = now()
-- laat bewust vallen: returning v.goal_id
--
-- Idempotent: twee keer `create or replace` met dezelfde handtekening.
-- Geen herberekening van bestaande reeksen nodig: een venster dat onder 0346 al
-- gestempeld is zonder geslaagde herberekening, is niet van een geslaagde te
-- onderscheiden. Productie staat bij het schrijven op 0343 (opgave Orchestrator B,
-- 09-12-2026, niet zelf gemeten), dus `weekpas_vensters` bestaat daar nog niet en 0346
-- en deze migratie gaan in dezelfde uitrol uit.

-- ---------------------------------------------------------------------------
-- 1. herbereken_reeks(): stempelt het verlopen venster na een geslaagde herberekening
-- ---------------------------------------------------------------------------
--
-- ⚠️ Het lichaam is dat van 0346 §3 (de laatste definitie); alleen de stempel aan het
--    eind is nieuw.

create or replace function public.herbereken_reeks(p_user_id uuid, p_goal_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  huidig   integer := 0;
  beste    integer := 0;
  loopt    integer := 0;
  laatste  date;
  r        record;
begin
  -- ⚠️ **Eén rij per cyclus, en `approved` wint.** Dat is het hele besluit van
  --    A37 in één `group by`. De oude vorm groepeerde óók op status en leverde
  --    daarmee twee rijen voor dezelfde week.
  for r in
    select w.cycle_start_date,
           bool_or(w.status = 'approved')              as gehaald,
           bool_or(w.status in ('missed', 'carried'))  as gemist
    from weekly_goals w
    where w.goal_id = p_goal_id
    group by w.cycle_start_date
    order by w.cycle_start_date
  loop
    if r.gehaald then
      loopt := loopt + 1;
      if loopt > beste then beste := loopt; end if;
      laatste := r.cycle_start_date;

    elsif r.gemist then
      if exists (
        select 1 from week_pass_events p
        where p.user_id = p_user_id
          and p.goal_id = p_goal_id
          and p.event = 'spent'
          and p.cycle_start_date = r.cycle_start_date
      ) then
        -- Een weekpas beschermt de reeks, niet het punt (domeinregel 10).
        laatste := r.cycle_start_date;
      elsif exists (
        select 1 from weekpas_vensters v
        where v.goal_id = p_goal_id
          and v.cycle_start_date = r.cycle_start_date
          and v.venster_tot > now()
      ) then
        -- ⚠️ QS8-756, besluit ⚑2b: zolang het achteraf-venster open is, **bevriest**
        --    de reeks op de stand van vóór deze week: niet breken, en ook niets wat
        --    erna komt optellen. De rollover rekent opnieuw zodra het venster verlopen
        --    is; dan pas tellen de latere weken mee.
        --
        -- ⚠️⚠️ **`exit` en niet `null`** (security-review op QS8-756, H1, gemeten). Met
        --    `null` liep de lus door: werd de volgende week binnen de 48 uur
        --    goedgekeurd, dan telde de reeks er doorheen, kreeg `best_streak` een week
        --    die nooit gehaald is, en hield `greatest()` hieronder die vast, mét de
        --    badge en de XP die eraan hangen. Een gemiste week zonder pas was zo een
        --    gratis pas voor de beste reeks (domeinregel 10). Een open venster is
        --    altijd de laatst gesloten week (48 uur is korter dan een cyclus), dus wat
        --    erna komt is hoogstens de lopende week.
        exit;
      else
        loopt := 0;
      end if;
    end if;

    -- `todo`, `pending`, `excused` en `cancelled` doen niets: een lopende week
    -- breekt niets, en een adempauze is geen gemiste week.
  end loop;

  huidig := loopt;

  insert into user_streaks (user_id, goal_id, current_streak, best_streak, last_cycle_start, total_points, updated_at)
  values (
    p_user_id,
    p_goal_id,
    huidig,
    beste,
    laatste,
    coalesce((select sum(delta) from points_ledger where user_id = p_user_id and goal_id = p_goal_id), 0),
    now()
  )
  on conflict (user_id, goal_id) do update
    set current_streak   = excluded.current_streak,
        best_streak      = greatest(user_streaks.best_streak, excluded.best_streak),
        last_cycle_start = excluded.last_cycle_start,
        total_points     = excluded.total_points,
        updated_at       = now();

  -- ⚠️ QS8-867: een verlopen achteraf-venster is pas afgehandeld als de reeks met dat
  --    venster dicht herrekend is, en dat is precies hier, in dezelfde transactie. Faalt
  --    deze functie, dan draait de stempel mee terug en vindt de volgende rollover het
  --    venster opnieuw. `now()` is de transactietijd, dus dezelfde grens die de lus
  --    hierboven las: een venster dat de lus als open zag, wordt hier niet gestempeld.
  update weekpas_vensters v
     set herberekend_op = now()
   where v.goal_id = p_goal_id
     and v.user_id = p_user_id
     and v.herberekend_op is null
     and v.venster_tot <= now();
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. sluit_verstreken_weken_af(): verlopen vensters lezen, niet stempelen
-- ---------------------------------------------------------------------------
--
-- ⚠️ Het lichaam is dat van 0346 §4 (de laatste definitie); alleen de eerste lus is
--    veranderd, van `update … returning` naar `select`.

create or replace function public.sluit_verstreken_weken_af(
  p_owner_id uuid,
  p_grens    date
)
returns table (
  gemist           integer,
  vrijgesteld      integer,
  gered            integer,
  geraakte_doelen  uuid[],
  mislukt          integer
)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  week      record;
  v_gemist  integer := 0;
  v_vrij    integer := 0;
  v_gered   integer := 0;
  v_mislukt integer := 0;
  v_doelen  uuid[]  := '{}';
  v_pauze   boolean;
  v_pas     boolean;
  v_doel    uuid;
begin
  -- ⚠️ QS8-756: een verlopen achteraf-venster verandert de reeks (de week telde
  --    neutraal en telt nu als gemist, of als gered als er intussen een pas op staat).
  --
  -- ⚠️⚠️ QS8-867: **lezen, niet stempelen.** Tot 0349 zette deze lus hier al
  --    `herberekend_op`, vóór de rollover `herbereken_reeks()` aanriep. Haperde die
  --    aanroep, dan vond geen enkele volgende run het venster nog, en bleef de reeks
  --    bevroren op de stand van vóór de gemiste week, zichtbaar voor de groep (A15).
  --    De stempel staat nu in `herbereken_reeks()` zelf, in dezelfde transactie als
  --    de reeks: zonder geslaagde herberekening blijft het venster hier terugkomen.
  for v_doel in
    select v.goal_id
      from public.weekpas_vensters v
     where v.user_id = p_owner_id
       and v.herberekend_op is null
       and v.venster_tot <= now()
  loop
    if not (v_doel = any (v_doelen)) then
      v_doelen := v_doelen || v_doel;
    end if;
  end loop;

  -- ⚠️ Oudste eerst, zoals de edge function: bij meer gemiste weken dan er
  --    passen bepaalt de volgorde welke week een pas krijgt, en dezelfde data
  --    moet twee keer hetzelfde antwoord geven.
  for week in
    select w.id, w.goal_id, w.cycle_start_date, w.points_miss
      from public.weekly_goals w
      join public.goals g on g.id = w.goal_id
     where g.owner_id = p_owner_id
       -- ⚠️ `cancelled` hoort er net zo goed bij als `todo` — A40, migratie 0045.
       and w.status in ('todo', 'cancelled')
       and w.cycle_start_date < p_grens
     order by w.cycle_start_date asc, w.id asc
  loop
    -- Ook een vrijgestelde of mislukte week verandert de reeks: de lijst met
    -- geraakte doelen komt uit alles wat open stond, niet uit wat slaagde.
    if not (week.goal_id = any (v_doelen)) then
      v_doelen := v_doelen || week.goal_id;
    end if;

    begin
      select exists (
        select 1 from public.breathers b
         where b.user_id = p_owner_id
           and b.goal_id = week.goal_id
           and b.starts_cycle <= week.cycle_start_date
           and b.ends_cycle   >= week.cycle_start_date
      ) into v_pauze;

      -- ⚠️ `and status in (…)` op beide updates (security-review M2): de lus leest
      --    een momentopname, en dient de eigenaar intussen een voltooiing in
      --    (`todo` wordt `pending`), dan zou een update op alleen `id` die week
      --    alsnog op `missed` zetten, mét minpunt. Geen rij geraakt = overslaan.
      if v_pauze then
        update public.weekly_goals set status = 'excused'
         where id = week.id and status in ('todo', 'cancelled');
        if found then
          v_vrij := v_vrij + 1;
        end if;
      else
        update public.weekly_goals set status = 'missed'
         where id = week.id and status in ('todo', 'cancelled');
        if found then
          insert into public.points_ledger (user_id, goal_id, delta, reason, ref_type, ref_id)
          values (p_owner_id, week.goal_id, week.points_miss, 'cycle_missed', 'weekly_goal', week.id)
          on conflict do nothing;

          select public.verbruik_weekpas(p_owner_id, week.goal_id, week.cycle_start_date)
            into v_pas;

          v_gemist := v_gemist + 1;
          if v_pas is true then
            v_gered := v_gered + 1;
          elsif not exists (
            select 1 from public.weekly_goals a
             where a.goal_id = week.goal_id
               and a.cycle_start_date = week.cycle_start_date
               and a.status = 'approved'
          ) then
            -- ⚠️ QS8-756: geen pas, en de week is niet door een ander weekdoel gered.
            --    Dan gaat het achteraf-venster open: 48 uur vanaf nu, het werkelijke
            --    sluitmoment. Een tweede gemist weekdoel in dezelfde cyclus botst op
            --    de sleutel en verlengt niets.
            insert into public.weekpas_vensters (goal_id, cycle_start_date, user_id, venster_tot)
            values (week.goal_id, week.cycle_start_date, p_owner_id, now() + interval '48 hours')
            on conflict do nothing;
          end if;
        end if;
      end if;
    exception when others then
      -- De subtransactie van dit blok is teruggedraaid: deze week staat weer
      -- open en komt bij de volgende run opnieuw aan bod. Geen gebruikerstekst
      -- in de melding, alleen het weekdoel en de SQLSTATE.
      --
      -- ⚠️ **En het getal gaat terug naar de aanroeper** (security-review M1): een
      --    week die elke run faalt blijft anders stil `todo`, zonder minpunt, en
      --    de eigenaar kan er dan nog een voltooiing voor indienen. `raise
      --    warning` komt alleen in het Postgres-log, niet bij supabase-js.
      v_mislukt := v_mislukt + 1;
      raise warning 'QS8-687: week % niet afgesloten (SQLSTATE %)', week.id, sqlstate;
    end;
  end loop;

  return query select v_gemist, v_vrij, v_gered, v_doelen, v_mislukt;
end;
$$;
