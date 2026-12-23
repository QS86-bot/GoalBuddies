-- 0380_een_pushmelding_bij_een_por.sql — een pushmelding als een groepsgenoot je port, achter een vlag die uit staat (QS8-976)
--
-- ROLLBACK-PAD (eerst de vorige versie van de Edge Function `notificaties` terugzetten: de nieuwe leest `notify_por`):
--   drop trigger if exists notifications_sent_porpush_grens on public.notifications_sent;
--   drop function if exists public.notifications_sent_porpush_grens();
--   drop function if exists public.porpush_voor(uuid, date);
--   drop function if exists public.porpush_aan();
--   delete from public.notifications_sent where kind = 'por_received';
--   alter table public.notifications_sent
--     drop constraint if exists notifications_sent_por_zonder_onderwerp,
--     drop constraint if exists notifications_sent_kind_bekend,
--     add constraint notifications_sent_kind_bekend check (kind in ('nudge',
--       'approval_request','approval_received','cycle_summary',
--       'commitment_witness','commitment_reverted','group_digest'));
--   revoke update (notify_por) on public.profiles from authenticated;
--   -- `create or replace view` kan geen kolom laten vallen: drop view public.mijn_profiel en opnieuw aanmaken met de
--   -- kolommen van 0379, `alter view … owner to postgres` en `grant select … to authenticated`. Pas daarna:
--   alter table public.profiles drop column if exists notify_por;
--
-- ⚠️ **Wacht op de volgende productie-uitrol en op Quintens "backup gedaan"** (docs/PROMPT-SESSIE.md §12d): een CHECK en
--    een trigger op een gevulde tabel, een grant en een herdefinitie van een view.
--
-- ⚠️ **Volgorde: eerst deze migratie, dan pas `functions deploy notificaties`.** De job selecteert `notify_por` en
--    `meldingsrust`; ontbreekt een van beide kolommen, dan valt de hele profielenpagina om en krijgt niemand iets.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Een por (0378) zie je alleen als je de app opent. Besluit Quinten, 23-12-2026 op QS8-976: hij mag ook als pushmelding
-- komen. Die zegt "Een groepsgenoot denkt aan je." en verder niets: geen naam, geen groep.
--
-- ⚠️⚠️ **Standaard uit, tweemaal.** `porpush_aan()` geeft `false`: dit is een uitgaande stroom naar echte mensen, dus
--    grens 1 van de Beslisbevoegdheid. Aanzetten is een eigen migratie van één regel, na een besluit van Quinten.
--    Daarnaast is `notify_por` opt-in: wie niets doet, krijgt niets.
--
-- ⚠️ **`porpush_voor()` geeft ja of nee.** Geen gever, geen groep, geen aantal: wat de job niet krijgt, kan niet in een
--    melding belanden. De gever krijgt nergens te horen of er iets verstuurd is.
--
-- ⚠️ **Dezelfde poorten als `mijn_porren()` (0378), met 24 in plaats van 48 uur.** Een push over een por die je in de app
--    niet ziet, zou een ingetrokken ja, een blokkade of "niet porren" omzeilen. `tests/rls/porpush.test.ts` legt de
--    twee per poort naast elkaar.
--
-- ⚠️ **Een gedempte groep belt niet.** `groep_demping` (0305) belooft: "Dempen zet de meldingen van deze groep uit". De
--    kaart in de app blijft.
--
-- ⚠️ **Eén por belt hooguit één keer.** "Ten hoogste één per dag" is niet genoeg: een por van gisteravond is de volgende
--    ochtend nog geen 24 uur oud en zou dan opnieuw bellen. Alleen een por van ná de vorige melding telt.

begin;

-- 1. Een achtste soort melding. `ref_id` blijft leeg, dus `notifications_sent_per_dag` (0053) geeft één per dag.
alter table public.notifications_sent drop constraint if exists notifications_sent_kind_bekend;
alter table public.notifications_sent add constraint notifications_sent_kind_bekend
  check (kind in ('nudge', 'approval_request', 'approval_received', 'cycle_summary',
                  'commitment_witness', 'commitment_reverted', 'group_digest', 'por_received'));

