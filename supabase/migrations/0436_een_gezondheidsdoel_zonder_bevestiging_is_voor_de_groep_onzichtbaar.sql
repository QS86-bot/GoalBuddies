-- 0436_een_gezondheidsdoel_zonder_bevestiging_is_voor_de_groep_onzichtbaar.sql — QS8-1052 (vervolg op QS8-960): een
--
-- ⚠️ Nummer van de batch van ronde 3 (was 0419 op de tak van QS8-1052). Komt na 0435 (QS8-1049), die een "nee" bij een
--    nieuwe of bewerkte mijlpaal laat vervallen. Dat maakt een gewoon doel onbeantwoord, en daarom telt een onbeantwoord doel
--    hier nergens mee (besluit Quinten 23-12-2026 (1)): anders maakte elke nieuwe mijlpaal het hele profiel leeg. De naad
--    staat onder test in tests/rls/gezondheidsdoel-onbevestigd-dicht.test.ts ("de naad met 0435") en in
--    tests/rls/aandeel-dicht.test.ts (K1, zonder opnieuw te antwoorden).
--    groepsgenoot leest een gezondheidsdoel pas als het delen voor díe groep bevestigd is, in elke tabel en elke RPC.
--
-- ⚠️ Voorlopig nummer, voor batch ronde 3 (Orchestrator B, 23-12-2026 18:47): wie als tweede merget, hernummert
--    (QS8-318). Stapelt op 0321 (QS8-661, de drie leeshelpers), 0367 en 0368 (QS8-955 en QS8-977, de
--    gevoeligheidsvraag en de bevestiging) en 0417 (QS8-975, `invite_preview()`).
--
-- ROLLBACK-PAD (geen gegevens, alleen functies):
--   de drie helpers uit 0321 opnieuw afspelen (`shares_group_with_goal`, `deelt_open_groep_met_doel`,
--   `aandeel_wacht_op_teamgenoot`), `invite_preview()` uit 0417, en daarna
--   de policies `goal_group_links_select` en `deadline_requests_select` terug op `mag_groep_lezen(group_id)` (de
--   tweede met `requester_id = auth.uid() or`), `vraag_deadline_verschuiving()` uit 0288, `beslis_deadline_verzoek()`
--   uit 0312, `plaats_systeembericht_in_doelgroepen()` en `straffen_bij_uitstelverzoek()` uit 0321,
--   `profiel_doelen_van_lid()` uit 0308, `profiel_weekdoelen_van_lid()` uit 0373, `groep_deze_week()` en
--   `groep_pauzes()` uit 0375, `meld_mijlpaal()` uit 0409, `mag_open_week_zien()` uit 0420, `geef_applaus()` uit
--   0382, `groep_teller()` uit 0141, `groepsuitdaging()` uit 0398,
--   `bevestig_week_zelf()` uit 0387 en `seizoensrecap_cijfers()` uit 0115 opnieuw afspelen; de triggers
--   `doel_gevoeligheid_trekt_verzoek_in` en `doel_deelbevestiging_trekt_verzoek_in` droppen; daarna
--   `drop function if exists` op `verborgen_doel_trekt_verzoek_in()`, `lid_heeft_onbevestigd_gezondheidsdoel(uuid)`,
--   `koppeling_leesbaar(uuid, uuid)` en `doel_wacht_op_bevestiging(uuid, uuid)`.
--   Een verzoek dat blok 7 introk, blijft ingetrokken (`withdrawn`); dat is de enige gegevenswijziging.
--   ⚠️ Terugdraaien zet de titel van een onbevestigd gezondheidsdoel weer open voor de groep.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Een gezondheidsdoel (antwoord "ja" op de gevoeligheidsvraag, 0367) kan niet aan een groep hangen zonder bevestiging
-- voor die groep: de trigger `goal_group_links_gevoelig_bewaakt` (0368) weigert de koppeling. Maar die trigger vuurt
-- alleen op de koppeling. Een lid dat een al gekoppeld doel van "nee" naar "ja" zet, heeft daarna een gezondheidsdoel
-- in een groep zonder bevestiging, en `goals_select` (via `shares_group_with_goal()`), `group_overview()`,
-- `openstaande_beoordelingen()` en `invite_preview()` gaven de titel aan de groep. Gemeten op de lokale stack in de
-- security-review van QS8-1052 (M1).
--
-- Besluit van Quinten, 23-12-2026, via Orchestrator B, op QS8-960 (domeinregel 7): de tabel gaat ook dicht.
-- `goals_select` toont een groepsgenoot de titel van een gezondheidsdoel pas na een bevestiging van het delen voor die
-- groep. Elke lezer van doeltitels wordt nagelopen. De database dwingt het af, niet alleen het profiel.
--
-- ---------------------------------------------------------------------------
-- Waarom een rijbeperking en geen kolombeperking
-- ---------------------------------------------------------------------------
--
-- RLS beperkt geen kolommen. Er zijn drie vormen:
--   (1) **een rijbeperking** in de gedeelde leeshelpers: het doel bestaat voor die groepsgenoot niet, net als het aandeel
--       van een ander (QS8-661). Gekozen.
--   (2) een view met een expliciete kolomlijst zonder `title`: elk scherm dat andermans doel leest, moet dan om, en de rij
--       zelf (mijlpalen, weken, voltooiingen) blijft leesbaar. Een weektitel als "Geen sigaret na het eten" zegt evenveel
--       als de doeltitel.
--   (3) een kolomgrant op `goals.title`: geldt voor de eigenaar net zo, dus elke eigen lijst moet via een RPC.
-- Met (1) valt alles van het doel tegelijk weg voor wie het niet mag zien: titel, mijlpalen, weken, voltooiingen,
-- reeksen, De Ketting-bron en het profiel. Het is dezelfde grendel als het aandeel-slot, op dezelfde plek, dus elke lezer
-- die via `shares_group_with_goal()` of `deelt_open_groep_met_doel()` loopt, erft hem.
--
-- ⚠️ **Per groep, niet per kijker.** Bevestigd voor H en niet voor G: een lid van H ziet het doel, een lid van alleen G
--    niet. Een lid van G én H ziet het via H, en dat is de bedoeling: het lid heeft het met hem gedeeld.
--
-- ⚠️ **Alleen "ja" telt, niet "onbeantwoord".** Een doel van vóór 0367 heeft vaak geen antwoord. Dat dichtzetten haalt
--    elk oud gedeeld doel uit elke groep, en dat is geen gezondheidsdoel. Het profiel van 0373 (de weken) houdt zijn
--    eigen, strengere regel; die raakt alleen het profiel.
--
-- ---------------------------------------------------------------------------
-- De lezers van doeltitels, nagelopen (lokale stack, 23-12-2026, `pg_proc` en `pg_views`, niet de bestanden)
-- ---------------------------------------------------------------------------
--
--   via RLS, en dus via deze helpers: `goals`, `weekly_goals`, `milestones`, `completions`,
--     `completion_approval_rules`, `goal_events`; de invoker-RPC's `group_overview()`, `openstaande_beoordelingen()`,
--     `profiel_doelen_van_lid()` (0308, ongewijzigd), en de view `goal_dashboard` (security_invoker).
--   eigen policy, sinds blok 4 op `koppeling_leesbaar()`: `goal_group_links`, `deadline_requests`.
--   definer, met `shares_group_with_goal()` als poort: de view `group_visible_streaks`, `zichtbare_reeksen_van_groep()`.
--   definer, eigen lezing van `goals.title`: `invite_preview()` (hieronder aangevuld). `neem_aandeel()`,
--     `maak_teamdoel()` en `keur_teamdoel_goed()` lezen de titel van het téamdoel, niet van een persoonlijk doel.
--     `schuif_weekdoel_door()` is van de eigenaar. `herbereken_risico()` en `weekplanstap_naar_weekdoel()` zijn niet
--     aanroepbaar voor `authenticated`.
--   `profiel_weekdoelen_van_lid()` (0373): eigen, strengere regel (geen enkele week zolang één doel wacht).
--   zonder titel: `groep_deze_week()`, `groep_pauzes()`, `groep_klassement()`, `groep_xp()`, `groep_teller()`,
--     `ketting_stand()`, `geef_applaus()`, `applaus_bij()`, `por()`, `mijn_porren()`, systeemberichten (CHECK
--     `chat_messages_system_event_bekend`) en de pushteksten in `supabase/functions/_shared/notificaties/regels.ts`
--     (vaste zinnen). De koppelbare doelen (`src/modules/buddies/deling.ts`) zijn de eigen doelen.
--   Edge Functions `doelcoach` en `todo-voorstellen`: lezen alleen doelen van de aanvrager (owner-toets).
--
-- ---------------------------------------------------------------------------
-- Wat dit kost, en wat het niet dichtzet
-- ---------------------------------------------------------------------------
--
-- ⚠️ **Een uitstelverzoek kan dan niet** (`bevestiging_nodig`), en over een oud verzoek beslist niemand blind
--    (`not_found`). Een systeembericht over het doel komt niet in zo'n groep (review M1 en M3).
-- ⚠️ **Een week van zo'n doel die op goedkeuring wacht, ziet de groep niet meer.** Ze staat niet in
--    `openstaande_beoordelingen()`. Ze blijft `pending` tot het lid het delen bevestigt of het antwoord terugzet. Bij een
--    weekbelofte telt `pending` als gehouden (domeinregel 11, pad 1), dus het kost het lid niets. De zevendagenregel
--    (0267) grijpt niet in: er is wel een beoordelaar.
-- ⚠️ **De groep ziet een doel verdwijnen** op het moment dat het lid "ja" zet, en wist de titel al (het stond er onder
--    "nee"). Wie op dat moment kijkt, kan raden waarom. Achteraf is het niet meer uit de database af te lezen: de
--    koppeling en het uitstelverzoek verdwijnen mee (blok 4), zodat het doel er net zo uitziet als een ontkoppeld doel.
--    ⚠️ Een eerste versie liet de koppeling staan, en dan was elk goal_id met een koppeling en zonder doelrij een
--    gezondheidsdoel (security-review H1).
-- ⚠️ **Er zijn twee routes naar deze toestand:** van "nee" naar "ja" op een gekoppeld doel, en een nieuwe titel na een
--    bevestiging (`goals_titel_laat_antwoord_vervallen` wist de bevestigingen en laat het "ja" staan; review M2).
-- ⚠️ **Wat al buiten de database staat, blijft staan.** Een titel die de groep eerder zag, of die in een bericht van het
--    lid zelf staat, haalt deze migratie niet terug.
--
-- Twee regels zijn bewust herschreven en niet weg (QS8-1052): de toets op `not_found` en de lus over de koppelingen
-- dragen nu elk een voorwaarde erbij.
-- laat bewust vallen: if r.id is null then
-- laat bewust vallen: security invoker
-- laat bewust vallen: from goal_group_links l where l.goal_id = w.goal_id;
-- laat bewust vallen: and w.cycle_start_date between p_van and p_tot),
-- laat bewust vallen: and (m.completed_at at time zone 'UTC')::date between p_van and p_tot),
-- laat bewust vallen: and (l.linked_at at time zone g.tz)::date <= w.cycle_start_date + 6),
-- laat bewust vallen: and (a.goal_id is null or (a.gevoelig and b.goal_id is null))
-- laat bewust vallen: left join doel_gevoeligheid a on a.goal_id = o.id
-- laat bewust vallen: for r in select l.group_id from goal_group_links l where l.goal_id = p_goal_id loop
--
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. Eén helper: wacht dit doel voor díe groep op een bevestiging?
-- ---------------------------------------------------------------------------
--
-- ⚠️ DEFINER, omdat `doel_gevoeligheid` en `doel_deelbevestiging` alleen voor de eigenaar leesbaar zijn. Alle aanroepers
--    zijn zelf DEFINER, dus `authenticated` krijgt geen uitvoerrecht: anders kan iedereen per doel-id peilen of een doel
--    gevoelig is.

