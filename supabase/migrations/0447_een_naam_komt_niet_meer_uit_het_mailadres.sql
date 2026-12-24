-- 0447_een_naam_komt_niet_meer_uit_het_mailadres.sql — een nieuwe gebruiker krijgt geen naam uit zijn
-- mailadres meer; zonder naam doe je niet mee aan groepen en aan het koppelen (QS8-1074)
--
-- ⚠️ Gebouwd als voorlopige 0439. In batch R4b (24-12-2026) hernummerd naar 0447, achter 0439–0446 van
--    QS8-1065, QS8-1066 en QS8-1077. Wie als tweede merget, hernummert (QS8-318).
--
-- DUMP VOORAF (verplicht, dit raakt echte gebruikers):
--   pg_dump --data-only --table=public.profiles --column-inserts "$PROD_URL" > profiles-voor-0447.sql
--   Alleen `display_name` verandert, en alleen op de rijen die stap 3 noemt.
--
-- ROLLBACK-PAD:
--   1. update public.profiles p
--        set display_name = coalesce(nullif(schone_naam(split_part(coalesce(u.email, ''), '@', 1)), ''), 'Naamloos')
--        from auth.users u where u.id = p.id and p.display_name is null;
--      update public.profiles set display_name = 'Naamloos' where display_name is null;
--      (Dat zet terug wat stap 3 leegmaakte: die rijen waren per definitie gelijk aan die uitdrukking,
--      tenzij het adres sindsdien veranderde; dan haal je de oude naam uit de dump. Een nieuwe gebruiker
--      zonder naam krijgt zo het oude gedrag. Het `nullif` vangt een adres waarvan het lokale deel leeg
--      normaliseert: zonder dat weigert `profiles_display_name_len` de hele update.)
--   2. alter table public.profiles alter column display_name set not null;
--      alter table public.profiles drop constraint profiles_display_name_zichtbaar;
--      alter table public.profiles add constraint profiles_display_name_zichtbaar
--        check (schone_naam(display_name) <> '');
--   3. drop trigger if exists profiles_naam_blijft on public.profiles;
--      drop trigger if exists group_members_lid_heeft_een_naam on public.group_members;
--      drop trigger if exists goal_match_queue_heeft_een_naam on public.goal_match_queue;
--      drop function if exists public.naam_blijft_staan(), public.lid_heeft_een_naam(),
--        public.wachtende_heeft_een_naam();
--   4. `handle_new_user()` opnieuw uit 0291 en `vorm_buddygroepen()` opnieuw uit 0368, ongewijzigd;
--      `groepsuitdaging()` uit 0436, `vraag_lidmaatschap_aan()` uit 0145 en
--      `beslis_lidmaatschapsverzoek()` uit 0317, `word_organisatielid()` uit 0316 en `maak_organisatie()` uit 0337 (stap 8, 9 en 10).
--   5. `bevestigingen_van_mijn_weken()` opnieuw uit 0439, met haar `revoke` en `grant` (stap 11).
--
-- Stap 11 breidt de uitkomst van `bevestigingen_van_mijn_weken()` uit met `beoordelaar_bestaat`; deze twee regels
-- uit 0439 komen terug met die kolom erbij (registerdrift, QS8-766):
-- laat bewust vallen: returns table (weekly_goal_id uuid, naam text, avatar_url text, zin text, bevestigd_op timestamptz)
-- laat bewust vallen: select r.weekly_goal_id, r.naam, r.avatar_url, r.zin, r.bevestigd_op
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op productie (alleen gelezen, 24-12-2026). `handle_new_user()` (0291) vulde
--    `display_name` met `schone_naam(split_part(email, '@', 1))`: het lokale deel van het adres,
--    plus-deel inbegrepen. In de automatisch gevormde groep van de koppelpas van 14:45 zagen twee
--    onbekenden zo het adresdeel van een lid als naam, bij "Wie er meedoen" en in het gesprek.
--    Van de vier profielen die er nu staan, heeft er één zijn adresdeel als naam (fa392c).
--
-- 📏 Waarom de naamstap dat niet ving, gemeten in de auth- en edge-logs van W2 (88c0a0): de
--    bevestigingslink logde om 13:07:01 in op een telefoon, om 13:07:07.9 en 13:07:09.4 kwamen de
--    twee PATCH's van `/onboarding/profiel` (de velden, daarna `onboarded_at`). De naamstap stond er
--    wél, maar het veld was vooraf gevuld met de naam uit het adres, en Klaar liet hem staan. De
--    bevestigingslink zelf werkte; met QS8-1070 (#1106) heeft dit niets te maken.
--
-- Besluit van Quinten (24-12-2026, reactie op QS8-1074): leeg tot de naamstap; zonder naam niet
-- in een groep en niet in het koppelen, afgedwongen in de database; waar toch een naam getoond
-- wordt "Nog geen naam"; bestaande namen die exact gelijk zijn aan
-- `schone_naam(split_part(email, '@', 1))` worden leeggemaakt en bij de volgende inlog opnieuw
-- gevraagd.
--
-- ⚠️ "Leeg" is `null` en niet `''`. De CHECKs op deze kolom weigeren een lege string. Zeven
--    laten `null` door zoals elke CHECK, en de achtste (`_zichtbaar`) krijgt dat in stap 1
--    expliciet. Zo blijft er één betekenis per waarde: een naam is zichtbaar en schoon, of er
--    is er geen.
--
-- ⚠️ Ook `full_name` en `name` uit de metadata van een provider vallen weg. Het besluit is
--    "leeg tot de naamstap", en Google staat uit. Een naam die een provider meestuurt is een
--    naam die de gebruiker hier niet zelf gekozen heeft.
--
-- ⚠️ Wat deze migratie bewust niet aanraakt:
--    - `weergavenaam()` (0025) blijft "Een buddy" geven. Hij bakt een naam in de tekst van een
--      systeembericht; "Nog geen naam" zou daar voorgoed blijven staan nadat iemand een naam koos.
--    - `zoek_mensen()` (0272) hoeft niet mee: `lower(null) like …` is nooit waar, dus wie geen naam
--      heeft, wordt niet gevonden.
--    - De RPC's die een naam teruggeven, geven nu `null` voor wie er (nog) geen heeft. De app
--      toont dan "Nog geen naam". Dat gebeurt in de app, omdat het een vertaalde tekst is.
--    - Wie al lid is en zijn naam kwijtraakt in stap 3, blijft lid. De trigger van stap 5 weigert
--      alleen een nieuw lidmaatschap of een terugkeer.

-- ---------------------------------------------------------------------------
-- 1. Een naam mag ontbreken
-- ---------------------------------------------------------------------------

alter table public.profiles alter column display_name drop not null;

-- ⚠️⚠️ **`profiles_display_name_zichtbaar` liet `null` niet door, en dat is gemeten.** Die CHECK
--    is `schone_naam(display_name) <> ''`, en `schone_naam(null)` geeft `''` en niet `null`.
--    De andere zeven vergelijken `display_name = f(display_name)`, en dat is bij `null` onbekend,
--    dus die laten hem door. Alleen deze ene gaat om.
alter table public.profiles drop constraint if exists profiles_display_name_zichtbaar;
alter table public.profiles add constraint profiles_display_name_zichtbaar
  check (display_name is null or schone_naam(display_name) <> '');

-- ---------------------------------------------------------------------------
-- 2. handle_new_user(): geen naam meer, alleen het profiel en een eigen avatarpad
-- ---------------------------------------------------------------------------
--
-- laat bewust vallen: nullif(schone_naam(left(split_part(coalesce(new.email, ''), '@', 1), c_ruwe_grens)), ''),
-- laat bewust vallen: nullif(schone_naam(left(new.raw_user_meta_data ->> 'full_name', c_ruwe_grens)), ''),
-- laat bewust vallen: nullif(schone_naam(left(new.raw_user_meta_data ->> 'name', c_ruwe_grens)), ''),
-- laat bewust vallen: 'Naamloos'

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  -- ⚠️ Een lokale constante en geen functie: zie 0291 en QS8-433 (`0254`).
  c_ruwe_grens constant int := 1000;
begin
  -- ⚠️⚠️ **Geen `display_name` (QS8-1074, besluit Quinten 24-12-2026).** Hij blijft `null` tot de
  --    naamstap van de onboarding. Tot 0447 stond hier het lokale deel van het mailadres als
  --    terugval, en dat zag een onbekende in een automatisch gevormde groep.
  insert into public.profiles (id, avatar_url)
  values (
    new.id,
    -- ⚠️ Alleen een pad dat aan `profiles_avatar_url_eigen_pad` voldoet, begrensd zoals in 0291
    --    (QS8-546): een geldig pad is hoogstens 237 codepunten, dus de grens raakt het nooit.
    case
      when left(new.raw_user_meta_data ->> 'avatar_url', c_ruwe_grens)
             ~ ('^' || new.id::text || '/[A-Za-z0-9._-]{1,200}$')
        then left(new.raw_user_meta_data ->> 'avatar_url', c_ruwe_grens)
      else null
    end
  )
  on conflict (id) do nothing;

  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3. Bestaande namen uit het mailadres worden leeggemaakt
-- ---------------------------------------------------------------------------
--
-- ⚠️ Vóór de trigger van stap 4, die een naam niet meer terug naar leeg laat gaan. Bij een
--    tweede run raakt deze update alleen een rij die intussen wéér precies het adresdeel draagt
--    (iemand typte zijn adresdeel zelf als naam); de trigger staat dan al, dus haal hem eerst weg.
--    Zo is de migratie idempotent tegen de toestand waarvoor ze geschreven is.

drop trigger if exists profiles_naam_blijft on public.profiles;

update public.profiles p
   set display_name = null
  from auth.users u
 where u.id = p.id
   and p.display_name = schone_naam(split_part(coalesce(u.email, ''), '@', 1));

-- ---------------------------------------------------------------------------
-- 4. Een naam die er is, gaat niet meer terug naar leeg
-- ---------------------------------------------------------------------------
--
-- ⚠️ Anders kan een lid van een groep zijn naam weghalen en zo om stap 5 heen: hij blijft lid en
--    heet "Nog geen naam". Geldt ook voor `service_role`; alleen een migratie die deze trigger
--    eerst weghaalt (zoals stap 3) maakt een naam leeg.

create or replace function public.naam_blijft_staan()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  if old.display_name is not null and new.display_name is null then
    raise exception 'naam_kan_niet_leeg'
      using errcode = 'check_violation',
            hint = 'Een naam die er is, gaat niet terug naar leeg (QS8-1074).';
  end if;
  return new;
end;
$function$;

revoke all on function public.naam_blijft_staan() from public, anon, authenticated;

create trigger profiles_naam_blijft
  before update of display_name on public.profiles
  for each row execute function public.naam_blijft_staan();

-- ---------------------------------------------------------------------------
-- 5. Zonder naam geen lid van een groep
-- ---------------------------------------------------------------------------
--
-- ⚠️ Een trigger en geen policy: lidmaatschap ontstaat langs veel `security definer`-paden
--    (`create_group()`, een uitnodiging, een aanvraag, een team, de matcher), en een policy ziet
--    die niet. Deze trigger geldt voor elke rol, ook `service_role`.
-- ⚠️ Alleen een nieuw lidmaatschap of een terugkeer (`inactive` → iets anders). Wie al lid is en in
--    stap 3 zijn naam kwijtraakte, blijft lid en kan vertrekken; terugkomen kan pas met een naam.

create or replace function public.lid_heeft_een_naam()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.status = 'inactive' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status <> 'inactive' then
    return new;
  end if;
  if not exists (
    select 1 from profiles p where p.id = new.user_id and p.display_name is not null
  ) then
    raise exception 'naam_ontbreekt'
      using errcode = 'check_violation',
            hint = 'Zonder naam doe je niet mee aan een groep (QS8-1074).';
  end if;
  return new;
end;
$function$;

revoke all on function public.lid_heeft_een_naam() from public, anon, authenticated;

drop trigger if exists group_members_lid_heeft_een_naam on public.group_members;
create trigger group_members_lid_heeft_een_naam
  before insert or update of status on public.group_members
  for each row execute function public.lid_heeft_een_naam();

-- ---------------------------------------------------------------------------
-- 6. Zonder naam niet in de wachtrij van het koppelen
-- ---------------------------------------------------------------------------
--
-- ⚠️ Na `goal_match_queue_eigenaar` (triggers lopen op naam): die zet `user_id` op de eigenaar van
--    het doel, en pas daarna weet je wiens naam je toetst.

create or replace function public.wachtende_heeft_een_naam()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.status = 'wachtend' and not exists (
    select 1 from profiles p where p.id = new.user_id and p.display_name is not null
  ) then
    raise exception 'naam_ontbreekt'
      using errcode = 'check_violation',
            hint = 'Zonder naam doe je niet mee aan het koppelen (QS8-1074).';
  end if;
  return new;
end;
$function$;

revoke all on function public.wachtende_heeft_een_naam() from public, anon, authenticated;

drop trigger if exists goal_match_queue_heeft_een_naam on public.goal_match_queue;
create trigger goal_match_queue_heeft_een_naam
  before insert or update of status on public.goal_match_queue
  for each row execute function public.wachtende_heeft_een_naam();

-- ---------------------------------------------------------------------------
-- 7. vorm_buddygroepen(): wie nog wacht en zijn naam kwijtraakte, telt niet mee
-- ---------------------------------------------------------------------------
--
-- ⚠️ Stap 6 weigert alleen een nieuwe of heropende wachtrij. Een rij die vóór stap 3 al op
--    `wachtend` stond, blijft staan. Zonder deze twee regels telt zo iemand mee om een bak op drie
--    te krijgen, en werpt daarna de trigger van stap 5 in `vorm_een_buddygroep()`. Dan draait de
--    héle run terug, voor iedereen. Het lichaam is dat van 0368, met alleen deze twee regels erbij.

create or replace function public.vorm_buddygroepen(p_vandaag date, p_max_groepen integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_bak      record;
  v_rijen    uuid[];
  v_groep    uuid;
  v_bakken   integer := 0;
  v_gevormd  integer := 0;
  v_leden    integer := 0;
  v_begin    timestamptz;
  v_budget   interval;
  v_tijd_op  boolean := false;
begin
  -- ⚠️ `hashtextextended(…, 0)` en niet `hashtext(…)`: de rest van dit project
  --    gebruikt de 64-bits variant, en twee sleutelruimtes door elkaar is een
  --    botsing die je nooit terugvindt.
  -- ⚠️ De klok start bij het begin van het statement en niet bij het slot
  --    (`statement_timestamp()`, security-review QS8-854 L1 en QS8-862): dat is
  --    hetzelfde moment waarop de `statement_timeout` van PostgREST begint te
  --    lopen. Wachten op een lopende run telt dus mee.
  v_begin := statement_timestamp();
  perform pg_advisory_xact_lock(hashtextextended('vorm_buddygroepen', 0));

  -- ⚠️⚠️ **Een tijdsbudget van 6 s, ruim onder de 8 s van PostgREST** (QS8-854,
  --    QS8-862). 📏 Op productie heeft `authenticator` een `statement_timeout`
  --    van 8 s (gemeten door B28), en `koppelen` roept deze functie via
  --    PostgREST aan. Een grens erboven wordt nooit bereikt: de echte time-out
  --    valt eerst, en dan draait alles terug. De 2 s marge dekt de laatste bak
  --    (begrensd door de tien startrijen: lokaal ~40 ms, op een trage machine
  --    een veelvoud), de commit en het antwoord.
  --    `alter function … set statement_timeout` in het lichaam werkt niet: de
  --    timer van het buitenste statement loopt al. Daarom de klok zelf.
  -- ⚠️⚠️ **Op is op: stoppen en houden wat er staat** (besluit Orchestrator B,
  --    QS8-862). De controle staat tussen twee bakken, dus er blijft nooit een
  --    half gevormde groep achter: `vorm_een_buddygroep()` maakt een groep in
  --    één aanroep, of niet. Het antwoord zegt `tijd_op: true`.
  --    ⚠️ De prijs: zitten er meer onvormbare bakken vooraan dan er in 6 s
  --    passen, dan bereikt geen run de bakken erachter (de verhongering van
  --    0347, nu pas boven die drempel). Zie de kop.
  -- ⚠️ `goalbuddies.matcher_budget_s` mag het budget alleen **verlagen**
  --    (`least`). Hij bestaat voor de test; een hogere waarde telt niet.
  v_budget := make_interval(secs => least(
    6, coalesce(nullif(current_setting('goalbuddies.matcher_budget_s', true), '')::numeric, 6)
  ));

  -- ⚠️ Null of kleiner dan één vormt niets (0347 punt 4): een run zonder grens
  --    is wat regel 10 uitsluit.
  if coalesce(p_max_groepen, 0) < 1 then
    return jsonb_build_object('bakken', 0, 'gevormd', 0, 'leden', 0);
  end if;

  for v_bak in
    select g.category, public.doelperiode(g.target_date, p_vandaag) as band, p.week_start_day
    from goal_match_queue q
    join goals    g on g.id = q.goal_id
    join profiles p on p.id = q.user_id
    where q.status = 'wachtend'
      -- QS8-1074 (0447): wie nog geen naam heeft, doet niet mee aan het koppelen.
      and p.display_name is not null
      -- ⚠️⚠️ **Een verlopen wachtopdracht hoort in geen enkele bak.** Dit stond
      --    er niet, en de veertiendagenbelofte leunde volledig op de
      --    aanroepvolgorde in de Edge Function — twee aparte HTTP-rondes, dus een
      --    echt venster, en een losse aanroep van deze functie sloeg de
      --    verloopstap over. 📏 Gemeten: drie rijen met `expires_at` zestien
      --    dagen in het verleden gaven `{"gevormd": 1}`. Regel 18 vraag 1: beide
      --    onderdelen klopten, de belofte zat op de naad.
      and q.expires_at > now()
      and g.status = 'active'
      and g.target_date >= p_vandaag
      -- ⚠️ QS8-977 (0368): alleen een beantwoord doel dat niet gevoelig is. Zonder deze regel telt een doel dat
      --    toch niet gekoppeld wordt mee om een bak op drie te krijgen.
      and exists (select 1 from doel_gevoeligheid d where d.goal_id = q.goal_id and not d.gevoelig)
      -- ⚠️ Dezelfde tien-groepengrens als de binnenquery (0347 punt 3): wie vol
      --    zit, telt niet mee om een bak op drie te krijgen.
      and (
        select count(*) from group_members m
        where m.user_id = q.user_id and m.status <> 'inactive'
      ) < 10
    group by g.category, public.doelperiode(g.target_date, p_vandaag), p.week_start_day
    having count(distinct q.user_id) >= 3
    -- ⚠️⚠️ **Wie het langst wacht eerst, en géén `limit`** (0347 punt 1 en 2).
    --    De grens zit in de `exit` hieronder en telt gevormde groepen; een
    --    `limit` hier telde bekeken bakken, en daar verhongerde een vormbare bak
    --    achter twintig onvormbare. De sleutels erachter maken de volgorde
    --    deterministisch bij gelijke tijdstempels.
    order by min(q.created_at), g.category,
             public.doelperiode(g.target_date, p_vandaag), p.week_start_day
  loop
    exit when v_gevormd >= p_max_groepen;
    if clock_timestamp() - v_begin > v_budget then
      v_tijd_op := true;
      exit;
    end if;
    v_bakken := v_bakken + 1;

    -- ⚠️ Hoogstens één rij per gebruiker: iemand met drie wachtende doelen in
    --    dezelfde bak mag die bak niet in zijn eentje vullen.
    -- ⚠️⚠️ **Eerst per persoon de oudste rij, dán de grens van 50** (0355,
    --    QS8-870). Op 0347, 0348 en 0352 pakte de CTE de oudste 50 rijen en ontdubbelde
    --    daarna. De wachtrij staat één wachtende rij per doel toe, niet per
    --    persoon, dus één persoon met 50 doelen in dezelfde bak vulde die 50 in
    --    zijn eentje: na het ontdubbelen bleef er één over, de bak werd elk uur
    --    overgeslagen, en de mensen erachter kwamen nooit aan de beurt.
    -- ⚠️ Vergrendelen en ontdubbelen zijn nog steeds twee stappen: Postgres staat
    --    `for update` niet toe naast `distinct on` of een aggregaat. Nu is de
    --    volgorde omgekeerd: `per_persoon` en `oudste` kiezen zonder slot, en de
    --    subquery onder `array_agg` vergrendelt precies die rijen (`skip locked`)
    --    en toetst status en verloop opnieuw. Zo ligt er geen slot op een rij die
    --    daarna wordt weggegooid. Is de oudste rij van iemand op dat moment door
    --    een andere transactie vergrendeld, dan doet die persoon deze ronde niet
    --    mee; de advisory lock maakt een tweede matcher onmogelijk, dus dat is
    --    alleen een gelijktijdige afmelding.
    with per_persoon as (
      select distinct on (q.user_id) q.id, q.created_at
      from goal_match_queue q
      join goals    g on g.id = q.goal_id
      join profiles p on p.id = q.user_id
      where q.status = 'wachtend'
        -- QS8-1074 (0447): wie nog geen naam heeft, doet niet mee aan het koppelen.
        and p.display_name is not null
        and q.expires_at > now()
        and g.status = 'active'
        and g.category = v_bak.category
        and public.doelperiode(g.target_date, p_vandaag) = v_bak.band
        and p.week_start_day = v_bak.week_start_day
        -- ⚠️ QS8-977 (0368): dezelfde eis als de bakquery, en vóór `distinct on`: anders is iemands oudste rij
        --    zijn gevoelige doel en doet zijn gewone doel erachter nooit mee.
        and exists (select 1 from doel_gevoeligheid d where d.goal_id = q.goal_id and not d.gevoelig)
        and (
          select count(*) from group_members m
          where m.user_id = q.user_id and m.status <> 'inactive'
        ) < 10
      order by q.user_id, q.created_at, q.id
    ), oudste as (
      select pp.id
      from per_persoon pp
      order by pp.created_at, pp.id
      limit 50
    )
    select array_agg(k.id order by k.created_at, k.id) into v_rijen
    from (
      select q.id, q.created_at
      from goal_match_queue q
      where q.id in (select o.id from oudste o)
        and q.status = 'wachtend'
        and q.expires_at > now()
      for update of q skip locked
    ) k;

    continue when coalesce(array_length(v_rijen, 1), 0) < 3;

    v_groep := public.vorm_een_buddygroep(v_rijen);
    continue when v_groep is null;

    v_gevormd := v_gevormd + 1;
    select v_leden + count(*) into v_leden from group_members where group_id = v_groep;
  end loop;

  return jsonb_build_object(
    'bakken', v_bakken, 'gevormd', v_gevormd, 'leden', coalesce(v_leden, 0),
    'tijd_op', v_tijd_op
  );
end;
$function$;

revoke all on function public.vorm_buddygroepen(date, integer) from public, anon, authenticated;


-- ---------------------------------------------------------------------------
-- 8. De schrijver van een afspraak bestaat, ook zonder naam (security-review M2)
-- ---------------------------------------------------------------------------
--
-- `schrijver` is `null` voor een schrijver zonder account (0398), en sinds stap 3 ook voor een schrijver zonder naam.
-- De client las `null` als "geen account" en verborg dan de meldknop: een lid zonder naam kon zo een afspraak schrijven
-- die niemand in de app kon melden. `schrijver_bestaat` scheidt de twee. Het lichaam is een kopie van 0436 (het
-- nieuwste), met alleen die ene sleutel erbij.
create or replace function public.groepsuitdaging(p_group_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $function$
declare
  v_vandaag date;
  v_actief  jsonb;
  v_laatste jsonb;
begin
  -- Niet-lid, uitgezet lid, archief, teamgroep en automatische groep: hetzelfde lege antwoord, dus niets te leren.
  if not lid_van_levende_groep(p_group_id)
     or exists (select 1 from groups g
                where g.id = p_group_id and (g.organization_id is not null or g.automatisch)) then
    return jsonb_build_object('actief', null, 'laatste', null);
  end if;

  v_vandaag := groepsdatum(p_group_id);

  update group_challenges c
     set result_weken = (
           -- ⚠️ Niet `seizoensrecap_cijfers()`: die telt elke week van een doel dat nú gekoppeld is, ook van wie na
           --    afloop lid werd. Hier telt een week alleen als het doel uiterlijk op haar laatste dag gekoppeld was.
           select count(*)::integer
             from weekly_goals w
             join goal_group_links l on l.goal_id = w.goal_id
             join groups g on g.id = l.group_id
            where l.group_id = c.group_id
              and w.status = 'approved'
              and w.cycle_start_date between c.starts_on and c.ends_on
              and (l.linked_at at time zone g.tz)::date <= w.cycle_start_date + 6
              -- QS8-1052 (review ronde 3, L1): niet voor een doel dat deze groep niet ziet.
              and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id)),
         result_at    = now()
   where c.group_id = p_group_id
     and c.result_at is null
     and c.ends_on + 14 < v_vandaag;

  -- Een tweede net naast `ruim_uitdagingen_op()`: valt die taak uit, dan wist de eerste lezer de afspraak.
  update group_challenges c set regels = null
   where c.group_id = p_group_id and c.regels is not null and c.ends_on < v_vandaag;

  -- ⚠️ De naam alleen als er een afspraak is (besluit Quinten 23-12, QS8-948): zonder tekst is er niets om over te
  --    weten wie hem schreef. `van_mij` houdt de meldknop weg bij de schrijver zelf.
  select jsonb_build_object(
           'id',        c.id,
           'starts_on', c.starts_on,
           'ends_on',   c.ends_on,
           'regels',    c.regels,
           'schrijver', case when c.regels is not null
                             then (select p.display_name from profiles p where p.id = c.started_by) end,
           -- QS8-1074 (0447): bestaat de schrijver nog? Los van zijn naam, die sinds 0447 leeg kan zijn.
           'schrijver_bestaat', c.regels is not null
                                and exists (select 1 from profiles p where p.id = c.started_by),
           'van_mij',   coalesce(c.started_by = (select auth.uid()), false))
    into v_actief
  from group_challenges c
  where c.group_id = p_group_id and c.ends_on >= v_vandaag
  order by c.starts_on desc
  limit 1;

  -- ⚠️ Een uitslag van nul wordt bewaard maar niet genoemd: "0 weekdoelen" is een publieke mislukking.
  select jsonb_build_object(
           'starts_on', c.starts_on,
           'ends_on',   c.ends_on,
           'stand',     case when c.result_at is null then 'wordt_geteld' else 'afgerond' end,
           'weken',     nullif(c.result_weken, 0))
    into v_laatste
  from group_challenges c
  where c.group_id = p_group_id and c.ends_on < v_vandaag and c.ends_on + 42 >= v_vandaag
  order by c.starts_on desc
  limit 1;

  return jsonb_build_object('actief', v_actief, 'laatste', v_laatste);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 9. Een aanvraag zonder naam (security-review M3)
-- ---------------------------------------------------------------------------
--
-- `vraag_lidmaatschap_aan()` nam een aanvraag aan van iemand zonder naam, en `beslis_lidmaatschapsverzoek()` liep bij
-- aannemen vast op de exception van stap 5. Nu weigert de eerste met `naam_ontbreekt` en geeft de tweede
-- `aanvrager_zonder_naam`. Beide lichamen zijn een kopie van de nieuwste definitie (0145 en 0317), met alleen die
-- toets erbij. Geen orakel: de aanvrager hoort iets over zichzelf, en de beheerder ziet "Nog geen naam" al in de lijst.
CREATE OR REPLACE FUNCTION public.vraag_lidmaatschap_aan(p_group_id uuid, p_bericht text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_ontdekbaar boolean;
  v_status     text;
begin
  if (select auth.uid()) is null then
    raise exception 'Niet ingelogd';
  end if;

  -- QS8-1074 (0447): zonder naam geen aanvraag. Anders wacht er een verzoek dat de beheerder niet kan aannemen.
  if not exists (select 1 from profiles p where p.id = (select auth.uid()) and p.display_name is not null) then
    return jsonb_build_object('ok', false, 'reason', 'naam_ontbreekt');
  end if;

  if lidmaatschapsverzoeken_over() <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  select g.ontdekbaar, g.status into v_ontdekbaar, v_status
  from groups g where g.id = p_group_id;

  -- ⚠️ Eén antwoord voor "bestaat niet", "is niet ontdekbaar" en sinds QS8-232
  --    ook "er zit een blokkade tussen". Drie antwoorden zouden van deze functie
  --    een aftastinstrument maken.
  if v_ontdekbaar is not true
     or v_status = 'archived'
     or blokkade_met_groep(p_group_id, (select auth.uid()))
  then
    return jsonb_build_object('ok', false, 'reason', 'not_open');
  end if;

  if exists (
    select 1 from group_members m
    where m.group_id = p_group_id
      and m.user_id = (select auth.uid())
      and m.status <> 'inactive'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'already_member');
  end if;

  insert into group_join_requests (group_id, user_id, bericht)
  values (p_group_id, (select auth.uid()), nullif(btrim(coalesce(p_bericht, '')), ''))
  on conflict do nothing;

  return jsonb_build_object('ok', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.beslis_lidmaatschapsverzoek(p_request_id uuid, p_naar text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  r            group_join_requests;
  v_bestaand   text;
  v_leden      integer;
  v_groepen    integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Niet ingelogd';
  end if;

  if p_naar is null or p_naar not in ('accepted', 'declined') then
    return jsonb_build_object('ok', false, 'reason', 'unknown_decision');
  end if;

  select * into r from group_join_requests where id = p_request_id for update;

  if r.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if not is_group_admin(r.group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_admin');
  end if;

  if r.status <> 'pending' then
    return jsonb_build_object('ok', false, 'reason', 'already_decided');
  end if;

  -- QS8-232, route 3. Afwijzen mag altijd; aannemen niet.
  if p_naar = 'accepted' and blokkade_met_groep(r.group_id, r.user_id) then
    return jsonb_build_object('ok', false, 'reason', 'blocked');
  end if;

  -- QS8-1074 (0447): een aanvrager die zijn naam sindsdien kwijt is (stap 3), kan nog niet binnen. Een nette reden in
  -- plaats van de exception van `lid_heeft_een_naam()`; het verzoek blijft open tot hij een naam heeft.
  if p_naar = 'accepted'
     and not exists (select 1 from profiles p where p.id = r.user_id and p.display_name is not null) then
    return jsonb_build_object('ok', false, 'reason', 'aanvrager_zonder_naam');
  end if;

  if p_naar = 'accepted' then
    -- ⚠️ De gróepsrij eerst, en pas daarna de lidmaatschapsrij. Zie de kop: de
    --    omgekeerde volgorde gaf een gemeten deadlock met `verwijder_lid()`.
    perform 1 from groups where id = r.group_id for update;

    select m.status into v_bestaand
    from group_members m
    where m.group_id = r.group_id and m.user_id = r.user_id
    for update;

    -- ⚠️ **De grenzen vóór het verzoek als afgehandeld te merken**, anders
    --    staat het verzoek op `accepted` terwijl er niets gebeurd is — precies
    --    de klasse waar dit issue over gaat.
    -- ⚠️ QS8-653, criterium 8: een teamgroep neemt alleen leden van zijn
    --    organisatie aan. Een eigen reden mag hier: de beslisser is beheerder en
    --    weet al bij welke groep het verzoek hoort.
    if v_bestaand is distinct from 'active'
       and exists (select 1 from groups g where g.id = r.group_id and g.organization_id is not null)
       and not public.actief_organisatielid(
             (select g.organization_id from groups g where g.id = r.group_id), r.user_id) then
      return jsonb_build_object('ok', false, 'reason', 'not_org_member');
    end if;

    if v_bestaand is distinct from 'active' then
      select count(*) into v_leden
      from group_members
      where group_id = r.group_id and status <> 'inactive';

      -- QS8-653: 25 voor een teamgroep (besluit 27), 12 voor elke andere.
      if v_leden >= public.ledenplafond(r.group_id) then
        return jsonb_build_object('ok', false, 'reason', 'group_full');
      end if;

      -- Dezelfde telling als in `join_group_with_code()` en `create_group()`:
      -- twee tellingen van hetzelfde plafond die verschillend rekenen, is een
      -- limiet die van je route afhangt.
      select count(*) into v_groepen
      from group_members m
      join groups g on g.id = m.group_id
      where m.user_id  = r.user_id
        and m.status  <> 'inactive'
        and g.status  <> 'archived';

      if v_groepen >= 10 then
        return jsonb_build_object('ok', false, 'reason', 'too_many_groups');
      end if;
    end if;
  end if;

  update group_join_requests
     set status = p_naar, decided_by = (select auth.uid()), decided_at = now()
   where id = p_request_id;

  if p_naar = 'accepted' then
    if v_bestaand is null then
      -- ⚠️ `on conflict do nothing` blijft staan: het `for update` hierboven nam
      --    geen slot omdat er geen rij was, dus de aanvrager kan intussen via
      --    een uitnodigingslink binnengekomen zijn. Zie de kop.
      insert into group_members (group_id, user_id, role, status)
      values (r.group_id, r.user_id, 'member', 'active')
      on conflict do nothing;

    elsif v_bestaand <> 'active' then
      -- De terugkeer waar het verzoek om vroeg. `role` gaat mee naar 'member':
      -- zie de kop.
      -- ⚠️ **De benoemde uitzondering voor `guard_group_member_update()`** —
      --    QS8-356. Die guard weigert sinds die migratie zowel een rolwijziging
      --    van een ander als `inactive → active` van een ander; dit is de plek
      --    waar allebei wél horen, want het lid heeft er zélf om gevraagd.
      perform set_config('app.lidmaatschap_besloten', r.group_id::text, true);

      update group_members
         set status = 'active',
             role   = 'member'
       where group_id = r.group_id and user_id = r.user_id;

      -- ⚠️ Meteen weer leeg — zelfde reden als bij `verlaat_groep()`.
      perform set_config('app.lidmaatschap_besloten', '', true);
    end if;
    -- v_bestaand = 'active': de gewenste toestand is al bereikt. Niets te doen,
    -- en het verzoek is terecht als aangenomen afgehandeld.
  end if;

  insert into group_events (group_id, actor_id, event_type, old_value, new_value)
  values (
    r.group_id,
    (select auth.uid()),
    'join_request_decided',
    jsonb_build_object('status', 'pending'),
    jsonb_build_object('status', p_naar)
  );

  return jsonb_build_object('ok', true, 'status', p_naar);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 10. Ook een organisatie vraagt een naam (besluit Quinten 24-12-2026, L6 uit de security-review)
-- ---------------------------------------------------------------------------
--
-- Een organisatielid zonder naam staat als "Nog geen naam" in de ledenlijst van zijn organisatie, en een
-- collega weet dan niet wie dat is. `word_organisatielid()` en `maak_organisatie()` weigeren nu met
-- `naam_ontbreekt`. Beide lichamen zijn letterlijk gekopieerd uit de gedeployde functie
-- (`pg_get_functiondef()`, gelijk aan 0316 en 0337), met alleen deze toets erbij. Wie al lid is en zijn
-- naam in stap 3 kwijtraakte, blijft lid: de toets staat in de handeling en niet op de tabel.

CREATE OR REPLACE FUNCTION public.word_organisatielid(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 set search_path = public, pg_temp
AS $function$
declare
  v_uid     uuid := (select auth.uid());
  v_org     organizations%rowtype;
  v_bestaat text;
begin
  if v_uid is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;

  -- QS8-1074, besluit Quinten 24-12-2026 (L6): ook een organisatie vraagt een naam. Vóór de lock en de
  -- dagteller, zodat een weigering niets verbruikt. ⚠️ Alleen voor een profiel dat bestaat: een verwijderd
  -- account heeft er geen, en zijn token hoort verderop de weigering van QS8-988 te krijgen (`42501`), geen
  -- nette reden. `tests/rls/dagteller-na-accountverwijdering.test.ts` bewaakt dat.
  if exists (select 1 from profiles p where p.id = v_uid and p.display_name is null) then
    return jsonb_build_object('ok', false, 'reason', 'naam_ontbreekt');
  end if;

  -- ⚠️ Eén aanroep per gebruiker tegelijk (security-ronde, L1): anders tellen
  --    N gelijktijdige aanroepen allemaal dezelfde stand onder het plafond.
  perform pg_advisory_xact_lock(hashtext('organisatielidmaatschap:' || v_uid::text));

  if public.dagteller_stand('organisatiepogingen', 'gebruiker', v_uid::text, interval '1 day') >= 20 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;
  perform public.tel_dagteller('organisatiepogingen', 'gebruiker', v_uid::text, 20,
                               interval '1 day', 'pogingen om lid te worden');

  -- Onbekend, ingetrokken en gearchiveerd geven allemaal `invalid`: geen orakel.
  select * into v_org
    from organizations
   where invite_code = p_code and invite_revoked = false and status = 'active';
  if v_org.id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select status into v_bestaat
    from organization_members
   where organization_id = v_org.id and user_id = v_uid;
  if v_bestaat = 'inactive' then
    return jsonb_build_object('ok', false, 'reason', 'removed');
  end if;
  if v_bestaat = 'active' then
    return jsonb_build_object('ok', true, 'organization_id', v_org.id);
  end if;

  if (select count(*) from organization_members m
        join organizations o on o.id = m.organization_id
       where m.user_id = v_uid and m.status = 'active' and o.status = 'active') >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'te_veel_organisaties');
  end if;

  insert into organization_members (organization_id, user_id, role, status)
  values (v_org.id, v_uid, 'member', 'active')
  on conflict (organization_id, user_id) do nothing;

  return jsonb_build_object('ok', true, 'organization_id', v_org.id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.maak_organisatie(p_naam text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 set search_path = public, pg_temp
AS $function$
declare
  v_uid   uuid := (select auth.uid());
  v_naam  text;
  v_vorig text;
  v_id    uuid;
begin
  if v_uid is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;

  -- QS8-1074, besluit Quinten 24-12-2026 (L6): ook een organisatie vraagt een naam. Vóór de lock en de
  -- dagteller, zodat een weigering niets verbruikt. ⚠️ Alleen voor een profiel dat bestaat: een verwijderd
  -- account heeft er geen, en zijn token hoort verderop de weigering van QS8-988 te krijgen (`42501`), geen
  -- nette reden. `tests/rls/dagteller-na-accountverwijdering.test.ts` bewaakt dat.
  if exists (select 1 from profiles p where p.id = v_uid and p.display_name is null) then
    return jsonb_build_object('ok', false, 'reason', 'naam_ontbreekt');
  end if;

  -- Toelating (QS8-776, 0337): alleen wie op de allowlist staat. Vóór de lock en de dagteller, zodat een
  -- weigering niets verbruikt en niets over naam of plafond verraadt.
  if not exists (select 1 from organisatie_aanmakers a where a.user_id = v_uid) then
    return jsonb_build_object('ok', false, 'reason', 'niet_toegelaten');
  end if;

  -- ⚠️ Eén aanroep per gebruiker tegelijk (security-ronde, L1): anders tellen
  --    N gelijktijdige aanroepen allemaal dezelfde stand onder het plafond.
  perform pg_advisory_xact_lock(hashtext('organisatielidmaatschap:' || v_uid::text));

  -- Grove bovengrens vóór de dure normalisatie (zelfde reden als 0287).
  if char_length(coalesce(p_naam, '')) > 1000 then
    return jsonb_build_object('ok', false, 'reason', 'ongeldige_naam');
  end if;

  -- Tot een vast punt, want `schone_naam()` is niet idempotent (0287).
  v_naam := coalesce(p_naam, '');
  for i in 1..5 loop
    v_vorig := v_naam;
    v_naam  := public.schone_naam(v_vorig);
    exit when v_naam = v_vorig;
  end loop;
  if char_length(v_naam) < 1 or char_length(v_naam) > 80 then
    return jsonb_build_object('ok', false, 'reason', 'ongeldige_naam');
  end if;

  -- Dagteller (regel 5): drie nieuwe organisaties per persoon per etmaal.
  if public.dagteller_stand('organisaties', 'gebruiker', v_uid::text, interval '1 day') >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  if (select count(*) from organization_members m
        join organizations o on o.id = m.organization_id
       where m.user_id = v_uid and m.status = 'active' and o.status = 'active') >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'te_veel_organisaties');
  end if;

  for poging in 1..5 loop
    begin
      insert into organizations (name, created_by) values (v_naam, v_uid)
      returning id into v_id;
      exit;
    exception
      when unique_violation then null;  -- codebotsing: nieuwe default, opnieuw
      when check_violation then
        return jsonb_build_object('ok', false, 'reason', 'ongeldige_naam');
    end;
  end loop;
  if v_id is null then
    raise exception 'Geen vrije uitnodigcode na vijf pogingen';
  end if;

  insert into organization_members (organization_id, user_id, role, status)
  values (v_id, v_uid, 'admin', 'active');

  perform public.tel_dagteller('organisaties', 'gebruiker', v_uid::text, 3,
                               interval '1 day', 'nieuwe organisaties');

  return jsonb_build_object('ok', true, 'organization_id', v_id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 11. Wie je week bevestigde, bestaat ook zonder naam (security-review batch R4b, B1)
-- ---------------------------------------------------------------------------
-- `bevestigingen_van_mijn_weken()` (0439, QS8-1065) gaf `naam = null` alleen voor een beoordelaar die zijn
-- account verwijderd had, en de app toonde dan "Een oud-lid". Sinds stap 3 hierboven kan een beoordelaar die er
-- nog is ook `null` als naam hebben, en dan zei de kaart dat iemand vertrokken was die nog in je groep zit, met
-- zijn gezicht en zin erbij. Zelfde klasse en zelfde vorm als `schrijver_bestaat` in stap 8: een boolean, geen
-- naam. Het lichaam is een kopie van 0439 met één kolom erbij; `drop` omdat `or replace` het returntype niet
-- kan wijzigen. ROLLBACK: deze functie opnieuw uit 0439, ongewijzigd, met haar `revoke` en `grant`.
drop function if exists public.bevestigingen_van_mijn_weken(uuid[]);
create or replace function public.bevestigingen_van_mijn_weken(p_weekly_goal_ids uuid[])
returns table (weekly_goal_id uuid, naam text, avatar_url text, zin text, bevestigd_op timestamptz,
               beoordelaar_bestaat boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.weekly_goal_id, r.naam, r.avatar_url, r.zin, r.bevestigd_op, r.beoordelaar_bestaat
  from (
    select c.weekly_goal_id,
           p.display_name as naam,
           p.avatar_url,
           -- In een groep die vindbaar is of was, gaat de zin niet mee: een onbekende zou je
           -- elke week een briefje kunnen sturen dat niemand anders ziet en dat je niet kunt
           -- melden (security-review 24-12, open bij Quinten). De naam blijft.
           case when g.ooit_vindbaar then null else a.comment end as zin,
           a.created_at   as bevestigd_op,
           a.approver_id is not null as beoordelaar_bestaat,
           a.id,
           row_number() over (partition by c.weekly_goal_id order by a.created_at, a.id) as nr
    from completions c
    join weekly_goals w         on w.id = c.weekly_goal_id
    join completion_approvals a on a.completion_id = c.id
    join groups g               on g.id = a.group_id
    left join profiles p        on p.id = a.approver_id
    where (select auth.uid()) is not null
      -- Een tweedimensionale array zou de slice hieronder omzeilen.
      and coalesce(array_ndims(p_weekly_goal_ids), 1) = 1
      and c.weekly_goal_id = any (p_weekly_goal_ids[1:20])
      and c.superseded_by is null
      and w.status = 'approved'
      and a.subject_id = (select auth.uid())
      and a.status = 'approved'
      and not exists (select 1 from approval_withdrawals x where x.approval_id = a.id)
      and not exists (select 1 from user_blocks b
                      where b.blocker_id = a.subject_id
                        and b.blocked_id = a.approver_id)
  ) r
  where r.nr <= 5
  order by r.weekly_goal_id, r.bevestigd_op, r.id;
$$;

revoke all on function public.bevestigingen_van_mijn_weken(uuid[]) from public, anon, authenticated;
grant execute on function public.bevestigingen_van_mijn_weken(uuid[]) to authenticated;
