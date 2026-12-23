-- 0383_een_to_do_krijgt_een_omschrijving_en_een_datum.sql — een to-do krijgt een
-- afhandeldatum die niemand anders leest, en een omschrijving die je per taak
-- kunt delen (QS8-906, deel 1 van QS8-900).
--
-- ROLLBACK-PAD (⚠️ gooit ingevulde omschrijvingen en datums weg; eerst een dump):
--   drop trigger if exists todo_items_omschrijving_sluiten on public.todo_items;
--   drop function if exists public.sluit_gedeelde_omschrijving();
--   drop table if exists public.todo_omschrijvingen;
--   drop table if exists public.todo_details;
--   drop function if exists public.rem_omschrijvingen();
--   -- `sleutelzetters()` terug naar de vorige definitie: dezelfde zonder de rij `app.rem_omschrijvingen`.
--   grant select on table public.todo_items to authenticated;
--   alter table public.todo_items drop constraint if exists todo_items_id_user_uniek;
--   ⚠️ De webversie die deze tabellen leest, gaat eerst terug: `fetchTaken()`
--      noemt ze in zijn select, en zonder de tabellen laadt De Lijst niet.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Drie besluiten van Quinten op 14-12-2026 (QS8-900):
--   V1  de groep ziet de afhandeldatum nooit;
--   V2  de omschrijving deel je met een aparte schakelaar per to-do, standaard
--       uit, en de database dwingt dat af;
--   en op 23-12-2026: de omschrijving gaat niet naar een teamgroep en niet naar
--       een automatisch gevormde groep, en ook niet naar een groep die vindbaar is
--       of ooit was. De taak zelf delen blijft daar kunnen.
--   V4  dit bestand is het datamodel; het scherm volgt in QS8-907 en QS8-908.
--
-- ⚠️⚠️ **Twee eigen tabellen en geen twee kolommen op `todo_items`.** Die tabel
--    is groepszichtbaar zodra een taak gedeeld is, en RLS kan geen kolommen
--    beperken: een datum die daar staat, leest een groepsgenoot met
--    `select=afhandeldatum`. Een kolomgrant helpt niet, want de eigenaar en de
--    groepsgenoot zijn dezelfde rol (`authenticated`).
--
-- ⚠️ **En twee tabellen en geen een**, want ze hebben een ander publiek: de datum
--    is altijd van de eigenaar alleen, de omschrijving kan opengaan. In een
--    gedeelde rij zou de datum met de omschrijving meelekken.
--
-- ⚠️⚠️ **De primaire sleutel is `(todo_id, user_id)` en niet `todo_id` alleen.**
--    Hetzelfde paar is de foreign key, en alleen dan ziet PostgREST een relatie
--    een-op-een. Anders weigert die te sorteren op de ingebedde datum
--    (PGRST118). Per taak blijft het hoogstens een rij, want de foreign key laat
--    maar een eigenaar toe.
--    Het paar sluit ook een orakel: met `todo_id` alleen krijgt een groepsgenoot
--    die op eigen naam een rij probeert 23505 als er al een datum of omschrijving
--    is en 23503 als die er niet is. De insert-policy vangt dat vandaag eerder
--    af; valt die weg, dan verraadt de sleutel nog steeds niets.
--
-- ⚠️ **Geen tijdstempels op `todo_omschrijvingen`.** De groep leest die rij, en een
--    tijdstempel vertelt wanneer iemand aan zijn taak zat (domeinregel 7).
--    Om dezelfde reden raakt geen van beide tabellen `todo_items.updated_at`.
--
-- ⚠️⚠️ **En daarom ook kolomgrants voor het lezen, op allebei de tabellen die de
--    groep leest.** Een tabelbrede SELECT geeft ook de systeemkolommen `xmin` en
--    `xmax` vrij, en PostgREST levert die uit. 📏 Gemeten in de security-review:
--    een datum toevoegen zet via de foreign key een nieuwe `xmax` op de rij in
--    `todo_items`, en Bob zag dat met `select=xmin,xmax`. Zo las hij dat Alice
--    iets prive aan haar taak toevoegde, en ongeveer wanneer.
-- ---------------------------------------------------------------------------