create or replace function public.doel_wacht_op_bevestiging(p_goal uuid, p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from doel_gevoeligheid a
     where a.goal_id = p_goal
       and a.gevoelig
       and not exists (select 1 from doel_deelbevestiging b
                        where b.goal_id = p_goal and b.group_id = p_group)
  );
$$;
revoke all on function public.doel_wacht_op_bevestiging(uuid, uuid) from public, anon, authenticated;

comment on function public.doel_wacht_op_bevestiging(uuid, uuid) is
  'QS8-1052: true als dit doel gevoelig is en het delen voor deze groep niet bevestigd is. Alleen voor de leeshelpers; '
  'niet aanroepbaar voor authenticated.';

-- ---------------------------------------------------------------------------
-- 2. De drie leeshelpers uit 0321, aangevuld met één regel
-- ---------------------------------------------------------------------------
--
-- ⚠️ Gekopieerd uit de huidige definitie (0321) en alleen aangevuld met de gemarkeerde regel (QS8-358).

create or replace function public.aandeel_wacht_op_teamgenoot(g uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from team_goal_shares s
      join team_goals t       on t.id = s.team_goal_id
      join goal_group_links l on l.goal_id = s.goal_id and l.group_id = t.group_id
      join groups gr          on gr.id = t.group_id and gr.status <> 'archived'
      join group_members m    on m.group_id = t.group_id
                             and m.user_id  = (select auth.uid())
                             and m.status  <> 'inactive'
      join group_members o    on o.group_id = t.group_id
                             and o.user_id  = s.user_id
                             and o.status  <> 'inactive'
     where s.goal_id = g
       and s.user_id <> (select auth.uid())
       and exists (select 1 from weekly_goals w where w.goal_id = g and w.status = 'pending')
       -- QS8-1052: een gezondheidsdoel zonder bevestiging voor díe groep telt niet als gedeeld.
      and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id)
  );
$$;

create or replace function public.shares_group_with_goal(g uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from goal_group_links l
    join goals         d on d.id       = l.goal_id
    join groups        gr on gr.id     = l.group_id
    -- De kijker hoort er nog bij.
    join group_members m on m.group_id = l.group_id
                        and m.user_id  = auth.uid()
                        and m.status  <> 'inactive'
    -- En de eigenaar ook. Dit was de ontbrekende helft.
    join group_members o on o.group_id = l.group_id
                        and o.user_id  = d.owner_id
                        and o.status  <> 'inactive'
    where l.goal_id  = g
      and gr.status <> 'archived'
      -- QS8-1052: een gezondheidsdoel zonder bevestiging voor díe groep telt niet als gedeeld.
      and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id)
  )
  -- QS8-661: een aandeel is van zijn eigenaar, in elke teamgroep (besluit 11, 21).
  and not public.is_aandeel_van_een_ander(g);
$$;

create or replace function public.deelt_open_groep_met_doel(g uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from goal_group_links l
    join goals         d  on d.id       = l.goal_id
    join groups        gr on gr.id      = l.group_id
    join group_members m  on m.group_id = l.group_id
                         and m.user_id  = auth.uid()
                         and m.status  <> 'inactive'
    join group_members o  on o.group_id = l.group_id
                         and o.user_id  = d.owner_id
                         and o.status  <> 'inactive'
    where l.goal_id        = g
      and gr.zichtbaarheid = 'open'
      and gr.status       <> 'archived'
      -- QS8-1052: een gezondheidsdoel zonder bevestiging voor díe groep telt niet als gedeeld.
      and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id)
  )
  -- QS8-661: ook in een open teamgroep blijft een aandeel dicht (besluit 21).
  and not public.is_aandeel_van_een_ander(g);
$$;

-- ---------------------------------------------------------------------------
-- 3. `invite_preview()` uit 0417, aangevuld met één regel
-- ---------------------------------------------------------------------------
--
-- ⚠️ Een lid van de groep ziet op de kaart de titel van het eerste lopende doel van elk lid. Deze definer leest
--    `goals` zelf en sloeg dus de rijbeperking over, net als bij het aandeel (0342).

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
            -- QS8-1052: nooit de titel van een gezondheidsdoel dat voor díe groep niet bevestigd is.
            and not public.doel_wacht_op_bevestiging(gg.id, g.id)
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

