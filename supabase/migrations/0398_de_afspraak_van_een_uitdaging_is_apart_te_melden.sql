-- 0398_de_afspraak_van_een_uitdaging_is_apart_te_melden.sql — melden kan nu ook de afspraak van een uitdaging (QS8-948)
--
-- ROLLBACK-PAD:
--   drop function if exists public.meld_uitdaging(uuid, uuid, text, text);
--   drop trigger if exists profiles_wist_uitdagingsafspraak on public.profiles;
--   drop function if exists public.wis_afspraak_bij_vertrek();
--   drop trigger if exists group_challenges_schrijver on public.group_challenges;
--   drop function if exists public.zet_uitdagingsschrijver();
--   drop function if exists public.openstaande_meldingen(integer, timestamptz, uuid);  -- en 0297 opnieuw draaien
--   -- `groepsuitdaging()` terug uit 0397 en `handel_melding_af()` uit 0297, en daarna:
--   drop function if exists public.mag_melding_als_afspraak(uuid, text, uuid, uuid);
--   alter table public.reports drop constraint if exists reports_soort_geldig;
--   alter table public.reports drop column if exists soort;   -- ⚠️ meldingen over een afspraak heten dan weer "lid"
--   drop index if exists public.group_challenges_schrijver_idx;
--   alter table public.group_challenges drop column if exists started_by;
--
-- laat bewust vallen: select jsonb_build_object('starts_on', c.starts_on, 'ends_on', c.ends_on, 'regels', c.regels)
-- laat bewust vallen: and a.status = 'open'),
-- laat bewust vallen: via_escalatie boolean
-- laat bewust vallen: not mag_melding_als_beheerder(r.group_id)
-- laat bewust vallen: or mag_melding_als_escalatie(r.group_id, r.subject_id))
-- laat bewust vallen: or mag_melding_als_escalatie(v_rij.group_id, v_rij.subject_id));
--   Alles staat er nog; de laatste twee krijgen de derde route erachter.
--   In de eerste drie staat er een veld achter: `id`, `schrijver` en `van_mij` in de lezer, `soort` in de melding.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Security-review van QS8-935, bevinding M1: een beheerder schrijft vrije tekst die elk lid ziet, `meld()` kent
-- alleen een persoon en een chatbericht, en de banner noemt niet wie de tekst schreef. Besluiten van Quinten,
-- 23-12-2026: de banner zegt "Geschreven door {naam}"; de melding bewaart een kopie van de afspraak; bij
-- accountverwijdering van de schrijver gaat de tekst mee, datums en uitslag blijven; dezelfde vijf redenen.
--
-- ⚠️ **Domeinregel 7.** `group_events` noemt de starter al, als uuid. De naam komt erbij, en het is de naam van nu:
--    na vertrek uit de groep volgt hij een latere naamswijziging, tot de laatste dag van de uitdaging.
--    Een melding is voor niemand zichtbaar behalve de beoordelaar (0297), en die kan sinds sectie 6 ook de
--    platformbeheerder zijn.
--
-- ---------------------------------------------------------------------------
-- 1. Wie de uitdaging startte
-- ---------------------------------------------------------------------------

alter table public.group_challenges
  add column if not exists started_by uuid references public.profiles (id) on delete set null;

create index if not exists group_challenges_schrijver_idx on public.group_challenges (started_by);

comment on column public.group_challenges.started_by is
  'Wie de uitdaging startte en dus de afspraak schreef (QS8-948). Gevuld door een trigger, niet door een client.';

-- ⚠️ Een trigger en geen regel in `start_groepsuitdaging()`: dan hoeft dat lichaam niet gekopieerd te worden en kan
--    geen latere herdefinitie de schrijver vergeten.
create or replace function public.zet_uitdagingsschrijver()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  new.started_by := coalesce(new.started_by, (select auth.uid()));
  return new;
end;
$function$;

revoke all on function public.zet_uitdagingsschrijver() from public, anon, authenticated;

drop trigger if exists group_challenges_schrijver on public.group_challenges;
create trigger group_challenges_schrijver
  before insert on public.group_challenges
  for each row execute function public.zet_uitdagingsschrijver();

-- Rijen van vóór deze migratie: het spoor weet wie het was.
update public.group_challenges c
   set started_by = e.actor_id
  from public.group_events e
 where c.started_by is null
   and e.group_id = c.group_id
   and e.event_type = 'challenge_started'
   and e.new_value ->> 'uitdaging' = c.id::text
   and e.actor_id is not null;

