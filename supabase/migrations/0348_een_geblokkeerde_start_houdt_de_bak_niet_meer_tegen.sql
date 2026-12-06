-- 0348_een_geblokkeerde_start_houdt_de_bak_niet_meer_tegen.sql — lukt een groep
-- vanaf de oudste rij niet, dan probeert `vorm_een_buddygroep()` een andere
-- startrij (QS8-836).
--
-- ROLLBACK-PAD:
--   -- `vorm_een_buddygroep(uuid[])` woordelijk terug uit 0302 §B9. Eén
--   -- `create or replace` met dezelfde handtekening; er verandert geen tabel,
--   -- kolom, grant of index. Daarna houdt wie de rest blokkeert de bak weer tegen.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- De `security-reviewer` vond het bij QS8-832; het bestond al sinds 0300.
--
-- 📏 De functie koos gretig vanaf de oudste rij. A (de oudste) blokkeert B en C,
--    D staat er ook. Na A werden B en C overgeslagen, D kwam erbij, en twee leden
--    is geen groep: `gevormd: 0`, run na run. B, C en D vormen samen een geldige
--    groep en wachtten tot de rij van A verliep — hoogstens veertien dagen. Wie
--    zijn vorige groepsgenoten blokkeert en zich opnieuw aanmeldt, kan zo een
--    dunbezette bak tegenhouden. `tests/rls/buddywachtrij-geblokkeerde-start.test.ts`
--    bouwt dat geval en was op 0302 rood.
--
-- ---------------------------------------------------------------------------
-- Wat er verandert
-- ---------------------------------------------------------------------------
--
-- **Optie A uit het voorstel aan Orchestrator B — gekozen door de orchestrator,
-- ter bevestiging bij Quinten.** Lukt de groep vanaf rij 1 niet, dan wordt rij 2
-- de startrij, dan rij 3, enzovoort. Bij elke poging gaan de overige rijen mee in
-- volgorde van aanmelding. De eerste poging die drie leden haalt, wint.
--
-- ⚠️ **De eerste poging is precies de oude functie.** Wie vandaag gekoppeld
--    wordt, wordt dat ook na deze migratie, met dezelfde mensen. Er verandert
--    alleen iets in een bak die op 0302 niets vormde.
--
-- ⚠️ **De harde eisen staan per kandidaat, in elke poging:** dezelfde
--    categorie en week-startdag als de startrij, één rij per persoon, geen
--    blokkade met iemand die al gekozen is, hoogstens vijf leden. Een andere
--    startrij verandert wíé er in de groep komt, nooit wát er mag.
--
-- ⚠️ **Wie de anderen blokkeert, wacht zelf langer.** In het geval hierboven
--    worden B, C en D gekoppeld en blijft A wachten. Dat is het gevolg van zijn
--    eigen blokkade en geen straf op blokkeren: wie één persoon blokkeert, kan
--    nog steeds met de rest gekoppeld worden (optie B, afgewezen).
--
-- ⚠️ Regel 10: hoogstens `n` pogingen over hoogstens `n` rijen, en de enige
--    aanroeper geeft er hoogstens 50 (`limit 50` in `vorm_buddygroepen()`).
--
-- ⚠️⚠️ **Wat dit doet met de bovengrens van QS8-832.** Die leunde erop dat een
--    bak die vormt zijn oudste rij altijd meeneemt. Dat geldt nu alleen voor de
--    eerste poging. Vormt een bak vanaf een latere startrij, dan blijft zijn
--    oudste rij hangen en houdt hij zijn plaats vooraan — maar hoogstens tot die
--    rij verloopt (veertien dagen). Daarna geldt de bovengrens weer.
--
-- Het lichaam komt van `main` zoals 0302 het definieert (registerdrift,
-- QS8-358); geen andere tak herdefinieert deze functie. Alleen de lus is
-- herschreven. De groep aanmaken, de leden, de koppelingen en de stand van de
-- wachtrij staan er woordelijk.
--
-- laat bewust vallen: for v_rij in
-- laat bewust vallen: select q.id, q.user_id, g.category, p.week_start_day
-- laat bewust vallen: exit when coalesce(array_length(v_leden, 1), 0) >= 5;
-- laat bewust vallen: continue when v_rij.user_id = any(v_leden);
-- laat bewust vallen: continue when v_cat is not null and v_rij.category is distinct from v_cat;
-- laat bewust vallen: continue when v_dag is not null and v_rij.week_start_day is distinct from v_dag;
-- laat bewust vallen: where public.blokkade_tussen(gekozen.u, v_rij.user_id)
-- laat bewust vallen: v_gekozen := v_gekozen || v_rij.id;
-- laat bewust vallen: v_leden   := v_leden   || v_rij.user_id;
-- laat bewust vallen: v_cat     := coalesce(v_cat, v_rij.category);
-- laat bewust vallen: v_dag     := coalesce(v_dag, v_rij.week_start_day);
--   -- De gretige lus vanaf rij 1 wordt een lus over startrijen met dezelfde
--   -- toetsen erin, nu op arrays in plaats van op een record.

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
    and q.expires_at > now();

  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 3 then
    return null;
  end if;

  -- ⚠️⚠️ **Een startrij per poging, en de eerste poging is rij 1** (0348). Op
  --    0302 was er alleen die eerste poging, en dan hield wie de rest blokkeert
  --    de hele bak tegen.
  for v_start in 1 .. v_n loop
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
  insert into groups (name, created_by, invite_code, invite_revoked,
                      huddle_day, tz, zichtbaarheid, ontdekbaar, automatisch)
  values ('Buddygroep ' || initcap(replace(coalesce(v_cat, 'other'), '_', ' ')),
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
$function$

;

revoke all on function public.vorm_een_buddygroep(uuid[]) from public, anon, authenticated;
