-- 0367_een_herberekening_van_de_reeks_neemt_eerst_het_doel.sql — een herberekening van de
-- reeks wacht op wie hetzelfde doel aan het wijzigen is, zodat ze geen weekpas of
-- goedkeuring overschrijft met een oude stand (QS8-981).
--
-- ⚠️ **Het nummer is voorlopig**: wie als tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD:
--   -- `herbereken_reeks(uuid, uuid)` woordelijk terug uit
--   -- 0354_een_venster_telt_pas_als_afgehandeld_als_de_reeks_herrekend_is.sql §1. Eén
--   -- `create or replace` met dezelfde handtekening; geen tabel, kolom, grant of rij
--   -- verandert.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Securityreview van QS8-867 (L1), toen beredeneerd. 📏 Nu nagespeeld met twee sessies op
-- de lokale stack (23-12-2026), op het lichaam van 0354, dat gelijk is aan productie:
--   - een weekpas in de laatste seconde van het venster, met de rollover ernaast: de pas is
--     verbruikt en de reeks staat op 0 in plaats van 2;
--   - ⚠️ **een gewone goedkeuring, met de rollover ernaast: de reeks staat op 2 in plaats van
--     3.** Daar is geen venster voor nodig; elk doel dat de rollover net herrekent, kan het.
-- De reeks bleef fout tot iets anders hem opnieuw berekende, en de groep ziet hem (A15).
--
-- ---------------------------------------------------------------------------
-- Waarom dit geen nieuwe 40P01 geeft
-- ---------------------------------------------------------------------------
--
-- **De volgorde is profiel → doel → reeks → venster.**
--
-- Er zijn vijf SQL-aanroepers (`award_points_on_approval`, `keur_vastgelopen_goedkeuringen_goed`,
-- `plan_adempauze`, `trek_goedkeuring_in`, `zet_weekpas_achteraf_in`). 📏 Gemeten met een lege
-- `herbereken_reeks()`: alle vijf houden het profiel en het doel op dat moment **al** vast, het
-- doel via `recalc_goal_max_points()` of een eigen slot, het profiel via een foreign key. Voor
-- hen zijn de twee regels dus geen nieuw slot en geen nieuwe volgorde.
--
-- Nieuw zijn ze alleen voor de rechtstreekse aanroep van de rollover. Die begint een eigen
-- transactie met niets in handen en rekent één doel per keer.
--
-- ⚠️ **Alleen het doel is niet genoeg.** 📏 Gemeten: met alleen dat slot geeft de eerste
--    herberekening van een doel `40P01` tegen `verwijder_mijn_account()` van de eigenaar. De
--    verwijdering heeft het profiel en wil het doel; de herberekening heeft het doel en wil het
--    profiel, voor de foreign key van de nieuwe rij in `user_streaks`.
--
-- ⚠️ **`for no key update` op het doel**, dezelfde lock als `verdien_weekpassen()`,
--    `verbruik_weekpas()` en `zet_weekpas_achteraf_in()`. Een `for update` zou ook elke insert
--    met een foreign key naar het doel laten wachten.
--
-- De naad staat onder test in `tests/rls/reeks-herberekening-race.test.ts`. Een nieuwe
-- aanroeper maakt die test rood tot hij er ook in staat.
--
-- ⚠️ **Wat er berekend wordt, verandert niet.** Het lichaam is woordelijk dat van 0354 §1 (de
--    laatste definitie) plus de twee regels bovenaan.
--
-- Idempotent: één `create or replace` met dezelfde handtekening; de grants blijven staan.
-- Reeksen die al fout staan, herstelt dit niet: de volgende herberekening van dat doel wel.
-- ---------------------------------------------------------------------------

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
  -- ⚠️⚠️ QS8-981 (0367): **eerst het profiel, dan het doel, dan pas lezen.** Zonder het
  --    slot op het doel las een herberekening van de rollover de reeks terwijl een
  --    weekpas of een goedkeuring nog niet gecommit was, en schreef ze daarna met de
  --    oude stand over de nieuwe heen. In READ COMMITTED leest de lus hieronder na het
  --    wachten een verse momentopname; daarom staan dit losse statements vóór de lus.
  --
  --    Het profiel staat voorop omdat een accountverwijdering die volgorde heeft. De
  --    eerste rij in `user_streaks` vraagt het profiel via haar foreign key, en met
  --    alleen het doel in handen geeft dat 40P01. De uitleg staat in de kop van 0367.
  perform 1 from profiles where id = p_user_id for key share;
  perform 1 from goals where id = p_goal_id for no key update;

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
