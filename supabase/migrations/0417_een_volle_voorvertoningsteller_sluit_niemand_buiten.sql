-- 0417_een_volle_voorvertoningsteller_sluit_niemand_buiten.sql — `invite_preview()` weigert niemand meer door andermans aanroepen. QS8-975.
--
-- ⚠️ VOORLOPIG NUMMER 0417 (22-12-2026, `npm run migratie:nieuw`). Wie als tweede merget, hernummert (QS8-318).
-- ⚠️ Landt ná 0371 (QS8-947, #956): het lichaam hieronder is dat van 0371, met alleen het tellerblok vervangen. In de batch (M) kwamen de drie regels `'ruim_standaard'` van 0370 (QS8-925, #1039) en de V8-poort op de doeltitel van 0368 (QS8-977) er weer bij: M2 kopieerde 0371 van vóór die merges.
--    Landt QS8-925 (#957, `ruim_standaard`) eerder, neem dat veld dan over in élke kaart hieronder, ook in de zuinige.
--
-- ROLLBACK-PAD:
--   create or replace function public.invite_preview(text) … -- het lichaam uit 0371
--   delete from public.dagtellers where domein = 'uitnodigingskaart';
--   -- Er gaat niets verloren behalve lopende uurtellers. ⚠️ Terugdraaien zet de blokkade weer open.
--
-- Alleen commentaar van 0371 is vervangen, geen regel code:
-- laat bewust vallen: --    Die DoS is dus echt maar niet van deze migratie: hij hoort bij 0131 en
-- laat bewust vallen: --    bestaat voor íedereen met de code. Hij staat als rij in
-- laat bewust vallen: --    `docs/ENGINEER-REVIEW.md`. De volgorde blijft staan om de reden hierboven,
-- laat bewust vallen: --    die wél houdt.
-- laat bewust vallen: -- ⚠️ Eén statement, en dat is de hele afdwinging. Lezen-dan-schrijven laat
-- laat bewust vallen: --    twee gelijktijdige aanroepen allebei dezelfde stand zien en allebei
-- laat bewust vallen: --    doorlopen; `on conflict do update` neemt de rijvergrendeling en telt
-- laat bewust vallen: --    daarbinnen op. Het venster schuift in dezelfde uitdrukking mee, zodat er
-- laat bewust vallen: --    geen tweede statement is dat ertussen kan vallen.
-- laat bewust vallen: -- ⚠️ Een eigen antwoord, en niet `null`. `null` betekent hier sinds 0019
-- laat bewust vallen: --    "ingetrokken, verlopen of nooit bestaan" — dat is met opzet één antwoord
-- laat bewust vallen: --    voor drie gevallen, zodat de functie geen orakel is. Zou een bereikte
-- laat bewust vallen: --    limiet óók `null` geven, dan krijgt een échte genodigde te horen dat zijn
-- laat bewust vallen: --    uitnodiging niet meer geldt, terwijl hij morgen gewoon werkt. Dat is een
-- laat bewust vallen: --    ander soort fout dan het orakel dat 0019 wilde voorkomen: het verraadt
-- laat bewust vallen: --    niets over welke codes bestaan, want je bent hier alleen als je code
-- laat bewust vallen: --    klopte.
--
-- Idempotent: één `create or replace` en één `comment`. Handtekening en returntype blijven gelijk, dus de grant van 0131
-- (anon, authenticated) blijft staan. Geen nieuwe tabel: `dagtellers` (0234) kent de soort `gebruiker` al.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 0131 gaf dit eindpunt één teller per groep, 60 per uur. Die teller was gedeeld door iedereen met de code, en dus door
-- één persoon vol te maken: daarna kreeg elke genodigde een uur lang `limiet_bereikt`, en de app toont dan een fout
-- zonder knop om een account te maken of mee te doen. De deelkaart met QR-code (QS8-931) maakt de code vindbaar.
--
-- Besluit Quinten 22-12-2026 (reactie op QS8-975): zonder account zie je boven de limiet de kaart zonder ledental;
-- ingelogd geldt een eigen teller van 60 per uur over alle groepen samen. Geen limiet per IP-adres.
--
-- ⚠️ Wat dit niet is: een rem op het aantal aanroepen. Het begrenst het werk per aanroep; volume afknijpen hoort vóór
--    Postgres (QS8-141). Zie `docs/decisions/2026-12-22-een-gedeelde-limiet-die-weigert-is-zelf-de-aanval.md`.
--
-- Domeinregel 7: geen nieuw veld en geen nieuw groepsoppervlak. Een ontbrekend ledental zegt alleen dat de link het
-- afgelopen uur vaak geopend is, niets over een persoon.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.invite_preview(code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  g          groups%rowtype;
  aantal     integer;
  leden      jsonb;
  teller     integer;
  ingelogd   boolean := auth.uid() is not null;
  -- QS8-807 (0342): is de aanroeper een actief organisatielid? Bepaalt alleen de vlag `teamgroep`.
  teamlid    boolean;
  -- QS8-947 (0371): is de aanroeper een actief lid van díe groep? Alleen een lid krijgt namen en doelen.
  lid        boolean;
begin
  select * into g
  from groups
  where invite_code = code
    and invite_revoked = false
    and status <> 'archived';

  if g.id is null then
    return null;
  end if;

  -- ⚠️⚠️ **Wie eruit gezet is of geblokkeerd, krijgt dezelfde `null` — 0277,
  --    QS8-502.** `join_group_with_code()` draagt deze twee toetsen al (blokkade
  --    -> `invalid`, `inactive` -> `removed`); alleen de lééskant miste ze, en
  --    dat is de naad: toetreden was dicht, de kaart erboven niet.
  --
  --    📏 Gemeten vóór deze migratie, met een lid op `inactive` én geblokkeerd
  --    door de eigenaar: `invite_preview()` gaf `goal_title` = 'Stoppen met
  --    drinken' en de volledige `display_name`, in een groep op `beschermd`.
  --
  -- ⚠️ **`null` en niet een eigen antwoord, en dat is de vorm van dit huis.**
  --    0019 maakte `null` één antwoord voor "ingetrokken, verlopen of nooit
  --    bestaan", juist zodat deze functie geen orakel is; QS8-232 voegde bij
  --    `vraag_lidmaatschap_aan()` de blokkade toe aan één bestaand antwoord om
  --    dezelfde reden. Een eigen `reason` hier zou van blokkeren — dat stil
  --    hoort te zijn (0145: *"hij krijgt geen bericht en kan het nergens zien"*)
  --    — iets maken dat je kunt aflezen.
  --
  -- ⚠️⚠️ **En de toets staat vóór de teller, niet erna — om de teller zelf geen
  --    orakel te laten zijn.** Een ongeldige code keert terug vóór de
  --    `insert … on conflict` en laat dus géén tellerrij achter. Stond de
  --    wachttak eráchter, dan liet een géldige code wél een rij achter, ook voor
  --    wie uitgesloten is — en dan is het verschil tussen *"deze code bestaat
  --    niet"* en *"jij bent eruit"* af te lezen aan de teller. Nu lijken die twee
  --    ook in wat ze achterlaten op elkaar, en dat is de hele bedoeling van het
  --    ééne antwoord hierboven.
  --
  --    ⚠⚠ **Hier stond een ánder argument, en dat was aantoonbaar onwaar.** Er
  --    stond dat een weggestuurd lid anders de teller van 0131 zou kunnen
  --    volstoken en zo het uitnodigen van de hele groep een uur kon stilleggen.
  --    📏 Gemeten in de security-review: dat kan hij nog steeds — hij logt uit.
  --    De wachttak begint met `auth.uid() is not null`, en `invite_preview()` is
  --    `anon`-uitvoerbaar (over HTTP bevestigd: 200 zonder `Authorization`).
  --    Dezelfde persoon, uitgelogd, krijgt de kaart én hoogt de teller op.
  --
  --    Die DoS is sinds 0417 (QS8-975) weg: een volle groepsteller weigert niemand
  --    meer. De volgorde blijft staan om de reden hierboven, die wél houdt, en
  --    geldt nu voor allebei de tellers.
  -- ⚠⚠ **`not mag_groep_lezen()` staat er om een gemeten reden en niet uit
  --    voorzichtigheid.** Zonder die voorwaarde sluit deze tak ook **actieve
  --    leden** buiten hun éégen groep, en dat is met één stille handeling over de
  --    hele groep af te dwingen:
  --
  --    📏 Gemeten (gevonden in de security-review): Anna is actief admin met
  --    `mag_groep_lezen() = t` en `status = 'active'`. Bram, ook actief lid,
  --    roept `blokkeer(anna)` aan. Daarna geeft `invite_preview()` aan Anna
  --    `null` voor de code van haar éigen groep.
  --
  --    De oorzaak is dat `blokkade_met_groep()` niet vraagt *"is deze persoon
  --    eruit gezet"* maar *"zit er ergens in deze groep een blokkade tussen deze
  --    persoon en een actief lid"* — symmetrisch en groepsbreed. En blokkeren
  --    beéindigt geen lidmaatschap (0145; `blokkeerLid()` en `zetEruit()` zijn in
  --    `app/groep/leden/[id].tsx` twee knoppen), dus twee leden van dézelfde
  --    groep kúnnen een blokkade tussen zich hebben.
  --
  --    ⚠️ Het misbruikpad is gewoon hoofdgedrag: één lid blokkeert in het
  --    ledenscherm de andere elf — geen beheerdersrecht nodig, en
  --    `blokkades_plafond()` staat op 500 per dag — waarna niemand in die groep
  --    zijn eigen uitnodigingskaart nog ziet. Het scherm meldt dan dat de
  --    uitnodiging is ingetrokken, wat onwaar is, en blokkeren is stil, dus de
  --    oorzaak is niet te vinden. Alleen de blokkeerder kan het opheffen.
  --
  --    Een actief lid dat de kaart wél krijgt lekt niets: alles erop — namen en
  --    doeltitels van zijn groepsgenoten — leest hij toch al via de gewone,
  --    `mag_groep_lezen()`-afgeschermde oppervlakken.
  if (select auth.uid()) is not null
     and not mag_groep_lezen(g.id)
     and (
       blokkade_met_groep(g.id, (select auth.uid()))
       or exists (
         select 1 from group_members m
         where m.group_id = g.id
           and m.user_id = (select auth.uid())
           and m.status = 'inactive'
       )
     )
  then
    return null;
  end if;

  -- ⚠️⚠️ QS8-975 (0417): twee tellers, want één gedeelde teller was zelf de aanval. Tot 0417 telden alle aanroepen op de
  --    groep, en 61 anonieme verzoeken sloten de uitnodiging een uur voor iedereen.
  if ingelogd then
    -- Per gebruiker, over alle groepen samen: niemand kan de teller van een ander vullen.
    -- ⚠️ Het plafond gaat als grootste integer mee en de grens staat hier. `tel_dagteller()` wérpt boven zijn plafond en
    --    rolt dan zijn eigen telling terug; dit scherm hoort een net antwoord te krijgen. Tellen en lezen is zo één
    --    statement met één rijvergrendeling, dus twee gelijktijdige aanroepen zien nooit dezelfde stand.
    teller := public.tel_dagteller(
      'uitnodigingskaart', 'gebruiker', (select auth.uid())::text, 2147483647, interval '1 hour', 'voorvertoningen');

    -- ⚠️ Een eigen antwoord, en niet `null`. `null` betekent hier sinds 0019 "ingetrokken, verlopen of nooit bestaan";
    --    wie zijn eigen limiet raakt hoort niet te horen dat de uitnodiging niet meer geldt. Het verraadt niets over
    --    welke codes bestaan, want je bent hier alleen als je code klopte.
    if teller > 60 then
      return jsonb_build_object('limiet_bereikt', true);
    end if;
  else
    -- Per groep: een oningelogde aanroeper heeft geen id, en een IP-adres is een header die hij zelf zet (0131).
    -- ⚠️ Eerst kijken zonder vergrendeling: is het venster al vol, dan schrijven we niet meer. Anders wacht elke
    --    bezoeker tijdens een stroom aanroepen op dezelfde rij, en een wachttijd die verloopt is alsnog een weigering.
    --    Dit leest alleen of het al vol wás; onder de limiet beslist de atomaire telling hieronder.
    select l.aantal into teller
    from invite_preview_limits l
    where l.group_id = g.id and l.venster_start >= now() - interval '1 hour';

    if teller is null or teller <= 60 then
      -- ⚠️ Eén statement, en dat is de hele afdwinging. Lezen-dan-schrijven laat twee gelijktijdige aanroepen allebei
      --    dezelfde stand zien; `on conflict do update` neemt de rijvergrendeling en telt daarbinnen op.
      insert into invite_preview_limits as l (group_id, venster_start, aantal)
      values (g.id, now(), 1)
      on conflict (group_id) do update
        set venster_start = case
              when l.venster_start < now() - interval '1 hour' then now()
              else l.venster_start
            end,
            aantal = case
              when l.venster_start < now() - interval '1 hour' then 1
              else l.aantal + 1
            end
      returning l.aantal into teller;
    end if;

    -- ⚠️⚠️ Boven de limiet geen weigering maar een zuinige kaart (besluit Quinten 22-12-2026, vraag 1a): alles wat al in
    --    `g` gelezen is, zonder de ledentelling. `member_count` ontbreekt met opzet en is niet `null` of 0: het is niet
    --    geteld. `limiet_bereikt` staat er niet bij, want daarop toont de app een fout zonder knoppen.
    --    ⚠️ Komt er een veld bij op de kale kaart hieronder, zet het dan ook hier: wat iemand moet weten vóór hij
    --    meedoet (zichtbaarheid, A41) mag nooit van de drukte afhangen.
    if teller > 60 then
      return jsonb_build_object(
        'group_id',       g.id,
        'group_name',     g.name,
        'icon',           g.icon,
        'huddle_day',     g.huddle_day,
        'zichtbaarheid',  g.zichtbaarheid,
        'klassement_aan', g.klassement_aan,
        -- QS8-925 (0370), in de batch erbij: dezelfde boolean over de groep als op de kale kaart hieronder.
        'ruim_standaard', g.ruim_standaard,
        'teamgroep',      false,
        'detailed',       false,
        'members',        '[]'::jsonb
      );
    end if;
  end if;

  select count(*) into aantal
  from group_members
  where group_id = g.id and status <> 'inactive';

  -- ⚠️⚠️ QS8-947 (0371). Wie geen actief lid van díe groep is, krijgt een kale kaart: groepsnaam, icoon, huddledag,
  --    zichtbaarheid, klassement, aantal leden en group_id, en verder niets. `members` is leeg en `detailed` is
  --    false, voor anon én voor elke ingelogde buitenstaander, in een gewone en in een teamgroep, in een beschermde
  --    en in een open groep, BEHALVE voor een actief organisatielid van een teamgroep (besluit d2 hieronder). Een lid ziet wat hij vandaag ziet. `teamgroep` blijft de uitkomst van 0342
  --    (`teamlid`): alleen `true` voor een actief organisatielid, voor al het andere `false`.
  --    `mag_groep_lezen()` is dezelfde toets als in de wachttak hierboven: actief lid; een blokkade tussen leden verandert dit niet.
  teamlid := g.organization_id is not null
             and ingelogd
             and public.actief_organisatielid(g.organization_id, (select auth.uid()));
  lid := ingelogd and public.mag_groep_lezen(g.id);

  -- Besluit Quinten 22-12-2026, d2 (b): een actief organisatielid buiten de teamgroep HOUDT de volle kaart, zoals
  -- in 0342 (QS8-807). Dus alleen wie geen lid is én geen actief lid van díe organisatie is, krijgt de kale kaart.
  -- De uitsluiting van andermans aandeel (`is_aandeel_van_een_ander`) in de doeltitel hieronder blijft zoals ze was.
  if not (lid or teamlid) then
    return jsonb_build_object(
      'group_id',       g.id,
      'group_name',     g.name,
      'icon',           g.icon,
      'huddle_day',     g.huddle_day,
      'zichtbaarheid',  g.zichtbaarheid,
      'klassement_aan', g.klassement_aan,
      -- QS8-925: een niet-lid is wie de uitnodiging opent, dus de uitleg en het ja horen juist hier. Eén boolean over de
      --    groep, zoals `zichtbaarheid`. Een teamgroep heeft hem nooit: CHECK `groups_ruim_standaard_alleen_bekenden` (0370).
      'ruim_standaard', g.ruim_standaard,
      'teamgroep',      teamlid,
      'member_count',   aantal,
      'detailed',       false,
      'members',        '[]'::jsonb
    );
  end if;

  select coalesce(jsonb_agg(rij), '[]'::jsonb) into leden
  from (
    select jsonb_build_object(
      'display_name', case
        when ingelogd then p.display_name
        else split_part(btrim(p.display_name), ' ', 1)
      end,
      -- ⚠️ Altijd null, ook voor een ingelogde aanroeper — migratie 0128.
      --    Sinds 0126 is dit een pad waarvan het eerste segment de auth.uid()
      --    van dat lid is. Een uitnodigingslink verloopt nooit en wordt
      --    doorgestuurd; hem meesturen geeft de interne id's van acht mensen weg
      --    aan iemand die geen lid is. Ondertekenen helpt niet — het pad zit in
      --    de signed URL. Het scherm toont initialen, en dat is de terugval waar
      --    `Avatar` voor gemaakt is.
      'avatar_url', null,
      -- ⚠️⚠️ QS8-977 (0368), besluit Quinten 22-12 (V8): wie geen lid van de groep is, krijgt nooit een doeltitel, van
      --    geen enkel doel, ook een collega met de teamcode niet. Alleen de gevoelige titel weglaten verried juist welk
      --    doel gevoelig is. Zet hier dus nooit een voorwaarde op `doel_gevoeligheid`.
      'goal_title', case
        when not public.mag_groep_lezen(g.id) then null
        when ingelogd then (
          select gg.title
          from goals gg
          join goal_group_links l on l.goal_id = gg.id
          where l.group_id = g.id
            and gg.owner_id = m.user_id
            and gg.status = 'active'
            -- ⚠️ QS8-807 (0342), besluit Quinten 23-11 (optie A): nooit de titel van
            --    andermans aandeel, ook niet voor een actief organisatielid of medelid.
            --    RLS verbergt die titel al (`goals_select` → `is_aandeel_van_een_ander()`,
            --    QS8-661, besluit 21); deze definer sloeg die regel over. Binnen de
            --    definer is `auth.uid()` de aanroeper, dus je eigen aandeel blijft staan.
            and not public.is_aandeel_van_een_ander(gg.id)
          order by gg.target_date asc
          limit 1
        )
        else null
      end
    ) as rij
    from group_members m
    join profiles p on p.id = m.user_id
    where m.group_id = g.id and m.status <> 'inactive'
    order by m.joined_at asc
    limit 8
  ) t;

  return jsonb_build_object(
    'group_id',      g.id,
    'group_name',    g.name,
    'icon',          g.icon,
    'huddle_day',    g.huddle_day,
    'zichtbaarheid', g.zichtbaarheid,
    -- QS8-801 (0341): staat het klassement in díe groep aan? Eén boolean over
    -- de groep, ook zonder account; zie de kop van 0341 voor de twee vragen
    -- van domeinregel 7.
    'klassement_aan', g.klassement_aan,
    -- QS8-801 (0341), besluit Quinten 23-11: een teamgroep krijgt een eigen tekst
    -- ("heeft geen klassement"). ⚠️ Alleen `true` voor een ingelogd, actief lid
    -- van díe organisatie; voor anon en elk ander `false`. Zie de kop: anders
    -- bevestigt de kaart wat `join_group_with_code()` (0317) met `invalid` verbergt.
    -- Sinds 0342 dezelfde uitkomst via `teamlid`: hier is de groep gewoon of is de
    -- aanroeper een actief organisatielid, dus `teamlid` is precies het veld.
    'teamgroep', teamlid,
    -- QS8-925: krijgt een nieuw lid hier de uitleg van de ruimere standaard? Eén boolean over de groep.
    'ruim_standaard', g.ruim_standaard,
    'member_count',  aantal,
    'detailed',      ingelogd,
    'members',       leden
  );
end;
$function$;

comment on function public.invite_preview(text) is
  'De groep achter een uitnodigingslink, ook zonder sessie. ⚠️ Het enige oningelogde eindpunt van deze app. Sinds 0417 '
  'telt een ingelogde aanroeper op zijn eigen teller (60 per uur, daarboven {"limiet_bereikt": true}) en een '
  'oningelogde op die van de groep (60 per uur, daarboven de kaart zonder member_count, nooit een weigering). '
  '⚠️ volatile en niet stable: de teller schrijft.';
