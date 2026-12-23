-- 0367_een_gevoelig_doel_heeft_een_eigen_antwoord.sql — QS8-955: of een doel over gezondheid of een verslaving gaat, staat apart en alleen bij de eigenaar
--
-- ROLLBACK-PAD (voegt alleen toe; na uitrol staan er antwoorden van gebruikers in, dus eerst `pg_dump`):
--   drop table if exists public.doel_gevoeligheid;
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluit q12 en ronde 2 (h12, h18) van Quinten, 22-12-2026. Deel a: het antwoord bewaren. Er wordt hier nog niets
-- afgedwongen; de weigering op `goal_group_links` en de bevestiging per groep komen in deel c.
--
-- ⚠️ **Een eigen tabel en geen kolom op `goals`.** Die rij leest de groep, en RLS kan geen kolommen beperken.
-- ⚠️ **Geen rij betekent: niet beantwoord.** Daarom geen backfill: elk bestaand doel krijgt de vraag vanzelf.
--
-- ---------------------------------------------------------------------------

create table if not exists public.doel_gevoeligheid (
  goal_id       uuid        primary key references public.goals (id) on delete cascade,
  user_id       uuid        not null default auth.uid() references public.profiles (id) on delete cascade,
  antwoord      text        not null constraint doel_gevoeligheid_antwoord_bekend
                            check (antwoord in ('ja', 'nee', 'liever_niet')),
  -- ⚠️ **Alles wat iets weigert leest `gevoelig` en niet `antwoord`.** "Zeg ik liever niet" telt als nee (besluit
  --    Quinten, 22-12-2026), en dat staat hier op één plek; de keuze zelf blijft zichtbaar in `antwoord`.
  gevoelig      boolean     generated always as (antwoord = 'ja') stored,
  aangemaakt_op timestamptz not null default now()
);

create index if not exists doel_gevoeligheid_user_idx on public.doel_gevoeligheid (user_id);

comment on table public.doel_gevoeligheid is
  'Antwoord van de eigenaar op de vraag of een doel over gezondheid of een verslaving gaat (QS8-955, AVG art. 9). '
  'Alleen de eigenaar leest en schrijft zijn rij. Geen rij betekent: niet beantwoord.';

alter table public.doel_gevoeligheid enable row level security;

drop policy if exists doel_gevoeligheid_select on public.doel_gevoeligheid;
create policy doel_gevoeligheid_select on public.doel_gevoeligheid
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ⚠️ Schrijven eist ook dat het doel van de vrager is: anders zet iemand een antwoord op andermans doel en kan de
--    eigenaar zijn eigen antwoord niet meer geven (de sleutel is het doel).
drop policy if exists doel_gevoeligheid_insert on public.doel_gevoeligheid;
create policy doel_gevoeligheid_insert on public.doel_gevoeligheid
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.goals g where g.id = goal_id and g.owner_id = (select auth.uid()))
  );

drop policy if exists doel_gevoeligheid_update on public.doel_gevoeligheid;
create policy doel_gevoeligheid_update on public.doel_gevoeligheid
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.goals g where g.id = goal_id and g.owner_id = (select auth.uid()))
  );

drop policy if exists doel_gevoeligheid_delete on public.doel_gevoeligheid;
create policy doel_gevoeligheid_delete on public.doel_gevoeligheid
  for delete to authenticated
  using (false);

-- ⚠️ Regel 4: `authenticated` met zoveel woorden. `goal_id` staat in de UPDATE-grant omdat een upsert via PostgREST
--    elke meegegeven kolom zet; de `with check` houdt hem op een eigen doel.
revoke all on table public.doel_gevoeligheid from public, anon, authenticated;
grant select on table public.doel_gevoeligheid to authenticated;
grant insert (goal_id, antwoord) on table public.doel_gevoeligheid to authenticated;
grant update (goal_id, antwoord) on table public.doel_gevoeligheid to authenticated;