-- ⚠️ Met een `ref_id` zou de rij buiten die index vallen, en zou hij bewaren over wélke por het ging.
alter table public.notifications_sent drop constraint if exists notifications_sent_por_zonder_onderwerp;
alter table public.notifications_sent add constraint notifications_sent_por_zonder_onderwerp
  check (kind <> 'por_received' or (ref_id is null and ref_type is null));

-- 2. De vlag. ⚠️ `authenticated` mag hem lezen: het scherm verbergt de schakelaar zolang hij uit staat. Hij zegt niets
--    over een persoon.
create or replace function public.porpush_aan()
returns boolean language sql stable set search_path = public, pg_temp
as $$ select false $$;

comment on function public.porpush_aan() is
  'Staat de pushmelding bij een por aan? Voor iedereen uit tot een besluit van Quinten. QS8-976.';

revoke all on function public.porpush_aan() from public, anon, authenticated;
grant execute on function public.porpush_aan() to authenticated, service_role;

-- 3. De opt-in. ⚠️ Alleen update, nooit select: RLS beperkt geen kolommen. De eigenaar leest via `mijn_profiel`.
alter table public.profiles add column if not exists notify_por boolean not null default false;

comment on column public.profiles.notify_por is
  'Pushmelding bij een por. Opt-in (default false), werkt alleen bij meldingsrust = direct en alleen als porpush_aan() '
  'true geeft. Alleen voor de eigenaar leesbaar, via mijn_profiel. QS8-976.';

grant update (notify_por) on public.profiles to authenticated;

-- Kolomlijst van 0379, met de nieuwe kolom achteraan.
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
         meldingsrust,
         notify_por
    from public.profiles p
   where id = (select auth.uid());

-- 4. Hoort deze persoon vandaag een porpush te krijgen?
create or replace function public.porpush_voor(p_user_id uuid, p_lokale_datum date)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.porpush_aan()
    and exists (select 1 from profiles pr
                where pr.id = p_user_id and pr.notify_por and pr.meldingsrust = 'direct')
    and not exists (select 1 from por_uit u where u.user_id = p_user_id)
    and not exists (select 1 from notifications_sent n
                    where n.user_id = p_user_id and n.kind = 'por_received' and n.local_date = p_lokale_datum)
    and exists (
      select 1
      from porren p
      join group_members m on m.group_id = p.group_id and m.user_id = p.gever_id and m.status <> 'inactive'
      join group_members ik on ik.group_id = p.group_id and ik.user_id = p.ontvanger_id and ik.status <> 'inactive'
      join groep_toestemming t on t.group_id = p.group_id and t.user_id = p.ontvanger_id and t.antwoord = 'ja'
      where p.ontvanger_id = p_user_id
        and p.gezien_op is null
        and p.created_at > now() - interval '24 hours'
        and p.created_at > coalesce(
              (select max(n.sent_at) from notifications_sent n
               where n.user_id = p_user_id and n.kind = 'por_received'), '-infinity')
        and not exists (select 1 from groep_demping d
                        where d.user_id = p.ontvanger_id and d.group_id = p.group_id)
        and not exists (
          select 1 from user_blocks b
          where (b.blocker_id = p.gever_id and b.blocked_id = p.ontvanger_id)
             or (b.blocker_id = p.ontvanger_id and b.blocked_id = p.gever_id)
        )
    );
$$;

comment on function public.porpush_voor(uuid, date) is
  'Hoort deze persoon vandaag een pushmelding over een por te krijgen? Alleen ja of nee, nooit van wie. Alleen '
  'service_role. QS8-976.';

revoke all on function public.porpush_voor(uuid, date) from public, anon, authenticated;
grant execute on function public.porpush_voor(uuid, date) to service_role;

-- 5. De database houdt de grens zelf, ook als de job iets vergeet. Eén definitie: de trigger vraagt dezelfde functie.
create or replace function public.notifications_sent_porpush_grens()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if public.porpush_voor(new.user_id, new.local_date) is not true then
    raise exception using errcode = 'P0001', message = 'por_received_geweigerd';
  end if;
  return new;
end;
$$;

revoke all on function public.notifications_sent_porpush_grens() from public, anon, authenticated;

drop trigger if exists notifications_sent_porpush_grens on public.notifications_sent;
create trigger notifications_sent_porpush_grens
  before insert or update on public.notifications_sent
  for each row when (new.kind = 'por_received')
  execute function public.notifications_sent_porpush_grens();

commit;