-- 1. De ouder krijgt een paar waar een samengestelde foreign key naar kan wijzen.
--    ⚠️ Niet droppen en opnieuw zetten: de foreign keys hieronder hangen eraan,
--       en dan botst deze migratie bij een tweede run op zichzelf (0252).
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.todo_items'::regclass
       and conname  = 'todo_items_id_user_uniek'
  ) then
    alter table public.todo_items
      add constraint todo_items_id_user_uniek unique (id, user_id);
  end if;
end $$;


-- ⚠️ De negen kolommen van vandaag, en geen systeemkolommen; zie de kop. Een
--    nieuwe kolom op deze tabel is dus dicht tot iemand hem hier bijzet.
revoke select on table public.todo_items from authenticated;
grant select (
  id, user_id, body, done_at, order_index, visibility, created_at, updated_at, shared_group_id
) on table public.todo_items to authenticated;


-- 2. todo_details — altijd van de eigenaar alleen.
create table if not exists public.todo_details (
  todo_id       uuid        not null,
  user_id       uuid        not null,
  afhandeldatum date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  primary key (todo_id, user_id),
  constraint todo_details_van_de_eigenaar
    foreign key (todo_id, user_id)
    references public.todo_items (id, user_id)
    on delete cascade,
  -- Een datum in het verleden mag: een taak kan te laat zijn.
  constraint todo_details_afhandeldatum_bereik
    check (afhandeldatum between date '2000-01-01' and date '2100-12-31')
);

create index if not exists todo_details_datum_idx
  on public.todo_details (user_id, afhandeldatum);

comment on table public.todo_details is
  'Wat alleen de eigenaar over zijn to-do ziet (QS8-906): de afhandeldatum. Nooit groepszichtbaar, ook niet bij een '
  'gedeelde taak (besluit V1 op QS8-900). Een kolom die de groep wel mag lezen, hoort hier niet.';

drop trigger if exists todo_details_updated on public.todo_details;
create trigger todo_details_updated
  before update on public.todo_details
  for each row execute function public.touch_updated_at();

alter table public.todo_details enable row level security;

drop policy if exists todo_details_select on public.todo_details;
create policy todo_details_select on public.todo_details
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ⚠️⚠️ **De taak wordt hier getoetst, ook al doet de foreign key het ook.** Een
--    foreign key wordt pas aan het eind van het verzoek getoetst, dus vijfduizend
--    verzonnen taak-ids staan dan al op schijf voor de weigering komt. De policy
--    weigert op de eerste rij. De meting staat bij `ZONDER_REM` in
--    `scripts/rem-controle.mjs`; `todo_omschrijvingen` heeft dezelfde toets.
drop policy if exists todo_details_insert on public.todo_details;
create policy todo_details_insert on public.todo_details
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.todo_items t
       where t.id = todo_details.todo_id and t.user_id = (select auth.uid())
    )
  );

drop policy if exists todo_details_update on public.todo_details;
create policy todo_details_update on public.todo_details
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Weg gaat de rij met de taak; de datum wissen is een update naar null.
drop policy if exists todo_details_delete on public.todo_details;
create policy todo_details_delete on public.todo_details
  for delete to authenticated
  using (false);

revoke all on table public.todo_details from public, anon, authenticated;
grant select on table public.todo_details to authenticated;
grant insert (todo_id, user_id, afhandeldatum) on table public.todo_details to authenticated;
grant update (afhandeldatum) on table public.todo_details to authenticated;


