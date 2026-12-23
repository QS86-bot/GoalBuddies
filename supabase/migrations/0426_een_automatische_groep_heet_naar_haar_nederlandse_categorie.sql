-- 0426_een_automatische_groep_heet_naar_haar_nederlandse_categorie.sql — een automatisch gevormde groep heet "Buddygroep Sport" en niet "Buddygroep Fitness", en een doel zonder streefdatum krijgt een eigen weigering.
-- ⚠️ Nummer van de batch van ronde 2 (was 0419).
--
-- ⚠️ VOORLOPIG NUMMER. Er werken sessies parallel; wie als tweede merget, hernummert (`npm run migratie:hernummer`).
--
-- DUMP VOORAF: deze migratie wijzigt rijen in `groups`, een gevulde tabel. Draai vóór productie
--   `pg_dump --data-only --table=public.groups` (docs/DEPLOY.md). De rollback hieronder heeft die dump niet nodig,
--   maar een UPDATE op een gevulde tabel gaat hier nooit zonder.
--
-- ROLLBACK-PAD:
--   -- 1. de namen terug. Exact, want beide catalogi zijn injectief: elke nieuwe naam hoort bij precies één
--   --    categorie, en dus bij precies één oude naam. Alleen automatische groepen, en alleen een naam die nog de
--   --    nieuwe vorm draagt: een groep die sindsdien anders heet, blijft zoals hij is.
--   update public.groups g set name = 'Buddygroep ' || initcap(replace(c.cat, '_', ' '))
--   from (select unnest(array['fitness','nutrition','self_care','mindfulness','creativity','productivity',
--                             'connection','other','business','study','building','skills']) as cat) c
--   where g.automatisch and g.name = public.buddygroepnaam(c.cat);
--   -- 2. de functies terug: `vorm_een_buddygroep(uuid[])` en `zoek_buddies_aan(uuid, boolean)` opnieuw uit 0368.
--   -- 3. drop function if exists public.buddygroepnaam(text);
--   Stap 1 vóór stap 3: de rollback leunt op `buddygroepnaam()`.
--
-- Twee regels gaan bewust weg (registerdrift, QS8-766); ze zijn vervangen, niet vergeten:
-- laat bewust vallen: values ('Buddygroep ' || initcap(replace(coalesce(v_cat, 'other'), '_', ' ')),
-- laat bewust vallen: if v_target is null or v_target < eigenaarsdatum((select auth.uid())) then
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- QS8-1029, gevonden door B155 bij het lezen van de matcher (V19 stap 4 van #855). Besluit Quinten 23-12-2026:
--
--   F1 = A: de naam is "Buddygroep <categorie>", vast in het Nederlands, met de Nederlandse categorienaam uit de
--           catalogus (`categorie.*` in `src/shared/i18n/nl.ts`). Bestaande automatische groepen krijgen hem ook.
--   F2 = A: `zoek_buddies_aan()` geeft bij een doel zonder streefdatum de reden `no_target_date` en niet meer
--           `expired`. Die laatste zei "De streefdatum van dit doel is verstreken" over een datum die er niet was.
--
-- 📏 Gemeten op een lege lokale database met 0418, vóór deze migratie:
--   * `vorm_een_buddygroep()` op drie rijen met categorie `fitness` gaf "Buddygroep Fitness", met `self_care`
--     "Buddygroep Self Care";
--   * `zoek_buddies_aan()` op een doel met `target_date null` gaf `{"ok": false, "reason": "expired"}`.
--
-- ⚠️⚠️ **Die tweede is vandaag niet te bereiken.** 📏 `goals.target_date` is NOT NULL sinds 0001; de meting hierboven
--    haalde die NOT NULL in een terugrollende transactie weg. De tak is gebouwd omdat F2 = A gekozen is, en hij gaat
--    pas af als de streefdatum ooit optioneel wordt. `tests/rls/buddygroepnaam.test.ts` meet hem op dezelfde manier,
--    en legt ook vast dat de NOT NULL er nog staat.
--
-- Uitleg: `docs/decisions/2026-12-23-een-automatische-groep-heet-naar-haar-nederlandse-categorie.md`.
--
-- ⚠️ **Vast in het Nederlands, ook in een Engelse app.** De naam is een rij in `groups`, geen sleutel; een groep
--    heeft geen taal, haar leden wel, en ze kunnen elk een andere hebben. Dat is het besluit, geen omissie.
--
-- ⚠️⚠️ **Twee catalogi, en de naad ertussen staat onder test.** `buddygroepnaam()` herhaalt de Nederlandse labels
--    uit `nl.ts`, want de database kan die niet lezen. `tests/rls/buddygroepnaam.test.ts` legt elke categorie uit
--    `goals_category_valid` naast `nl.ts`: een categorie erbij, of een label dat in `nl.ts` verandert, is rood.
--    Een nieuwe categorie zonder rij hier geeft geen fout maar "Buddygroep Overig" — de matcher mag niet stoppen op
--    een naam — en dat vangt dezelfde test.
--
-- ⚠️ **De hernoeming is idempotent en raakt alleen wat zij zelf gemaakt heeft.** Ze zet een naam alleen om als hij
--    nog exact de oude, gegenereerde vorm draagt, en alleen bij `automatisch`. Een tweede run vindt niets meer, en
--    een groep met een andere naam blijft staan.
--
-- ---------------------------------------------------------------------------

-- De naam van een automatisch gevormde groep. Vast, Nederlands, en nooit uit gebruikerstekst.
-- ⚠️ Houd deze lijst gelijk aan `categorie.*` in `src/shared/i18n/nl.ts`; `tests/rls/buddygroepnaam.test.ts` bewaakt dat.
create or replace function public.buddygroepnaam(p_categorie text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select 'Buddygroep ' || case p_categorie
    when 'fitness'      then 'Sport'
    when 'nutrition'    then 'Voeding'
    when 'self_care'    then 'Zelfzorg'
    when 'mindfulness'  then 'Meditatie'
    when 'creativity'   then 'Creativiteit'
    when 'productivity' then 'Productiviteit'
    when 'connection'   then 'Sociaal'
    when 'skills'       then 'Vaardigheden'
    when 'building'     then 'Bouwen'
    when 'business'     then 'Werk'
    when 'study'        then 'Studie'
    else                     'Overig'
  end;
$function$;

revoke all on function public.buddygroepnaam(text) from public, anon, authenticated;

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
  -- ⚠️⚠️ **Eerst het antwoord vastzetten, dan pas kiezen** (0368, QS8-977). Zegt iemand "ja" tussen deze keuze
  --    en de koppeling, dan weigert de trigger op `goal_group_links`, en omdat `vorm_buddygroepen()` geen
  --    exception-blok heeft draait dan de hele ronde terug, voor alle bakken. Met dit slot wacht die wijziging.
  perform 1
  from doel_gevoeligheid d
  where d.goal_id in (select q.goal_id from goal_match_queue q where q.id = any(p_rijen))
  order by d.goal_id
  for share;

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
    -- ⚠️ QS8-977 (0368): alleen een beantwoord doel dat niet gevoelig is. Zie de kop.
    and exists (select 1 from doel_gevoeligheid d where d.goal_id = q.goal_id and not d.gevoelig)
    and q.expires_at > now();

  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 3 then
    return null;
  end if;

  -- ⚠️⚠️ **Een startrij per poging, en de eerste poging is rij 1** (0348). Op
  --    0302 was er alleen die eerste poging, en dan hield wie de rest blokkeert
  --    de hele bak tegen.
  -- ⚠️⚠️ **Hoogstens tien pogingen** (0352, QS8-854). Op 0348 waren het er `v_n`,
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
  -- ⚠️⚠️ **De catalogus is `buddygroepnaam()` en niet de sleutel** (0426, QS8-1029). Hier stond
  --    `initcap(category)`, en dan heette een sportgroep "Buddygroep Fitness".
  insert into groups (name, created_by, invite_code, invite_revoked,
                      huddle_day, tz, zichtbaarheid, ontdekbaar, automatisch)
  values (public.buddygroepnaam(v_cat),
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
$function$;

revoke all on function public.vorm_een_buddygroep(uuid[]) from public, anon, authenticated;

create or replace function public.zoek_buddies_aan(p_goal_id uuid, p_bevestigd boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_status  text;
  v_target  date;
  v_wacht   integer;
  v_groepen integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Niet ingelogd';
  end if;

  -- ⚠️⚠️ **Eén slot per gebruiker, vóór élke telling.** De drie plafonds eronder
  --    zijn lees-dan-schrijf, en PostgREST geeft elk verzoek zijn eigen
  --    transactie: gelijktijdige aanroepen lezen alle hetzelfde oude getal. De
  --    partiële unieke index remt alleen een tweede rij op hetzelfde dóel, dus
  --    twaalf verschillende doelen komen er langs.
  --
  --    📏 Gemeten vóór dit slot, twaalf aanroepen op twaalf doelen van één
  --    gebruiker met een gedeeld startsignaal (werkelijke spreiding 9 ms):
  --    **10** rijen `wachtend`, waar het plafond 3 gelijktijdig en 5 per dag is.
  --    Beide grenzen doorbroken met één burst; mét het slot 3 rijen en negen
  --    keer `too_many_queued`.
  --
  --    ⚠️ Een eerdere meting gaf 8, en een derde gaf 3 — die laatste zónder het
  --    slot, en dus een uitslag die niets bewees. Daar startten de twaalf
  --    psql-processen niet samen: elk moest nog verbinden, dus ze liepen achter
  --    elkaar en de race trad niet op. **Een uitslag die zonder de reparatie
  --    hetzelfde is, meet de reparatie niet** — zelfde klasse als de rode die
  --    niet jouw rode is.
  --
  --    Dit is woordelijk de klasse die QS8-296 in `vraag_ai_job()` sloot (0182),
  --    en dezelfde vorm: `hashtextextended(auth.uid()::text, 0)`. CLAUDE.md bij
  --    regel 19: *fouten worden gekopieerd*.
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 0));

  -- ⚠️⚠️ **QS8-643: een verstreken rij is verlopen, ook als de matcher hem nog
  --    niet heeft omgezet.** Alleen `verloop_buddyzoekopdrachten()` zette
  --    `wachtend` op `verlopen`, en die draait alleen in de Edge Function
  --    `koppelen`. Draait die niet — 📏 hij staat vandaag niet op productie
  --    (`list_edge_functions`, QS8-641) — dan blijft een rij van vijftien dagen
  --    oud `wachtend`, en dan:
  --
  --      * gaf de tak hieronder `already_queued` terug: "opnieuw zoeken" meldde
  --        succes en deed niets;
  --      * telde de rij mee voor het plafond van drie gelijktijdige
  --        zoekopdrachten.
  --
  --    Hier, onder het slot en vóór elke telling, en alleen voor de eigen rijen
  --    van de aanroeper. Dezelfde overgang en dezelfde `decided_at` als
  --    `verloop_buddyzoekopdrachten()`: één betekenis van `verlopen`, twee
  --    plekken die hem mogen zetten.
  update goal_match_queue
  set status = 'verlopen', decided_at = now()
  where user_id = (select auth.uid())
    and status = 'wachtend'
    and expires_at <= now();

  if buddyzoekopdrachten_over() <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  select g.status, g.target_date into v_status, v_target
  from goals g
  where g.id = p_goal_id and g.owner_id = (select auth.uid());

  if v_status is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  if v_status <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'not_active');
  end if;

  -- ⚠️ QS8-977 (0368): de matcher slaat deze doelen over, dus veertien dagen laten wachten zou een belofte zijn die
  --    niemand nakomt (besluit Quinten 22-12, V3).
  if not exists (select 1 from doel_gevoeligheid d where d.goal_id = p_goal_id) then
    return jsonb_build_object('ok', false, 'reason', 'niet_beantwoord');
  end if;
  if exists (select 1 from doel_gevoeligheid d where d.goal_id = p_goal_id and d.gevoelig) then
    return jsonb_build_object('ok', false, 'reason', 'gevoelig');
  end if;

  -- ⚠️⚠️ **De klok van de eigenaar en niet die van de server** — en hier stond
  --    `current_date`. Dat is de dag van de database (📏 `show timezone` geeft
  --    `Etc/UTC` op dit project), en deze tak **weigert** een aanmelding met
  --    `datum_verstreken`. Iemand in een tijdzone vóór of achter UTC kreeg rond
  --    middernacht dus te horen dat zijn streefdatum voorbij was terwijl dat bij
  --    hém niet zo was — domeinregel 2 zegt dat "vandaag" in de tijdzone van de
  --    gebruiker hoort, en een weigering is precies de plek waar dat telt.
  --
  --    `eigenaarsdatum()` is de bestaande helper daarvoor en geen nieuwe
  --    berekening: `(now() at time zone profiles.tz)::date`. `authenticated` mag
  --    hem niet aanroepen; deze functie is definer en komt er wel langs.
  -- ⚠️ QS8-1029 (0426): geen datum is iets anders dan een verstreken datum. Beide weigeren, want de matcher zoekt
  --    op een vergelijkbare streefdatum; alleen de reden, en dus de melding, verschilt (besluit Quinten 23-12, F2 = A).
  if v_target is null then
    return jsonb_build_object('ok', false, 'reason', 'no_target_date');
  end if;
  if v_target < public.eigenaarsdatum((select auth.uid())) then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  -- Idempotent: geen fout, maar ook geen tweede rij. De partiële unieke index
  -- is de tweede grendel, voor het geval twee verzoeken elkaar kruisen.
  if exists (
    select 1 from goal_match_queue q
    where q.goal_id = p_goal_id and q.status = 'wachtend'
  ) then
    return jsonb_build_object('ok', true, 'reason', 'already_queued');
  end if;

  select count(*)::integer into v_wacht
  from goal_match_queue q
  where q.user_id = (select auth.uid()) and q.status = 'wachtend';

  if v_wacht >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'too_many_queued');
  end if;

  -- ⚠️ Hetzelfde plafond als `create_group()` en `join_group_with_code()`. Drie
  --    tellingen van één limiet die verschillend rekenen, is een limiet die van
  --    je route afhangt — 0287 waarschuwt daar zelf voor.
  select count(*)::integer into v_groepen
  from group_members m
  where m.user_id = (select auth.uid()) and m.status <> 'inactive';

  if v_groepen >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'too_many_groups');
  end if;

  insert into goal_match_queue (goal_id, user_id, expires_at)
  values (p_goal_id, (select auth.uid()), now() + interval '14 days');

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.zoek_buddies_aan(uuid, boolean) from public, anon, authenticated;
grant execute on function public.zoek_buddies_aan(uuid, boolean) to authenticated;


-- De bestaande automatische groepen. Alleen de exacte oude vorm, alleen `automatisch`: zie de kop.
update public.groups g
set name = public.buddygroepnaam(c.cat)
from (select unnest(array['fitness','nutrition','self_care','mindfulness','creativity','productivity',
                          'connection','other','business','study','building','skills']) as cat) c
where g.automatisch
  and g.name = 'Buddygroep ' || initcap(replace(c.cat, '_', ' '))
  and g.name <> public.buddygroepnaam(c.cat);
