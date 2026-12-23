-- 0371_een_niet_lid_ziet_via_de_uitnodiging_alleen_de_groepsnaam_en_het_aantal_leden.sql — `invite_preview()` toont een niet-lid geen namen en geen doeltitels meer. QS8-947.
--
-- ⚠️ VOORLOPIG NUMMER 0371 (22-12-2026, `npm run migratie:nieuw`). Wie als tweede merget, hernummert (QS8-318).
-- ⚠️ Besluit Quinten 22-12-2026: d1 b (voorvertoning ingeperkt), d2 b (organisatielid buiten de teamgroep houdt de volle
--    kaart), d3 a (anon alleen naam en aantal). Landt pas na prompt E; niet op productie draaien vóór de uitrol.
--
-- ROLLBACK-PAD:
--   ⚠️ Batch M (23-12-2026): in de batch staat het lichaam van 0368 (QS8-977, V8: geen doeltitel voor een niet-lid) en
--   de twee regels `'ruim_standaard', …` van 0370 (QS8-925) hier al in. Terugdraaien is dan: het lichaam van 0370
--   terugzetten, niet dat van 0342. De tekst hieronder beschrijft het verschil met 0342 zoals de bouwsessie het schreef.
--   create or replace function public.invite_preview(text) … -- terug naar de definitie uit 0342: hetzelfde lichaam
--     met de variabele `kaal` in plaats van `lid`, `kaal := g.organization_id is not null and not teamlid;`, het blok
--     `if kaal then … 'teamgroep', false … end if;` en zonder `lid := …`. Kopieer dat lichaam uit 0342.
--     Er gaat niets verloren: dit raakt geen rij en geen kolom. ⚠️ Terugdraaien zet het lek weer open.
--
-- laat bewust vallen: kaal := g.organization_id is not null and not teamlid;
-- laat bewust vallen: 'ruim_standaard', false,
-- laat bewust vallen: -- qs8-925: een teamgroep heeft deze standaard nooit.
--   (Batch M: de kaart geeft g.ruim_standaard; de CHECK groups_ruim_standaard_alleen_bekenden houdt hem false voor
--   een teamgroep, dus wat die regel beloofde blijft waar, en de ja-vraag van QS8-925 bij het binnenkomen werkt weer.)
-- laat bewust vallen: 'teamgroep', false  (in het kale blok; zie `teamlid` hieronder)
-- laat bewust vallen: en elke ingelogde buitenstaander (ook een uitgezet organisatielid) krijgen
-- laat bewust vallen: QS8-807 (0342): wie mag de leden van deze groep zien? Zie de kop.
-- laat bewust vallen: kaal boolean;
-- laat bewust vallen: ⚠️⚠️ QS8-807 (0342), besluit Quinten 23-11-2026. Bij een teamcode krijgt
-- laat bewust vallen: alleen een ingelogd, actief lid van díe organisatie namen en doelen. Anon
-- laat bewust vallen: een kale kaart: dezelfde sleutels, `members` leeg, `detailed` false.
-- laat bewust vallen: `actief_organisatielid(org, null)` is false, dus anon valt er vanzelf onder.
-- laat bewust vallen: een gewone groep (`organization_id is null`) verandert niet.
-- laat bewust vallen: if kaal then
-- laat bewust vallen: 'teamgroep', false,
--
-- ⚠️ Eén `create or replace`, geen `drop`: handtekening (`code text`) en returntype (`jsonb`) blijven gelijk, dus de
--    grant van 0131 (anon, authenticated) blijft staan en er komt geen functie bij. Idempotent: opnieuw draaien geeft
--    dezelfde functie. Het lichaam is gekopieerd van 0342 en in de batch samengevoegd met 0368 en 0370, de nieuwste definitie (`pg_get_functiondef` op de lokale
--    stack, 22-12-2026).
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op de lokale stack (22-12-2026, reactie op QS8-947): in een groep op `beschermd` kreeg een ingelogde
--    niet-lid met alleen de code `detailed = true`, de volledige `display_name` per lid en `goal_title`
--    "Stoppen met drinken"; anon kreeg de voornaam. `join_group_with_code()` liet dezelfde persoon zonder goedkeuring
--    binnen. Gevonden door de security-review van de deelkaart (QS8-931): de kaart maakt de link scanbaar voor
--    iedereen.
--
-- Wat dit verandert: een niet-lid ziet via elke tak alleen groepsnaam, icoon, huddledag, zichtbaarheid, klassement,
-- aantal leden en group_id. Een lid ziet wat hij vandaag ziet. ⚠️ Besluit Quinten 22-12-2026 (d1 b, d2 b, d3 a): een
-- actief organisatielid dat geen lid van de teamgroep is HOUDT de volle kaart, zoals in QS8-807; anon krijgt alleen
-- naam en aantal, zonder voornamen.
-- ---------------------------------------------------------------------------

begin;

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
  --    Die DoS is dus echt maar niet van deze migratie: hij hoort bij 0131 en
  --    bestaat voor íedereen met de code. Hij staat als rij in
  --    `docs/ENGINEER-REVIEW.md`. De volgorde blijft staan om de reden hierboven,
  --    die wél houdt.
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

  -- ⚠️ Eén statement, en dat is de hele afdwinging. Lezen-dan-schrijven laat
  --    twee gelijktijdige aanroepen allebei dezelfde stand zien en allebei
  --    doorlopen; `on conflict do update` neemt de rijvergrendeling en telt
  --    daarbinnen op. Het venster schuift in dezelfde uitdrukking mee, zodat er
  --    geen tweede statement is dat ertussen kan vallen.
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

  -- ⚠️ Een eigen antwoord, en niet `null`. `null` betekent hier sinds 0019
  --    "ingetrokken, verlopen of nooit bestaan" — dat is met opzet één antwoord
  --    voor drie gevallen, zodat de functie geen orakel is. Zou een bereikte
  --    limiet óók `null` geven, dan krijgt een échte genodigde te horen dat zijn
  --    uitnodiging niet meer geldt, terwijl hij morgen gewoon werkt. Dat is een
  --    ander soort fout dan het orakel dat 0019 wilde voorkomen: het verraadt
  --    niets over welke codes bestaan, want je bent hier alleen als je code
  --    klopte.
  if teller > 60 then
    return jsonb_build_object('limiet_bereikt', true);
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

commit;