-- 3. todo_omschrijvingen — van de eigenaar, tot hij hem deelt.
create table if not exists public.todo_omschrijvingen (
  todo_id     uuid not null,
  user_id     uuid not null,
  tekst       text not null,
  gedeeld_met uuid references public.groups (id) on delete set null,

  primary key (todo_id, user_id),
  constraint todo_omschrijvingen_van_de_eigenaar
    foreign key (todo_id, user_id)
    references public.todo_items (id, user_id)
    on delete cascade,
  -- ⚠️ De naam is met opzet: Postgres toetst CHECKs op alfabet, en deze goedkope
  --    grens hoort voor de twee regexen te komen. 📏 Andersom kostte een tekst van
  --    20 miljoen tekens 6,7 seconden voor de weigering.
  constraint todo_omschrijvingen_tekst_aantal
    check (char_length(tekst) <= 2000),
  -- Niet alleen witruimte; `btrim()` kent alleen de spatie. Geen belofte over elk
  -- onzichtbaar teken: U+2800 alleen komt erdoor, en dan staat er een leeg vak.
  constraint todo_omschrijvingen_tekst_niet_leeg
    check (tekst ~ (U&'[^[:space:]\00A0\3000]')),
  constraint todo_omschrijvingen_tekst_geen_bidi
    check (tekst = public.zonder_bidi(tekst)),
  constraint todo_omschrijvingen_tekst_geen_nul_pixels
    check (tekst = public.zonder_onzichtbaar_middenin(tekst))
);

create index if not exists todo_omschrijvingen_gedeeld_idx
  on public.todo_omschrijvingen (gedeeld_met)
  where gedeeld_met is not null;

comment on table public.todo_omschrijvingen is
  'De omschrijving van een to-do (QS8-906). Een groepsgenoot leest hem alleen als de eigenaar hem met die groep deelt '
  '(gedeeld_met) en de taak zelf met dezelfde groep gedeeld is. Geen rij betekent geen omschrijving.';
comment on column public.todo_omschrijvingen.gedeeld_met is
  'De groep waarmee de eigenaar de omschrijving deelt, of null. Staat bewust niet in de INSERT-grant: een nieuwe '
  'omschrijving is nooit gedeeld. Elke wissel van todo_items.shared_group_id zet hem terug op null.';

alter table public.todo_omschrijvingen enable row level security;

-- ⚠️ De taak wordt opnieuw getoetst en niet alleen `gedeeld_met`. Deelt iemand op
--    twee toestellen tegelijk en trekt hij op het ene de taak terug, dan kan
--    `gedeeld_met` even blijven staan; zonder deze toets las de groep dan door.
drop policy if exists todo_omschrijvingen_select on public.todo_omschrijvingen;
create policy todo_omschrijvingen_select on public.todo_omschrijvingen
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      gedeeld_met is not null
      and public.mag_groep_lezen(gedeeld_met)
      and exists (
        select 1 from public.todo_items t
         where t.id              = todo_omschrijvingen.todo_id
           and t.visibility      = 'group'
           and t.shared_group_id = todo_omschrijvingen.gedeeld_met
      )
      and exists (
        select 1 from public.groups g
         where g.id = todo_omschrijvingen.gedeeld_met
           and g.organization_id is null
           and not g.automatisch
           and not g.ontdekbaar
           and not exists (
             select 1 from public.group_events e
              where e.group_id = g.id and e.event_type = 'discoverable_changed'
           )
      )
    )
  );

drop policy if exists todo_omschrijvingen_insert on public.todo_omschrijvingen;
create policy todo_omschrijvingen_insert on public.todo_omschrijvingen
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and gedeeld_met is null
    and exists (
      select 1 from public.todo_items t
       where t.id = todo_omschrijvingen.todo_id and t.user_id = (select auth.uid())
    )
  );