-- ---------------------------------------------------------------------------
-- 2. Wie zijn account opzegt, neemt zijn afspraak mee
-- ---------------------------------------------------------------------------
--
-- ⚠️ `before delete` op `profiles`: op dat moment staat `started_by` nog, want de `set null` van de foreign key komt
--    erna. Aan de tabel en niet aan `verwijder_mijn_account()`, zodat elke route hem raakt. De datums en de uitslag
--    blijven: die zijn van de groep. Een melding over de schrijver verdwijnt met zijn profiel (`reports.subject_id`
--    cascade), dus er blijft geen kopie achter.
create or replace function public.wis_afspraak_bij_vertrek()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  -- ⚠️ Eerst de groep, dan de uitdaging: dezelfde volgorde als `stop_groepsuitdaging()`. Andersom is een deadlock
  --    zodra een beheerder stopt terwijl de schrijver zijn account verwijdert (security-review QS8-948, M1).
  perform 1 from public.groups g
    where g.id in (select c.group_id from public.group_challenges c where c.started_by = old.id)
    order by g.id
    for no key update;
  update public.group_challenges set regels = null where started_by = old.id and regels is not null;
  return old;
end;
$function$;

revoke all on function public.wis_afspraak_bij_vertrek() from public, anon, authenticated;

drop trigger if exists profiles_wist_uitdagingsafspraak on public.profiles;
create trigger profiles_wist_uitdagingsafspraak
  before delete on public.profiles
  for each row execute function public.wis_afspraak_bij_vertrek();

-- ---------------------------------------------------------------------------
-- 3. De soort melding
-- ---------------------------------------------------------------------------
--
-- ⚠️ `lid` dekt ook een gemeld chatbericht: dat is te zien aan `message_id` en was al zo. Alleen de afspraak heeft
--    geen eigen verwijzing, want de rij kan weg zijn als de beoordelaar kijkt.
alter table public.reports add column if not exists soort text not null default 'lid';
alter table public.reports drop constraint if exists reports_soort_geldig;
alter table public.reports add constraint reports_soort_geldig check (soort in ('lid', 'uitdaging'));

