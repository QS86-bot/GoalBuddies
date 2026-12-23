-- 0382_applaus_op_een_goedgekeurde_voltooiing.sql — drie vaste reacties op een
-- goedgekeurde voltooiing van een ander, en hoogstens één melding per dag (QS8-932)
--
-- ROLLBACK-PAD (pas na een pg_dump; stap 1 is een delete van ontdubbelrijen):
--   delete from public.notifications_sent where kind = 'applause_digest';
--   drop trigger if exists notifications_sent_applaus_grens on public.notifications_sent;
--   drop function if exists public.notifications_sent_applaus_grens();
--   drop function if exists public.applaus_melding_voor(uuid, date);
--   drop function if exists public.applaus_bij(uuid[]);
--   drop function if exists public.geef_applaus(uuid, uuid, text);
--   drop table if exists public.completion_applause;
--   drop function if exists public.applaus_melding_aan();
--   drop function if exists public.applaus_plafond();
--   drop function if exists public.applaus_soorten();
--   alter table public.notifications_sent
--     drop constraint if exists notifications_sent_applaus_zonder_ref,
--     drop constraint if exists notifications_sent_kind_bekend,
--     add constraint notifications_sent_kind_bekend check (kind in ('nudge',
--       'approval_request','approval_received','cycle_summary',
--       'commitment_witness','commitment_reverted','group_digest',
--       'por_received','group_summary'));  -- de stand van 0381
--
-- ⚠️ **Wacht op Quintens "backup gedaan"** (docs/PROMPT-SESSIE.md §12d): een
--    CHECK-wissel op een gevulde tabel en een trigger. Een bouwsessie zet dit
--    niet op productie. Landt na prompt E.
--
-- ---------------------------------------------------------------------------
-- Wat dit is, en wat het niet is
-- ---------------------------------------------------------------------------
--
-- Functie 5 van EPIC QS8-923, variant (b). Een lid geeft op het bericht
-- `completion_approved` van een ánder lid een of meer van drie vaste reacties:
-- `applaus`, `top`, `sterk`. Uit een allowlist; geen vrije invoer, geen emoji.
--
-- ⚠️⚠️ **Twee lezers, één schrijver, geen groepstak.** De ontvanger ziet wie welke
--    reactie gaf; de gever ziet alleen zijn eigen reacties; een derde lid ziet
--    niets. Daarmee is applaus geen nieuw groepsoppervlak en geen teller. Wie er
--    een teller op het bericht van wil maken, opent een DR7-oppervlak (rij 71).
--
-- ⚠️ **Alleen op een positief signaal.** Applaus kan alleen op een voltooiing die
--    nog geldt (`superseded_by is null`), waarvan het weekdoel op `approved`
--    staat én die de drempel gehaald heeft (`goedkeuringsdrempel_gehaald()`, die
--    ingetrokken bevestigingen niet meetelt). Dat is precies de poort waarlangs
--    `meld_goedkeuring()` het bericht plaatst. Niet op `pending`, `missed`,
--    `cancelled`, een aandeel, of een ingetrokken goedkeuring.
--
-- ⚠️ **Een ingetrokken goedkeuring ná het applaus** (besluit B, punt 2): de rij
--    blijft staan, **zonder statusinformatie**. `completion_applause` heeft geen
--    statuskolom, en het scherm noemt bij `rate_limited` het vaste plafond en geen
--    resterend budget, dus geen enkel lid-oppervlak varieert op de intrekking.
--    Alleen de push (service_role) slaat zo'n rij over.
--
-- ⚠️ **Nooit in een teamgroep en nooit op een aandeel** (CLAUDE.md: teamgroepen
--    zijn streng). Afgedwongen in de RPC.
--
-- ⚠️ **Append-only.** Geen DELETE-policy en geen grant: intrekken kan niet, dus de
--    dagteller is niet te resetten met een delete (de les van 0233). Wisrecht
--    loopt via de cascade op `profiles` (gever én ontvanger).
--
-- ⚠️ **Geen nieuw type systeembericht**; `chat_messages_system_event_bekend`
--    blijft ongemoeid. **Niet in de realtime-publicatie**, dus REPLICA IDENTITY
--    speelt niet.
--
-- ⚠️ **De push gaat aan bij de uitrol: besluit van Quinten, 22-12-2026** (reactie op
--    QS8-932, keuze b). Een eerste uitgaande stroom naar echte mensen is grens 1, en
--    het advies was standaard uit (patroon 0310); Quinten koos uitdrukkelijk anders.
--    `applaus_melding_aan()` blijft het ene knopje: uitzetten is een migratie van één
--    regel. De grenzen hangen er niet aan. In de database (index, trigger, RPC):
--    hoogstens één melding per lokale dag, alleen met `notify_approval_received`. De
--    vaste tekst noemt geen naam en geen aantal. Alleen in de job: de stille uren.
--
-- ⚠️ **Geen verwijzing naar `groups.zichtbaarheid`**: identiek in een beschermde
--    en een open groep.
--
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. Registers in een functielichaam
-- ---------------------------------------------------------------------------
-- ⚠️ De kopie van deze lijst staat in `src/modules/completions/applaus-schemas.ts`
--    en onder een tweezijdige toets in `tests/rls/applaus.test.ts`.
create or replace function public.applaus_soorten()
returns text[] language sql stable set search_path = public, pg_temp
as $$ select array['applaus', 'top', 'sterk']::text[] $$;

