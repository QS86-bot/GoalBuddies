-- 0381_een_avondsamenvatting_over_al_je_groepen_samen.sql — één melding per avond over
-- al je groepen, voor wie `meldingsrust = 'samenvatting'` koos (QS8-938)
--
-- ROLLBACK-PAD (pas na een pg_dump; stap 1 is een delete van ontdubbelrijen):
--   delete from public.notifications_sent where kind = 'group_summary';
--   drop trigger if exists notifications_sent_groepssamenvatting_grens on public.notifications_sent;
--   drop function if exists public.notifications_sent_groepssamenvatting_grens();
--   drop function if exists public.groepssamenvatting_voor(uuid, timestamptz, timestamptz);
--   alter table public.notifications_sent
--     drop constraint if exists notifications_sent_groepssamenvatting_zonder_ref,
--     drop constraint if exists notifications_sent_kind_bekend,
--     add constraint notifications_sent_kind_bekend check (kind in ('nudge',
--       'approval_request','approval_received','cycle_summary',
--       'commitment_witness','commitment_reverted','group_digest','por_received'));  -- de stand van 0380
--   -- en daarna `groepsdigest_voor(uuid, date)` en
--   -- `notifications_sent_groepsdigest_grens()` opnieuw met het lichaam uit 0310.
--   -- Draai eerst de Edge Function `notificaties` terug: die roept de RPC aan.
--   -- ⚠️ En draai 0379 pas terug ná dit bestand: Postgres laat de kolom `meldingsrust` zonder fout
--   --    vallen terwijl vier functies hem lezen.
--
-- ⚠️ **Wacht op Quintens "backup gedaan"** (docs/PROMPT-SESSIE.md §12d): een
--    CHECK-wissel op een gevulde tabel en een trigger.
-- ⚠️ **Uitrolvolgorde: 0379, 0380, 0381, en daarna de deploy van `notificaties`.**
-- ⚠️ **QS8-932 (applaus) herdefinieert dezelfde CHECK `notifications_sent_kind_bekend`.**
--    Wie als tweede landt, neemt de soort van de ander op; git ziet dat conflict niet.
--
-- ---------------------------------------------------------------------------
-- Wat dit is, en wat het niet is
-- ---------------------------------------------------------------------------
--
-- 0379 bewaart hoe iemand groepsnieuws wil krijgen, en niets las die kolom. Deze
-- migratie laat de keuze werken: wie `samenvatting` koos krijgt geen losse
-- groepsmelding meer (`group_digest`), maar één melding per avond met namen van groepen.
--
-- ⚠️ **Er gaat niets naar echte mensen.** De vlag is dezelfde als in 0310,
--    `groepsdigest_aan()`, en die blijft `false`. Hem omzetten is grens 1 van de
--    Beslisbevoegdheid en geen onderdeel van dit issue.
-- ⚠️ **Domeinregel 7: dezelfde bron en dezelfde grenzen als 0310.** Alleen
--    `groepsdigest_gebeurtenissen()`, van een ander, buiten het intrekvenster, vanaf drie
--    actieve leden, geen gedempte of slapende groep, geen teamgroep. De uitvoer noemt
--    een groep en verder niets: geen persoon, aantal gebeurtenissen of tijdstip.
-- ⚠️ **Geen nieuws is geen bericht.** Nul rijen betekent dat er niets verstuurd wordt.
-- ⚠️ **Geen verwijzing naar `groups.zichtbaarheid`**: open en beschermd geven hetzelfde.
--
-- Vijf regels uit 0310 komen aangescherpt terug: elk kreeg er een voorwaarde bij, en het slot een
-- gedeelde sleutel. Er is geen grens weg.
-- laat bewust vallen: and exists (select 1 from profiles p where p.id = p_user_id and p.notify_group_digest)
-- laat bewust vallen: where n.user_id = p_user_id and n.kind = 'group_digest' and n.ref_id = g.id),
-- laat bewust vallen: perform pg_advisory_xact_lock(hashtextextended('group_digest:' || new.user_id::text, 0));
-- laat bewust vallen: and p.notify_group_digest)
-- laat bewust vallen: where d.user_id = new.user_id and d.group_id = new.ref_id) then