-- ⚠️ Delen kan alleen met de groep waar de taak zelf al mee gedeeld is. Zo kan de
--    omschrijving nooit een ander publiek krijgen dan de taak.
-- ⚠️ En niet met een teamgroep, een automatisch gevormde groep, of een groep die
--    vindbaar is of ooit was: daar kunnen onbekenden in zitten. De SELECT-policy
--    stelt die vraag ook, zodat een eerdere deling dichtgaat zodra de groep
--    vindbaar wordt, en dicht blijft als hij dat niet meer is.
-- ⚠️ "Ooit" leest `group_events`: `zet_groepsontdekbaarheid()` schrijft bij elke
--    wissel een `discoverable_changed`, en geen client kan die rij wissen. De
--    kolom zelf staat er ook bij, voor een stand die zonder die functie gezet is.
drop policy if exists todo_omschrijvingen_update on public.todo_omschrijvingen;
create policy todo_omschrijvingen_update on public.todo_omschrijvingen
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      gedeeld_met is null
      or (
        exists (
          select 1 from public.todo_items t
           where t.id              = todo_omschrijvingen.todo_id
             and t.user_id         = todo_omschrijvingen.user_id
             and t.visibility      = 'group'
             and t.shared_group_id = todo_omschrijvingen.gedeeld_met
        )
        and exists (
          select 1 from public.groups g
           where g.id = todo_omschrijvingen.gedeeld_met
             and g.organization_id is null
             and not g.automatisch
             and not g.ontdekbaar
             and not exists (
               select 1 from public.group_events e
                where e.group_id = g.id and e.event_type = 'discoverable_changed'
             )
        )
      )
    )
  );

drop policy if exists todo_omschrijvingen_delete on public.todo_omschrijvingen;
create policy todo_omschrijvingen_delete on public.todo_omschrijvingen
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.todo_omschrijvingen from public, anon, authenticated;
-- Per kolom en niet per tabel, om dezelfde reden als bij `todo_items` hierboven.
grant select (todo_id, user_id, tekst, gedeeld_met) on table public.todo_omschrijvingen to authenticated;
grant insert (todo_id, user_id, tekst) on table public.todo_omschrijvingen to authenticated;
grant update (tekst, gedeeld_met) on table public.todo_omschrijvingen to authenticated;
grant delete on table public.todo_omschrijvingen to authenticated;


-- 4. Wisselt de taak van publiek, dan gaat de omschrijving dicht.
--
-- ⚠️⚠️ **Bij elke wissel, ook van prive naar een groep.** Alleen sluiten bij het
--    intrekken laat een gat: een `gedeeld_met` dat door een gelijktijdige
--    schrijfactie is blijven staan, gaat dan vanzelf weer open zodra de taak
--    opnieuw met dezelfde groep gedeeld wordt. Delen is een handeling en geen
--    stand die terugkomt (domeinregel 5).
--
-- ⚠️ **Geen `security definer`.** De kolommen zijn voor geen client schrijfbaar;
--    ze wisselen alleen via `zet_taakzichtbaarheid()`, `sluit_gedeelde_taken()`
--    en de foreign key naar `groups`, en die draaien alle drie als eigenaar van
--    de tabel.
create or replace function public.sluit_gedeelde_omschrijving()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.shared_group_id is distinct from old.shared_group_id
     or new.visibility is distinct from old.visibility
  then
    update public.todo_omschrijvingen o
       set gedeeld_met = null
     where o.todo_id = new.id;
  end if;
  return null;
end;
$$;

revoke all on function public.sluit_gedeelde_omschrijving() from public, anon, authenticated;

drop trigger if exists todo_items_omschrijving_sluiten on public.todo_items;
create trigger todo_items_omschrijving_sluiten
  after update of shared_group_id, visibility on public.todo_items
  for each row execute function public.sluit_gedeelde_omschrijving();


-- Geen statistiek op deze twee tabellen.
--
-- ⚠️⚠️ **De planner telt mee en kent geen RLS.** 📏 Gemeten in de security-review:
--    met `Prefer: count=planned` kreeg Bob nul rijen en `*/24` in de kop, precies
--    het aantal datums van Alice. Zonder statistiek is de schatting voor elke
--    gebruiker en elke datum gelijk. De Lijst zoekt op de sleutel en heeft ze niet nodig.
do $$
declare v_kolom record;
begin
  for v_kolom in
    select a.attrelid::regclass as tabel, a.attname as naam
      from pg_attribute a
     where a.attrelid in ('public.todo_details'::regclass, 'public.todo_omschrijvingen'::regclass)
       and a.attnum > 0 and not a.attisdropped
  loop
    execute format('alter table %s alter column %I set statistics 0', v_kolom.tabel, v_kolom.naam);
  end loop;
end $$;


