-- 0367_een_mijlpaal_wordt_per_groep_hooguit_een_keer_gemeld.sql — een teruggezette
-- en opnieuw gehaalde mijlpaal geeft de groep geen tweede bericht (QS8-986,
-- besluit Quinten 23-12-2026: V1 = a, V2 = a).
--
-- ROLLBACK-PAD:
--   Eerst `meld_mijlpaal()` terugzetten naar het lichaam uit
--   `0213_een_systeembericht_bakt_geen_naam_meer_in.sql`, daarna
--   drop table if exists public.milestone_announcements;
--
--   Er gaan geen gebruikersgegevens verloren: de tabel houdt alleen bij wat al
--   gemeld is. Na de rollback kan een mijlpaal weer een tweede bericht geven.
--
-- `meld_mijlpaal()` roept de groepen nu zelf aan, gefilterd op wat al gemeld is:
--   laat bewust vallen: perform plaats_systeembericht_in_doelgroepen(
--   laat bewust vallen: new.goal_id,
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- `meld_mijlpaal()` plaatste bij elke overgang naar `done` een bericht, en niets
-- onthield dat dat al gebeurd was. Afvinken, terugzetten (QS8-919, of via
-- `dropped`) en opnieuw afvinken gaf de groep hetzelfde bericht twee keer.
--
-- De eenheid is (mijlpaal, groep): geen groep ziet het twee keer, en een groep die
-- het nooit zag (het doel is pas later gekoppeld) ziet het nog één keer.
--
-- ⚠️ Een eigen tabel en geen kolom op `milestones`: die rij schrijft de eigenaar
--    zelf. En geen mijlpaal-id in `chat_messages.payload`: een groepslid leest de
--    payload en zou er berichten en mijlpalen mee aan elkaar kunnen knopen.
--
-- ⚠️ De tabel zegt "hier is niet nóg een bericht nodig" en niet "het bericht
--    staat er". `plaats_systeembericht()` slikt zijn eigen fouten; mislukt het
--    plaatsen, dan komt er ook later geen bericht.
--
-- Uitleg in
-- `docs/decisions/2026-12-23-een-mijlpaal-wordt-per-groep-een-keer-gemeld.md`.
-- ---------------------------------------------------------------------------

create table if not exists public.milestone_announcements (
  milestone_id uuid not null references public.milestones (id) on delete cascade,
  group_id     uuid not null references public.groups (id) on delete cascade,
  primary key (milestone_id, group_id)
);

create index if not exists milestone_announcements_group_id_idx
  on public.milestone_announcements (group_id);

alter table public.milestone_announcements enable row level security;

revoke all on table public.milestone_announcements from public, anon, authenticated;

-- ⚠️ Alles dicht. Alleen `meld_mijlpaal()` (definer) schrijft hier; geen client
--    heeft iets te lezen of te wissen. Wie zou mogen wissen, krijgt zijn tweede
--    bericht terug.
drop policy if exists milestone_announcements_select on public.milestone_announcements;
create policy milestone_announcements_select on public.milestone_announcements
  for select to authenticated using (false);
drop policy if exists milestone_announcements_insert on public.milestone_announcements;
create policy milestone_announcements_insert on public.milestone_announcements
  for insert to authenticated with check (false);
drop policy if exists milestone_announcements_update on public.milestone_announcements;
create policy milestone_announcements_update on public.milestone_announcements
  for update to authenticated using (false) with check (false);
drop policy if exists milestone_announcements_delete on public.milestone_announcements;
create policy milestone_announcements_delete on public.milestone_announcements
  for delete to authenticated using (false);

-- V2 = a: wat bij de uitrol al gehaald is, geldt voor de nu gekoppelde groepen
-- als gemeld.
insert into public.milestone_announcements (milestone_id, group_id)
select m.id, l.group_id
  from public.milestones m
  join public.goal_group_links l on l.goal_id = m.goal_id
 where m.status = 'done'
   and not exists (select 1 from public.team_goal_shares s where s.goal_id = m.goal_id)
on conflict do nothing;

-- ⚠️ Niet meer via `plaats_systeembericht_in_doelgroepen()`, omdat de groepen
--    hier gefilterd worden. De uitzondering voor een teamaandeel (0321) staat
--    daarom ook hier.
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

revoke all on function public.meld_mijlpaal() from public, anon, authenticated;