begin;

-- ---------------------------------------------------------------------------
-- 1. De soort
-- ---------------------------------------------------------------------------
alter table public.notifications_sent drop constraint if exists notifications_sent_kind_bekend;
alter table public.notifications_sent add constraint notifications_sent_kind_bekend
  check (kind in ('nudge', 'approval_request', 'approval_received', 'cycle_summary',
                  'commitment_witness', 'commitment_reverted', 'group_digest',
                  'por_received', 'group_summary'));

-- ⚠️ Zonder ref_id valt de rij onder `notifications_sent_per_dag (user_id, kind,
--    local_date) where ref_id is null`. Die index ís "hoogstens één per avond"; deze
--    CHECK houdt hem van toepassing.
alter table public.notifications_sent drop constraint if exists notifications_sent_groepssamenvatting_zonder_ref;
alter table public.notifications_sent add constraint notifications_sent_groepssamenvatting_zonder_ref
  check (kind <> 'group_summary' or (ref_id is null and ref_type is null));

-- ---------------------------------------------------------------------------
-- 2. Over welke groepen de samenvatting van dit venster gaat
-- ---------------------------------------------------------------------------
--
-- ⚠️ **Het venster komt van de aanroeper** (`dagberichtEtmaal()` in `shared/time`): welk moment
--    "20:00 bij jou" is, is een tijdzoneberekening en die hoort daar (correctheidsregel 7).
-- ⚠️ Beide randen schuiven met het intrekvenster mee. Opeenvolgende vensters sluiten zo
--    aan: een bericht valt in precies één samenvatting en nooit in een gat. Dat geldt bij een
--    vaste tijdzone en vaste stille uren; op de dag dat iemand die wijzigt kan een groep één
--    keer dubbel genoemd worden of één keer wegvallen.
-- ⚠️ Het nieuwste nieuws eerst, want de melding noemt er hoogstens drie. De volgorde
--    is alles wat eruit komt; het tijdstip zelf niet.
create or replace function public.groepssamenvatting_voor(
  p_user_id uuid, p_van timestamptz, p_tot timestamptz)
returns table (group_id uuid, groepsnaam text)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select g.id, g.name
  from group_members gm
  join groups g on g.id = gm.group_id
  cross join lateral (
    select max(m.created_at) as laatste
    from chat_messages m
    where m.group_id = g.id
      and m.type = 'system'
      and m.sender_id is null
      and m.system_event = any (public.groepsdigest_gebeurtenissen())
      and m.subject_id is distinct from p_user_id
      -- De goedkeurder weet het al.
      and m.actor_id is distinct from p_user_id
      and m.created_at >= gm.joined_at
      and m.created_at > p_van - make_interval(mins => public.intrekvenster_minuten() + 5)
      and m.created_at <= least(p_tot, now()) - make_interval(mins => public.intrekvenster_minuten() + 5)
      -- Wat een losse melding al vertelde, komt er niet nog eens in (wissel direct -> samenvatting).
      and m.created_at > coalesce(
            (select max(n.sent_at) from notifications_sent n
              where n.user_id = p_user_id and n.kind = 'group_digest' and n.ref_id = g.id),
            '-infinity'::timestamptz) - make_interval(mins => public.intrekvenster_minuten() + 5)
  ) nieuws
  where public.groepsdigest_aan()
    and nieuws.laatste is not null
    -- Een venster van meer dan twee dagen is een fout van de aanroeper en geen samenvatting.
    and p_tot > p_van
    and p_tot - p_van <= interval '2 days'
    and gm.user_id = p_user_id
    and gm.status = 'active'
    and g.status = 'active'
    and not public.is_teamgroep(g.id)
    and exists (select 1 from profiles p where p.id = p_user_id and p.notify_group_digest
                  and p.meldingsrust = 'samenvatting')
    -- Vanaf drie actieve leden, om dezelfde reden als in 0310: in een groep van twee zou
    -- "niet genoemd" iets over één persoon zeggen.
    and (select count(*) from group_members x
         where x.group_id = g.id and x.status = 'active') >= 3
    and not exists (select 1 from groep_demping d
                    where d.user_id = p_user_id and d.group_id = g.id)
    and not exists (select 1 from notifications_sent n
                    where n.user_id = p_user_id
                      -- Een losse melding telt mee: op één avond het een of het ander.
                      and (n.kind in ('group_summary', 'group_digest') and n.sent_at > now() - interval '10 hours'
                           -- Dit venster is al verteld (een verschoven samenvatting van 08:30, om 18:31).
                           or n.kind = 'group_summary' and n.sent_at >= p_tot))
  order by nieuws.laatste desc, g.id
  limit 50;