-- 5. Een rem op het schrijven van omschrijvingen in een verzoek.
--
-- ⚠️⚠️ **De sleutel begrenst het aantal rijen en niet het schrijven.** 📏 Gemeten
--    met 200 eigen taken: een PATCH van 8 kB (`tekst` op alle rijen tegelijk)
--    schreef 1,6 MB, en een INSERT met een ongeldige rij achteraan liet 1,6 MB
--    achter met nul rijen. Allebei onbeperkt te herhalen.
--
-- ⚠️ Ook delen telt mee, want elke wijziging schrijft de hele tekst opnieuw. 📏
--    197 delingen intrekken in een verzoek schreef 415 kB. Alleen een wijziging
--    vanuit een andere trigger telt niet: punt 4 zet `gedeeld_met` op null bij alle
--    gedeelde taken van iemand die een groep verlaat, en dat mag nooit stuklopen.
--
-- ⚠️ Geen `security definer`: de functie leest geen tabel. De datalaag schrijft er
--    altijd een; twintig is ruimte en geen doel.
create or replace function public.rem_omschrijvingen()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare v_n integer;
begin
  if (select auth.uid()) is null or pg_trigger_depth() > 1 then return new; end if;
  v_n := coalesce(nullif(current_setting('app.rem_omschrijvingen', true), ''), '0')::integer + 1;
  perform set_config('app.rem_omschrijvingen', v_n::text, true);
  if v_n > 20 then
    raise exception 'Te veel omschrijvingen in één verzoek (% rijen, noodgrens 20)', v_n
      using errcode = 'check_violation',
            hint = 'Dit verzoek schrijft er te veel in één keer. Verdeel het over meerdere verzoeken.';
  end if;
  return new;
end;
$$;

revoke all on function public.rem_omschrijvingen() from public, anon, authenticated;

drop trigger if exists omschrijvingen_rem on public.todo_omschrijvingen;
create trigger omschrijvingen_rem
  before insert or update on public.todo_omschrijvingen
  for each row execute function public.rem_omschrijvingen();


