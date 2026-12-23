-- 0369_meldingsrust_een_voorkeur_voor_hoe_groepsnieuws_binnenkomt.sql — één kolom
-- `profiles.meldingsrust` ('direct' | 'samenvatting'), alleen voor de eigenaar
-- leesbaar en schrijfbaar (QS8-933, deel A van functie 6 van QS8-923)
--
-- ROLLBACK-PAD (kolom is nieuw en bevat alleen een voorkeur; geen pg_dump nodig
-- voor de structuur, wel als er al keuzes in staan die je wilt bewaren):
--   drop view public.mijn_profiel;
--   create view public.mijn_profiel
--     with (security_invoker = false, security_barrier = true) as
--     select id, display_name, avatar_url, week_start_day, tz, reminder_time,
--            reminder_enabled, reminder_tone, share_moves_by_default, created_at,
--            updated_at, onboarded_at, wants_own_goal, locale, focus_areas,
--            minutes_per_day, when_i_do_it, what_breaks_it,
--            notify_approval_request, notify_approval_received,
--            notify_cycle_summary, notify_commitment_witness, quiet_from,
--            quiet_to, vindbaar, platform_beheerder, notify_group_digest,
--            feeling, feeling_own
--       from public.profiles p where id = (select auth.uid());
--   alter view public.mijn_profiel owner to postgres;
--   grant select on public.mijn_profiel to authenticated;
--   revoke update (meldingsrust) on public.profiles from authenticated;
--   alter table public.profiles drop constraint if exists profiles_meldingsrust_bekend;
--   alter table public.profiles drop column if exists meldingsrust;
--   (`create or replace view` kan een kolom niet laten vallen: vandaar drop + create.)
--
-- ⚠️ **Wacht op prompt E (de volgende productie-uitrol) en op Quintens "backup
--    gedaan"** (docs/PROMPT-SESSIE.md §12d): grant, CHECK en de herdefinitie van
--    een view. Een bouwsessie zet dit niet op productie.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Functie 6 van QS8-923, variant (c): de gebruiker kiest hoe groepsnieuws
-- binnenkomt. QS8-933 is deel A (de keuze bestaat en wordt bewaard); de
-- samenvatting zelf is QS8-938 en leunt op deze kolom.
--
-- ⚠️ **Deze migratie verandert niets aan wat er verstuurd wordt.** Geen enkele
--    functie, trigger of RPC leest `meldingsrust`. Elke bestaande rij krijgt
--    `direct`, en `direct` is precies de stand van vandaag: ten hoogste één
--    `group_digest` per groep per lokale dag (index
--    `notifications_sent_groepsdigest_per_dag`, 0310). Er komt dus geen derde
--    waarde voor "zoals nu".
--
-- ⚠️ **`notify_group_digest` blijft de vraag óf je groepsnieuws krijgt (opt-in,
--    een toestemming); `meldingsrust` is alleen hóé (een voorkeur).** Twee
--    kolommen en geen enum: een voorkeur mag nooit een toestemming impliciet
--    meenemen. Wie niets doet, krijgt niets extra.
--
-- ---------------------------------------------------------------------------
-- Wat hier met opzet níet staat
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **Geen select-grant op `meldingsrust`.** RLS kan geen kolommen beperken;
--    de eis "een groepslid leest dit niet" wordt door de kolomgrant afgedwongen
--    (zelfde vorm als 0311 en 0237). De eigenaar leest via `mijn_profiel`
--    (`id = auth.uid()`).
--
-- ⚠️ **Geen trigger, geen RPC en geen nieuwe meldingsoort.** Een nieuw type
--    `notifications_sent.kind` vraagt een migratie (CHECK
--    `notifications_sent_kind_bekend`) en is QS8-938. `approval_request` valt
--    buiten meldingsrust: het is een verzoek om te handelen, en een buddy zou
--    anders 's avonds pas punten krijgen.
--
-- ⚠️ **Constante default, dus geen tabelherschrijving** (Postgres 11 en later):
--    `add column … not null default 'direct'` raakt de rijen niet aan.

begin;

alter table public.profiles
  add column if not exists meldingsrust text not null default 'direct';

-- ⚠️ Een kopie van `MELDINGSRUST` in `src/modules/notifications/regels.ts`;
--    `tests/rls/meldingsrust.test.ts` legt ze in beide richtingen naast elkaar.
--    Een onbekende waarde faalt dicht.
alter table public.profiles drop constraint if exists profiles_meldingsrust_bekend;
alter table public.profiles add constraint profiles_meldingsrust_bekend
  check (meldingsrust in ('direct', 'samenvatting'));

comment on column public.profiles.meldingsrust is
  'Hoe groepsnieuws binnenkomt: direct (ten hoogste één per groep per lokale dag, '
  'de stand van vóór QS8-933) of samenvatting (één per avond, QS8-938). Een '
  'voorkeur en geen toestemming: of je groepsnieuws krijgt staat in '
  'notify_group_digest. Alleen voor de eigenaar leesbaar, via mijn_profiel.';

-- ⚠️ Alleen update, nooit select (zie de kop). `profiles_update` laat alleen
--    `id = auth.uid()` toe.
grant update (meldingsrust) on public.profiles to authenticated;

-- ⚠️ Lichaam en kolomlijst gekopieerd van 0311, de laatste definitie op `main`
--    (gemeten bij het schrijven: geen latere migratie noemt `mijn_profiel`),
--    met de nieuwe kolom achteraan. `create or replace view` laat nieuwe
--    kolommen alleen aan het eind toe en behoudt eigenaar en grants.
create or replace view public.mijn_profiel
  with (security_invoker = false, security_barrier = true) as
  select id,
         display_name,
         avatar_url,
         week_start_day,
         tz,
         reminder_time,
         reminder_enabled,
         reminder_tone,
         share_moves_by_default,
         created_at,
         updated_at,
         onboarded_at,
         wants_own_goal,
         locale,
         focus_areas,
         minutes_per_day,
         when_i_do_it,
         what_breaks_it,
         notify_approval_request,
         notify_approval_received,
         notify_cycle_summary,
         notify_commitment_witness,
         quiet_from,
         quiet_to,
         vindbaar,
         platform_beheerder,
         notify_group_digest,
         feeling,
         feeling_own,
         meldingsrust
    from public.profiles p
   where id = (select auth.uid());

commit;