-- ---------------------------------------------------------------------------
-- 4. De koppeling en het uitstelverzoek volgen het doel (security-review van QS8-1052, H1 en M1)
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **Zonder dit was het verdwijnen zelf een orakel.** `goal_group_links_select` was `mag_groep_lezen(group_id)`:
--    de koppeling bleef zichtbaar terwijl het doel verdween. Een goal_id met een koppeling en zonder doelrij is in een
--    gewone groep altijd een gezondheidsdoel zonder bevestiging (een ontkoppeld doel verliest ook de koppeling, een
--    gearchiveerd doel blijft leesbaar). Gemeten in de review op de lokale stack.
--
-- `koppeling_leesbaar()` is aanroepbaar voor `authenticated`, want een policy roept hem aan als de aanroeper. Hij geeft
-- precies wat de rij zelf zegt: lid van de groep, de koppeling bestaat, en het doel is van jou of wacht niet. Rechtstreeks
-- aangeroepen weet je dus niets meer dan met een `select` op `goal_group_links`; zonder de toets op de koppeling zou
-- `false` bij een bekend doel-id wél "gevoelig" betekenen.

create or replace function public.koppeling_leesbaar(p_goal uuid, p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- ⚠️ De eigenaar slaat de toets op de koppeling over. Alleen hij koppelt (`goal_group_links_insert`), en bij een
  --    `insert … returning` toetst Postgres de nieuwe rij tegen deze policy terwijl ze voor een `stable` functie nog niet
  --    zichtbaar is: met de toets erbij faalde elke koppeling die zichzelf teruglas (volledige suite, 9 rood).
  select public.mag_groep_lezen(p_group)
     and (exists (select 1 from goals g where g.id = p_goal and g.owner_id = auth.uid())
          or (exists (select 1 from goal_group_links l where l.goal_id = p_goal and l.group_id = p_group)
              and not public.doel_wacht_op_bevestiging(p_goal, p_group)));
$$;
revoke all on function public.koppeling_leesbaar(uuid, uuid) from public, anon, authenticated;
grant execute on function public.koppeling_leesbaar(uuid, uuid) to authenticated;

comment on function public.koppeling_leesbaar(uuid, uuid) is
  'QS8-1052: de leesregel van goal_group_links. Lid van de groep, de koppeling bestaat, en het doel is van jou of is geen '
  'gezondheidsdoel zonder bevestiging voor deze groep.';

drop policy if exists goal_group_links_select on public.goal_group_links;
create policy goal_group_links_select on public.goal_group_links
  for select to authenticated
  using (public.koppeling_leesbaar(goal_id, group_id));

-- Het uitstelverzoek: de groep leest het alleen zolang ze de koppeling leest. Domeinregel 11: het akkoord mag niet blind
-- zijn. Niet `shares_group_with_goal()`: die sluit een gearchiveerde groep uit, en 0153 houdt het archief leesbaar.
-- ⚠️ Gevolg: na ontkoppelen ziet de groep een oud verzoek niet meer; ontkoppelen trekt de toestemming in.
drop policy if exists deadline_requests_select on public.deadline_requests;
create policy deadline_requests_select on public.deadline_requests
  for select to authenticated
  using ((requester_id = (select auth.uid()))
         or public.koppeling_leesbaar(goal_id, group_id));

-- ---------------------------------------------------------------------------
-- 5. Drie functies uit eerdere migraties, elk aangevuld met één gemarkeerde regel (QS8-358)
-- ---------------------------------------------------------------------------
--
-- `vraag_deadline_verschuiving()` (0288) weigert met `bevestiging_nodig`; `beslis_deadline_verzoek()` (0312) antwoordt
-- `not_found`; `plaats_systeembericht_in_doelgroepen()` (0321) slaat zo'n groep over (review M3: anders vroeg de groep
-- om een goedkeuring die niemand daar kan geven).