-- 6. De sleutel van de rem hoort in het register van `sleutelzetters()`.
--
-- ⚠️ Het lichaam komt uit `pg_get_functiondef()` op het schema tot en met 0366, met een
--    regel erbij. Wie als tweede landt met een eigen herdefinitie, leest dit opnieuw uit
--    (QS8-358); `registerdrift:controle` wordt rood als er een rij wegvalt.
CREATE OR REPLACE FUNCTION public.sleutelzetters()
 RETURNS TABLE(naam text, bezwaar text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with sleutel(instelling, toegestaan) as (
    values
      ('app.heropent_groep',      array['heropen_groep', 'archief_blijft_archief']),
      -- ⚠️ Uit 0208 (QS8-360). De huddledag verzetten schuift de start van de
      --    lopende periode, en dan gaat de weekafsluiting die erbij hoort mee —
      --    langs de pin van 0206, die `group_id` en `user_id` onverkort gepind
      --    houdt.
      ('app.huddledag_verzet',    array['zet_huddledag', 'pin_week_review']),
      -- ⚠️ **Deze drie komen uit 0199 (QS8-356) en staan hier omdat een
      --    `create or replace` het hele register vervangt.** Ze zijn er bij het
      --    samenvoegen bijna uit gevallen: de RLS-suite meldde na de merge drie
      --    ongeregistreerde sleutels — `verlaat_groep`,
      --    `beslis_lidmaatschapsverzoek` en `verwijder_lid` — omdat mijn versie
      --    het register van vóór die migratie kopieerde.
      --
      --    Dat is de val van een teller die zijn eigen register in zijn lichaam
      --    draagt: twee branches breiden hem uit, de laatste `replace` wint, en
      --    de ander verdwijnt zonder een woord. Hier ving de teller zichzelf op
      --    doordat hij de weggevallen sleutels meteen als ongeregistreerd meldde.
      ('app.beheer_overgedragen',   array['verlaat_groep', 'guard_group_member_update']),
      ('app.lidmaatschap_besloten', array['beslis_lidmaatschapsverzoek', 'guard_group_member_update']),
      ('app.lid_uitgezet',          array['verwijder_lid', 'guard_group_member_update']),
      ('app.organisatie_vertrek',   array['ruim_teamlidmaatschappen_op', 'guard_group_member_update']),
      -- De tellers van 0200. Elke rem mag alleen zijn eigen instelling zetten.
      ('app.rem_weekdoelen',         array['rem_weekdoelen']),
      ('app.rem_berichten',          array['rem_berichten']),
      ('app.rem_dagafvinkingen',     array['rem_dagafvinkingen']),
      ('app.rem_weekreacties',       array['rem_weekreacties']),
      ('app.rem_weekplanstappen',    array['rem_weekplanstappen']),
      ('app.rem_doelen',             array['rem_doelen']),
      ('app.rem_mijlpalen',          array['rem_mijlpalen']),
      ('app.rem_doelgebeurtenissen', array['rem_doelgebeurtenissen']),
      ('app.rem_goedkeuringen',      array['rem_goedkeuringen']),
      -- ⚠️⚠️ **Deze vijf komen uit 0207 (QS8-361) en waren er bij het samenvoegen
      --    uit gevallen.** Mijn versie kopieerde het register van vóór die
      --    migratie, precies zoals de aantekening bij de drie sleutels van 0199
      --    hierboven beschrijft — de val van een teller die zijn eigen register in
      --    zijn lichaam draagt: twee branches breiden hem uit, de laatste
      --    `replace` wint, en de ander verdwijnt zonder een woord.
      --
      -- 📏 De teller ving zichzelf opnieuw op: `rem_commitments`, `rem_dagzetten`,
      --    `rem_doelinterviews`, `rem_doelkoppelingen` en `rem_voltooiingen`
      --    stonden meteen als ongeregistreerd in de uitslag, en twee RLS-tests
      --    werden er rood van. Dat is de tweede keer op vier dagen; het staat als
      --    QS8-358.
      ('app.rem_commitments',        array['rem_commitments']),
      ('app.rem_voltooiingen',       array['rem_voltooiingen']),
      ('app.rem_dagzetten',          array['rem_dagzetten']),
      ('app.rem_doelkoppelingen',    array['rem_doelkoppelingen']),
      ('app.rem_doelinterviews',     array['rem_doelinterviews']),
      -- ⚠️⚠️ **Uit 0214 (QS8-369), en deze regel is er bijna uit gevallen.**
      --    Die migratie landde op `main` terwijl deze branch openstond en
      --    hernummerde mij van 0214 naar 0215 — dus deze `create or replace`
      --    draait er nu áchteraan. Het register dat ik kopieerde was van vóór hun
      --    migratie, en zonder deze regel had ik `app.rem_pushtokens` er stil
      --    weer uit gehaald.
      --
      --    Dat is exact de val van QS8-358, en de derde keer dat hij toeslaat: een
      --    teller die zijn eigen register in zijn lichaam draagt, twee branches
      --    die hem uitbreiden, en de laatste `replace` wint. 📏 Gevonden door na
      --    het samenvoegen te grepen op wat hún 0214 registreert en dat naast het
      --    mijne te leggen.
      --
      --    ⚠️ **En de teller had zichzelf ook opgevangen**, net als bij 0199 en
      --    0207: `rem_pushtokens()` zet die sleutel nog steeds, dus zonder deze
      --    regel meldt hij hem meteen als ongeregistreerd — 📏 nagemeten, de regel
      --    weghalen geeft `rem_pushtokens: noemt app.rem_pushtokens`. Dat is de
      --    hele reden dat deze grendel bestaat, en het is de derde keer dat hij
      --    zijn eigen register redt.
      ('app.rem_pushtokens',         array['rem_pushtokens']),
      -- ⚠️ Uit 0217 (QS8-374). De zestiende dagteller, en de eerste op een
      --    tabel die niemand rechtstreeks beschrijft: `group_events` is bij
      --    alle zeven schrijvers een neveneffect.
      --
      -- ⚠️⚠️ **En dit register is voor de tweede keer op rij opnieuw uitgelezen
      --    in plaats van gekopieerd.** Toen deze migratie geschreven werd stond
      --    hij op 0215; QS8-376 landde ondertussen op `main` met een 0215 die
      --    déze functie herschrijft — `ilike` in plaats van `like`, en een derde
      --    tak die per sleutel kijkt in plaats van per functie. 📏 Het verschil
      --    is nagemeten met een `diff` tussen wat ik meedroeg en wat er ná hun
      --    migratie in de database stond: mijn kopie had hun hele reparatie
      --    stilzwijgend teruggedraaid. Dat is QS8-358 voor de vierde keer.
      ('app.rem_groepsgebeurtenissen', array['rem_groepsgebeurtenissen']),
      -- ⚠️ Uit 0227 (QS8-379). De Lijst krijgt zijn eigen rem, en dus zijn eigen
      --    sleutel.
      ('app.rem_taken',                array['rem_taken']),
      -- ⚠️ Uit 0248 (QS8-381). `zet_taakzichtbaarheid()` zet hem op het id van
      --    de taak die hij deelt, en `pin_taak()` leest hem om precies díe rij
      --    door te laten. Twee functies, één sleutel: de zetter en de lezer.
      ('app.taak_gedeeld',             array['zet_taakzichtbaarheid', 'pin_taak']),
      -- ⚠️ Uit 0383 (QS8-906). De eerste rem zonder dagteller ernaast: een vaste grens van twintig per verzoek.
      ('app.rem_omschrijvingen',       array['rem_omschrijvingen']),
      -- ⚠️ Uit 0276 (QS8-496). De achttiende dagteller krijgt zijn rem, en dus
      --    zijn sleutel. 📏 Deze regel is er niet uit voorzorg bij gezet maar
      --    omdat de derde tak hieronder rood stond: `rem_blokkades -> noemt
      --    app.rem_blokkades, een app.-sessiesleutel die in geen enkel register
      --    van deze teller staat`, met vier testasserties in drie bestanden
      --    eronder. Precies waar die tak voor gebouwd is.
      ('app.rem_blokkades',            array['rem_blokkades'])
  ),
  bekend as (
    select p.proname::text as naam, s.instelling, s.toegestaan
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join sleutel s
    where n.nspname = 'public'
      and p.prosrc ilike '%' || s.instelling || '%'
      and p.proname <> 'sleutelzetters'
  )
  select naam,
         'noemt ' || instelling || '; alleen ' ||
         array_to_string(toegestaan, '() en ') || '() horen die sleutel te kennen'
    from bekend
   where naam <> all (toegestaan)

  union all

  -- ⚠️ De derde tak: een `app.`-instelling die in geen enkel register hierboven
  --    staat. Zonder deze tak dekt de teller alleen de sleutels die iemand er al
  --    in heeft gezet, en is de vólgende sleutel weer ongeteld.
  select distinct p.proname::text,
         -- ⚠️ De naam van deze functie staat met opzet niet in deze tekst.
         --    `keten:controle` telt een naam in de bron als een aanroeper, en
         --    strippen doet hij alleen commentaar — niet een tekenreeks. Een
         --    functie die zichzelf in een melding noemt, meldt zichzelf dus
         --    levend. Dezelfde klasse als het commentaargeval dat dat script in
         --    zijn eigen kop beschrijft: de tekst óver een functie is geen
         --    gebruik ervan.
         'noemt ' || m.gevonden[1] || ', een app.-sessiesleutel die in geen '
         'enkel register van deze teller staat; een nieuwe sleutel hoort er '
         'met zijn eigen regel in te komen'
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join lateral regexp_matches(p.prosrc, 'app\.[A-Za-z0-9_]+', 'g') as m(gevonden)
   where n.nspname = 'public'
     and p.proname <> 'sleutelzetters'
     and lower(m.gevonden[1]) not in (select s.instelling from sleutel s)

   order by 1;
$function$;

revoke all on function public.sleutelzetters() from public, anon, authenticated;
