-- 0439_een_naam_komt_niet_meer_uit_het_mailadres.sql — een nieuwe gebruiker krijgt geen naam uit zijn
-- mailadres meer; zonder naam doe je niet mee aan groepen en aan het koppelen (QS8-1074)
--
-- ⚠️ VOORLOPIG NUMMER. Deze migratie gaat via de batch-PR van de hoofdorchestrator; 0439 staat
--    ook op twee andere takken (QS8-1065, QS8-1066). Wie als tweede merget, hernummert (QS8-318).
--
-- DUMP VOORAF (verplicht, dit raakt echte gebruikers):
--   pg_dump --data-only --table=public.profiles --column-inserts "$PROD_URL" > profiles-voor-0439.sql
--   Alleen `display_name` verandert, en alleen op de rijen die stap 3 noemt.
--
-- ROLLBACK-PAD:
--   1. update public.profiles p set display_name = schone_naam(split_part(coalesce(u.email, ''), '@', 1))
--        from auth.users u where u.id = p.id and p.display_name is null;
--      (Dat zet precies terug wat stap 3 leegmaakte: die rijen waren per definitie gelijk aan die
--      uitdrukking. Een nieuwe gebruiker zonder naam krijgt zo het oude gedrag. Een adres waarvan
--      het lokale deel leeg normaliseert, haal je uit de dump.)
--      update public.profiles set display_name = 'Naamloos' where display_name is null;
--   2. alter table public.profiles alter column display_name set not null;
--      alter table public.profiles drop constraint profiles_display_name_zichtbaar;
--      alter table public.profiles add constraint profiles_display_name_zichtbaar
--        check (schone_naam(display_name) <> '');
--   3. drop trigger if exists profiles_naam_blijft on public.profiles;
--      drop trigger if exists group_members_lid_heeft_een_naam on public.group_members;
--      drop trigger if exists goal_match_queue_heeft_een_naam on public.goal_match_queue;
--      drop function if exists public.naam_blijft_staan(), public.lid_heeft_een_naam(),
--        public.wachtende_heeft_een_naam();
--   4. `handle_new_user()` opnieuw uit 0291 en `vorm_buddygroepen()` opnieuw uit 0368, ongewijzigd.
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
  --    naamstap van de onboarding. Tot 0439 stond hier het lokale deel van het mailadres als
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
      -- QS8-1074 (0439): wie nog geen naam heeft, doet niet mee aan het koppelen.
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
        -- QS8-1074 (0439): wie nog geen naam heeft, doet niet mee aan het koppelen.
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