-- Rate limit (regel 5): applaus per gever per voortschrijdend etmaal.
create or replace function public.applaus_plafond()
returns integer language sql stable set search_path = public, pg_temp
as $$ select 60 $$;

-- Grens 1: aan bij de uitrol, besluit van Quinten 22-12-2026 (QS8-932).
create or replace function public.applaus_melding_aan()
returns boolean language sql stable set search_path = public, pg_temp
as $$ select true $$;

revoke all on function public.applaus_soorten() from public, anon, authenticated;
revoke all on function public.applaus_plafond() from public, anon, authenticated;
revoke all on function public.applaus_melding_aan() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. De tabel
-- ---------------------------------------------------------------------------
create table if not exists public.completion_applause (
  id            uuid primary key default gen_random_uuid(),
  completion_id uuid not null references public.completions(id) on delete cascade,
  giver_id      uuid not null references public.profiles(id) on delete cascade,
  receiver_id   uuid not null references public.profiles(id) on delete cascade,
  group_id      uuid not null references public.groups(id) on delete cascade,
  soort         text not null,
  created_at    timestamptz not null default now(),
  constraint completion_applause_soort_bekend check (soort in ('applaus', 'top', 'sterk')),
  constraint completion_applause_niet_jezelf check (giver_id <> receiver_id),
  constraint completion_applause_een_per_soort unique (completion_id, giver_id, soort)
);

comment on table public.completion_applause is
  'Vaste reacties op een goedgekeurde voltooiing. Leesbaar voor gever en ontvanger, '
  'nooit voor de rest van de groep. Schrijven alleen via geef_applaus(). QS8-932.';

-- Regel 11: elke FK en elke WHERE/ORDER BY-kolom. De unieke sleutel dekt completion_id.
create index if not exists completion_applause_giver_idx
  on public.completion_applause (giver_id, created_at desc);
create index if not exists completion_applause_receiver_idx
  on public.completion_applause (receiver_id, created_at desc);
create index if not exists completion_applause_group_idx
  on public.completion_applause (group_id);

alter table public.completion_applause enable row level security;

drop policy if exists completion_applause_select on public.completion_applause;
create policy completion_applause_select on public.completion_applause
  for select to authenticated
  -- ⚠️ Alleen de gever leest de tabel rechtstreeks. De ontvanger leest via
  --    `applaus_bij()`, omdat zijn eigen blokkade het applaus voor hem moet
  --    verbergen en `user_blocks` voor hem niet leesbaar hoort te zijn in een
  --    policy op andermans rij. Zie security-review H1 en N1.
  using (giver_id = (select auth.uid()));

drop policy if exists completion_applause_insert on public.completion_applause;
create policy completion_applause_insert on public.completion_applause
  for insert to authenticated with check (false);

drop policy if exists completion_applause_update on public.completion_applause;
create policy completion_applause_update on public.completion_applause
  for update to authenticated using (false) with check (false);

drop policy if exists completion_applause_delete on public.completion_applause;
create policy completion_applause_delete on public.completion_applause
  for delete to authenticated using (false);

revoke all on table public.completion_applause from public, anon, authenticated;
grant select on table public.completion_applause to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Applaus geven
-- ---------------------------------------------------------------------------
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

