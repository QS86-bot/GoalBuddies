-- 0404_een_herberekening_van_de_reeks_neemt_eerst_het_doel.sql — een herberekening van de
-- reeks wacht op wie hetzelfde doel aan het wijzigen is, zodat ze geen weekpas of
-- goedkeuring overschrijft met een oude stand (QS8-981).
--
-- ⚠️ **Het nummer is voorlopig** (QS8-318), maar deze komt altijd ná 0403 (QS8-963): sectie 2
--    bouwt op het lichaam van `verwijder_mijn_account()` dat daar staat.
--
-- ROLLBACK-PAD:
--   -- `herbereken_reeks(uuid, uuid)` woordelijk terug uit
--   -- 0354_een_venster_telt_pas_als_afgehandeld_als_de_reeks_herrekend_is.sql §1, en
--   -- `verwijder_mijn_account()` woordelijk uit 0403, `sluit_verstreken_weken_af()` uit 0354 §2
--   -- en `keur_vastgelopen_goedkeuringen_goed()` uit 0267. Vier keer `create or replace` met
--   -- dezelfde handtekening; geen tabel, kolom, grant of rij verandert.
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
-- De vergrendelingsvolgorde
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
-- ⚠️ **En dan moet de verwijdering die volgorde ook zelf aanhouden** (security-review M1 en L1
--    op de eerste versie, 📏 nagemeten). Twee gevallen die onder 0354 goed gingen, gaven `40P01`:
--      - heeft de vertrekker een sologroep, dan schrijft `archiveer_groep()` via
--        `noteer_beoordelaar_weg_groep()` op het doel vóór de verwijdering het profiel neemt;
--      - verdient de herberekening een nieuwe badge, dan vraagt ze `auth.users`, en die rij had
--        de verwijdering al.
--    Sectie 2 neemt het profiel daarom vooraf, na de groepen van 0403. Dat dekt allebei. ⚠️ Een
--    slot op `auth.users` erbij is geen verbetering: 📏 dan komt het badgegeval terug.
--
-- ⚠️ **En daarmee ook de andere twee stappen van de rollover** (security-review N1).
--    `sluit_verstreken_weken_af()` en `keur_vastgelopen_goedkeuringen_goed()` namen het doel vóór
--    het profiel. 📏 Dat gaf al `40P01` tegen de verwijdering van iemand zonder sologroep, en met
--    sectie 2 ook met een sologroep. Secties 3 en 4 nemen het profiel eerst; allebei zijn ze dicht.
--
-- ⚠️ **Wat overblijft** staat in `docs/ENGINEER-REVIEW.md` (QS8-981): wie een sologroep vasthoudt
--    en daarna het profiel vraagt, en vier functies die het doel vóór het profiel nemen.
--
-- ⚠️ **Overal eerst het doel is afgewezen.** Een goedkeuring neemt via de foreign key op
--    `subject_id` het profiel vóór het doel, en zou dan zelf gaan botsen (beredeneerd).
--
-- ⚠️ **`for no key update` op het doel**, dezelfde lock als `verdien_weekpassen()`,
--    `verbruik_weekpas()` en `zet_weekpas_achteraf_in()`. Een `for update` zou ook elke insert
--    met een foreign key naar het doel laten wachten.
--
-- De naad staat onder test in `tests/rls/reeks-herberekening-race.test.ts`. Een nieuwe
-- aanroeper maakt die test rood tot hij er ook in staat.
--
-- ⚠️ **Wat er berekend en gewist wordt, verandert niet.** De lichamen zijn woordelijk die van
--    0354, 0403 en 0267 (de laatste definities) plus de sloten.
--
-- Idempotent: vier keer `create or replace` met dezelfde handtekening; de grants blijven staan.
-- Reeksen die al fout staan, herstelt dit niet: de volgende herberekening van dat doel wel.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. herbereken_reeks(): eerst het profiel en het doel, dan lezen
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
  -- ⚠️⚠️ QS8-981 (0404): **eerst het profiel, dan het doel, dan pas lezen.** Zonder het
  --    slot op het doel las een herberekening van de rollover de reeks terwijl een
  --    weekpas of een goedkeuring nog niet gecommit was, en schreef ze daarna met de
  --    oude stand over de nieuwe heen. In READ COMMITTED leest de lus hieronder na het
  --    wachten een verse momentopname; daarom staan dit losse statements vóór de lus.
  --
  --    Het profiel staat voorop omdat een accountverwijdering die volgorde heeft. De
  --    eerste rij in `user_streaks` vraagt het profiel via haar foreign key, en met
  --    alleen het doel in handen geeft dat 40P01. De uitleg staat in de kop van 0404.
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

