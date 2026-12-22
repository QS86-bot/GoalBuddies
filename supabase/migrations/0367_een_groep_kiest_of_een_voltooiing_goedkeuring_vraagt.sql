-- 0367_een_groep_kiest_of_een_voltooiing_goedkeuring_vraagt.sql — QS8-926 (B66): een groep kiest of een voltooiing goedkeuring vraagt
--
-- ⚠️⚠️ **1a/2a, K1, H3 en H5: besloten door Quinten 22-12-2026 (reactie op QS8-926).** V1 (a), V2 (a), K1/H1/H2 in de
--    strengste vorm zoals hieronder gebouwd, en H5 (a): `straf_loopt` blijft, zonder weergave van de geweigerde poging voor
--    het lid. Ze raken wat een gebruiker beloofd wordt (domeinregel 5 en 11, grens 1 van de Beslisbevoegdheid). Wat ze
--    inhouden:
--      1a  Alleen de nieuwe toestand "zelf bevestigd" kan nooit een straf of belofte laten vervallen. De drie bestaande
--          gaten (een `pending` week houdt een belofte; de termijnroute `keur_vastgelopen_goedkeuringen_goed`; `rond_doel_af`
--          zonder buddy) zijn QS8-941 en worden hier NIET aangeraakt.
--      2a  Staat er op het doel een commitment `type = 'penalty' and status = 'set'` (een doelstraf of een weekbelofte), dan
--          gaat de voltooiing altijd naar `pending`, ook in een groep waar goedkeuren uit staat. En een weekbelofte aangaan
--          voor een week waarin al een actieve zelf bevestigde voltooiing staat, wordt geweigerd (`check_violation`).
--      K1  Een zelf bevestigde week verdient GEEN weekpas. De reeks en de punten tellen wel; `verdien_weekpassen()` telt een
--          week met een actieve zelf bevestigde voltooiing niet mee. Anders is een weekpas (die een gemiste week en daarmee een
--          weekbelofte ongedaan maakt) te koop voor wie zelf ja zegt.
--      H3  (domeinregel 11, keuze a; H5 besloten: `straf_loopt` blijft) De toestand "een doel met een straf of belofte op `set` hangt aan een groep waar
--          goedkeuren uit staat" bestaat niet: een straf aangaan op zo'n doel, zo'n doel aan zo'n groep koppelen, en
--          goedkeuren uitzetten zolang er een straf loopt, worden alle drie geweigerd (`straf_loopt`). `goedkeuring_nodig()`
--          houdt zijn straftak als tweede slot.
--      De fixes H1 (zelf bevestigen alleen in de lopende cyclus van de eigenaar) en H2 (de monotone grendel per doel en
--      cyclus, `goedkeuring_ontkoppelingen`) zijn gewone gaten; Quinten koos ze in de strengste vorm.
--    Wijst Quinten een andere lezing aan, dan verandert alleen `goedkeuring_nodig()` en de weigering in
--    `bevries_belofteperiode()`; het datamodel en de schakelaar blijven staan.
--
-- laat bewust vallen: select g.ontdekbaar, g.zichtbaarheid, g.categorie, g.klassement_aan
-- laat bewust vallen: into v_oud, v_zicht, v_cat, v_klas
-- laat bewust vallen: and w.status = 'approved';
-- (`verdien_weekpassen()`: de twee tellingen krijgen een `and not exists (…)` erachter, K1; de regel eindigt dus niet meer op `;`.)
-- (`zet_groepsontdekbaarheid()` leest sinds QS8-926 ook `goedkeuring_verplicht`; dezelfde twee regels, met één kolom en één
--  variabele erbij. De rest van het lichaam is dat van 0336.)
--
-- ROLLBACK-PAD:
--   -- Eerst de zes herdefinieerde functies terug op hun vorige lichaam: verdien_weekpassen() uit 0353, mark_weekly_goal_pending() uit 0023,
--   -- meld_voltooiing() uit 0059, verwachte_weekdoelstatus() uit 0096, bevries_belofteperiode() uit 0314 en
--   -- zet_groepsontdekbaarheid() uit 0336.
--   -- Dan, in deze volgorde:
--   drop trigger if exists completions_zelf_bevestigd on public.completions;
--   drop trigger if exists weekdoel_goedkeuring_bij_insert on public.weekly_goals;
--   drop trigger if exists weekdoel_goedkeuring_blijft_staan on public.weekly_goals;
--   drop trigger if exists goal_group_links_goedkeuring_na_koppeling on public.goal_group_links;
--   drop trigger if exists goal_group_links_goedkeuring_na_ontkoppeling on public.goal_group_links;
--   drop trigger if exists groups_goedkeuring_vast on public.groups;
--   drop trigger if exists commitments_straf_zonder_goedkeuring on public.commitments;
--   drop trigger if exists goal_group_links_straf_zonder_goedkeuring on public.goal_group_links;
--   drop function if exists public.bewaak_straf_zonder_goedkeuring();
--   drop function if exists public.bewaak_koppeling_straf_zonder_goedkeuring();
--   drop table if exists public.goedkeuring_ontkoppelingen;
--   drop function if exists public.zet_groepsgoedkeuring(uuid, boolean, boolean);
--   drop function if exists public.bevestig_week_zelf(uuid);
--   drop function if exists public.goedkeuring_nodig(uuid);
--   drop function if exists public.ververs_goedkeuring_vereist(uuid[]);
--   drop function if exists public.goedkeuring_vereist_nu(uuid);
--   drop function if exists public.zet_zelf_bevestigd();
--   drop function if exists public.pin_goedkeuring_vereist();
--   drop function if exists public.pin_groepsgoedkeuring();
--   drop function if exists public.goedkeuring_na_koppeling();
--   drop function if exists public.zet_goedkeuring_vereist_bij_insert();
--   -- De kolommen en CHECK's pas weg als er geen week meer `approved` staat met `completions.zelf_bevestigd` (die
--   -- rijen hebben punten geboekt; de kolom wegdoen verliest de herkomst, niet de punten):
--   alter table public.points_ledger drop constraint if exists points_ledger_zelf_bevestigd_heeft_beoordelaar;
--   alter table public.points_ledger drop column if exists zelf_bevestigd;
--   alter table public.completions drop column if exists zelf_bevestigd;
--   alter table public.weekly_goals drop column if exists goedkeuring_vereist;
--   alter table public.groups drop constraint if exists groups_team_goedkeuring_verplicht;
--   alter table public.groups drop constraint if exists groups_automatisch_goedkeuring_verplicht;
--   alter table public.groups drop constraint if exists groups_vindbaar_goedkeuring_verplicht;
--   alter table public.groups drop column if exists goedkeuring_verplicht;
--   -- En de twee allowlists terugzetten op die van 0364 (chat_messages_system_event_bekend) en 0333 (group_events_type_valid),
--   -- nadat de rijen met 'approval_required_changed', 'approval_required_on' en 'approval_required_off' weg zijn.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Goedkeuring door een buddy is tot nu toe het enige pad van `pending` naar `approved`. Een groep die elkaar vertrouwt
-- (twee vrienden, een gezin) wil dat soms niet: de voltooiing hoeft niet bevestigd te worden, de week telt meteen. Dit is
-- de schakelaar `groups.goedkeuring_verplicht`, standaard `true`, en alles wat nodig is om hem veilig te laten zijn.
--
-- 📏 **Gemeten op de lokale stack (22-12-2026, alle 367 migraties afgespeeld), wat deze migratie moest weten:**
--   - `weekly_goals` kan **vooruit** bestaan: `weekdoel_cyclus_klopt()` laat een cyclus toe tot `vandaag + 7` (de volgende
--     week) en tot 52 cycli terug. Dus een week kan al staan voordat hij begint, en "omlaag naar false voor een week die
--     nog niet begonnen is" (`cycle_start_date > eigenaarsdatum(owner)`) is geen lege verzameling.
--   - De kolomgrants van `groups`, `weekly_goals` en `completions` zijn een **allowlist** per kolom (geen tabelbrede
--     INSERT/UPDATE): een nieuwe kolom is voor `authenticated` nooit schrijfbaar, ook zonder `revoke`. Het `revoke` hieronder
--     is het slot dat het zichtbaar maakt, en de pin-trigger is het tweede net: dat geldt ook als iemand een kolomgrant
--     toevoegt.
--   - `completions` en `weekly_goals` hebben een tabelbrede SELECT-grant: de twee nieuwe kolommen zijn leesbaar voor wie de
--     rij leest. Dat is bedoeld: `zelf_bevestigd` zegt dat een week zonder buddy telt (een positief signaal, geen
--     tegenslag), `goedkeuring_vereist` zegt hoe de week bevestigd wordt. Geen van beide is af te leiden naar een gemiste week.
--   - `verwachte_weekdoelstatus()` leidt de status van een week af uit `completion_approvals`. Een zelf bevestigde week heeft
--     er geen en zou voor `herstel_weekdoelstatus()` drift zijn (terugzetten naar `pending`, zonder de punten terug te
--     draaien). Daarom is die functie hieronder herdefinieerd. Dat was de naad die geen enkele kolom-test vindt.
--
-- ⚠️ **Wat dit bewust niet is.**
--   - Geen verruiming van domeinregel 3: peer-goedkeuring blijft een autorisatiegrens (`completion_approvals` en zijn
--     CHECK's zijn niet aangeraakt). Een zelf bevestigde week heeft nul `completion_approvals`-rijen en geeft nooit
--     `review_given`-punten.
--   - Geen tweede pad naast de database: de schakelaar is voor geen enkele client schrijfbaar (kolomgrant + pin-trigger),
--     alleen `zet_groepsgoedkeuring()` zet hem, met bevestiging, een `group_events`-rij en een systeembericht.
--   - Nooit in een teamgroep, nooit in een automatisch gevormde groep, nooit in een vindbare groep (CHECK's). Een groep van
--     onbekenden of van een werkgever is precies waar een zelf bevestigde week het vertrouwen zou beschadigen (domeinregel 7).
--   - Een vindbaar-maken van een groep met goedkeuren uit weigert met `goedkeuring_uit` (en niet met een kale 23514).
--
-- ⚠️ **De monotone grendel, en waarom hij er is.** `weekly_goals.goedkeuring_vereist` is gezet bij het aanmaken van de week
--   en gaat voor een week die al begonnen is alleen omhoog. Zonder hem is er een uitweg: ontkoppel van groep A (goedkeuren
--   aan), rond af via groep B (uit), koppel A terug. `goedkeuring_nodig()` leest hem naast de live toestand.
--
-- ⚠️ **Effecten van `award_points_on_approval()` bij een zelf bevestigde week** (conservatief, per effect besloten):
--   mee:  status naar `approved`; de rondebepaling woordelijk; één `points_ledger`-rij (`group_id` = de enige gekoppelde groep,
--         `null` bij meer), `zelf_bevestigd = true`; `verdien_weekpassen()`; `herbereken_reeks()` (en daarmee de badges via
--         `user_streaks`); `herbereken_risico()` (de risicostand leest `approved` weken, `risico_na_goedkeuring()` doet dat
--         ook); XP volgt vanzelf uit de ledgerrij (`xp_na_weekpunten`).
--   niet: de `review_given`-punt voor de goedkeurder (er is er geen); `meld_goedkeuring()` (het bericht "bevestigde de week
--         van een ander" zou onwaar zijn); `completion_pending` (`meld_voltooiing()` slaat zelf bevestigd over);
--         `badge_na_gebeurtenis()` voor de goedkeurder (er is er geen).
--
-- ---------------------------------------------------------------------------

-- 1. groups.goedkeuring_verplicht -------------------------------------------
alter table public.groups
  add column if not exists goedkeuring_verplicht boolean not null default true;

comment on column public.groups.goedkeuring_verplicht is
  'Vraagt een voltooiing in deze groep goedkeuring van een buddy (QS8-926)? Standaard ja. Voor geen enkele client '
  'schrijfbaar; alleen zet_groepsgoedkeuring() zet hem. Een teamgroep, een automatisch gevormde groep en een vindbare groep '
  'houden hem altijd aan (CHECK).';

alter table public.groups drop constraint if exists groups_team_goedkeuring_verplicht;
alter table public.groups
  add constraint groups_team_goedkeuring_verplicht
  check (organization_id is null or goedkeuring_verplicht);

alter table public.groups drop constraint if exists groups_automatisch_goedkeuring_verplicht;
alter table public.groups
  add constraint groups_automatisch_goedkeuring_verplicht
  check (not automatisch or goedkeuring_verplicht);

alter table public.groups drop constraint if exists groups_vindbaar_goedkeuring_verplicht;
alter table public.groups
  add constraint groups_vindbaar_goedkeuring_verplicht
  check (not ontdekbaar or goedkeuring_verplicht);

-- ⚠️ Het slot dat een client tegenkomt, met `authenticated` erbij (onwrikbare regel 4).
revoke insert (goedkeuring_verplicht), update (goedkeuring_verplicht)
  on public.groups from public, anon, authenticated;

create or replace function public.pin_groepsgoedkeuring()
returns trigger
language plpgsql
set search_path = public, pg_catalog, pg_temp
as $$
begin
  if new.goedkeuring_verplicht is distinct from old.goedkeuring_verplicht
     and current_user in ('authenticated', 'anon') then
    raise exception 'Of een groep goedkeuring vraagt, zet je met zet_groepsgoedkeuring()'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists groups_goedkeuring_vast on public.groups;
create trigger groups_goedkeuring_vast
  before update on public.groups
  for each row execute function public.pin_groepsgoedkeuring();

revoke all on function public.pin_groepsgoedkeuring() from public, anon, authenticated;

-- 2. De allowlists ------------------------------------------------------------
-- Lijsten uit de laatste definitie (`group_events_type_valid` uit 0333, `chat_messages_system_event_bekend` uit 0364),
-- gecontroleerd met pg_get_constraintdef op de lokale stack, met precies de nieuwe waarden erbij.
alter table public.group_events drop constraint if exists group_events_type_valid;
alter table public.group_events
  add constraint group_events_type_valid
  check (
    event_type = any (array[
      'admin_transferred', 'group_archived', 'member_left', 'visibility_changed',
      'discoverable_changed', 'join_request_decided', 'member_removed',
      'group_reopened',
      'huddle_day_changed',
      'leaderboard_changed',
      'approval_required_changed'
    ])
  );

alter table public.chat_messages drop constraint if exists chat_messages_system_event_bekend;
alter table public.chat_messages
  add constraint chat_messages_system_event_bekend
  check (
    system_event is null
    or system_event = any (array[
      'chain_milestone', 'commitment_due', 'commitment_unlocked',
      'completion_approved', 'completion_pending', 'deadline_requested',
      'goal_completed', 'group_opened', 'group_protected', 'group_sleeping',
      'member_joined', 'milestone_done', 'season_recap', 'group_discoverable',
      'huddle_day_changed', 'prestatie_gedeeld',
      'team_goal_created', 'team_goal_completed',
      'leaderboard_enabled', 'leaderboard_disabled',
      'organisatie_gearchiveerd',
      'approval_required_on', 'approval_required_off'
    ])
  );

-- 3. De drie nieuwe kolommen op de weekketen ------------------------------------
-- 3a. weekly_goals.goedkeuring_vereist: de monotone grendel (zie de kop).
alter table public.weekly_goals
  add column if not exists goedkeuring_vereist boolean not null default true;

comment on column public.weekly_goals.goedkeuring_vereist is
  'Vraagt deze week goedkeuring van een buddy (QS8-926)? Gezet bij het aanmaken; voor een week die al begonnen is gaat hij '
  'alleen omhoog (ontkoppelen van een groep met goedkeuren aan laat een lopende week niet los). Voor geen enkele client '
  'schrijfbaar.';

revoke insert (goedkeuring_vereist), update (goedkeuring_vereist)
  on public.weekly_goals from public, anon, authenticated;

-- 3b. completions.zelf_bevestigd: de herkomst van een week die zonder buddy telt.
alter table public.completions
  add column if not exists zelf_bevestigd boolean not null default false;

comment on column public.completions.zelf_bevestigd is
  'Is deze voltooiing zonder goedkeuring van een buddy bevestigd (QS8-926)? Gezet door de trigger completions_zelf_bevestigd '
  'op het moment van indienen, nooit door de client; append-only zoals de rest van de tabel.';

revoke insert (zelf_bevestigd) on public.completions from public, anon, authenticated;

-- 3c. points_ledger.zelf_bevestigd: een kolom en geen eigen `reason`, want `reason` zit in de dedupe-index (0257).
alter table public.points_ledger
  add column if not exists zelf_bevestigd boolean not null default false;

comment on column public.points_ledger.zelf_bevestigd is
  'Staan deze punten voor een week die zonder buddy bevestigd is (QS8-926)? Alleen leesbaar voor de eigenaar, zoals de rest.';

alter table public.points_ledger drop constraint if exists points_ledger_zelf_bevestigd_heeft_beoordelaar;
alter table public.points_ledger
  add constraint points_ledger_zelf_bevestigd_heeft_beoordelaar
  check (not (zelf_bevestigd and zonder_beoordelaar));

-- 4. Wat een week nu vraagt ---------------------------------------------------------
-- Een privé-spoor van ontkoppelingen van een groep met goedkeuren aan (H2). Geen client leest of schrijft hier: RLS aan met
-- vier policies op `false`, geen grant aan `authenticated`. Alleen `goedkeuring_na_koppeling()` (definer) schrijft, en
-- `zet_goedkeuring_vereist_bij_insert()` (definer) leest. Een rij verdwijnt met zijn doel.
create table if not exists public.goedkeuring_ontkoppelingen (
  id           uuid primary key default gen_random_uuid(),
  goal_id      uuid not null references public.goals (id) on delete cascade,
  ontkoppeld_op timestamptz not null default now(),
  -- L2: hoogstens één rij per doel per groep per dag van de eigenaar (`eigenaarsdatum()`), zodat koppelen en ontkoppelen in
  -- een lus de tabel niet laat groeien. Geen foreign key op de groep: een verwijderde groep laat zijn spoor niet na te zoeken.
  group_id     uuid not null,
  dag          date not null
);

create unique index if not exists goedkeuring_ontkoppelingen_per_dag_idx
  on public.goedkeuring_ontkoppelingen (goal_id, group_id, dag);

create index if not exists goedkeuring_ontkoppelingen_goal_idx
  on public.goedkeuring_ontkoppelingen (goal_id, ontkoppeld_op);

alter table public.goedkeuring_ontkoppelingen enable row level security;

drop policy if exists goedkeuring_ontkoppelingen_select on public.goedkeuring_ontkoppelingen;
create policy goedkeuring_ontkoppelingen_select on public.goedkeuring_ontkoppelingen for select to authenticated using (false);
drop policy if exists goedkeuring_ontkoppelingen_insert on public.goedkeuring_ontkoppelingen;
create policy goedkeuring_ontkoppelingen_insert on public.goedkeuring_ontkoppelingen for insert to authenticated with check (false);
drop policy if exists goedkeuring_ontkoppelingen_update on public.goedkeuring_ontkoppelingen;
create policy goedkeuring_ontkoppelingen_update on public.goedkeuring_ontkoppelingen for update to authenticated using (false) with check (false);
drop policy if exists goedkeuring_ontkoppelingen_delete on public.goedkeuring_ontkoppelingen;
create policy goedkeuring_ontkoppelingen_delete on public.goedkeuring_ontkoppelingen for delete to authenticated using (false);

revoke all on public.goedkeuring_ontkoppelingen from public, anon, authenticated;

-- De waarde van een doel op dit moment: geen koppeling of een gekoppelde groep die goedkeuring verplicht stelt.
create or replace function public.goedkeuring_vereist_nu(p_goal_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select not exists (select 1 from goal_group_links l where l.goal_id = p_goal_id)
      or exists (
           select 1
             from goal_group_links l
             join groups g on g.id = l.group_id
            where l.goal_id = p_goal_id
              and g.goedkeuring_verplicht
         );
$$;

revoke all on function public.goedkeuring_vereist_nu(uuid) from public, anon, authenticated;

-- Een week die wordt aangemaakt krijgt de waarde van nu, wat de client ook meestuurt.
create or replace function public.zet_goedkeuring_vereist_bij_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_vandaag date;
begin
  new.goedkeuring_vereist := public.goedkeuring_vereist_nu(new.goal_id);

  -- ⚠️ H2 (security-review): de monotone grendel geldt per doel én cyclus. Een nieuwe week in een cyclus die al begonnen is
  --    erft `true` van elke andere week van dit doel in die cyclus (ook een gesloten of `cancelled` week, `sluit_weekdoel_af`
  --    en `schuif_weekdoel_door` laten rijen staan), of van een ontkoppeling van een groep met goedkeuren aan waarvan de
  --    datum in die cyclus valt (`goedkeuring_ontkoppelingen`). Zonder dit is de uitweg alleen een week verschoven:
  --    sluit de week af, ontkoppel A, maak een nieuwe week in dezelfde cyclus, rond af via B (uit), koppel A terug.
  if not new.goedkeuring_vereist then
    select public.eigenaarsdatum(g.owner_id) into v_vandaag from goals g where g.id = new.goal_id;
    if v_vandaag is not null and new.cycle_start_date <= v_vandaag then
      new.goedkeuring_vereist :=
        exists (
          select 1 from weekly_goals o
           where o.goal_id = new.goal_id
             and o.cycle_start_date = new.cycle_start_date
             and o.goedkeuring_vereist
        )
        or exists (
          select 1
            from goedkeuring_ontkoppelingen k
            join goals g on g.id = k.goal_id
            join profiles p on p.id = g.owner_id
           where k.goal_id = new.goal_id
             and (k.ontkoppeld_op at time zone p.tz)::date >= new.cycle_start_date
             and (k.ontkoppeld_op at time zone p.tz)::date <  new.cycle_start_date + 7
        );
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.zet_goedkeuring_vereist_bij_insert() from public, anon, authenticated;

drop trigger if exists weekdoel_goedkeuring_bij_insert on public.weekly_goals;
create trigger weekdoel_goedkeuring_bij_insert
  before insert on public.weekly_goals
  for each row execute function public.zet_goedkeuring_vereist_bij_insert();

-- Het tweede net achter de kolomgrant: geen client verzet deze kolom, ook niet als iemand ooit een grant toevoegt.
create or replace function public.pin_goedkeuring_vereist()
returns trigger
language plpgsql
set search_path = public, pg_catalog, pg_temp
as $$
begin
  if new.goedkeuring_vereist is distinct from old.goedkeuring_vereist
     and current_user in ('authenticated', 'anon') then
    raise exception 'Of een week goedkeuring vraagt, bepaalt de groep van het doel'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.pin_goedkeuring_vereist() from public, anon, authenticated;

drop trigger if exists weekdoel_goedkeuring_blijft_staan on public.weekly_goals;
create trigger weekdoel_goedkeuring_blijft_staan
  before update on public.weekly_goals
  for each row execute function public.pin_goedkeuring_vereist();

-- ⚠️ **De monotone regel zit hier, en alleen hier.** Omhoog mag voor elke week die nog open is (`todo`, `cancelled`);
--    omlaag alleen voor een week die nog niet begonnen is, op de kalender van de eigenaar (`eigenaarsdatum()`, geen eigen
--    weekberekening). Een lopende week laat ontkoppelen dus niet los. `pending` en `approved` weken blijven wat ze zijn.
create or replace function public.ververs_goedkeuring_vereist(p_goal_ids uuid[])
returns void
language sql
security definer
set search_path to 'public', 'pg_temp'
as $$
  with doelen as (
    select g.id as goal_id,
           g.owner_id,
           public.goedkeuring_vereist_nu(g.id) as nu
      from goals g
     where g.id = any (p_goal_ids)
  )
  update weekly_goals w
     set goedkeuring_vereist = d.nu
    from doelen d
   where w.goal_id = d.goal_id
     and w.status in ('todo', 'cancelled')
     and w.goedkeuring_vereist is distinct from d.nu
     and (d.nu or w.cycle_start_date > public.eigenaarsdatum(d.owner_id));
$$;

revoke all on function public.ververs_goedkeuring_vereist(uuid[]) from public, anon, authenticated;

create or replace function public.goedkeuring_na_koppeling()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  -- H2: onthoud wanneer een groep met goedkeuren aan is losgelaten. Bij een cascade (doel of groep wordt verwijderd) is
  -- de rij waar dit naar verwijst al weg, en dan valt er niets te onthouden.
  if tg_op = 'DELETE' then
    insert into goedkeuring_ontkoppelingen (goal_id, group_id, dag)
    select old.goal_id, old.group_id, public.eigenaarsdatum(g.owner_id)
      from goals g
     where g.id = old.goal_id
       and exists (select 1 from groups gr where gr.id = old.group_id and gr.goedkeuring_verplicht)
    on conflict do nothing;
  end if;

  perform public.ververs_goedkeuring_vereist(
    array[case when tg_op = 'DELETE' then old.goal_id else new.goal_id end]
  );
  return null;
end;
$$;

revoke all on function public.goedkeuring_na_koppeling() from public, anon, authenticated;

drop trigger if exists goal_group_links_goedkeuring_na_koppeling on public.goal_group_links;
create trigger goal_group_links_goedkeuring_na_koppeling
  after insert on public.goal_group_links
  for each row execute function public.goedkeuring_na_koppeling();

drop trigger if exists goal_group_links_goedkeuring_na_ontkoppeling on public.goal_group_links;
create trigger goal_group_links_goedkeuring_na_ontkoppeling
  after delete on public.goal_group_links
  for each row execute function public.goedkeuring_na_koppeling();

-- 5. De poort: vraagt deze voltooiing een buddy? ---------------------------------
-- ⚠️ **Eén plek die beslist, en bij twijfel is het antwoord ja.** Nee betekent: elk van deze is waar, en niets meer (en de week is de lopende cyclus van de eigenaar, H1).
--   - de week vraagt het zelf (`goedkeuring_vereist`, de monotone grendel);
--   - het doel heeft geen groep (niemand die kan beoordelen: het bestaande gedrag blijft);
--   - een gekoppelde groep vraagt goedkeuring;
--   - er is geen levende gekoppelde groep waar de eigenaar nog actief lid van is;
--   - op het doel staat een straf of weekbelofte op `set` (1a/2a: besloten door Quinten 22-12-2026);
--   - het doel is een aandeel in een teamdoel (de teamgroep vraagt het toch al; dit is de tweede sluis).
-- `stable`: de aanroeper (`zet_zelf_bevestigd()`) neemt eerst het slot op het doel en roept deze daarna aan in een eigen
-- statement, zodat hij het commitment ziet dat een gelijktijdige `bevries_belofteperiode()` zojuist vastlegde.
create or replace function public.goedkeuring_nodig(p_weekly_goal_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_goal    uuid;
  v_eigen   uuid;
  v_week    boolean;
  v_cyclus  date;
  v_vandaag date;
begin
  select w.goal_id, g.owner_id, w.goedkeuring_vereist, w.cycle_start_date
    into v_goal, v_eigen, v_week, v_cyclus
    from weekly_goals w
    join goals g on g.id = w.goal_id
   where w.id = p_weekly_goal_id;

  if v_goal is null or v_week then
    return true;
  end if;

  -- ⚠️ H1 (security-review): zelf bevestigen alleen voor de lopende cyclus van de eigenaar, op zijn eigen kalender. Een
  --    voorbije week achteraf invullen (tot 52 cycli terug) of een week vooruit afronden boekt anders punten en een
  --    weekpas zonder dat iemand ernaar keek. Zelfde vorm als `ververs_goedkeuring_vereist()`: `eigenaarsdatum()`.
  v_vandaag := public.eigenaarsdatum(v_eigen);
  if v_vandaag is null or not (v_cyclus <= v_vandaag and v_vandaag < v_cyclus + 7) then
    return true;
  end if;

  return public.goedkeuring_vereist_nu(v_goal)
      or not exists (
           select 1
             from goal_group_links l
             join groups g on g.id = l.group_id
             join group_members m on m.group_id = g.id and m.user_id = v_eigen
            where l.goal_id = v_goal
              and g.status <> 'archived'
              and m.status = 'active'
         )
      or exists (
           select 1 from commitments c
            where c.goal_id = v_goal and c.type = 'penalty' and c.status = 'set'
         )
      or exists (select 1 from team_goal_shares s where s.goal_id = v_goal);
end;
$$;

revoke all on function public.goedkeuring_nodig(uuid) from public, anon, authenticated;

-- Beslist bij het indienen, één keer, en overschrijft wat de client meestuurt. De after-trigger leest alleen deze waarde.
-- ⚠️ `for share` op de week en het doel: een gelijktijdige weekbelofte (`for no key update` op het doel) en een gelijktijdig
--    omzetten van de groep (update van de week) wachten op elkaar, in plaats van langs elkaar heen te kijken.
create or replace function public.zet_zelf_bevestigd()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_status text;
begin
  perform 1
     from weekly_goals w
     join goals g on g.id = w.goal_id
    where w.id = new.weekly_goal_id
      for share of w, g;

  select w.status into v_status from weekly_goals w where w.id = new.weekly_goal_id;

  new.zelf_bevestigd := coalesce(v_status = 'todo', false)
                        and not public.goedkeuring_nodig(new.weekly_goal_id);
  return new;
end;
$$;

revoke all on function public.zet_zelf_bevestigd() from public, anon, authenticated;

drop trigger if exists completions_zelf_bevestigd on public.completions;
create trigger completions_zelf_bevestigd
  before insert on public.completions
  for each row execute function public.zet_zelf_bevestigd();

-- 6. Wat een zelf bevestigde week doet ---------------------------------------------
-- Woordelijk uit `award_points_on_approval()` (laatste definitie): de rondebepaling, de reden naar niveau, en daarna
-- weekpassen en reeks. Zonder goedkeurder, dus zonder `review_given` en zonder bericht.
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
    from goal_group_links l where l.goal_id = w.goal_id;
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

revoke all on function public.bevestig_week_zelf(uuid) from public, anon, authenticated;

-- 7. De herdefinieerde functies ------------------------------------------------------
-- Lichamen uit `pg_get_functiondef()` op de lokale stack (alle migraties t/m 0366), met precies de QS8-926-regels erbij.

-- verdien_weekpassen(): laatste definitie 0353. K1: een week met een actieve zelf bevestigde voltooiing telt niet voor het recht
-- op een weekpas (noch voor de mijlpaaldatum). Reeks en punten tellen wel; een weekpas maakt een gemiste week ongedaan en
-- daarmee een weekbelofte, en dat mag niet te koop zijn voor wie zelf ja zegt. Het zit in het tellen zelf en niet in de
-- aanroeper: ook een latere week via een buddy roept deze functie aan en telt dan geen eerdere zelf bevestigde mee.
create or replace function public.verdien_weekpassen(p_user_id uuid, p_goal_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  voltooid    integer;
  recht       integer;
  uitgegeven  integer;
  voorraad    integer;
  ordinaal    integer;
  mijlpaal    date;
  soort       text;
begin
  -- ⚠️ Het paar moet bij elkaar horen. Alleen `service_role` komt hier binnen,
  --    dus dit is geen autorisatiegrens maar een vangnet tegen een aanroeper
  --    die twee losse id's doorgeeft.
  --
  -- ⚠️ **QS8-861 (security-review L1): met het doelslot.** Sinds 0353 schrijft `plan_adempauze()`
  --    een `returned` en verhoogt zo de voorraad. Zonder dit slot konden een goedkeuring en een
  --    adempauze tegelijk voorraad 1 lezen en allebei +1 schrijven: één boven `weekpas_maximum()`.
  --    Zelfde `for no key update` als `verbruik_weekpas()` en `plan_adempauze()`.
  perform 1 from goals g
   where g.id = p_goal_id and g.owner_id = p_user_id
   for no key update;
  if not found then
    return;
  end if;

  -- Voltooide cycli, niet voltooide weekdoelen: twee weekdoelen in dezelfde week
  -- zijn samen één week. `herbereken_reeks()` telt op dezelfde manier.
  select count(distinct w.cycle_start_date)
    into voltooid
    from weekly_goals w
   where w.goal_id = p_goal_id
     and w.status = 'approved'
     -- ⚠️ K1 (QS8-926, security-review): een zelf bevestigde week telt voor reeks en punten, niet voor een weekpas.
     and not exists (
       select 1 from completions c
        where c.weekly_goal_id = w.id and c.zelf_bevestigd and c.superseded_by is null
     );

  if coalesce(voltooid, 0) = 0 then
    return;
  end if;

  -- Eén cadeau na de eerste voltooide cyclus, daarna één per zes.
  recht := 1 + (voltooid / 6);

  select count(*)
    into uitgegeven
    from week_pass_events e
   where e.user_id = p_user_id
     and e.goal_id = p_goal_id
     and e.event in ('earned', 'granted');

  select coalesce(sum(case when e.event = 'spent' then -1 else 1 end), 0)
    into voorraad
    from week_pass_events e
   where e.user_id = p_user_id
     and e.goal_id = p_goal_id;

  -- ⚠️ Een lus en geen enkele insert: loopt de gebruiker meerdere mijlpalen
  --    tegelijk in (bijvoorbeeld doordat oude weken alsnog goedgekeurd worden),
  --    dan krijgt hij ze allemaal in plaats van één per aanroep. De lus stopt
  --    altijd: `uitgegeven` gaat elke ronde met één omhoog richting `recht`.
  while uitgegeven < recht and voorraad < weekpas_maximum() loop
    -- De mijlpaal waar deze pas bij hoort: de eerste, de zesde, de twaalfde …
    ordinaal := case when uitgegeven = 0 then 1 else uitgegeven * 6 end;

    -- ⚠️ De n-de goedgekeurde cyclus op datum, en niet `max(...)`. Zo hoort bij
    --    elke mijlpaal precies één datum en botsen twee mijlpalen nooit op
    --    dezelfde sleutel.
    select c.cycle_start_date into mijlpaal
      from (
        select distinct w.cycle_start_date
          from weekly_goals w
         where w.goal_id = p_goal_id
           and w.status = 'approved'
           and not exists (
             select 1 from completions c2
              where c2.weekly_goal_id = w.id and c2.zelf_bevestigd and c2.superseded_by is null
           )
         order by 1
      ) c
     offset (ordinaal - 1) limit 1;

    exit when mijlpaal is null;

    soort := case when uitgegeven = 0 then 'granted' else 'earned' end;

    insert into week_pass_events (user_id, goal_id, event, cycle_start_date)
    values (p_user_id, p_goal_id, soort, mijlpaal)
    on conflict do nothing;

    uitgegeven := uitgegeven + 1;
    voorraad   := voorraad + 1;
  end loop;
end;
$function$;


revoke all on function public.verdien_weekpassen(uuid, uuid) from public, anon, authenticated;

-- mark_weekly_goal_pending(): laatste definitie 0023.
create or replace function public.mark_weekly_goal_pending()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  -- QS8-926: de beslissing is al genomen door `zet_zelf_bevestigd()` (before-trigger); hier alleen uitvoeren.
  if new.zelf_bevestigd then
    perform public.bevestig_week_zelf(new.id);
    return new;
  end if;

  -- Alleen vooruit vanaf een open week. Een goedgekeurde week terugzetten naar
  -- pending zou punten opnieuw laten boeken; een gemiste of doorgeschoven week
  -- terughalen zou de rollover-uitspraak ongedaan maken.
  update weekly_goals
  set status = 'pending'
  where id = new.weekly_goal_id
    and status in ('todo', 'pending');

  return new;
end;
$function$;

-- meld_voltooiing(): laatste definitie 0059.
create or replace function public.meld_voltooiing()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_goal_id uuid;
begin
  begin
    -- QS8-926: een zelf bevestigde week wacht op niemand, dus er is niets om te melden.
    if new.zelf_bevestigd then
      return new;
    end if;

    if exists (
      select 1 from completions c
      where c.weekly_goal_id = new.weekly_goal_id and c.id <> new.id
    ) then
      return new;
    end if;

    select w.goal_id into v_goal_id from weekly_goals w where w.id = new.weekly_goal_id;
    if v_goal_id is null then return new; end if;

    perform plaats_systeembericht_in_doelgroepen(
      v_goal_id,
      'completion_pending',
      'Een lid heeft een week afgerond en wacht op bevestiging.',
      new.user_id
    );
  exception
    when others then
      raise warning 'Systeembericht completion_pending is niet geplaatst: %', sqlerrm;
  end;

  return new;
end;
$function$;

-- verwachte_weekdoelstatus(): laatste definitie 0096.
create or replace function public.verwachte_weekdoelstatus(p_weekly_goal_id uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select case
    -- QS8-926: een zelf bevestigde voltooiing heeft nooit een goedkeuring, en is toch `approved`. Zonder deze tak is
    -- elke zo bevestigde week drift voor `herstel_weekdoelstatus()`, dat hem terugzet zonder de punten terug te draaien.
    when exists (
      select 1 from completions c
      where c.weekly_goal_id = p_weekly_goal_id
        and c.superseded_by is null
        and c.zelf_bevestigd
    ) then 'approved'
    when exists (
      select 1
      from completions c
      join completion_approvals a on a.completion_id = c.id
      where c.weekly_goal_id = p_weekly_goal_id
        and c.superseded_by is null
        and a.status = 'approved'
        and not exists (select 1 from approval_withdrawals w where w.approval_id = a.id)
    ) then 'approved'
    when exists (
      select 1 from completions c
      where c.weekly_goal_id = p_weekly_goal_id and c.superseded_by is null
    ) then 'pending'
    else 'todo'
  end;
$function$;

-- bevries_belofteperiode(): laatste definitie 0314.
create or replace function public.bevries_belofteperiode()
returns trigger
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid      uuid := (select auth.uid());
  v_owner    uuid;
  v_startdag smallint;
  v_fout     text;
  c_plafond  constant integer := 3;
begin
  if tg_op = 'UPDATE' then
    if new.periode_start is distinct from old.periode_start
       or new.periode_einde is distinct from old.periode_einde then
      raise exception 'De week van een weekbelofte ligt vast vanaf het aangaan'
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  if v_uid is null or new.type <> 'penalty' then
    return new;
  end if;

  select g.owner_id into v_owner from goals g where g.id = new.goal_id for no key update;
  if v_owner is distinct from v_uid then
    return new;
  end if;

  -- ---- een doelstraf: geen open belofte op hetzelfde doel ----
  if new.periode_start is null then
    if exists (
         select 1 from commitments c
          where c.goal_id = new.goal_id
            and c.periode_start is not null
            and c.status in ('set', 'due')
       ) then
      raise exception 'Op dit doel loopt een weekbelofte; een straf erbij kan niet'
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  -- ---- een weekbelofte ----
  if new.tz is null then
    raise exception 'bevries_belofteperiode() draait vóór bevries_commitmentzone(): de volgorde van de triggers is omgedraaid'
      using errcode = 'internal_error';
  end if;

  select p.week_start_day into v_startdag from profiles p where p.id = v_owner for no key update;
  if v_startdag is null then
    return new;
  end if;

  v_fout := belofteperiode_klopt(new.periode_start, v_startdag, new.tz, now());
  if v_fout = 'startdag' then
    raise exception 'Een weekbelofte begint op je eigen week-startdag'
      using errcode = 'check_violation',
            hint = 'periode_start moet op profiles.week_start_day vallen; de app rekent hem uit met userCycle().';
  elsif v_fout = 'week' then
    raise exception 'Een weekbelofte geldt voor je lopende week'
      using errcode = 'check_violation',
            hint = 'periode_start is de start van de lopende cyclus, niet van een vorige of volgende.';
  end if;

  new.periode_einde := new.periode_start + 7;

  if exists (
       select 1 from commitments c
        where c.goal_id = new.goal_id
          and c.type = 'penalty'
          and c.periode_start is null
          and c.status in ('set', 'due')
     ) then
    raise exception 'Op dit doel staat een straf; een weekbelofte erbij kan niet'
      using errcode = 'check_violation';
  end if;

  -- QS8-926 (2a, besloten door Quinten 22-12-2026): een week die al zonder buddy bevestigd is, kan geen belofte meer
  -- dragen. Anders telt die week als gehouden terwijl de belofte er pas achteraf bij kwam. `completions` is de bron:
  -- een actieve voltooiing met `zelf_bevestigd` in de periode van deze belofte.
  if exists (
       select 1
         from weekly_goals w
         join completions c on c.weekly_goal_id = w.id
        where w.goal_id = new.goal_id
          and w.cycle_start_date >= new.periode_start
          and w.cycle_start_date <  new.periode_einde
          and c.superseded_by is null
          and c.zelf_bevestigd
     ) then
    raise exception 'Een week die je zelf hebt bevestigd, kan geen belofte meer dragen'
      using errcode = 'check_violation';
  end if;

  -- N = 3 (aangenomen; regel 5, de spamvector van 0170).
  if (
    select count(*)
      from commitments c
      join goals g on g.id = c.goal_id
     where g.owner_id = v_owner
       and c.periode_start is not null
       and c.status = 'set'
  ) >= c_plafond then
    raise exception 'Je hebt al % lopende weekbeloftes', c_plafond
      using errcode = 'check_violation',
            hint = 'Een nieuwe kan aan zodra er een beslist of ingetrokken is.';
  end if;

  return new;
end;
$function$;

-- zet_groepsontdekbaarheid(): laatste definitie 0336.
create or replace function public.zet_groepsontdekbaarheid(p_group_id uuid, p_naar boolean, p_bevestigd boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_oud   boolean;
  v_zicht text;
  v_cat   text;
  v_klas  boolean;
  v_gk    boolean;
begin
  if (select auth.uid()) is null then
    raise exception 'Niet ingelogd';
  end if;

  if p_naar is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_state');
  end if;

  -- ⚠️⚠️ **Vóór de beheerderstoets, en dat was de bug.** Deze tak stond eronder,
  --    en een automatisch gevormde groep heeft per constructie géén beheerder:
  --    `is_group_admin()` is er altijd onwaar. 📏 Gemeten: een lid kreeg
  --    `not_admin` en nooit `automatisch`, dus de tak was onbereikbaar voor
  --    precies de groepen waarvoor hij geschreven is. Een grendel die zijn eigen
  --    geval niet haalt bewaakt niets — en de kop van 0300 beweerde dat de
  --    gebruiker hier een zin leest die niemand ooit gezien heeft.
  --
  --    ⚠️ Dit verruimt niets: het antwoord was al "nee". Wat verandert is wélke
  --    reden de gebruiker leest, en of de i18n-sleutel ervoor bereikbaar is.
  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.automatisch) then
    return jsonb_build_object('ok', false, 'reason', 'automatisch');
  end if;

  if not is_group_admin(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_admin');
  end if;

  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  select g.ontdekbaar, g.zichtbaarheid, g.categorie, g.klassement_aan, g.goedkeuring_verplicht
    into v_oud, v_zicht, v_cat, v_klas, v_gk
  from groups g
  where g.id = p_group_id
  for update;

  if v_oud is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_group');
  end if;

  if v_oud = p_naar then
    return jsonb_build_object('ok', false, 'reason', 'unchanged');
  end if;

  -- ⚠️ De twee voorwaarden geven een eigen reden terug en geen `23514`. De
  --    CHECK is de grendel; dit is de uitleg, en een scherm kan er iets mee.
  if p_naar and v_zicht <> 'beschermd' then
    return jsonb_build_object('ok', false, 'reason', 'not_protected');
  end if;

  if p_naar and v_cat is null then
    return jsonb_build_object('ok', false, 'reason', 'no_category');
  end if;

  -- QS8-926: een vindbare groep houdt goedkeuring verplicht (CHECK `groups_vindbaar_goedkeuring_verplicht`). Dit is de
  -- uitleg voor de beheerder; hij zet goedkeuren eerst weer aan met `zet_groepsgoedkeuring()`.
  if p_naar and not v_gk then
    return jsonb_build_object('ok', false, 'reason', 'goedkeuring_uit');
  end if;

  -- Besluit Quinten 21-11-2026 (QS8-666): vindbaar maken zet het klassement uit. Een groep van onbekenden krijgt zo
  -- nooit stilzwijgend een klassement; een beheerder kan het daarna apart aanzetten met zet_groepsklassement().
  -- Eén update, zodat er geen tussenstand is. `current_user` is hier de eigenaar: pin_groepsklassement() laat de kolom staan.
  update groups
     set ontdekbaar = p_naar,
         klassement_aan = case when p_naar then false else klassement_aan end
   where id = p_group_id;

  insert into group_events (group_id, actor_id, event_type, old_value, new_value)
  values (
    p_group_id,
    (select auth.uid()),
    'discoverable_changed',
    jsonb_build_object('ontdekbaar', v_oud),
    jsonb_build_object('ontdekbaar', p_naar)
  );

  if p_naar and v_klas then
    insert into group_events (group_id, actor_id, event_type, old_value, new_value)
    values (p_group_id, (select auth.uid()), 'leaderboard_changed',
            jsonb_build_object('klassement', true), jsonb_build_object('klassement', false));
    perform plaats_systeembericht(
      p_group_id, 'leaderboard_disabled', 'Het klassement staat uit in deze groep.',
      p_subject_id => (select auth.uid())
    );
  end if;

  if p_naar then
    perform plaats_systeembericht(
      p_group_id,
      'group_discoverable',
      'Deze groep is vanaf nu te vinden voor mensen die je nog niet kent. Zij zien de naam, het onderwerp, de omschrijving en het aantal leden — verder niets.',
      null,
      (select auth.uid()),
      null
    );
  end if;

  return jsonb_build_object('ok', true, 'ontdekbaar', p_naar, 'klassement', case when p_naar then false else v_klas end);
end;
$function$;

-- 7b. H3: een straf op `set` en een groep zonder goedkeuring gaan niet samen -------------------------------------
-- ⚠️ BESLOTEN door Quinten 22-12-2026, reactie op QS8-926 (domeinregel 11, keuze a; H5: `straf_loopt` blijft). Een straf wordt verschuldigd bij een verstreken deadline of
--    een gebroken week, en "gehaald" is wat een buddy bevestigt. In een groep zonder goedkeuring bevestigt niemand, dus de
--    belofte zou stilzwijgend losser worden (domeinregel 5). De toestand wordt daarom niet toegelaten, aan alle drie de
--    kanten: een straf aangaan, een doel koppelen, goedkeuren uitzetten. `goedkeuring_nodig()` houdt zijn straftak als tweede
--    slot voor wat toch bestaat. De weigering noemt geen persoon en geen doel.
-- ⚠️ H4 (herreview): alleen het AANGAAN (insert). Een bestaande straf die van `due` terug naar `set` gaat
--    (`beslis_deadline_verzoek()` na een goedgekeurd uitstelverzoek) is geen nieuwe straf, en weigeren laat de hele beslissing
--    van de buddy omvallen. Dat de toestand er dan toch kan zijn, wordt aan de kant van de schakelaar voorkomen
--    (`straf_loopt` telt ook een doelstraf op `due`).
-- ⚠️ M1 (herreview): geen race met de schakelaar of een koppeling. De trigger neemt eerst het doel (`for no key update`:
--    koppelen en een straf aangaan serialiseren) en dan de gekoppelde groepen `for share` (dat botst met de `for update`
--    van `zet_groepsgoedkeuring()`). Volgorde doel, dan groep; de schakelaar neemt alleen de groep, dus geen kring.
-- N2 (slotreview): een gearchiveerde groep telt MEE. `heropen_groep()` zet hem terug naar actief zonder iets te toetsen, dus een
--    straf die tijdens het archief wordt aangegaan, gaf na het heropenen precies de verboden toestand. (L1 van de herreview, die
--    archief juist uitzonderde, is hiermee teruggedraaid.)
-- ⚠️ QS8-994: een before-trigger antwoordt vóór de RLS-policy. Wie de rij toch niet mag schrijven (een ander dan de eigenaar,
--    of bij het koppelen een niet-lid van de groep) krijgt daarom woordelijk het antwoord van de policy. Anders zegt het
--    verschil tussen 23514 en 42501 dát er een straf op andermans doel staat (domeinregel 11), of hoe een vreemde groep
--    bevestigt. Zonder sessie (`auth.uid()` null) verandert er niets. De eigenaar houdt zijn uitleg, ook als zijn begunstigde
--    daarna op de policy zou stranden: die melding hangt alleen af van zijn eigen doel en koppelingen.
create or replace function public.bewaak_straf_zonder_goedkeuring()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if new.type <> 'penalty' or new.status <> 'set' or new.goal_id is null then
    return new;
  end if;

  perform 1 from goals g where g.id = new.goal_id for no key update;
  perform 1 from groups gr
    join goal_group_links l on l.group_id = gr.id
   where l.goal_id = new.goal_id
     for share of gr;

  if exists (
       select 1
         from goal_group_links l
         join groups g on g.id = l.group_id
        where l.goal_id = new.goal_id and not g.goedkeuring_verplicht
     ) then
    if v_uid is not null
       and not exists (select 1 from goals g where g.id = new.goal_id and g.owner_id = v_uid) then
      raise exception 'new row violates row-level security policy for table "commitments"'
        using errcode = 'insufficient_privilege';
    end if;
    raise exception 'Een straf of belofte kan niet op een doel dat aan een groep zonder goedkeuring hangt'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.bewaak_straf_zonder_goedkeuring() from public, anon, authenticated;

drop trigger if exists commitments_straf_zonder_goedkeuring on public.commitments;
create trigger commitments_straf_zonder_goedkeuring
  before insert on public.commitments
  for each row execute function public.bewaak_straf_zonder_goedkeuring();

-- M1/N2: zelfde locks en volgorde als hierboven (doel, dan de groep `for share`), en een gearchiveerde groep telt mee.
-- N1 (slotreview): dezelfde straftoets als `zet_groepsgoedkeuring()` (`straf_loopt`): ook een doelstraf op `due` telt, want een
--    goedgekeurd uitstelverzoek zet haar terug naar `set`.
create or replace function public.bewaak_koppeling_straf_zonder_goedkeuring()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  perform 1 from goals g where g.id = new.goal_id for no key update;
  perform 1 from groups g where g.id = new.group_id for share;

  if exists (
       select 1 from groups g
        where g.id = new.group_id and not g.goedkeuring_verplicht
     )
     and exists (
       select 1 from commitments c
        where c.goal_id = new.goal_id and c.type = 'penalty'
          and (c.status = 'set' or (c.status = 'due' and c.periode_start is null))
     ) then
    if v_uid is not null
       and (
         not exists (select 1 from goals g where g.id = new.goal_id and g.owner_id = v_uid)
         or not public.is_group_member(new.group_id)
       ) then
      raise exception 'new row violates row-level security policy for table "goal_group_links"'
        using errcode = 'insufficient_privilege';
    end if;
    raise exception 'Een doel met een straf of belofte kan niet aan een groep zonder goedkeuring gekoppeld worden'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.bewaak_koppeling_straf_zonder_goedkeuring() from public, anon, authenticated;

drop trigger if exists goal_group_links_straf_zonder_goedkeuring on public.goal_group_links;
create trigger goal_group_links_straf_zonder_goedkeuring
  before insert on public.goal_group_links
  for each row execute function public.bewaak_koppeling_straf_zonder_goedkeuring();

-- 8. De schakelaar ---------------------------------------------------------------------

create or replace function public.zet_groepsgoedkeuring(p_group_id uuid, p_aan boolean, p_bevestigd boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_oud       boolean;
  v_status    text;
  v_vindbaar  boolean;
begin
  if auth.uid() is null then
    raise exception 'Niet ingelogd';
  end if;

  if p_aan is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_state');
  end if;

  -- Teamgroep en automatisch gevormde groep eerst, en alleen voor wie de groep mag lezen: zie `zet_groepsklassement()` (0336).
  if mag_groep_lezen(p_group_id) then
    if exists (select 1 from groups g2 where g2.id = p_group_id and g2.organization_id is not null) then
      return jsonb_build_object('ok', false, 'reason', 'teamgroep');
    end if;

    if exists (select 1 from groups g2 where g2.id = p_group_id and g2.automatisch) then
      return jsonb_build_object('ok', false, 'reason', 'automatisch');
    end if;
  end if;

  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.status = 'archived')
     and mag_groep_lezen(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'archived');
  end if;

  if not is_group_admin(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_admin');
  end if;

  -- Nogmaals zonder ledentoets: `is_group_admin()` is sinds 0317 ook waar voor een organisatiebeheerder.
  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.organization_id is not null) then
    return jsonb_build_object('ok', false, 'reason', 'teamgroep');
  end if;

  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.automatisch) then
    return jsonb_build_object('ok', false, 'reason', 'automatisch');
  end if;

  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  -- ⚠️ `for update`: twee beheerders die tegelijk omzetten zouden anders allebei dezelfde oude stand lezen.
  select g.goedkeuring_verplicht, g.status, g.ontdekbaar into v_oud, v_status, v_vindbaar
  from groups g
  where g.id = p_group_id
  for update;

  if v_oud is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_group');
  end if;

  if v_status = 'archived' then
    return jsonb_build_object('ok', false, 'reason', 'archived');
  end if;

  if v_oud = p_aan then
    return jsonb_build_object('ok', false, 'reason', 'unchanged');
  end if;

  -- Een vindbare groep bestaat uit mensen die elkaar niet kennen: daar blijft goedkeuring verplicht (CHECK). Dit is de
  -- uitleg, de CHECK is de grendel.
  if not p_aan and v_vindbaar then
    return jsonb_build_object('ok', false, 'reason', 'vindbaar');
  end if;

  -- H3 (besloten, zie 7b): zolang een gekoppeld doel van een actief lid een straf op `set` draagt, of een doelstraf op `due` (die via een goedgekeurd
  -- uitstelverzoek terug naar `set` kan, H4), gaat goedkeuren niet uit. De
  -- reden zegt niet van wie en niet welk doel.
  if not p_aan and exists (
    select 1
      from goal_group_links l
      join goals gl on gl.id = l.goal_id
      join group_members m on m.group_id = l.group_id and m.user_id = gl.owner_id and m.status = 'active'
      join commitments c on c.goal_id = l.goal_id and c.type = 'penalty'
                        and (c.status = 'set' or (c.status = 'due' and c.periode_start is null))
     where l.group_id = p_group_id
  ) then
    return jsonb_build_object('ok', false, 'reason', 'straf_loopt');
  end if;

  -- `current_user` is hier de eigenaar van deze functie, dus `pin_groepsgoedkeuring()` laat de kolom staan.
  update groups set goedkeuring_verplicht = p_aan where id = p_group_id;

  insert into group_events (group_id, actor_id, event_type, old_value, new_value)
  values (
    p_group_id,
    auth.uid(),
    'approval_required_changed',
    jsonb_build_object('goedkeuring', v_oud),
    jsonb_build_object('goedkeuring', p_aan)
  );

  -- Alleen de beheerder (`subject_id`) en de gebeurtenis: geen titel, geen lid, geen week (domeinregel 7, tweede slot).
  perform plaats_systeembericht(
    p_group_id,
    case when p_aan then 'approval_required_on' else 'approval_required_off' end,
    case when p_aan
         then 'Een voltooiing in deze groep vraagt weer om goedkeuring van een buddy.'
         else 'Een voltooiing in deze groep vraagt niet meer om goedkeuring van een buddy.'
    end,
    p_subject_id => auth.uid()
  );

  -- Aanzetten: elke open week van de gekoppelde doelen vraagt weer goedkeuring. Uitzetten: alleen weken die nog niet
  -- begonnen zijn worden vrijgelaten (zie `ververs_goedkeuring_vereist()`). Eén statement, geen lus per week.
  perform public.ververs_goedkeuring_vereist(
    array(select l.goal_id from goal_group_links l where l.group_id = p_group_id)
  );

  return jsonb_build_object('ok', true, 'goedkeuring', p_aan);
end;
$function$;

revoke all on function public.zet_groepsgoedkeuring(uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public.zet_groepsgoedkeuring(uuid, boolean, boolean) to authenticated;

comment on function public.zet_groepsgoedkeuring(uuid, boolean, boolean) is
  'Zet of een voltooiing in een groep goedkeuring van een buddy vraagt (QS8-926): alleen een actieve beheerder, met '
  'bevestiging, een rij in group_events en een systeembericht. Nooit voor een teamgroep, een automatisch gevormde, een '
  'vindbare (alleen uitzetten) of een gearchiveerde groep.';
