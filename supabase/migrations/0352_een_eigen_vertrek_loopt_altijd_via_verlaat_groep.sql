-- 0352_een_eigen_vertrek_loopt_altijd_via_verlaat_groep.sql — een beheerder zet
-- zijn eigen lidmaatschap niet meer met een kale PATCH op `inactive` (QS8-890).
--
-- ⚠️ **Het nummer is voorlopig**, en deze migratie bouwt op 0349–0351 (QS8-878,
--    QS8-884 en QS8-888, draft-PR's #899, #902 en #904). Wie als tweede merget,
--    hernummert (QS8-318).
--
-- ROLLBACK-PAD (alleen een functielichaam; geen data):
--   `guard_group_member_update()` terugzetten uit 0317. Alleen het blok
--   `eigen_vertrek_buiten_de_rpc` valt dan weg.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Securityreview van QS8-888 (Laag 4). In de beheerderstak stond voor de eigen
-- rij alleen `if old.user_id = auth.uid() then return new`. De grendel
-- `last_admin` (0102) vangt de énige beheerder, maar is er nog een beheerder,
-- dan zette een beheerder zichzelf met één `update` op `inactive`. Dat gaat
-- buiten `verlaat_groep()` om, en daarmee viel de opruiming weg: een open
-- `deadline_requests`-rij bleef `open` en de `goal_group_links` bleven staan.
-- Dat is de klasse van QS8-356 (`lid_uitgezet_buiten_de_rpc`), maar dan op de
-- eigen rij. 📏 Gemeten in `tests/rls/eigen-vertrek-buiten-de-rpc.test.ts`
-- vóór deze migratie: de PATCH gaf `204`, het verzoek bleef `open`, de koppeling
-- bleef staan.
--
-- ⚠️ **Wat er nog wél mag op je eigen rij.** Geen enkele RPC zet de eigen rij
--    van de aanroeper op `inactive`, 📏 nagelezen op de lokale stack:
--    - `verlaat_groep()` haalt de rij weg (`delete`), en een trigger op UPDATE
--      ziet dat niet;
--    - `verwijder_lid()` weigert jezelf (`reason = 'self'`);
--    - `ruim_teamlidmaatschappen_op()` zet de rij van de vertrekker zelf op
--      `inactive`, maar onder `app.organisatie_vertrek`, en die tak staat
--      bovenaan en keert eerder terug;
--    - een accountverwijdering is een `delete` via de cascade.
--    De weigering raakt dus alleen de kale PATCH.
--
-- ⚠️ **Buiten bereik, met opzet:** jezelf degraderen van `admin` naar `member`
--    terwijl er nog een beheerder is. Dat slaat geen opruiming over (je blijft
--    lid) en is geen vertrek. Wie dat wil dichtzetten, doet dat met een eigen
--    issue.
--
-- ⚠️ **Een herdefinitie van een lichaam uit 0317**, de klasse van QS8-358. Het
--    lichaam hieronder is dat van 0317 (de nieuwste definitie, 10-12-2026
--    vergeleken met `pg_get_functiondef` op de lokale stack, identiek), met één
--    toevoeging: het blok `eigen_vertrek_buiten_de_rpc`. Alle vier de sleutels
--    van `sleutelzetters()` blijven staan. Het commentaar boven dat blok is
--    herschreven (securityreview L1), want het zei dat `last_admin` de enige
--    regel over de eigen rij was:
--
-- laat bewust vallen: -- ⚠️ De eigen rij van de beheerder is hierboven al afgehandeld: de
-- laat bewust vallen: --    `last_admin`-grendel is de enige regel die daarover gaat, en die staat
-- laat bewust vallen: --    er sinds 0102 ongewijzigd.
--
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_group_member_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_overdracht boolean := false;
  v_besluit    boolean := false;
  v_uitzetting boolean := false;
begin
  -- ⚠️ **Deze toets staat vóór de vroege uitgang en geldt dus voor élke rol,
  --    `service_role` inbegrepen.** Dat is de keuze die `archief_blijft_archief()`
  --    (0153) ook maakt, en om dezelfde reden: een rolfilter is geen grendel,
  --    want élke SECURITY DEFINER-functie komt er langs. 📏 Stond hij ná de
  --    uitgang, dan verplaatste `service_role` een lidmaatschap naar een andere
  --    groep met HTTP 200 en de verplaatste rij terug — gemeten, en het is de
  --    reden dat hij hier staat en niet drie regels lager.
  --
  --    `group_id` en `user_id` vormen de sleutel van de rij. Er is geen rol en
  --    geen functie die een lidmaatschap verplaatst: dat is verlaten en opnieuw
  --    toetreden. 📏 Nagemeten dat geen enkele schrijver ze aanraakt —
  --    `verlaat_groep()` en `verwijder_lid()` zetten alleen `role` en `status`.
  if new.group_id is distinct from old.group_id
     or new.user_id is distinct from old.user_id
  then
    raise exception 'lidmaatschap_verplaatst'
      using hint = 'group_id en user_id vormen de sleutel van een lidmaatschap. '
                   'Verlaat de ene groep en treed toe tot de andere.';
  end if;

  if auth.uid() is null then
    return new;
  end if;

  -- ⚠️⚠️ **De vertrek-cascade uit een organisatie — QS8-653.** Wie een
  --    organisatie verlaat of eruit gezet wordt, gaat in elke teamgroep van die
  --    organisatie op inactief, en dat zet `ruim_teamlidmaatschappen_op()` in
  --    gang onder de sleutel hieronder. De handelende persoon is daar de
  --    vertrekker zelf (geen beheerder) of een organisatiebeheerder (geen lid),
  --    en voor allebei weigert de rest van deze functie terecht. Daarom staat
  --    deze tak bovenaan, en hij laat alleen de overgang naar inactief door:
  --    geen rol, geen toetredingsmoment, geen weg terug.
  if coalesce(nullif(current_setting('app.organisatie_vertrek', true), '') = old.group_id::text, false)
     and new.status = 'inactive'
     and new.role is not distinct from old.role
     and new.joined_at is not distinct from old.joined_at
  then
    return new;
  end if;

  -- ⚠️ De grendel van 0102, ongewijzigd. Geeft je eigen rij het beheerderschap
  --    op terwijl jij de enige actieve beheerder bent? Dan is dit een vertrek in
  --    vermomming, en vertrekken loopt via `verlaat_groep()`.
  if old.user_id = auth.uid()
     and old.role = 'admin'
     and old.status <> 'inactive'
     and (new.role <> 'admin' or new.status = 'inactive')
     and not exists (
       select 1 from group_members mede
       where mede.group_id = old.group_id
         and mede.user_id <> auth.uid()
         and mede.role     = 'admin'
         and mede.status  <> 'inactive'
     )
  then
    raise exception 'last_admin'
      using hint = 'Draag het beheer over via verlaat_groep() of promoveer eerst een ander lid.';
  end if;

  -- ⚠️ Rechtstreeks op de tabel en niet via `is_group_admin()`: die geeft sinds
  --    migratie 0029 `false` voor een uitgezette beheerder, en dat is hier ook
  --    precies wat we willen — maar de bedoeling moet leesbaar blijven, dus de
  --    voorwaarde staat er uitgeschreven bij.
  -- ⚠️⚠️ **Een organisatiebeheerder telt hier als beheerder, zonder lid te
  --    zijn — QS8-653, besluit 34 en 36.** Deze trigger bepaalt "beheerder" met
  --    een eigen vraag en niet via `is_group_admin()`, en zonder deze tak weigert
  --    hij elke lidmaatschapswijziging van een organisatiebeheerder met
  --    `geen_groepsbeheerder`: uitzetten, en een verzoek beslissen van iemand
  --    die eerder lid was. `is_teambeheerder()` is precies de tak die
  --    `is_group_admin()` erbij kreeg; voor een groep zonder organisatie is hij
  --    altijd onwaar, dus daar verandert niets.
  --
  -- ⚠️⚠️ **Maar nooit op zijn eigen rij** (security-review op QS8-653, H1,
  --    gemeten). Hieronder staat `if old.user_id = auth.uid() then return new`,
  --    en die uitgang was alleen bereikbaar voor een lid-beheerder, wiens enige
  --    wijziging op zijn eigen rij degraderen is (en dat vangt `last_admin`).
  --    Een organisatiebeheerder die óók gewoon teamlid is, bereikte hem via deze
  --    tak, en promoveerde zichzelf met één `update` tot `admin`, of zette
  --    zichzelf na een uitzetting terug op `active`. Op zijn eigen rij geldt
  --    voor hem dus wat voor elk lid geldt: de tak hieronder, `geen_groepsbeheerder`.
  if exists (
    select 1 from group_members m
    where m.group_id = old.group_id
      and m.user_id  = auth.uid()
      and m.role     = 'admin'
      and m.status  <> 'inactive'
  ) or (old.user_id is distinct from auth.uid() and public.is_teambeheerder(old.group_id)) then
    -- ⚠️⚠️ **De restweigering, en die is er omdat 0204 er een weghaalt.** Tot
    --    hier stond `pauze_van_een_ander` als expliciete tak; die kon weg omdat
    --    de CHECK de waarde niet meer kent. Wat daarmee ook wegviel is het
    --    vángnet: de beheerderstak verbiedt een rolwijziging, een terugzetting
    --    en een uitzetting, en liet élke andere statuswaarde door.
    --
    -- 📏 Gemeten, en dit is een bevinding van de security-review op deze branch:
    --    met een derde waarde in de CHECK schreef een beheerder die stand op de
    --    rij van een ánder — zonder fout en zonder spoor. `meld_uitzetting`
    --    vuurt alleen op `→ inactive` en `meld_nieuw_lid` alleen op
    --    `inactive → active`, dus er blijft niets van over.
    --
    -- ⚠️ Vandaag onbereikbaar, morgen het slot. Drie rijen in
    --    `docs/ENGINEER-REVIEW.md` noemen "er komt een derde lidstatus bij" als
    --    reëel scenario; dan is dit de regel die er vanaf dag één staat in
    --    plaats van de regel die er dan bij had gemoeten.
    --
    -- ⚠️ Hij staat vóór de vroege uitgang voor de eigen rij, want die uitgang
    --    laat een beheerder ook zijn éígen stand vrij zetten. De twee bekende
    --    waarden komen er niet aan: de overgangen daartussen worden hieronder
    --    ieder apart getoetst.
    if new.status is distinct from old.status
       and new.status not in ('active', 'inactive')
    then
      raise exception 'onbekende_lidstatus'
        using hint = 'group_members.status kent active en inactive. Een nieuwe stand '
                     'krijgt zijn eigen weg en zijn eigen spoor, niet een PATCH.';
    end if;

    -- ⚠️ De eigen rij van de beheerder: twee regels. `last_admin` hierboven
    --    (sinds 0102 ongewijzigd) vangt de énige beheerder, en het blok hieronder
    --    (QS8-890) vangt elke beheerder die zichzelf op `inactive` zet. Haal het
    --    tweede niet weg omdat het eerste er al staat: het eerste ziet een
    --    beheerder met een mede-beheerder niet.
    -- ⚠️⚠️ **QS8-890 (0352): je eigen rij op `inactive` is een vertrek, en
    --    vertrekken loopt via `verlaat_groep()`.** Hierboven vangt `last_admin`
    --    alleen de énige beheerder. Met een tweede beheerder zette een beheerder
    --    zichzelf met één PATCH op `inactive`, en dan bleven zijn open
    --    `deadline_requests` en zijn `goal_group_links` staan: de opruiming van
    --    `verlaat_groep()` werd overgeslagen. Geen enkele RPC zet de eigen rij
    --    langs deze tak op `inactive` (zie de kop van 0352), dus dit raakt
    --    alleen de kale PATCH.
    if old.user_id = auth.uid()
       and new.status = 'inactive'
       and old.status is distinct from 'inactive'
    then
      raise exception 'eigen_vertrek_buiten_de_rpc'
        using hint = 'Vertrekken loopt via verlaat_groep(). Die trekt ook je open '
                     'verzoeken in en haalt je gedeelde doelen weg; een PATCH doet dat niet.';
    end if;

    if old.user_id = auth.uid() then
      return new;
    end if;

    -- -----------------------------------------------------------------------
    -- Vanaf hier: een beheerder die de rij van een ÁNDER aanraakt — QS8-356.
    -- -----------------------------------------------------------------------
    --
    -- ⚠️⚠️ **Hier stond alleen `return new`, en dat was het gat.** 📏 Gemeten met
    --    echte JWT's: een beheerder promoveerde een ander tot `admin`,
    --    degradeerde een mede-beheerder — óók de oprichter — zette iemand op
    --    `paused`, en zette een uitgezet lid terug op `active`. Van die vier
    --    schreef alleen de uitzetting een spoor. De derde kan sinds 0204 niet
    --    meer bestaan; de andere drie worden hieronder geweigerd.
    --
    -- ⚠️ **De trigger vuurt óók voor `SECURITY DEFINER`-functies**, want
    --    `auth.uid()` blijft daarbinnen de aanroeper. `verwijder_lid()`,
    --    `verlaat_groep()` en `beslis_lidmaatschapsverzoek()` lopen dus door
    --    precies deze tak. Vandaar de benoemde uitzonderingen hieronder: een
    --    `set local` die alleen binnen die transactie geldt en die niemand
    --    anders zet.
    -- ⚠️⚠️ **`coalesce(..., false)` en dat is geen overdaad.** Een ongezette
    --    sleutel geeft `null`, en `null = <tekst>` is `null` en niet `false`.
    --    Zonder de coalesce wordt `not (v_overdracht or v_besluit)` dus `null`,
    --    vuurt de `if` níét, en laat de guard alles door — 📏 gemeten: met de
    --    drie regels erin bleven de promotie, de degradatie en het terugzetten
    --    gewoon landen.
    v_overdracht := coalesce(
      nullif(current_setting('app.beheer_overgedragen', true), '') = old.group_id::text,
      false
    );
    v_besluit := coalesce(
      nullif(current_setting('app.lidmaatschap_besloten', true), '') = old.group_id::text,
      false
    );
    v_uitzetting := coalesce(
      nullif(current_setting('app.lid_uitgezet', true), '') = old.group_id::text,
      false
    );

    -- ⚠️ **Een rolwijziging van een ander loopt alleen via `verlaat_groep()`.**
    --    Er is geen scherm en geen andere RPC die een rol zet — 📏 nagemeten met
    --    één treffer op `set role` in álle functiedefinities. Promoveren en
    --    degraderen bestaan dus niet als handeling, en dat is het besluit: de
    --    overnameroute gaat dicht in plaats van dat er een auditregel omheen
    --    komt. `beslis_lidmaatschapsverzoek()` zet `role = 'member'` mee en valt
    --    daarom ook onder de uitzondering.
    if new.role is distinct from old.role and not (v_overdracht or v_besluit) then
      raise exception 'rol_van_een_ander'
        using hint = 'Een rol van een ander lid verandert alleen bij de overdracht '
                     'in verlaat_groep(). Promoveren en degraderen bestaan niet.';
    end if;

    -- ⚠️ **Terugkomen loopt via `beslis_lidmaatschapsverzoek()`**, want daar
    --    vraagt het lid er zélf om. Een PATCH van de beheerder is geen
    --    toestemming, en hij slaat de opruiming van `verwijder_lid()` over.
    if old.status = 'inactive' and new.status <> 'inactive' and not v_besluit then
      raise exception 'lid_teruggezet'
        using hint = 'Een uitgezet lid komt terug via een lidmaatschapsverzoek, '
                     'dat het lid zelf indient en een beheerder toewijst.';
    end if;

    -- ⚠️⚠️ **Uitzetten loopt óók maar langs één weg, en dat is een correctie uit
    --    de security-review op de branch van QS8-356.** Hier stond eerst dat
    --    `* → inactive` een gewone beheerdershandeling blijft. Dat klopte niet:
    --    `verwijder_lid()` doet méér dan de status zetten — het ruimt
    --    `goal_group_links` op en zet openstaande `deadline_requests` op
    --    `withdrawn`. Een kale PATCH slaat dat over.
    --
    -- 📏 Gemeten wat er dan blijft staan: het openstaande deadline-verzoek van
    --    het uitgezette lid blijft `open`, en `beslis_deadline_verzoek()` toetst
    --    alleen het lidmaatschap van de **beslisser** en niet van de aanvrager.
    --    Een lid dat nog wél in de groep zit, verzet daarmee de streefdatum van
    --    het doel van iemand die er niet meer in zit — en zet via
    --    `update commitments … set status = 'set' where status = 'due'` een
    --    verschuldigde straf terug. Dat raakt domeinregel 5 en 11.
    if new.status = 'inactive' and old.status is distinct from 'inactive'
       and not v_uitzetting
    then
      raise exception 'lid_uitgezet_buiten_de_rpc'
        using hint = 'Een lid uitzetten loopt via verwijder_lid(). Die ruimt ook de '
                     'gedeelde doelen en openstaande verzoeken op; een rechtstreekse '
                     'PATCH doet dat niet.';
    end if;

    -- ⚠️ Hier stond `pauze_van_een_ander`. Met 0204 kent
    --    `group_members_status_valid` de waarde niet meer, dus deze weigering
    --    komt nu uit de CHECK en niet uit een tak die de trigger zelf draagt.

    return new;
  end if;

  -- -------------------------------------------------------------------------
  -- Vanaf hier: geen actieve beheerder van deze groep.
  -- -------------------------------------------------------------------------
  --
  -- ⚠️ Hier stond de uitzondering van 0187: je eigen rij van `paused` terug naar
  --    `active` mocht, mits `join_group_with_code()` een sessiesleutel met het
  --    groeps-id had gezet. Met 0204 bestaat `paused` niet meer, dus is er niets
  --    om door te laten en zet niemand die sleutel nog.
  --
  -- ⚠️ **De naam van die vervallen sleutel staat hier met opzet niet meer**
  --    (QS8-376). De sleutelteller kijkt sinds 0215 per sleutel in plaats van per
  --    functie, en hij leest `prosrc` inclusief commentaar — net als zijn eerste
  --    tak altijd al deed. Een sleutel die nergens meer geregistreerd staat maar
  --    hier nog bij naam genoemd wordt, is dan een terechte melding. De
  --    geschiedenis blijft; alleen de sleutelnaam is eruit.
  --
  -- ⚠️ **`is distinct from` en niet "je bent geen beheerder".** Een update die
  --    niets van deze kolommen verandert, is geen geweigerd verzoek maar een
  --    no-op; daar is `UPDATE 1` een eerlijk antwoord op. Alleen een verzoek dat
  --    iets zou hebben veranderd en dat niet mag, wordt hier hoorbaar geweigerd.
  if new.role      is distinct from old.role
     or new.status is distinct from old.status
     or new.joined_at is distinct from old.joined_at
  then
    raise exception 'geen_groepsbeheerder'
      using hint = 'Alleen een actieve beheerder van deze groep wijzigt rol, '
                   'status of toetredingsmoment. Vertrekken doe je met verlaat_groep().';
  end if;

  return new;
end;
$function$;