-- ---------------------------------------------------------------------------
-- 4. Melden
-- ---------------------------------------------------------------------------
--
-- ⚠️ **De aanroeper zegt niet wie hij meldt en niet wat er stond**: schrijver en tekst komen uit de rij. Hij noemt
--    wel welke uitdaging hij zag (`groepsuitdaging()` geeft de id), zodat een stop-en-start tussendoor geen andere
--    tekst onder zijn melding schuift.
create or replace function public.meld_uitdaging(
  p_group_id     uuid,
  p_uitdaging_id uuid,
  p_reden        text default 'other',
  p_toelichting  text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $function$
declare
  v_tekst     text;
  v_schrijver uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Niet ingelogd';
  end if;

  if meldingen_over() <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  if not lid_van_levende_groep(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  select c.regels, c.started_by into v_tekst, v_schrijver
    from group_challenges c
   where c.id = p_uitdaging_id
     and c.group_id = p_group_id
     and c.ends_on >= groepsdatum(p_group_id)
     and c.regels is not null;

  if v_tekst is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_challenge');
  end if;
  if v_schrijver is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_subject');
  end if;
  if v_schrijver = (select auth.uid()) then
    return jsonb_build_object('ok', false, 'reason', 'self');
  end if;

  insert into reports (reporter_id, subject_id, group_id, bericht_kopie, reden, toelichting, soort)
  values (
    (select auth.uid()),
    v_schrijver,
    p_group_id,
    left(v_tekst, 1000),
    coalesce(p_reden, 'other'),
    nullif(btrim(coalesce(p_toelichting, '')), ''),
    'uitdaging'
  );

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.meld_uitdaging(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.meld_uitdaging(uuid, uuid, text, text) to authenticated;

comment on function public.meld_uitdaging(uuid, uuid, text, text) is
  'Meld de afspraak van een lopende of geplande uitdaging (QS8-948). De melding gaat over de schrijver en draagt een '
  'kopie van de tekst. Alleen een lid van een levende groep, nooit jezelf, met dezelfde dagrem als meld().';

-- ---------------------------------------------------------------------------
-- 5. De lezer van de banner: met id, schrijver en "is het van mij"
-- ---------------------------------------------------------------------------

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
              and (l.linked_at at time zone g.tz)::date <= w.cycle_start_date + 6),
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

revoke all on function public.groepsuitdaging(uuid) from public, anon, authenticated;
grant execute on function public.groepsuitdaging(uuid) to authenticated;

comment on function public.groepsuitdaging(uuid) is
  'De lopende of geplande uitdaging van een groep en de laatst afgelopen (QS8-935), voor een lid van een levende groep. '
  'De enige naam is die van de schrijver van de afspraak (0398); geen tussenstand en geen doelaantal. De uitslag is een '
  'groepstotaal dat veertien dagen na de laatste dag eenmalig vastgelegd wordt. Alle anderen krijgen hetzelfde lege antwoord.';

comment on table public.group_challenges is
  'Een uitdaging die een beheerder voor zijn groep start (QS8-935). Geen enkele client leest of schrijft hier: de weg '
  'erin is start_groepsuitdaging() en stop_groepsuitdaging(), de weg eruit groepsuitdaging(). Wie hem startte staat '
  'in started_by (0398) en in group_events.';

-- ---------------------------------------------------------------------------
-- 6. De derde route: niemand in de groep behalve de melder (besluit Quinten, 23-12-2026)
-- ---------------------------------------------------------------------------
--
-- ⚠️ Meldt de enige andere beheerder de afspraak, dan las tot nu toe alleen de melder zijn eigen melding, terwijl het
--    scherm "gaat naar een andere beheerder" zegt. Zo'n melding gaat daarom ook naar de platformbeheerder.
--    **Alleen voor `soort = 'uitdaging'`**: meldingen over een lid of een bericht houden de twee routes van 0297, en
--    met een derde beheerder kijkt de platformbeheerder niet mee (de les van K2).
create or replace function public.mag_melding_als_afspraak(
  p_group_id uuid, p_soort text, p_subject_id uuid, p_reporter_id uuid
)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select p_soort = 'uitdaging'
     and public.is_platform_beheerder()
     and not exists (
       select 1 from public.group_members m2
        where m2.group_id = p_group_id and m2.role = 'admin' and m2.status <> 'inactive'
          and m2.user_id not in (p_subject_id, p_reporter_id)
     );
$function$;

revoke all on function public.mag_melding_als_afspraak(uuid, text, uuid, uuid) from public, anon, authenticated;

comment on function public.mag_melding_als_afspraak(uuid, text, uuid, uuid) is
  'Route (c): platformbeheerder, een melding over een afspraak die niemand in de groep behalve de melder kan '
  'beoordelen — QS8-948, 0398.';

-- ---------------------------------------------------------------------------
-- 7. De beoordelaar ziet de soort
-- ---------------------------------------------------------------------------
--
-- ⚠️ Een `drop` omdat het teruggegeven type verandert. Het lichaam is dat van 0297, plus `r.soort`.
drop function if exists public.openstaande_meldingen(integer, timestamptz, uuid);

create or replace function public.openstaande_meldingen(
  p_limit  integer     default 20,
  p_na_at  timestamptz default null,
  p_na_id  uuid        default null
)
returns table (
  id                        uuid,
  group_id                  uuid,
  groepsnaam                text,
  subject_id                uuid,
  onderwerp_naam            text,
  reden                     text,
  toelichting               text,
  bericht_kopie             text,
  status                    text,
  created_at                timestamptz,
  meldingen_over_onderwerp  integer,
  via_escalatie             boolean,
  soort                     text
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  -- ⚠️ **M3 — de voorpoort, en die staat er om onwrikbare regel 12.** Het filter
  --    eronder is een functieaanroep per rij en dus niet te indexeren; voor de
  --    gebruiker die geen beheerder is en nergens escaleert, raakte de scan élke
  --    open melding op het platform aan. 📏 Gemeten bij 5000 open meldingen:
  --    `Rows Removed by Filter: 5000`, 58 ms, nul rijen — bij élk profielbezoek,
  --    want de ingangskaart vraagt er één op. Deze conjunct is een scalaire
  --    subquery, dus Postgres rekent hem één keer uit en slaat de scan over.
  select r.id,
         r.group_id,
         g.name,
         r.subject_id,
         p.display_name,
         r.reden,
         r.toelichting,
         r.bericht_kopie,
         r.status,
         r.created_at,
         -- ⚠️ **M2 — `distinct` op de melder.** De kop van 0296 legt dit getal
         --    uit als *"vijf mensen melden dezelfde persoon"*, en dat is precies
         --    wat `count(*)` niet meet: 📏 één melder haalde er met het
         --    dagquotum van `meldingen_over()` twintig, en het scherm toonde
         --    "20 meldingen over deze persoon" zonder dat er een manier was om
         --    te zien dat het één iemand was — `reporter_id` is er immers met
         --    opzet uit.
         (select count(distinct a.reporter_id)::integer
            from public.reports a
           where a.group_id = r.group_id
             and a.subject_id = r.subject_id
             and a.status = 'open'
             -- ⚠️ Alleen wat deze lezer zelf mag zien: anders verraadt het getal via route (c) hoeveel andere
             --    klachten er lopen die de groep zelf afhandelt (security-review QS8-948).
             and (public.mag_melding_als_beheerder(a.group_id)
                  or public.mag_melding_als_escalatie(a.group_id, a.subject_id)
                  or public.mag_melding_als_afspraak(a.group_id, a.soort, a.subject_id, a.reporter_id))),
         not public.mag_melding_als_beheerder(r.group_id),
         r.soort
  from public.reports r
       join public.groups   g on g.id = r.group_id
       join public.profiles p on p.id = r.subject_id
  where r.status = 'open'
    and (select public.moderatiepoort())
    -- ⚠️ **K1 — één conjunct over béide routes.** Hij stond alleen in route (a),
    --    en route (b) vuurt juist wanneer het onderwerp beheerder is. Wie het
    --    onderwerp is, beoordeelt niet.
    and r.subject_id <> (select auth.uid())
    and (public.mag_melding_als_beheerder(r.group_id)
         or public.mag_melding_als_escalatie(r.group_id, r.subject_id)
         or public.mag_melding_als_afspraak(r.group_id, r.soort, r.subject_id, r.reporter_id))
    -- ⚠️ De cursor, en beide helften of geen van beide — zelfde vorm als
    --    `openstaande_beoordelingen()` (0125).
    and (p_na_at is null or p_na_id is null
         or (r.created_at, r.id) < (p_na_at, p_na_id))
  order by r.created_at desc, r.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
$function$;

revoke all on function public.openstaande_meldingen(integer, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.openstaande_meldingen(integer, timestamptz, uuid) to authenticated;

comment on function public.openstaande_meldingen(integer, timestamptz, uuid) is
  'Openstaande meldingen voor de groepsbeheerder, plus de gevallen die de groep zelf niet kán afhandelen voor de '
  'platformbeheerder — QS8-586, versmald in 0297, met de soort sinds 0398. Zonder reporter_id, en nooit over jezelf.';

-- ---------------------------------------------------------------------------
-- 8. De afhandeling kent dezelfde derde route
-- ---------------------------------------------------------------------------
--
-- Het lichaam is dat van 0297, met één tak erbij.
create or replace function public.handel_melding_af(
  p_report_id uuid,
  p_status    text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_mij uuid := (select auth.uid());
  v_rij public.reports;
  v_mag boolean;
begin
  if v_mij is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;

  -- ⚠️ `not_allowed` en niet `not_found` voor een bestaande rij die je niet mag
  --    zien: anders is deze RPC een orakel dat vertelt of een melding-id bestaat.
  if p_status is null or p_status not in ('reviewed', 'dismissed') then
    return jsonb_build_object('ok', false, 'reason', 'status_invalid');
  end if;

  select * into v_rij from public.reports where id = p_report_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;

  -- ⚠️ **Dezelfde twee takken als de lezer, uit dezelfde twee functies.** Ze
  --    stonden in 0296 twee keer uitgeschreven, en dat is precies hoe ze uit
  --    elkaar gaan lopen: de lezer en de afhandeling moeten het altijd eens zijn
  --    over wie mag. Nu is er één plek per tak.
  v_mag := v_rij.subject_id <> v_mij
       and (public.mag_melding_als_beheerder(v_rij.group_id)
            or public.mag_melding_als_escalatie(v_rij.group_id, v_rij.subject_id)
            or public.mag_melding_als_afspraak(v_rij.group_id, v_rij.soort, v_rij.subject_id, v_rij.reporter_id));

  if not v_mag then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;

  -- ⚠️ Alleen een openstaande melding is af te handelen. Zonder deze poort kan
  --    een tweede beheerder een oordeel van de eerste overschrijven, en dan is
  --    `afgehandeld_door` niet meer wie het besloot. De `for update` hierboven
  --    draagt de gelijktijdige variant; deze `if` de sequentiële.
  if v_rij.status <> 'open' then
    return jsonb_build_object('ok', false, 'reason', 'already_handled');
  end if;

  update public.reports
     set status           = p_status,
         afgehandeld_door = v_mij,
         afgehandeld_op   = now()
   where id = p_report_id;

  return jsonb_build_object('ok', true);
end;
$function$;

comment on function public.handel_melding_af(uuid, text) is
  'De enige weg naar een andere meldingsstatus; legt vast wie het besloot en '
  'wanneer — QS8-586, versmald in 0297, met de derde route sinds 0398. Nooit over jezelf.';

revoke all on function public.handel_melding_af(uuid, text) from public, anon, authenticated;
grant execute on function public.handel_melding_af(uuid, text) to authenticated;