revoke all on function public.geef_applaus(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.geef_applaus(uuid, uuid, text) to authenticated;


-- De applausrijen bij deze voltooiingen die ik mag zien: als gever mijn eigen,
-- als ontvanger die van gevers met wie geen blokkade bestaat. Hoogstens vijftig
-- voltooiingen per verzoek (een chatpagina, regel 10).
--
-- ⚠️ Geen weigering en geen andere vorm bij een blokkade: de rij ontbreekt gewoon,
--    en dan is "niet gegeven" niet te onderscheiden van "geblokkeerd" (0145).
create or replace function public.applaus_bij(p_completion_ids uuid[])
returns table (completion_id uuid, giver_id uuid, receiver_id uuid, soort text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select a.completion_id, a.giver_id, a.receiver_id, a.soort
  from completion_applause a
  where (select auth.uid()) is not null
    and a.completion_id = any (p_completion_ids[1:50])
    and (a.giver_id = (select auth.uid())
         or (a.receiver_id = (select auth.uid())
             -- ⚠️ Eén richting: alleen wie de ontvanger zélf blokkeerde, verdwijnt.
             --    Tweerichtings liet al ontvangen applaus verdwijnen zodra de gever
             --    de ontvanger blokkeerde, en een append-only rij die verdwijnt
             --    zegt dan "je bent geblokkeerd" (0145, security-review N1).
             and not exists (select 1 from user_blocks b
                             where b.blocker_id = a.receiver_id
                               and b.blocked_id = a.giver_id)))
  order by a.created_at, a.id
  limit 150;
$$;

revoke all on function public.applaus_bij(uuid[]) from public, anon, authenticated;
grant execute on function public.applaus_bij(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. De gebundelde melding: hoogstens één per ontvanger per lokale dag
-- ---------------------------------------------------------------------------
alter table public.notifications_sent drop constraint if exists notifications_sent_kind_bekend;
alter table public.notifications_sent add constraint notifications_sent_kind_bekend
  check (kind in ('nudge', 'approval_request', 'approval_received', 'cycle_summary',
                  'commitment_witness', 'commitment_reverted', 'group_digest',
                  'por_received', 'group_summary', 'applause_digest'));
-- ⚠️ Batch M: 'por_received' (0380, QS8-976) en 'group_summary' (0381, QS8-938) herdefiniëren
--    dezelfde CHECK; de hoogste migratie wint, dus deze neemt ze alle drie op.

-- ⚠️ Zonder ref_id valt de rij onder de bestaande partiële unieke index
--    `notifications_sent_per_dag (user_id, kind, local_date) where ref_id is null`.
--    Die index ís de grens "één per dag"; deze CHECK houdt hem van toepassing.
alter table public.notifications_sent drop constraint if exists notifications_sent_applaus_zonder_ref;
alter table public.notifications_sent add constraint notifications_sent_applaus_zonder_ref
  check (kind <> 'applause_digest' or (ref_id is null and ref_type is null));

-- Of deze persoon vandaag (lokaal) een applausmelding hoort te krijgen. Alleen
-- service_role. Geen aantal en geen persoon in de uitvoer.
create or replace function public.applaus_melding_voor(p_user_id uuid, p_lokale_datum date)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.applaus_melding_aan()
    and p_lokale_datum = public.eigenaarsdatum(p_user_id)
    and exists (select 1 from profiles p where p.id = p_user_id and p.notify_approval_received)
    and not exists (select 1 from notifications_sent n
                    where n.user_id = p_user_id and n.kind = 'applause_digest'
                      and (n.local_date = p_lokale_datum
                           or n.sent_at > now() - interval '20 hours'))
    and exists (
      select 1
      from completion_applause a
      join completions c  on c.id = a.completion_id
      join weekly_goals w on w.id = c.weekly_goal_id
      where a.receiver_id = p_user_id
        and c.superseded_by is null
        and w.status = 'approved'
        -- Zelfde éénrichtingsfilter als `applaus_bij()` (N1).
        and not exists (select 1 from user_blocks b
                        where b.blocker_id = a.receiver_id
                          and b.blocked_id = a.giver_id)
        and not public.is_teamgroep(a.group_id)
        and a.created_at > coalesce(
              (select max(n.sent_at) from notifications_sent n
               where n.user_id = p_user_id and n.kind = 'applause_digest'),
              now() - interval '24 hours')
    );
$$;

revoke all on function public.applaus_melding_voor(uuid, date) from public, anon, authenticated;
grant execute on function public.applaus_melding_voor(uuid, date) to service_role;

-- De database houdt zelf de grens, ook als de job iets vergeet.
create or replace function public.notifications_sent_applaus_grens()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('applause_digest:' || new.user_id::text, 0));

  if not public.applaus_melding_aan() then
    raise exception using errcode = 'P0001', message = 'applause_digest_geweigerd';
  end if;

  -- ⚠️ De voorkeur is per persoon het laatste woord, ook voor een schrijver die de
  --    job omzeilt (security-review ronde 4). Zelfde kolom als `applaus_melding_voor()`.
  if not exists (select 1 from profiles p
                 where p.id = new.user_id and p.notify_approval_received) then
    raise exception using errcode = 'P0001', message = 'applause_digest_geweigerd';
  end if;

  -- ⚠️ De dag is die van de ontvanger, niet die van de server (domeinregel 2).
  if new.local_date is distinct from public.eigenaarsdatum(new.user_id) then
    raise exception using errcode = 'P0001', message = 'applause_digest_geweigerd';
  end if;

  -- ⚠️ Vangnet tegen een tijdzonewissel: wie zijn tz verzet, krijgt anders twee
  --    "lokale dagen" binnen één echte dag (het gat dat de review op 0309 mat).
  if exists (select 1 from notifications_sent n
             where n.user_id = new.user_id and n.kind = 'applause_digest'
               and n.id <> new.id and n.sent_at > now() - interval '20 hours') then
    raise exception using errcode = 'P0001', message = 'applause_digest_geweigerd';
  end if;

  return new;
end;
$$;

revoke all on function public.notifications_sent_applaus_grens() from public, anon, authenticated;

drop trigger if exists notifications_sent_applaus_grens on public.notifications_sent;
create trigger notifications_sent_applaus_grens
  before insert or update on public.notifications_sent
  for each row when (new.kind = 'applause_digest')
  execute function public.notifications_sent_applaus_grens();

commit;