$$;

comment on function public.groepssamenvatting_voor(uuid, timestamptz, timestamptz) is
  'Groepen met positief nieuws in dit venster, voor de avondsamenvatting. Alleen '
  'service_role. Geeft geen aantallen, personen of tijden. QS8-938.';

revoke all on function public.groepssamenvatting_voor(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.groepssamenvatting_voor(uuid, timestamptz, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- 3. De database houdt zelf de grens, ook als de job iets vergeet
-- ---------------------------------------------------------------------------
--
-- ⚠️ **Tien uur ertussen, naast de unieke index per lokale dag.** Wie van tijdzone
--    wisselt heeft binnen één avond twee lokale datums, en de index laat er dan twee door.
--    Tien en geen twintig: na een wissel van je stille uren mag 20:30 gevolgd worden
--    door 08:30.
-- ⚠️ **Een losse melding telt mee, en andersom** (§4). De keuze alleen is te weinig: wie om
--    19:45 van `direct` naar `samenvatting` wisselt, had anders op één avond allebei. Dezelfde
--    slotsleutel in beide triggers, want met twee sleutels zien gelijktijdige runs elkaar niet.
-- ⚠️ Wat deze trigger níet bewaakt: of er nieuws is, en uit welke groepen. De rij noemt geen
--    groep; dat dragen de RPC hierboven en de job, die bij nul groepen niets verstuurt.
create or replace function public.notifications_sent_groepssamenvatting_grens()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('groepsnieuws:' || new.user_id::text, 0));

  if not public.groepsdigest_aan()
     or not exists (select 1 from profiles p
                    where p.id = new.user_id and p.notify_group_digest
                      and p.meldingsrust = 'samenvatting')
     or exists (select 1 from notifications_sent n
                where n.user_id = new.user_id and n.kind in ('group_summary', 'group_digest') and n.id <> new.id
                  and n.sent_at > now() - interval '10 hours') then
    raise exception using errcode = 'P0001', message = 'group_summary_geweigerd';
  end if;

  return new;
end;
$$;

revoke all on function public.notifications_sent_groepssamenvatting_grens() from public, anon, authenticated;

drop trigger if exists notifications_sent_groepssamenvatting_grens on public.notifications_sent;
create trigger notifications_sent_groepssamenvatting_grens
  before insert or update on public.notifications_sent
  for each row when (new.kind = 'group_summary')
  execute function public.notifications_sent_groepssamenvatting_grens();

-- ---------------------------------------------------------------------------
-- 4. De losse groepsmelding is er alleen nog voor `direct`
-- ---------------------------------------------------------------------------
--
-- Het lichaam van 0310, met drie wijzigingen: `meldingsrust = 'direct'`, een
-- samenvatting telt als "al verteld", en binnen tien uur na een samenvatting komt er geen losse.
create or replace function public.groepsdigest_voor(p_user_id uuid, p_lokale_datum date)
returns table (group_id uuid, groepsnaam text)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select g.id, g.name
  from group_members gm
  join groups g on g.id = gm.group_id
  where public.groepsdigest_aan()
    and gm.user_id = p_user_id
    and gm.status = 'active'
    and g.status = 'active'
    and not public.is_teamgroep(g.id)
    -- ⚠️ De opt-in staat óók hier en in de trigger, en niet alleen in de job (security-review M2).
    -- ⚠️ En sinds 0381 alleen voor wie `direct` koos: de samenvatting is dan een ander bericht.
    and exists (select 1 from profiles p where p.id = p_user_id and p.notify_group_digest
                  and p.meldingsrust = 'direct')
    -- ⚠️ Vanaf drie actieve leden (security-review M3): in een groep van twee zou
    --    "geen melding" betekenen dat de ander niets goedgekeurd kreeg — dezelfde reden
    --    waarom full house niet bestaat. Besluit van Quinten nodig of dit mag zakken.
    and (select count(*) from group_members x
         where x.group_id = g.id and x.status = 'active') >= 3
    and not exists (select 1 from groep_demping d
                    where d.user_id = p_user_id and d.group_id = g.id)
    and not exists (select 1 from notifications_sent n
                    where n.user_id = p_user_id and n.kind = 'group_digest'
                      and n.ref_id = g.id and n.local_date = p_lokale_datum)
    and not exists (select 1 from notifications_sent n
                    where n.user_id = p_user_id and n.kind = 'group_summary'
                      and n.sent_at > now() - interval '10 hours')
    and exists (
      select 1 from chat_messages m
      where m.group_id = g.id
        and m.type = 'system'
        and m.sender_id is null
        and m.system_event = any (public.groepsdigest_gebeurtenissen())
        and m.subject_id is distinct from p_user_id
        -- De goedkeurder weet het al: een eigen klik is geen nieuws (critical-user).
        and m.actor_id is distinct from p_user_id
        and m.created_at >= gm.joined_at
        and m.created_at <= now() - make_interval(mins => public.intrekvenster_minuten() + 5)
        and m.created_at > greatest(
              -- 0381: ook wat de samenvatting al vertelde, telt (wissel samenvatting -> direct).
              coalesce((select max(n.sent_at) from notifications_sent n
                where n.user_id = p_user_id
                  and ((n.kind = 'group_digest' and n.ref_id = g.id) or n.kind = 'group_summary')),
                now() - interval '24 hours'),
              now() - interval '24 hours')
              - make_interval(mins => public.intrekvenster_minuten() + 5)
    )
  order by g.id
  limit greatest(0, public.groepsdigest_dagmax() - (
    select count(*) from notifications_sent n
    where n.user_id = p_user_id and n.kind = 'group_digest'
      and n.sent_at > now() - interval '24 hours'
  ));
$$;

revoke all on function public.groepsdigest_voor(uuid, date) from public, anon, authenticated;
grant execute on function public.groepsdigest_voor(uuid, date) to service_role;

-- Het lichaam van 0310, met `meldingsrust = 'direct'`, de samenvatting en de gedeelde slotsleutel.
create or replace function public.notifications_sent_groepsdigest_grens()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('groepsnieuws:' || new.user_id::text, 0));

  if not public.groepsdigest_aan() then
    raise exception using errcode = 'P0001', message = 'group_digest_geweigerd';
  end if;

  if not exists (select 1 from group_members gm
                 join groups g on g.id = gm.group_id
                 join profiles p on p.id = gm.user_id
                 where gm.group_id = new.ref_id and gm.user_id = new.user_id
                   and gm.status = 'active' and g.status = 'active'
                   and p.notify_group_digest and p.meldingsrust = 'direct')
     or public.is_teamgroep(new.ref_id)
     or (select count(*) from group_members x
         where x.group_id = new.ref_id and x.status = 'active') < 3
     or exists (select 1 from groep_demping d
                where d.user_id = new.user_id and d.group_id = new.ref_id)
     or exists (select 1 from notifications_sent n
                where n.user_id = new.user_id and n.kind = 'group_summary'
                  and n.sent_at > now() - interval '10 hours') then
    raise exception using errcode = 'P0001', message = 'group_digest_geweigerd';
  end if;

  if (select count(*) from notifications_sent n
      where n.user_id = new.user_id and n.kind = 'group_digest' and n.id <> new.id
        and n.sent_at > now() - interval '24 hours') >= public.groepsdigest_dagmax() then
    raise exception using errcode = 'P0001', message = 'group_digest_geweigerd';
  end if;

  return new;
end;
$$;

revoke all on function public.notifications_sent_groepsdigest_grens() from public, anon, authenticated;

commit;