-- ---------------------------------------------------------------------------
-- 2. verwijder_mijn_account(): het profiel vóór de sologroepen
-- ---------------------------------------------------------------------------
--
-- ⚠️ Het lichaam is woordelijk dat van 0403 (QS8-963) plus één blok. Wat er gewist wordt,
--    verandert niet, en de twee uitzonderingen op het systeembericht (QS8-335 en QS8-736)
--    staan er ongewijzigd in.

create or replace function public.verwijder_mijn_account()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  mij  uuid := auth.uid();
  solo record;
  v_berichten integer := 0;
  v_prestaties integer := 0;
begin
  if mij is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  -- ⚠️⚠️ QS8-659 (security-ronde, K1): **eerst de organisaties, dan pas de
  --    rest.** De cascade hieronder lockt een teamgroep (`groups.created_by`
  --    set null) vóór de statementtrigger van 0322 de organisatierij vraagt;
  --    `verlaat_organisatie()` en `zet_organisatielid_uit()` doen het andersom
  --    (organisatie, dan via de vertrek-trigger van 0317 de teamgroep). 📏 Met
  --    drie sessies gemeten: 40P01, en de accountverwijdering viel om. Door de
  --    organisaties hier als eerste te nemen, op volgorde van id, is de volgorde
  --    overal organisatie → groep. Ook de organisaties die hij aanmaakte
  --    (`organizations.created_by` set null, 0316): daar zat dezelfde inversie.
  perform 1
    from organizations o
   where o.created_by = mij
      or o.id in (select m.organization_id from organization_members m
                   where m.user_id = mij and m.role = 'admin' and m.status = 'active')
   order by o.id
     for no key update;

  -- ⚠️⚠️ QS8-963 (0403): **en dan de rest van de keten: organisatie, verzoek,
  --    groep.** Wie een lid uit een groep haalt of een organisatie archiveert,
  --    neemt eerst de organisatie of de groep (`for update`) en daarna een rij
  --    van dat lid. De cascade hieronder deed het andersom en brak met 40P01.
  --    De uitleg en de meting staan in de kop van 0403.
  --
  --    `for key share` is wat de foreign keys onderweg toch al nemen. ⚠️ Niet
  --    zwaarder: `slaap_stille_groepen()` houdt meerdere groepen ongeordend vast.
  perform 1
    from organizations o
   where o.id in (select m.organization_id from organization_members m where m.user_id = mij)
   order by o.id
     for key share;

  -- `beslis_lidmaatschapsverzoek()` neemt het verzoek vóór de groep.
  perform 1
    from group_join_requests r
   where r.user_id = mij
     and r.status  = 'pending'
   order by r.id
     for update;

  perform 1
    from groups g
   where g.id in (
           select e.id from groups e where e.created_by = mij
           union all
           select m.group_id from group_members m where m.user_id = mij and m.status <> 'inactive'
           union all
           select t.group_id from team_goals t where t.created_by = mij
           union all
           select t.group_id from team_goals t where t.afronding_gevraagd_door = mij
           union all
           select t.group_id from team_goals t where t.afronding_goedgekeurd_door = mij)
   order by g.id
     for key share;

  -- ⚠️⚠️ QS8-981 (0404): **en dan het profiel, vóór de sologroepen hieronder.**
  --    `archiveer_groep()` schrijft via `noteer_beoordelaar_weg_groep()` op de doelen.
  --    Zonder deze regel had de verwijdering dan het doel en vroeg ze pas daarna het
  --    profiel. Een goedkeuring en de rollover doen het andersom: 40P01.
  --
  --    ⚠️ Na de groepen en niet ervoor. En met opzet geen slot op `auth.users`: die
  --    rij vraagt een nieuwe badge van de rollover, terwijl ze het profiel al heeft.
  perform 1 from profiles where id = mij for update;

  -- ⚠️ Laatste beheerder van een groep met andere leden? Dan eerst het
  --    beheerderschap overdragen. Zonder deze regel blijft er een groep achter
  --    die niemand meer kan beheren: de code niet roteren, geen lid uitzetten,
  --    de groep niet opheffen. Dat is geen verwijdering maar een wrak.
  if exists (
    select 1
    from group_members mijn
    where mijn.user_id = mij
      and mijn.role    = 'admin'
      and mijn.status <> 'inactive'
      and exists (
        select 1 from group_members ander
        where ander.group_id = mijn.group_id
          and ander.user_id <> mij
          and ander.status <> 'inactive'
      )
      and not exists (
        select 1 from group_members mede
        where mede.group_id = mijn.group_id
          and mede.user_id <> mij
          and mede.role     = 'admin'
          and mede.status  <> 'inactive'
      )
  ) then
    return jsonb_build_object('ok', false, 'reason', 'last_admin');
  end if;

  -- ⚠️ Sinds 0102: de groepen waarvan ik het énige actieve lid ben, gaan mee het
  --    archief in. Anders blijft er een `active` groep staan met nul leden en een
  --    werkende uitnodigingscode, en loopt een wildvreemde er als enig,
  --    niet-beherend lid binnen.
  --
  -- ⚠️ **Via `archiveer_groep()` en niet met een eigen schrijfopdracht op de
  --    groepstabel**, om dezelfde reden als in `verlaat_groep()` §6b:
  --    `groups.status` is een gepinde kolom, en `npm run pin:controle` maakte de
  --    eerste versie hiervan terecht rood.
  --
  -- ⚠️ Dit werkt alleen vóór de delete: `archiveer_groep()` eist een actieve
  --    beheerder, en dat ben ik in mijn eigen solo-groep nog.
  for solo in
    select g.id
    from groups g
    where g.status <> 'archived'
      -- ⚠️ QS8-659 (A1): een teamgroep is van de organisatie en niet van
      --    degene die er toevallig als laatste in zit. Een buitenstaander kan er
      --    niet in (de teamlid-trigger van 0317), dus de reden van 0102 om een
      --    lege groep dicht te zetten geldt hier niet — en gearchiveerd kan
      --    niemand een team heropenen (QS8-653, L1).
      and g.organization_id is null
      and exists (
        select 1 from group_members m
        where m.group_id = g.id and m.user_id = mij and m.status <> 'inactive'
      )
      and not exists (
        select 1 from group_members m
        where m.group_id = g.id and m.user_id <> mij and m.status <> 'inactive'
      )
    -- QS8-963: op id, want `archiveer_groep()` verzwaart hier de lock van hierboven.
    order by g.id
  loop
    perform archiveer_groep(solo.id, true);
  end loop;

  -- ⚠️⚠️ **QS8-335, en zie de kop.** Dit blok is de enige plek in de codebase waar
  --    een systeembericht gewist wordt. Het staat vóór de delete omdat
  --    `chat_messages.subject_id` daarna `null` is — de foreign key staat op
  --    `set null` — en het bericht dan niet meer aan mij te koppelen valt. Ná de
  --    delete is dit blok een no-op, en dat is precies het gat dat het dicht.
  --
  --    De twee gebeurtenissen zijn de enige die `meld_commitment()` plaatst, en
  --    allebei zetten ze mij als `subject_id`. De grens is bewust smal: dit gaat
  --    over consequenties die ik zelf ben aangegaan, niet over alles wat er ooit
  --    over mij gezegd is.
  delete from chat_messages
   where subject_id = mij
     and type = 'system'
     and system_event in ('commitment_due', 'commitment_unlocked');
  get diagnostics v_berichten = row_count;

  -- ⚠️ Overgenomen uit 0309 bij het hernummeren (20-11-2026): deze tak is
  --    gebouwd op het lichaam van 0247, van vóór 0309, en zonder dit blok zette
  --    0322 de tweede uitzondering stil terug (registerdrift, QS8-358).
  -- ⚠️⚠️ **QS8-736, de tweede benoemde uitzondering — zie de kop van 0309.** Het
  --    prestatiebericht noemt de persoon en de prestatie en wordt alleen op een
  --    uitdrukkelijke handeling geplaatst; wie zijn account opzegt, neemt het mee.
  --    **Alleen dit ene type**, en een eigen statement met een eigen filter: de
  --    lijst hierboven is de grens van QS8-335 en wordt niet verruimd. Zelfde
  --    reden voor de volgorde: ná de delete is `subject_id` `null` en vindt dit
  --    blok niets meer.
  delete from chat_messages
   where subject_id = mij
     and system_event = 'prestatie_gedeeld';
  get diagnostics v_prestaties = row_count;

  delete from auth.users where id = mij;

  return jsonb_build_object(
    'ok', true,
    'systeemberichten_gewist', v_berichten,
    'prestatieberichten_gewist', v_prestaties
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3. sluit_verstreken_weken_af(): eerst het profiel
-- ---------------------------------------------------------------------------
--
-- ⚠️ Het lichaam is woordelijk dat van 0354 (de laatste definitie) plus één slot.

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
  -- ⚠️⚠️ QS8-981 (0404): **eerst het profiel.** Hieronder neemt de statuswijziging het doel
  --    (via `recalc_goal_max_points()`) en pas de boeking in `points_ledger` het profiel.
  --    Een accountverwijdering doet het andersom: 40P01.
  perform 1 from public.profiles where id = p_owner_id for key share;

  -- ⚠️ QS8-756: een verlopen achteraf-venster verandert de reeks (de week telde
  --    neutraal en telt nu als gemist, of als gered als er intussen een pas op staat).
  --
  -- ⚠️⚠️ QS8-867: **lezen, niet stempelen.** Tot 0354 zette deze lus hier al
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

-- ---------------------------------------------------------------------------
-- 4. keur_vastgelopen_goedkeuringen_goed(): eerst het profiel
-- ---------------------------------------------------------------------------
--
-- ⚠️ Het lichaam is woordelijk dat van 0267 (de laatste definitie) plus één slot.

CREATE OR REPLACE FUNCTION public.keur_vastgelopen_goedkeuringen_goed(p_termijn_dagen integer DEFAULT 7, p_owner_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_rij      record;
  v_week     weekly_goals%rowtype;
  v_voltooid completions%rowtype;
  v_punten   integer;
  v_reden    text;
  v_ronde    smallint;
  v_aantal   integer := 0;
begin
  if p_termijn_dagen is null or p_termijn_dagen < 1 then
    raise exception 'p_termijn_dagen moet minstens 1 zijn, kreeg %', p_termijn_dagen;
  end if;

  -- ⚠️ **`vastgelopen_goedkeuringen()` is de enige definitie van "vastgelopen",
  --    en dat blijft zo.** Die functie spiegelt `te_beoordelen_voor()` met
  --    dezelfde vier voorwaarden; hier een eigen variant naast zetten is precies
  --    de tweede lijst die in 0032/0034 uit elkaar liep.
  for v_rij in
    select * from vastgelopen_goedkeuringen() v
    where p_owner_ids is null or v.owner_id = any (p_owner_ids)
  loop
    -- ⚠️ **De tak van 0147.** Wat de eigenaar zelf heeft gemaakt, wordt wél
    --    gemeld door `vastgelopen_goedkeuringen()` maar hier niet afgehandeld.
    continue when v_rij.beurt_bij_eigenaar;

    select * into v_voltooid from completions where id = v_rij.completion_id;

    -- De termijn loopt vanaf het indienen. Zie de kop van 0194.
    continue when v_voltooid.submitted_at is null
              or v_voltooid.submitted_at > now() - make_interval(days => p_termijn_dagen);

    -- ⚠️ QS8-981 (0404): eerst het profiel, dan pas het weekdoel en het doel. Zie
    --    `sluit_verstreken_weken_af()`. Vóór het lezen van de week, zodat de toets
    --    hieronder na het wachten een verse stand ziet.
    perform 1 from profiles where id = v_rij.owner_id for key share;

    select * into v_week from weekly_goals where id = v_voltooid.weekly_goal_id;

    -- ⚠️ Alleen een week die nog écht wacht. `vastgelopen_goedkeuringen()` filtert
    --    daar al op, maar tussen die query en deze regel kan een goedkeuring
    --    binnenkomen; dan hoort deze functie niets meer te doen.
    continue when v_week.status is distinct from 'pending';

    -- ⚠️ **Dezelfde redenen en dezelfde volgorde als `award_points_on_approval()`.**
    --    Twee paden naar een goedgekeurde week met verschillende gevolgen is hoe
    --    het puntenmodel stil uit elkaar loopt; wat de trigger doet, doet dit ook.
    --
    -- ⚠️⚠️ **En dat is precies waarom het spoor níet in `reason` zit** — QS8-453.
    --    `reason` bepaalt de punten én zit in `points_ledger_dedupe_idx`; een
    --    eigen waarde hier zou de dedupe per ongeluk opheffen. Zie de kop.
    if v_voltooid.achieved_level = 'ceiling' then
      v_punten := v_week.points_ceiling;
      v_reden  := 'completion_approved_ceiling';
    else
      v_punten := v_week.points_floor;
      v_reden  := 'completion_approved_floor';
    end if;

    -- ⚠️⚠️ **De reparatie van QS8-456.** Stond hier `on conflict do nothing` met
    --    ronde 1, dan slikte de index de boeking zodra er ooit een goedkeuring
    --    voor deze week was die daarna is ingetrokken — en bleef de week
    --    `approved` met netto nul punten.
    --
    -- ⚠️ De hoogste ronde plus één, en niet "ronde 2": een week kan in theorie
    --    meer dan één keer goedgekeurd-en-ingetrokken zijn, en dan is 2 al bezet.
    --
    -- ⚠️ Twee termijnruns tegelijk komen allebei op dezelfde ronde uit; de unieke
    --    index laat er dan één door. Dat is de bedoeling en daarom blijft het
    --    `on conflict do nothing` eronder staan.
    select coalesce(max(p.ronde), 0) + 1 into v_ronde
    from points_ledger p
    where p.user_id  = v_rij.owner_id
      -- ⚠️⚠️ **Dezelfde verzameling als `points_ledger_goedkeuring_per_ronde_idx`,
      --    en niet per `reason`.** Zie de gelijkluidende kop in
      --    `award_points_on_approval()`. 📏 Gemeten in de security-ronde op
      --    QS8-454: bij een niveauwissel tussen twee rondes begint de telling
      --    weer op 1, botst de insert op de index, slikt `on conflict do
      --    nothing` hem, en staat de week `approved` met **0** punten — én
      --    zonder het spoor `zonder_beoordelaar`, terwijl deze functie wel
      --    `afgehandeld = 1` meldt.
      and p.reason   in ('completion_approved_floor', 'completion_approved_ceiling')
      and p.ref_type = 'weekly_goal'
      and p.ref_id   = v_week.id;

    update weekly_goals set status = 'approved' where id = v_week.id;

    -- ⚠️ `group_id` is `null` en dat is geen omissie: er ís geen groep meer, want
    --    dat is nu juist waarom deze week vastliep. De normale route boekt de
    --    groep van de beoordelaar; die bestaat hier per definitie niet.
    --
    -- ⚠️ `zonder_beoordelaar = true` is het spoor. Dit is de énige plek in het
    --    schema die hem op `true` zet; `award_points_on_approval()` laat de
    --    standaard `false` staan, en dat is de naad die
    --    `tests/rls/vastgelopen.test.ts` bewaakt.
    insert into points_ledger (user_id, goal_id, group_id, delta, reason, ref_type, ref_id, ronde, zonder_beoordelaar)
    values (v_rij.owner_id, v_week.goal_id, null, v_punten, v_reden, 'weekly_goal', v_week.id, v_ronde, true)
    on conflict do nothing;

    perform verdien_weekpassen(v_rij.owner_id, v_week.goal_id);
    perform herbereken_reeks(v_rij.owner_id, v_week.goal_id);

    v_aantal := v_aantal + 1;
  end loop;

  return v_aantal;
end;
$function$;