CREATE OR REPLACE FUNCTION public.vraag_deadline_verschuiving(p_goal_id uuid, p_group_id uuid, p_new_date date, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  g        goals%rowtype;
  schoon   text := btrim(coalesce(p_reason, ''));
  nieuw    uuid;
  vandaag  integer;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  select * into g from goals where id = p_goal_id;

  if g.id is null or g.owner_id <> auth.uid() then
    return jsonb_build_object('ok', false, 'reason', 'not_owner');
  end if;

  if not exists (
    select 1 from group_members m
    where m.group_id = p_group_id and m.user_id = auth.uid() and m.status <> 'inactive'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  if not exists (
    select 1 from goal_group_links l
    where l.goal_id = p_goal_id and l.group_id = p_group_id
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_linked');
  end if;

  -- QS8-1052: een gezondheidsdoel zonder bevestiging voor deze groep ziet de groep niet, dus niemand kan erop beslissen.
  if public.doel_wacht_op_bevestiging(p_goal_id, p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'bevestiging_nodig');
  end if;

  -- ⚠️ **Is hier iemand die ja kan zeggen?** (QS8-309) `beslis_deadline_verzoek()`
  --    weigert de aanvrager met `not_yourself`, dus in een groep waar jij het
  --    enige actieve lid bent kan niemand dit verzoek beslissen — het kan
  --    alleen verlopen. Sinds 0174 houdt zo'n verzoek bovendien een straf
  --    tegen, en dan is het een schild dat niemand kan wegnemen.
  --
  -- ⚠️ Vóór de datum- en tekstcontroles: dit is een eigenschap van de groep en
  --    niet van wat je invult, dus het is eerlijker om het meteen te zeggen dan
  --    pas nadat iemand twintig tekens motivatie heeft getypt.
  if not exists (
    select 1 from group_members m
    where m.group_id = p_group_id
      and m.user_id <> auth.uid()
      and m.status <> 'inactive'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'geen_beslisser');
  end if;

  if p_new_date is null or p_new_date = g.target_date then
    return jsonb_build_object('ok', false, 'reason', 'bad_date');
  end if;

  -- ⚠️ **Een streefdatum begint niet in het verleden** (QS8-293). Niet
  --    `current_date`: de grens is de dag van de gebruiker en niet die van de
  --    server, anders wordt iemand op UTC-10 geweigerd op zijn eigen vandaag.
  --
  -- ⚠️⚠️ **`doeldatum()` en niet `mijn_datum()`** — QS8-531, migratie 0288.
  --    Staat er een straf op dit doel, dan beslist `beslis_deadline_verzoek()`
  --    aan de bevroren strafklok. Bleef hier `mijn_datum()` staan, dan zou deze
  --    functie een verzoek accepteren dat de beslisser onmiddellijk `verlopen`
  --    noemt — gemeten, zie de kop van 0288. De vraag en het antwoord horen aan
  --    dezelfde klok te hangen.
  --
  -- ⚠️ `auth.uid()` is hier de eigenaar: een eind hierboven staat `not_owner`
  --    voor iedereen die dat niet is.
  if p_new_date < doeldatum(p_goal_id, (select auth.uid())) then
    return jsonb_build_object('ok', false, 'reason', 'datum_in_verleden');
  end if;

  if char_length(schoon) < 20 then
    return jsonb_build_object('ok', false, 'reason', 'reason_too_short');
  end if;

  if char_length(schoon) > 1000 then
    return jsonb_build_object('ok', false, 'reason', 'reason_too_long');
  end if;

  if exists (
    select 1 from deadline_requests r where r.goal_id = p_goal_id and r.status = 'open'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'already_open');
  end if;

  select count(*) into vandaag
  from deadline_requests r
  where r.requester_id = auth.uid()
    and r.created_at > now() - interval '1 day';

  if vandaag >= 5 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  insert into deadline_requests
    (goal_id, group_id, requester_id, old_date, new_date, reason)
  values
    (p_goal_id, p_group_id, auth.uid(), g.target_date, p_new_date, schoon)
  returning id into nieuw;

  begin
    perform plaats_systeembericht(
      p_group_id,
      'deadline_requested',
      'Een lid vraagt de groep om een streefdatum te verschuiven.'
    );
  exception
    when others then
      raise warning 'Systeembericht deadline_requested is niet geplaatst: %', sqlerrm;
  end;

  return jsonb_build_object('ok', true, 'request_id', nieuw);
end;
$function$;

CREATE OR REPLACE FUNCTION public.beslis_deadline_verzoek(p_request_id uuid, p_akkoord boolean, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  r          deadline_requests%rowtype;
  g          goals%rowtype;
  schoon     text := nullif(btrim(coalesce(p_note, '')), '');
  teruggezet integer := 0;
  v_vandaag  date;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  select * into r from deadline_requests where id = p_request_id;

  -- QS8-1052: over een doel dat de beslisser niet ziet, beslist hij niet. Zelfde antwoord als "bestaat niet".
  if r.id is null or public.doel_wacht_op_bevestiging(r.goal_id, r.group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if r.status <> 'open' then
    return jsonb_build_object('ok', false, 'reason', 'already_decided');
  end if;

  if r.requester_id = auth.uid() then
    return jsonb_build_object('ok', false, 'reason', 'not_yourself');
  end if;

  if not exists (
    select 1 from group_members m
    where m.group_id = r.group_id and m.user_id = auth.uid() and m.status <> 'inactive'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  if schoon is not null and char_length(schoon) > 1000 then
    return jsonb_build_object('ok', false, 'reason', 'note_too_long');
  end if;

  -- ⚠️⚠️ **De klok, één keer bepaald** — QS8-531, besluit van Quinten.
  --
  --    Staat er een levende straf op dit doel, dan is de maat de zone die bij
  --    het aangaan is vastgelegd (`commitments.tz`, bevroren sinds 0280). Die
  --    kolom staat in géén enkele grant aan `authenticated`; de zone in zijn
  --    profiel wél, en 📏
  --    `has_column_privilege('authenticated','public.profiles','tz','UPDATE')`
  --    is `t`. Wát die bevriezing vastlegt en wat níet, staat in de kop — lees
  --    dat vóór je hier een geruststelling uit afleidt.
  --
  --    Staat er géén straf, dan blijft de dag van de aanvrager de maat: zonder
  --    commitment device is er geen consequentie om aan te sleutelen, en dat is
  --    de reden die 0171 bij deze poort opschreef. Zie de kop.
  --
  v_vandaag := doeldatum(r.goal_id, r.requester_id);

  -- ⚠️ **Alleen bij een akkoord, en alleen als de gevraagde datum al voorbij
  --    is.** Afwijzen mag altijd — dat verschuift niets en laat niets afgaan.
  --
  -- ⚠️ Vóór de `update` op `deadline_requests`, zodat het verzoek `open` blijft
  --    in plaats van als beslist weggeschreven te worden.
  if p_akkoord and r.new_date < v_vandaag then
    return jsonb_build_object('ok', false, 'reason', 'verzoek_verlopen');
  end if;

  update deadline_requests
  set status        = case when p_akkoord then 'approved' else 'rejected' end,
      decided_by    = auth.uid(),
      decided_at    = now(),
      decision_note = schoon
  where id = r.id;

  if not p_akkoord then
    return jsonb_build_object('ok', true, 'moved', false);
  end if;

  select * into g from goals where id = r.goal_id;

  update goals set target_date = r.new_date where id = r.goal_id;

  -- ⚠️ **De straf komt terug van `due` naar `set`** (QS8-308). Domeinregel 11:
  --    een straf treedt alleen in werking bij een verstreken deadline, en die
  --    is dat na deze verschuiving niet meer. Zonder dit blok blijft hij
  --    verschuldigd terwijl zijn voorwaarde vervallen is.
  --
  -- ⚠️ **Alleen `penalty` en alleen vanaf `due`.** Een `resolved` of
  --    `cancelled` straf is afgehandeld en komt nooit terug; een beloning heeft
  --    met de streefdatum niets te maken.
  --
  -- ⚠️ **En alleen als de nieuwe datum écht in de toekomst ligt.** De verlooptak
  --    hierboven dekt dat al, maar deze voorwaarde staat er zodat het blok op
  --    zichzelf klopt: hij zet niets terug waarvan de reden nog geldt.
  --
  -- ⚠️⚠️ **Dezelfde `v_vandaag` als de poort hierboven, en niet een tweede
  --    aanroep.** Tot 0288 stond hier dezelfde vraag nog een keer los gesteld.
  --    Twee plekken die hetzelfde moeten weten, zijn twee plekken waar de
  --    volgende schrijver er één kan verzetten (QS8-531).
  --
  -- ⚠️ `commitments_update` heeft `using (status = 'set' …)`, dus vanaf `due` is
  --    deze kolom voor geen enkele client te verzetten. Dat dit hier kan, komt
  --    doordat deze functie `security definer` is — en dat is precies waarom
  --    het auditspoor eronder niet optioneel is (domeinregel 6). De trigger
  --    `commitments_audit` schrijft de `reverted`-rij.
  --
  -- ⚠️ **Hier stond "sinds deze migratie heet die overgang ook zo in plaats van
  --    `triggered`". Dat sloeg op 0177 en is met de functie meegekomen uit
  --    `pg_get_functiondef()`; 0288 raakt `noteer_commitment()` niet aan.** 📏 De
  --    `reverted`-tak staat er sinds 0177 en is herhaald in 0220. Een lezer die
  --    0288 terugdraait, zou anders denken dat hij de auditnaam meeneemt — en dat
  --    is precies de kostbare kant van een commentaar dat met code meereist.
  if r.new_date >= v_vandaag then
    update commitments c
       set status = 'set'
     where c.goal_id = r.goal_id
       and c.type = 'penalty'
       and c.status = 'due'
       -- ⚠️ QS8-758 (0312): een weekbelofte heeft geen streefdatum die een
       --    buddy kan opschuiven; een verschoven doel zet haar niet terug.
       and c.periode_start is null;

    get diagnostics teruggezet = row_count;
  end if;

  -- ⚠️ De goedkeurder staat sinds 0085 in `approved_by_id` en niet meer in
  --    `new_value`: een uuid in jsonb heeft geen foreign key en overleeft dus
  --    het verwijderen van dat account.
  insert into goal_events (goal_id, actor_id, event_type, old_value, new_value, approved_by_id)
  values (r.goal_id, r.requester_id, 'deadline_moved',
          jsonb_build_object('target_date', g.target_date),
          jsonb_build_object('target_date', r.new_date, 'request_id', r.id,
                             'straffen_teruggezet', teruggezet),
          auth.uid());

  return jsonb_build_object('ok', true, 'moved', true, 'straffen_teruggezet', teruggezet);
end;
$function$;

create or replace function public.plaats_systeembericht_in_doelgroepen(
  p_goal_id uuid, p_event text, p_body text,
  p_subject_id uuid default null, p_actor_id uuid default null, p_payload jsonb default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  r record;
begin
  if exists (select 1 from team_goal_shares s where s.goal_id = p_goal_id) then
    return;
  end if;
  for r in select l.group_id from goal_group_links l where l.goal_id = p_goal_id
                -- QS8-1052: geen bericht in een groep die het doel niet ziet; niemand daar kan er iets mee.
                and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id) loop
    perform plaats_systeembericht(r.group_id, p_event, p_body, p_subject_id, p_actor_id, p_payload);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Het profiel: leeg bij een gezondheidsdoel zonder bevestiging, niet bij een onbeantwoord doel
-- ---------------------------------------------------------------------------
--
-- Besluit van Quinten, 23-12-2026, via Orchestrator B, op QS8-960:
--   (1) het profiel wordt alleen leeg bij een gevoelig gemarkeerd doel zonder bevestiging; een onbeantwoord doel telt
--       niet mee. Dat geldt voor de doelen (`profiel_doelen_van_lid()`, 0308) en de weken (`profiel_weekdoelen_van_lid()`,
--       0373, die tot nu toe ook bij een onbeantwoord doel leeg was).
--   (2) de tabel gaat dicht: blok 1 tot en met 4.
--
-- ⚠️ **Geen nieuw orakel.** Leeg zegt "er wacht een gezondheidsdoel", en dat zeiden de weken van 0373 al (V7). Bij een
--    onbeantwoord doel verbergt niets meer iets, dus er is ook geen verschil af te lezen. Bij een gezondheidsdoel geven
--    `goals`, de koppeling en `group_overview()` het doel niet (blok 1 tot en met 4), dus het verschil tussen de tabel en
--    een niet-leeg profiel bestaat niet (review K2).
--
-- ⚠️⚠️ **`profiel_doelen_van_lid()` wordt `security definer`.** De toets moet `doel_gevoeligheid` van een ander lezen. Een
--    eerste versie liet de functie invoker en gaf de helper aan `authenticated`; rechtstreeks aangeroepen zei die
--    ondubbelzinnig `true`, waar een leeg profiel ook "geen gedeelde doelen" kan betekenen (security-review ronde 2, H-c).
--    De helper is nu voor niemand aanroepbaar. Wat 0308 als invoker van `goals_select` meekreeg, staat expliciet in de
--    functie: per doel `shares_group_with_goal()` voor een ander, zodat het aandeel-slot (QS8-661) en de rijbeperking van
--    blok 2 meekomen (een eerdere DEFINER-versie vergat dat: review K1).
--
-- ⚠️ **Reikwijdte, smaller gemaakt na review ronde 2 (M-c):** een lopend doel, in een groep die niet gearchiveerd is.
--    Een afgerond doel of een doel in een archief maakt het profiel niet leeg (de tabel verbergt zo'n doel wel per stuk).
--    Anders dan de weken (0373) telt elke groep en niet alleen een groep met een ja, omdat de doelen van 0308 ook zonder
--    ja op het profiel staan. ⚠️⚠️ **Alleen een groep die de kijker met het lid deelt** (security-review ronde 3, F2): wie
--    alleen in H zit, ziet het profiel niet leeg worden door een doel in G. Wie in G zit wel: dat is het signaal "er wacht
--    hier iets" van de weken (V7), binnen een groep die het doel zou zien. Het lid zelf ziet zijn eigen profiel leeg zolang
--    er in een van zijn groepen een gezondheidsdoel wacht.

create or replace function public.lid_heeft_onbevestigd_gezondheidsdoel(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from goals o
      join goal_group_links l on l.goal_id = o.id
      join groups gr          on gr.id = l.group_id and gr.status <> 'archived'
      -- Ronde 3, review F2: alleen een groep die de kijker en het lid delen, dezelfde join als `shares_group_with_goal()`.
      --    Anders zag een lid van H het profiel leeg worden door een doel dat alleen in G hangt, terwijl `goals` hem de
      --    andere doelen nog toonde: dat verschil zegt dat er ergens een verborgen gezondheidsdoel is.
      join group_members m    on m.group_id = l.group_id and m.user_id = auth.uid() and m.status <> 'inactive'
      join group_members w    on w.group_id = l.group_id and w.user_id = p_user and w.status <> 'inactive'
     where o.owner_id = p_user
       and o.status = 'active'
       and public.doel_wacht_op_bevestiging(o.id, l.group_id)
  );
$$;
revoke all on function public.lid_heeft_onbevestigd_gezondheidsdoel(uuid) from public, anon, authenticated;

comment on function public.lid_heeft_onbevestigd_gezondheidsdoel(uuid) is
  'QS8-1052: heeft dit lid een lopend gezondheidsdoel dat niet bevestigd is voor een niet-gearchiveerde groep die de '
  'aanroeper met hem deelt? Alleen '
  'voor profiel_doelen_van_lid(); niet aanroepbaar voor authenticated (security-review ronde 2, H-c).';

create or replace function public.profiel_doelen_van_lid(
  p_user   uuid,
  p_limit  integer default 20,
  p_offset integer default 0
)
returns table (
  goal_id          uuid,
  titel            text,
  categorie        text,
  voltooid         boolean,
  mijlpalen_totaal bigint,
  mijlpalen_klaar  bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ik    uuid := (select auth.uid());
  v_limit integer;
begin
  if v_ik is null then
    raise exception 'Niet ingelogd' using errcode = 'insufficient_privilege';
  end if;

  if p_user is null or (p_user <> v_ik and not public.shares_group_with_user(p_user)) then
    return;
  end if;

  -- QS8-1052, besluit Quinten 23-12-2026 (1): het profiel is leeg zolang dit lid een gezondheidsdoel heeft dat voor een
  -- groep niet bevestigd is, net als de weken (0373). Een onbeantwoord doel telt niet mee.
  if public.lid_heeft_onbevestigd_gezondheidsdoel(p_user) then
    return;
  end if;

  -- Harde randen: een client die 10000 vraagt, krijgt 50.
  v_limit := least(greatest(coalesce(p_limit, 20), 1), 50);

  return query
    select d.id,
           d.title,
           d.category,
           (d.status = 'completed'),
           (select count(*) from public.milestones ms
             where ms.goal_id = d.id and ms.status <> 'dropped'),
           (select count(*) from public.milestones ms
             where ms.goal_id = d.id and ms.status = 'done')
      from public.goals d
     where d.owner_id = p_user
       -- ⚠️ `archived` valt af: een doel dat je opgaf is tegenslag, en het zou
       --    alleen als *afwezigheid* zichtbaar zijn (rij 25: een ontbrekende rij
       --    is het signaal). `active` en `completed` zijn de twee positieve
       --    toestanden.
       and d.status in ('active', 'completed')
       -- QS8-1052: als definer expliciet wat `goals_select` de invoker gaf (review K1).
       and (d.owner_id = v_ik or public.shares_group_with_goal(d.id))
       -- ⚠️⚠️ **Een gedeelde groep, en niet "een groep van de eigenaar".** Een doel
       --    kan aan meerdere groepen hangen (rij 24). Hangt het aan A (waar de
       --    aanroeper niet in zit) en B (waar hij wel in zit), dan is het doel
       --    zichtbaar *omdat* het in B staat. Hangt het alleen aan A, dan niet.
       and exists (
         select 1
           from public.goal_group_links l
           join public.groups g on g.id = l.group_id and g.status <> 'archived'
           join public.group_members mine
             on mine.group_id = l.group_id
            and mine.user_id = v_ik
            and mine.status <> 'inactive'
           join public.group_members theirs
             on theirs.group_id = l.group_id
            and theirs.user_id = p_user
            and theirs.status <> 'inactive'
          where l.goal_id = d.id
       )
     -- Afgeronde doelen eerst, dan op naam. Geen datum in de volgorde: een
     -- volgorde op "laatst afgerond" is een datum die door de achterdeur komt.
     order by (d.status = 'completed') desc, lower(d.title), d.id
     limit v_limit
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.profiel_weekdoelen_van_lid(p_user uuid)
returns table (
  goal_id        uuid,
  titel          text,
  vloer          text,
  plafond        text,
  vloer_dagen    integer,
  plafond_dagen  integer
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- Eén keer per groep en niet per koppeling: met veel doelen in veel groepen scheelt dat een factor honderd.
  with groepen as materialized (
    select m.group_id
    from group_members m
    where m.user_id = p_user
      and public.lid_deelt_met_groep(m.group_id, p_user)
  ),
  wachtend as materialized (
    select 1
    from goals o
    join goal_group_links l on l.goal_id = o.id
    join doel_gevoeligheid a on a.goal_id = o.id
    left join doel_deelbevestiging b on b.goal_id = o.id and b.group_id = l.group_id
    -- QS8-1052, besluit Quinten 23-12-2026 (V7, antwoord A): alleen een groep die de kijker met het lid deelt, dezelfde join
    --    als `lid_heeft_onbevestigd_gezondheidsdoel()` (review ronde 3, F2). "Voor welke kijker ook" vervalt: wie alleen in H
    --    zit, ziet de weken niet meer verdwijnen door een doel in G. Een gearchiveerde groep telt hier wél (0373: archiveren
    --    haalt de stop er niet af).
    join group_members mk on mk.group_id = l.group_id and mk.user_id = auth.uid() and mk.status <> 'inactive'
    join group_members ml on ml.group_id = l.group_id and ml.user_id = p_user and ml.status <> 'inactive'
    where o.owner_id = p_user
      and o.status = 'active'
      -- QS8-1052, besluit Quinten 23-12-2026 (1): alleen een gevoelig doel zonder bevestiging, niet een onbeantwoord doel.
      and a.gevoelig and b.goal_id is null
      -- Het laatste eigen antwoord uit het spoor, niet de rij in `groep_toestemming`: die vervalt door een beheerder.
      and (
        select e.soort from groep_toestemming_events e
        where e.user_id = p_user and e.group_id = l.group_id and e.soort <> 'vervallen'
        order by e.created_at desc
        limit 1
      ) = 'gegeven'
    limit 1
  ),
  doelen as (
    select g.id, public.eigenaarsdatum(g.owner_id) as vandaag
    from goals g
    where g.owner_id = p_user
      and g.status = 'active'
      and not exists (select 1 from wachtend)
      and exists (
        select 1 from goal_group_links l join groepen k on k.group_id = l.group_id
        where l.goal_id = g.id
      )
      -- Dubbel slot: een aandeel hangt aan zijn teamgroep, en die komt nooit door de poort hierboven.
      and not exists (select 1 from team_goal_shares s where s.goal_id = g.id)
  )
  select d.id, w.title, w.floor_text, w.ceiling_text, w.floor_days, w.ceiling_days
  from doelen d
  join weekly_goals w on w.goal_id = d.id
  -- `cycle_start_date` is al een cyclusstart en een cyclus is zeven dagen; hier staat geen weekberekening. Na het verzetten
  -- van de startdag kunnen er twee starts in het venster vallen, en dan is alleen de laatste de lopende week.
  where w.cycle_start_date = (
    select max(x.cycle_start_date) from weekly_goals x
    where x.goal_id = d.id and x.cycle_start_date between d.vandaag - 6 and d.vandaag
  )
    and w.status in ('todo', 'pending', 'approved')
  order by d.id, lower(w.title), w.id
  limit 100;
$$;

-- ---------------------------------------------------------------------------
-- 7. Een open uitstelverzoek vervalt zodra het doel voor die groep verdwijnt (security-review ronde 2, M-b)
-- ---------------------------------------------------------------------------
--
-- Sinds blok 4 en 5 kan niemand meer over het verzoek beslissen. Bleef het open staan, dan hield het (0174) een straf
-- tot zeven dagen na de streefdatum tegen, zonder dat de groep kon afwijzen: een straf die stilzwijgend losser wordt
-- (domeinregel 5). Het verzoek gaat daarom op `withdrawn`, precies zoals bij ontkoppelen (`ontkoppelen_trekt_verzoek_in`).
-- Twee momenten: het antwoord wordt "ja" (de eerste route), of een bevestiging verdwijnt (de tweede route: een nieuwe
-- titel wist ze, `goals_titel_laat_antwoord_vervallen`).

create or replace function public.verborgen_doel_trekt_verzoek_in()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_goal uuid := case when tg_op = 'DELETE' then old.goal_id else new.goal_id end;
begin
  update deadline_requests r
     set status = 'withdrawn'
   where r.goal_id = v_goal
     and r.status  = 'open'
     and public.doel_wacht_op_bevestiging(r.goal_id, r.group_id);
  return null;
end;
$$;
revoke all on function public.verborgen_doel_trekt_verzoek_in() from public, anon, authenticated;

drop trigger if exists doel_gevoeligheid_trekt_verzoek_in on public.doel_gevoeligheid;
create trigger doel_gevoeligheid_trekt_verzoek_in
  after insert or update of antwoord on public.doel_gevoeligheid
  for each row execute function public.verborgen_doel_trekt_verzoek_in();

drop trigger if exists doel_deelbevestiging_trekt_verzoek_in on public.doel_deelbevestiging;
create trigger doel_deelbevestiging_trekt_verzoek_in
  after delete on public.doel_deelbevestiging
  for each row execute function public.verborgen_doel_trekt_verzoek_in();

-- ---------------------------------------------------------------------------
-- 8. Vier lezers die het bestaan van het doel verrieden (security-review ronde 2, H-a, H-b, M-a)
-- ---------------------------------------------------------------------------
--
-- Geen titel, maar wel het verschil met een ontkoppeld doel: `straffen_bij_uitstelverzoek()` (0321) noemde het goal_id,
-- `groep_deze_week()` en `groep_pauzes()` (0375) telden het doel mee bij "deze week" en "pauze", en `meld_mijlpaal()`
-- (0409) meldde een mijlpaal in een groep die geen enkel doel van het lid zag. Elk aangevuld met één gemarkeerde regel.

create or replace function public.straffen_bij_uitstelverzoek(p_goal_ids uuid[])
returns table(goal_id uuid)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(array_length(p_goal_ids, 1), 0) > 100 then
    raise exception 'straffen_bij_uitstelverzoek: hoogstens 100 doelen per aanroep'
      using errcode = 'program_limit_exceeded';
  end if;

  return query
  select distinct c.goal_id
  from commitments c
  where c.type = 'penalty'
    and c.status <> 'cancelled'
    -- ⚠️ QS8-758 (0312): **een weekbelofte valt hierbuiten.** Overgenomen uit
    --    het lichaam van 0312 bij het hernummeren (20-11-2026): deze tak is
    --    gebouwd op een basis van vóór 0312, en zonder deze regel zette 0321
    --    die uitzondering stil terug (registerdrift, QS8-358).
    and c.periode_start is null
    and c.goal_id = any (p_goal_ids)
    and exists (
      select 1
      from deadline_requests r
      join goal_group_links l  on l.goal_id = r.goal_id and l.group_id = r.group_id
      join goals d             on d.id = r.goal_id
                              -- QS8-1052 (review ronde 2, H-a): niet voor een doel dat deze groep niet ziet.
                              and not public.doel_wacht_op_bevestiging(r.goal_id, r.group_id)
      join groups gr           on gr.id = r.group_id and gr.status <> 'archived'
      join group_members m     on m.group_id = r.group_id
                              and m.user_id  = auth.uid()
                              and m.status  <> 'inactive'
      join group_members o     on o.group_id = r.group_id
                              and o.user_id  = d.owner_id
                              and o.status  <> 'inactive'
      where r.goal_id = c.goal_id
        and r.status <> 'withdrawn'
        and mag_groep_lezen(r.group_id)
    );
end;
$$;

create or replace function public.groep_deze_week(p_group_id uuid, p_period_start date)
returns table (user_id uuid, bezig boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with week as (
    select g.id, (p_period_start::timestamp at time zone g.tz) as grens,
      (
        select max(e.created_at) from group_events e
        where e.group_id = g.id and e.event_type = 'huddle_day_changed'
          and e.created_at > (p_period_start::timestamp at time zone g.tz)
      ) as verzet_op
    from groups g
    where g.id = p_group_id
      and public.lid_van_levende_groep(p_group_id)
      and g.organization_id is null
      and not g.automatisch
      and not g.ontdekbaar
      and not g.ooit_vindbaar
      and extract(dow from p_period_start)::integer = g.huddle_day
      and p_period_start between public.groepsdatum(g.id) - 6 and public.groepsdatum(g.id)
  ),
  leden as (
    select d.user_id, d.sinds, w.grens, w.verzet_op, p.tz, public.eigenaarsdatum(d.user_id) as vandaag
    from week w
    cross join lateral public.groep_deelleden(w.id) d
    join group_members m on m.group_id = w.id and m.user_id = d.user_id and m.status <> 'inactive'
    join profiles p on p.id = d.user_id
    -- `greatest()` negeert NULL: zonder deze regel telt een lege `sinds` als "altijd al ja".
    where d.sinds is not null
  ),
  -- De eigen doelen van een lid in déze groep. Een aandeel in een teamdoel telt nooit, ook niet voor de eigenaar zelf:
  -- je eigen rij toont precies wat de groep van je ziet.
  doelen as (
    select l.user_id, go.id as goal_id,
      -- Zelfde toets als in `groep_pauzes()`.
      go.status = 'active' and exists (
        select 1 from breathers b
        where b.goal_id = go.id and l.vandaag between b.starts_cycle and b.ends_cycle + 6
      ) as pauzeert_nu,
      go.status = 'active' and k.linked_at <= l.grens and not exists (
        -- `ends_cycle` is de eerste dag van de laatste pauzeweek; overlap met de groepsweek is genoeg.
        select 1 from breathers b
        where b.goal_id = go.id and b.starts_cycle <= p_period_start + 6 and b.ends_cycle + 6 >= p_period_start
          -- ⚠️ 0375: een pauze die pas na afloop is ingesteld telt hier niet. Zou ze een lid laten verdwijnen, dan is een
          --    lid zonder rij én zonder "adempauze" in `groep_pauzes()` iemand met een gemiste week.
          and (b.announced_at at time zone l.tz)::date <= b.ends_cycle + 6
          and b.starts_cycle <= l.vandaag
      ) as hele_week_open
    from leden l
    join goal_group_links k on k.group_id = p_group_id
    join goals go on go.id = k.goal_id and go.owner_id = l.user_id
    where not exists (select 1 from team_goal_shares s where s.goal_id = go.id)
      -- QS8-1052 (review ronde 2, H-b): een doel dat deze groep niet ziet, telt hier niet; anders wijst het zich aan.
      and not public.doel_wacht_op_bevestiging(go.id, p_group_id)
  ),
  stand as (
    select
      l.user_id,
      l.sinds <= l.grens and l.verzet_op is null as hele_week,
      exists (select 1 from doelen d where d.user_id = l.user_id and d.hele_week_open) as heeft_doel,
      exists (
        select 1
        from doelen d
        join weekly_goals w on w.goal_id = d.goal_id
        -- ⚠️ De enige plek die zegt wat "iets gedaan" is (besluit Quinten 22-12-2026): een ingediende week of een
        --    dagvinkje. Alleen het tijdstip van de server telt; de dag en het aantal gaan niet naar buiten.
        cross join lateral (
          select c.submitted_at as moment from completions c
          where c.weekly_goal_id = w.id and c.user_id = l.user_id
          union all
          select dc.created_at from day_checkins dc where dc.weekly_goal_id = w.id
        ) gedaan
        where d.user_id = l.user_id
          and gedaan.moment >= greatest(l.grens, l.sinds, l.verzet_op)
      ) as bezig
    from leden l
  )
  select s.user_id, s.bezig
  from stand s
  where (s.bezig or (s.hele_week and s.heeft_doel))
    and not exists (select 1 from doelen d where d.user_id = s.user_id and d.pauzeert_nu)
  order by s.user_id
  limit 50;
$$;

create or replace function public.groep_pauzes(p_group_id uuid)
returns table (user_id uuid, soort text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with leden as (
    select d.user_id, d.sinds, public.eigenaarsdatum(d.user_id) as vandaag, p.tz
    from groups g
    cross join lateral public.groep_deelleden(g.id) d
    join group_members m on m.group_id = g.id and m.user_id = d.user_id and m.status <> 'inactive'
    join profiles p on p.id = d.user_id
    where g.id = p_group_id
      and public.lid_van_levende_groep(p_group_id)
      and g.organization_id is null
      and not g.automatisch
      and not g.ontdekbaar
      and not g.ooit_vindbaar
      and d.sinds is not null
  ),
  -- De eigen, actieve doelen van een lid in déze groep. Een aandeel in een teamdoel telt nooit.
  doelen as (
    select l.user_id, l.sinds, l.vandaag, l.tz, go.id as goal_id, k.linked_at
    from leden l
    join goal_group_links k on k.group_id = p_group_id
    join goals go on go.id = k.goal_id and go.owner_id = l.user_id and go.status = 'active'
    where not exists (select 1 from team_goal_shares s where s.goal_id = go.id)
      -- QS8-1052 (review ronde 2, H-b): een doel dat deze groep niet ziet, telt hier niet; anders wijst het zich aan.
      and not public.doel_wacht_op_bevestiging(go.id, p_group_id)
  ),
  stand as (
    select
      d.user_id,
      -- Eén gepauzeerd doel is genoeg (besluit V2). `ends_cycle` is de eerste dag van de laatste pauzeweek.
      bool_or(exists (
        select 1 from breathers b
        where b.goal_id = d.goal_id and b.user_id = d.user_id
          and d.vandaag between b.starts_cycle and b.ends_cycle + 6
      )) as adempauze,
      bool_or(exists (
        select 1 from week_pass_events e
        where e.goal_id = d.goal_id and e.user_id = d.user_id and e.event = 'spent'
          and d.vandaag between e.cycle_start_date + 7 and e.cycle_start_date + 13
          and (greatest(d.sinds, d.linked_at) at time zone d.tz)::date <= e.cycle_start_date
      )) as weekpas
    from doelen d
    group by d.user_id
  )
  select s.user_id, case when s.adempauze then 'adempauze' else 'weekpas' end
  from stand s
  where s.adempauze or s.weekpas
  order by s.user_id
  limit 50;
$$;

create or replace function public.meld_mijlpaal()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_owner_id uuid;
  r record;
begin
  begin
    if new.status <> 'done' or old.status = 'done' then return new; end if;

    select g.owner_id into v_owner_id from goals g where g.id = new.goal_id;
    if v_owner_id is null then return new; end if;

    if exists (select 1 from team_goal_shares s where s.goal_id = new.goal_id) then
      return new;
    end if;

    for r in
      insert into milestone_announcements (milestone_id, group_id)
      select new.id, l.group_id from goal_group_links l where l.goal_id = new.goal_id
        -- QS8-1052 (review ronde 2, M-a): geen bericht in een groep die het doel niet ziet.
        and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id)
      on conflict do nothing
      returning group_id
    loop
      perform plaats_systeembericht(
        r.group_id,
        'milestone_done',
        'Een lid heeft een mijlpaal gehaald.',
        v_owner_id
      );
    end loop;
  exception
    when others then
      raise warning 'Systeembericht milestone_done is niet geplaatst: %', sqlerrm;
  end;

  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 9. Vier lezers die de review van ronde 3 vond (K1, M1, L1)
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **K1, kritiek.** De `todo`-tak van `weekly_goals_select` (0434) loopt via `mag_open_week_zien()` (0420), en die kende
--    de rijbeperking niet. In een open groep met een ja op "meer laten zien" las een groepsgenoot de weektitel van een
--    gezondheidsdoel zonder bevestiging, en aan een week zonder doelrij en zonder koppeling zag hij dat het er een was.
--    Gemeten in de review; nu getoetst. ⚠️ Productie draait 0420 al: tot dit uitrolt, staat het daar open.
-- M1: `geef_applaus()` (0382) gaf `ok` op een voltooiing van een verborgen doel, en `not_found` na ontkoppelen.
-- L1: `groep_teller()` (0141) en de uitslag van `groepsuitdaging()` (0398) telden zo'n doel mee. Nu daalt de teller net
--     als bij ontkoppelen, zodat de twee gevallen er hetzelfde uitzien. Een uitslag die al vastligt, blijft staan.

create or replace function public.mag_open_week_zien(p_weekly_goal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from weekly_goals w
    join goals g on g.id = w.goal_id
    join goal_group_links l on l.goal_id = g.id
    join groups gr on gr.id = l.group_id
    where w.id = p_weekly_goal_id
      and w.status = 'todo'
      and gr.zichtbaarheid = 'open'
      -- Lidmaatschap van beiden, archief, organisatie, automatisch, ooit vindbaar en blokkades: allemaal in de poort.
      and public.lid_deelt_met_groep(gr.id, g.owner_id)
      -- Dubbel slot: een aandeel blijft in zijn teamgroep, en die komt nooit door de poort hierboven.
      and not public.is_aandeel_van_een_ander(g.id)
      -- QS8-1052 (review ronde 3, K1): niet voor een doel dat deze groep niet ziet.
      and not public.doel_wacht_op_bevestiging(g.id, gr.id)
  );
$$;

create or replace function public.geef_applaus(p_completion_id uuid, p_group_id uuid, p_soort text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  mij       uuid := (select auth.uid());
  eigenaar  uuid;
  ingevoegd uuid;
begin
  if mij is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  if p_soort is null or not (p_soort = any (public.applaus_soorten())) then
    return jsonb_build_object('ok', false, 'reason', 'onbekende_soort');
  end if;

  -- Punt 3 van B: de bestaande helper (actief lid, niet-gearchiveerde groep).
  if not public.lid_van_levende_groep(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  if public.is_teamgroep(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'team_off');
  end if;

  -- ⚠️ Eén reden voor alles wat niet klopt, zodat de RPC geen orakel is voor de
  --    stand van andermans voltooiing.
  select g.owner_id into eigenaar
  from completions c
  join weekly_goals w     on w.id = c.weekly_goal_id
  join goals g            on g.id = w.goal_id
  join goal_group_links l on l.goal_id = g.id and l.group_id = p_group_id
  where c.id = p_completion_id
    and c.superseded_by is null
    and w.status = 'approved'
    and not exists (select 1 from team_goal_shares s where s.goal_id = g.id)
    -- ⚠️ Dezelfde poort als `meld_goedkeuring()`, die het bericht plaatst: de drempel
    --    in een willekeurige gekoppelde groep, niet per `p_group_id`. Per groep toetsen
    --    liet een intrekking in één van twee groepen uitlekken (oppervlak 17, dicht) en
    --    gaf knoppen die altijd faalden (security-review M1 en M2).
    and public.goedkeuringsdrempel_gehaald(c.id)
    -- QS8-1052 (review ronde 3, M1): niet voor een doel dat deze groep niet ziet.
    and not public.doel_wacht_op_bevestiging(g.id, p_group_id)
    -- De ontvanger is nog lid van deze groep (zelfde toestand als lid_van_levende_groep).
    and exists (select 1 from group_members m
                where m.group_id = p_group_id and m.user_id = g.owner_id
                  and m.status <> 'inactive');

  -- ⚠️ **Geen weigering bij een blokkade** (security-review H1): een eigen uitkomst
  --    vertelt de geblokkeerde dat hij geblokkeerd is, en dat verbiedt 0145. De rij
  --    wordt geschreven. Heeft de ontvanger de gever zelf geblokkeerd, dan verbergt
  --    `applaus_bij()` hem voor de ontvanger en telt de push hem niet (N1: één richting).
  if eigenaar is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if eigenaar = mij then
    return jsonb_build_object('ok', false, 'reason', 'eigen_voltooiing');
  end if;

  -- Regel 5: één slot per gever, dan tellen. Zonder slot passeren twee gelijk-
  -- tijdige verzoeken op dezelfde telling.
  perform pg_advisory_xact_lock(hashtextextended('applaus:' || mij::text, 0));
  if (select count(*) from completion_applause a
      where a.giver_id = mij and a.created_at > now() - interval '24 hours')
     >= public.applaus_plafond() then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  insert into completion_applause (completion_id, giver_id, receiver_id, group_id, soort)
  values (p_completion_id, mij, eigenaar, p_group_id, p_soort)
  on conflict (completion_id, giver_id, soort) do nothing
  returning id into ingevoegd;

  if ingevoegd is null then
    return jsonb_build_object('ok', false, 'reason', 'already');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.groep_teller(p_group_id uuid)
  returns jsonb
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'weken', (
      select count(*)::int
      from weekly_goals w
      join goal_group_links l on l.goal_id = w.goal_id
      where l.group_id = p_group_id
        and w.status = 'approved'
        -- QS8-1052 (review ronde 3, L1): niet voor een doel dat deze groep niet ziet.
        and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id)
    ),
    'mijlpalen', (
      select count(*)::int
      from milestones m
      join goal_group_links l on l.goal_id = m.goal_id
      where l.group_id = p_group_id
        and m.status = 'done'
        and m.completed_at is not null
        and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id)
    )
  )
  where is_group_member(p_group_id);
$$;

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
-- 10. Het klassement en het seizoensbericht (vervolgreview ronde 3, M-1 en L-a)
-- ---------------------------------------------------------------------------
--
-- M-1: `bevestig_week_zelf()` (0387) boekte de punten van een zelf bevestigde week op de enige gekoppelde groep, ook als
--      die groep het doel niet ziet. Het klassement van die groep steeg dan zonder zichtbare week. Nu telt alleen een
--      koppeling die de groep ziet. ⚠️ Een geboekte rij blijft staan (append-only, domeinregel 6): komt de bevestiging
--      later, dan verschuift er niets terug, en hangt een doel daarna aan twee groepen, dan houdt de eerste zijn punten.
-- L-a: `seizoensrecap_cijfers()` (0115) telt een verborgen doel niet meer mee in het seizoensbericht.
-- ⚠️ Niet gedaan, besluit voor Quinten (L-b): `zet_groepsgoedkeuring()` telt bij `straf_loopt` ook een straf op een
--    verborgen doel. Een filter erbij breekt de garantie dat een straf nooit aan een doel in een groep zonder
--    goedkeuring hangt (domeinregel 11, derde verruiming). Rij in docs/ENGINEER-REVIEW.md.

create or replace function public.bevestig_week_zelf(p_completion_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  c        completions%rowtype;
  w        weekly_goals%rowtype;
  v_owner  uuid;
  v_aantal integer;
  v_groep  uuid;
  v_punten integer;
  v_reden  text;
  v_ronde  smallint;
begin
  select * into c from completions where id = p_completion_id;
  select * into w from weekly_goals where id = c.weekly_goal_id;
  select owner_id into v_owner from goals where id = w.goal_id;

  if c.id is null or w.id is null or v_owner is null
     or c.superseded_by is not null or w.status <> 'todo' then
    return;
  end if;

  if c.achieved_level = 'ceiling' then
    v_punten := w.points_ceiling;
    v_reden  := 'completion_approved_ceiling';
  else
    v_punten := w.points_floor;
    v_reden  := 'completion_approved_floor';
  end if;

  update weekly_goals set status = 'approved' where id = w.id;

  -- De punten horen bij de groep als er precies één is; bij meer is niet te zeggen welke, en dan bij geen.
  select count(*), (array_agg(l.group_id))[1] into v_aantal, v_groep
    from goal_group_links l where l.goal_id = w.goal_id
    -- QS8-1052 (review ronde 3, M-1): alleen een koppeling die de groep ziet. Anders steeg het klassement van een groep
    --    waarin geen zichtbare week goedgekeurd werd, en dat wees een gezondheidsdoel aan. Telt de kijker zo dezelfde
    --    koppelingen als hij ziet, dan boekt dit precies wat hij verwacht.
      and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id);
  if v_aantal <> 1 then
    v_groep := null;
  end if;

  -- ⚠️ Dezelfde verzameling als `points_ledger_goedkeuring_per_ronde_idx`, en niet per `reason` (zie `award_points_on_approval()`).
  select coalesce(max(p.ronde), 0) + 1 into v_ronde
    from points_ledger p
   where p.user_id  = v_owner
     and p.reason   in ('completion_approved_floor', 'completion_approved_ceiling')
     and p.ref_type = 'weekly_goal'
     and p.ref_id   = w.id;

  insert into points_ledger (user_id, goal_id, group_id, delta, reason, ref_type, ref_id, ronde, zelf_bevestigd)
  values (v_owner, w.goal_id, v_groep, v_punten, v_reden, 'weekly_goal', w.id, v_ronde, true)
  on conflict do nothing;

  perform verdien_weekpassen(v_owner, w.goal_id);
  perform herbereken_reeks(v_owner, w.goal_id);

  -- Een risicostand die niet te berekenen is laat de voltooiing niet mislukken (zoals `risico_na_goedkeuring()`).
  begin
    perform herbereken_risico(w.goal_id);
  exception
    when others then
      raise warning 'Risico niet herberekend na zelf bevestigen van week %: %', w.id, sqlerrm;
  end;
end;
$$;

create or replace function public.seizoensrecap_cijfers(
  p_group_id uuid,
  p_van      date,
  p_tot      date
)
  returns table (weken integer, mijlpalen integer, schakels integer)
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  -- ⚠️ **Alle drie groepstotalen zonder namen** (domeinregel 7). Wie hier ooit
  --    een `user_id` bij zet, maakt er een ranglijst van — en een ranglijst is
  --    ook een lijst van wie onderaan staat.
  select
    (select count(*)::int
       from weekly_goals w
       join goal_group_links l on l.goal_id = w.goal_id
      where l.group_id = p_group_id
        and w.status = 'approved'
        and w.cycle_start_date between p_van and p_tot
        -- QS8-1052 (review ronde 3, L-a): zoals `groep_teller()` in blok 9.
        and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id)),

    -- ⚠️ Op `completed_at` en niet op `target_date`: het gaat om wat er in dit
    --    seizoen gedáán is, niet om wat erin gepland stond.
    (select count(*)::int
       from milestones m
       join goal_group_links l on l.goal_id = m.goal_id
      where l.group_id = p_group_id
        and m.status = 'done'
        and m.completed_at is not null
        and (m.completed_at at time zone 'UTC')::date between p_van and p_tot
        and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id)),

    (select count(*)::int
       from chain_links c
      where c.group_id = p_group_id
        and c.group_period_start between p_van and p_tot);
$$;

commit;
