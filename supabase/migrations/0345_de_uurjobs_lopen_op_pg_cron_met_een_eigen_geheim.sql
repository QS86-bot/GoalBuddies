-- 0345_de_uurjobs_lopen_op_pg_cron_met_een_eigen_geheim.sql — `pg_cron` roept de
-- rollover en de notificaties elk uur aan via `pg_net`, met een eigen cron-geheim
-- en niet met de service-role-key, en houdt een logboek bij dat runs per venster
-- telt (QS8-835).
--
-- ROLLBACK-PAD (geen gebruikersgegevens; het logboek is alleen een hartslag):
--   select cron.unschedule('uurjob-rollover');
--   select cron.unschedule('uurjob-notificaties');
--   drop function if exists public.uurjob_hartslag(integer);
--   drop function if exists public.roep_uurjob_aan(text);
--   drop function if exists public.oogst_uurjob_antwoorden();
--   drop function if exists public.neem_uurjob_slot(text);
--   drop table if exists public.uurjob_slot;
--   drop table if exists public.uurjob_aanroepen;
--   De extensies pg_cron en pg_net blijven staan: `drop extension pg_cron` wist
--   ook `cron.job_run_details`, en dat is de enige geschiedenis van wat er liep.
--   De drie Vault-geheimen (uurjobs_project_url, uurjobs_anon_key,
--   uurjobs_cron_geheim) haalt Quinten met de hand weg, en `CRON_SECRET` als
--   Edge-secret ook. Het reservenet (GitHub, elke zes uur) draait daarna door.
--
--   ⚠️ Terugdraaien zet de uurjobs terug op wat QS8-835 mat: ~14 runs per week
--      in plaats van 168, met gaten tot 26,5 uur.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 **Gemeten in QS8-835 (06-12-2026) met de runlijst van GitHub.** In zeven
--    dagen liepen `rollover.yml` (:00), `notificaties.yml` (:30),
--    `advisories.yml` (:31) en `uurjobs.yml` (:47) elk 14 à 15 keer, waar ~168
--    gevraagd is. Het grootste gat was 26,5 uur. De minuut maakt dus niet uit.
--    Het ritme zakt al zestien weken: van 101 runs per week (wk 34) naar 13
--    (wk 49). Elke run die wél startte, was `success`. Runs vallen weg; er
--    mislukt niets.
--
-- **Besluit van Quinten (06-12-2026, 18:25 UTC, optie B2 + D):** `pg_cron` met een
-- eigen, smal cron-geheim, en de GitHub-planning blijft als reservenet elke zes
-- uur. Dat draait zijn besluit van 19-08-2026 om (de Edge Function vanuit GitHub
-- aanroepen), maar niet de reden ervan: de service-role-key komt niet in de
-- database. Uitleg in
-- `docs/decisions/2026-12-06-de-uurjobs-lopen-op-pg-cron-met-een-eigen-geheim.md`.
--
-- ⚠️⚠️ **Wat er in de database komt, en wat niet.** In Vault staan drie dingen:
--    de project-URL, de anon-key (openbaar, alleen nodig omdat `verify_jwt` een
--    geldig JWT wil zien) en het cron-geheim. Dat laatste opent bij de drie jobs
--    alleen het starten van een idempotente run (`src/shared/aanroeper`). De
--    service-role-key staat er niet in en komt er niet in.
--
-- ⚠️ **Op een database zonder `pg_cron`, `pg_net` of Vault is dit een no-op op de
--    extensies en de planning.** CI bouwt het schema op een kale Postgres 16
--    (`scripts/schema-opbouwen.sh`); daar bestaan ze niet. De tabel en de
--    functies komen er wél, zodat de RLS- en grantcontroles ze zien. De
--    plpgsql-lichamen verwijzen pas bij het uitvoeren naar `net` en `vault`.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. De extensies, alleen waar het platform ze levert
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end
$$;

-- ⚠️⚠️ **`pg_net` hoort niet bij `anon` of `authenticated`** (security-review
--    QS8-835, punt 1 en 2). Supabase deelt bij het aanzetten van `pg_net` via een
--    event-trigger (`extensions.grant_pg_net_access`) `usage` op schema `net` en
--    `execute` op `net.http_get`/`net.http_post` uit aan `anon` en
--    `authenticated`. Vandaag is `net` niet via PostgREST bereikbaar, maar de
--    eerste definer-functie of view die `net` raakt, maakt er een SSRF-primitief
--    van voor elke ingelogde gebruiker. En `net.http_request_queue` draagt het
--    cron-geheim in zijn headers tot de worker de rij verwerkt. Alleen `postgres`
--    (en `service_role`, die toch alles mag) houdt het.
--
--    ⚠️ Of de trigger deze rechten op productie echt uitdeelt, is een aanname
--       (niet gemeten vóór de uitrol). De revoke is in beide gevallen juist; de
--       meting staat in de stappenlijst (`docs/DEPLOY.md`, QS8-835).
do $$
begin
  if to_regnamespace('net') is not null then
    revoke usage on schema net from anon, authenticated;
    revoke all on all functions in schema net from anon, authenticated;
    revoke all on all tables in schema net from anon, authenticated;
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. Het logboek: één rij per aanroep, met het antwoord erbij
-- ---------------------------------------------------------------------------
-- ⚠️ **Waarom een eigen tabel en niet alleen `net._http_response`.** Die bewaart
--    een antwoord zes uur, is unlogged (na een crash leeg) en weet niet welke job
--    het was. De controle telt runs over 24 uur, dus het antwoord moet ergens
--    blijven staan. `oogst_uurjob_antwoorden()` neemt het over zolang het er is.
create table if not exists public.uurjob_aanroepen (
  id             bigint generated always as identity primary key,
  job            text        not null,
  request_id     bigint      not null,
  aangevraagd_op timestamptz not null default now(),
  status_code    integer,
  geslaagd       boolean,
  fout           text,
  beantwoord_op  timestamptz,
  constraint uurjob_aanroepen_job_bekend check (job in ('rollover', 'notificaties')),
  constraint uurjob_aanroepen_request_uniek unique (request_id),
  constraint uurjob_aanroepen_fout_kort check (fout is null or char_length(fout) <= 500),
  constraint uurjob_aanroepen_antwoord_compleet check ((beantwoord_op is null) = (geslaagd is null))
);

comment on table public.uurjob_aanroepen is
  'Hartslag van de uurjobs (QS8-835): elke aanroep door pg_cron, met het antwoord van de Edge Function. Geen gebruikersgegevens.';

create index if not exists uurjob_aanroepen_job_tijd on public.uurjob_aanroepen (job, aangevraagd_op desc);
create index if not exists uurjob_aanroepen_tijd on public.uurjob_aanroepen (aangevraagd_op);
create index if not exists uurjob_aanroepen_open on public.uurjob_aanroepen (request_id) where beantwoord_op is null;

alter table public.uurjob_aanroepen enable row level security;

-- ⚠️ Niemand behalve de definer-functies hieronder. Ook geen leesrecht: hoe vaak
--    een job liep is geen gegeven voor een gebruiker, en de hartslag loopt via
--    `uurjob_hartslag()` voor `service_role`.
revoke all on table public.uurjob_aanroepen from public, anon, authenticated;
-- ⚠️ De sequence van de identiteitskolom erft dezelfde default privileges
--    (`groepskolommen:controle` vond hem).
revoke all on sequence public.uurjob_aanroepen_id_seq from public, anon, authenticated;

drop policy if exists uurjob_aanroepen_select on public.uurjob_aanroepen;
create policy uurjob_aanroepen_select on public.uurjob_aanroepen
  for select to authenticated using (false);
drop policy if exists uurjob_aanroepen_insert on public.uurjob_aanroepen;
create policy uurjob_aanroepen_insert on public.uurjob_aanroepen
  for insert to authenticated with check (false);
drop policy if exists uurjob_aanroepen_update on public.uurjob_aanroepen;
create policy uurjob_aanroepen_update on public.uurjob_aanroepen
  for update to authenticated using (false) with check (false);
drop policy if exists uurjob_aanroepen_delete on public.uurjob_aanroepen;
create policy uurjob_aanroepen_delete on public.uurjob_aanroepen
  for delete to authenticated using (false);

-- ---------------------------------------------------------------------------
-- 3. De antwoorden overnemen uit `net._http_response`
-- ---------------------------------------------------------------------------
-- ⚠️ **Geslaagd betekent hetzelfde als een groene GitHub-run.** HTTP 200, een
--    body met `"ok":true`, en geen `"volledig":false` (QS8-685 en QS8-688). Een
--    functie die netjes antwoordt maar niet aan alle profielen toekwam, telt dus
--    niet als geslaagd.
--
-- ⚠️ **Niet op `timed_out` leunen.** Volgens `supabase/pg_net` issue #180 blijft
--    die kolom in sommige versies NULL en staat een timeout alleen in
--    `error_msg`. Een antwoord zonder 200 is hier gewoon niet geslaagd, met de
--    reden uit `error_msg` of de status.
--
-- ⚠️ Een aanroep die na zes uur nog geen antwoord heeft, is verloren:
--    `net._http_response` bewaart het niet langer. Die telt als mislukt.
create or replace function public.oogst_uurjob_antwoorden()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_aantal integer := 0;
begin
  if to_regclass('net._http_response') is not null then
    update public.uurjob_aanroepen a
       set status_code   = r.status_code,
           geslaagd      = coalesce(r.status_code = 200
                                    and r.content like '%"ok":true%'
                                    and r.content not like '%"volledig":false%', false),
           fout          = left(coalesce(r.error_msg,
                                         case when r.status_code is distinct from 200
                                              then 'HTTP ' || coalesce(r.status_code::text, '?') end), 500),
           beantwoord_op = r.created
      from net._http_response r
     where r.id = a.request_id
       and a.beantwoord_op is null;
    get diagnostics v_aantal = row_count;
  end if;

  update public.uurjob_aanroepen
     set geslaagd = false, fout = 'geen antwoord binnen 6 uur', beantwoord_op = now()
   where beantwoord_op is null
     and aangevraagd_op < now() - interval '6 hours';

  -- Dertig dagen is ruim genoeg voor elk venster dat de controle vraagt.
  delete from public.uurjob_aanroepen where aangevraagd_op < now() - interval '30 days';

  return v_aantal;
end;
$$;

-- ⚠️ Ook niet voor `service_role`: hij wordt alleen binnen de twee definer-functies
--    hieronder aangeroepen. Een geërfd recht is niet besloten (CLAUDE.md regel 4).
revoke all on function public.oogst_uurjob_antwoorden() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Eén job aanroepen — wat `pg_cron` elk uur doet
-- ---------------------------------------------------------------------------
-- ⚠️⚠️ **`timeout_milliseconds := 240000`, en de standaard is 2000.** 📏 De
--    rollover deed ≈ 121 s over 262 profielen (QS8-685). Met de standaard van
--    `pg_net` haakt de client na twee seconden af. 240 s ligt boven de wandklok
--    van de functie (150 s op de gratis tier, 📏 afgekapt na 162 en 192 s), dus
--    `pg_net` geeft nooit eerder op dan het platform. Zelfde getal en zelfde
--    reden als `--max-time 240` in `rollover.yml`.
--
-- ⚠️ **Een ontbrekend geheim is een fout, geen stille overslag.** Dan faalt de
--    cron-run (zichtbaar in `cron.job_run_details`), komt er geen rij in het
--    logboek, en wordt `uurjobs:controle` rood op te weinig runs.
--
-- ⚠️ De foutmelding noemt de namen van de geheimen, nooit hun waarde.
create or replace function public.roep_uurjob_aan(p_job text)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_url    text;
  v_anon   text;
  v_geheim text;
  v_id     bigint;
begin
  if p_job is null or p_job not in ('rollover', 'notificaties') then
    raise exception 'onbekende uurjob: %', p_job using errcode = '22023';
  end if;

  perform public.oogst_uurjob_antwoorden();

  select s.decrypted_secret into v_url    from vault.decrypted_secrets s where s.name = 'uurjobs_project_url';
  select s.decrypted_secret into v_anon   from vault.decrypted_secrets s where s.name = 'uurjobs_anon_key';
  select s.decrypted_secret into v_geheim from vault.decrypted_secrets s where s.name = 'uurjobs_cron_geheim';

  if v_url is null or v_anon is null or v_geheim is null then
    raise exception 'uurjob %: een Vault-geheim ontbreekt (uurjobs_project_url, uurjobs_anon_key of uurjobs_cron_geheim)', p_job
      using errcode = '55000';
  end if;
  -- ⚠️ Alleen dit project. Het cron-geheim gaat nooit naar een andere host, ook
  --    niet naar een ander Supabase-project, als iemand de URL in Vault verkeerd
  --    zet (security-review QS8-835, punt 6). `pg_cron` draait alleen op productie.
  if v_url is distinct from 'https://wehgocadxehottiiyvsc.supabase.co' then
    raise exception 'uurjob %: uurjobs_project_url is niet https://wehgocadxehottiiyvsc.supabase.co', p_job using errcode = '22023';
  end if;

  select net.http_post(
           url                  := v_url || '/functions/v1/' || p_job,
           body                 := '{}'::jsonb,
           headers              := jsonb_build_object(
                                     'Content-Type', 'application/json',
                                     'Authorization', 'Bearer ' || v_anon,
                                     'x-cron-geheim', v_geheim),
           timeout_milliseconds := 240000)
    into v_id;

  insert into public.uurjob_aanroepen (job, request_id) values (p_job, v_id);
  return v_id;
end;
$$;

-- ⚠️ Niemand behalve de eigenaar (`postgres`, waaronder `pg_cron` draait). Ook geen
--    `service_role`: een job starten loopt via de planning of via GitHub, niet via
--    PostgREST.
revoke all on function public.roep_uurjob_aan(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. De hartslag: runs per job in een venster
-- ---------------------------------------------------------------------------
-- ⚠️ **Een aantal per venster, niet alleen de leeftijd van de laatste run.** Dat
--    is de les van QS8-835: de oude controle keek alleen of de laatste run
--    hooguit 12 uur oud was, en bleef groen bij gaten van 26 uur.
--    `npm run uurjobs:controle` vraagt dit voor 24 uur en legt de grens.
create or replace function public.uurjob_hartslag(p_uren integer default 24)
returns table (
  job              text,
  aangevraagd      integer,
  geslaagd         integer,
  mislukt          integer,
  open             integer,
  laatste_geslaagd timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_uren is null or p_uren < 1 or p_uren > 720 then
    raise exception 'p_uren moet tussen 1 en 720 liggen' using errcode = '22023';
  end if;

  perform public.oogst_uurjob_antwoorden();

  return query
    select j.job,
           count(a.id)::integer,
           (count(a.id) filter (where a.geslaagd))::integer,
           (count(a.id) filter (where not a.geslaagd))::integer,
           (count(a.id) filter (where a.beantwoord_op is null))::integer,
           max(a.aangevraagd_op) filter (where a.geslaagd)
      from (values ('notificaties'), ('rollover')) as j(job)
      left join public.uurjob_aanroepen a
             on a.job = j.job
            and a.aangevraagd_op > now() - make_interval(hours => p_uren)
     group by j.job
     order by j.job;
end;
$$;

revoke all on function public.uurjob_hartslag(integer) from public, anon, authenticated;
grant execute on function public.uurjob_hartslag(integer) to service_role;

-- ---------------------------------------------------------------------------
-- 5b. Eén run per job tegelijk
-- ---------------------------------------------------------------------------
-- ⚠️⚠️ **Parallelle runs zijn nieuw met deze migratie** (security-review QS8-835,
--    punt 3). Tot nu toe serialiseerde `concurrency:` in de workflow elke run. Nu
--    vuren `pg_cron` en het reservenet van GitHub los van elkaar, en wie het
--    cron-geheim heeft kan er willekeurig veel naast elkaar starten. De punten en
--    de meldingen zijn daartegen bestand (unieke indexen); van een paar andere
--    stappen (systeemberichten, weekplanstappen, seizoensrecaps) is dat niet
--    nagelopen. Dit slot maakt de vraag overbodig.
--
-- ⚠️ **Een huurtermijn en geen advisory lock.** Een Edge Function praat via
--    PostgREST, en elk verzoek is een eigen transactie op een verbinding uit de
--    pool: een sessieslot zou niet blijven hangen waar het hoort. De termijn
--    (300 s) ligt boven de langste wandklok die de functie haalt (📏 192 s), dus
--    een run die halverwege wordt afgekapt, houdt het slot niet langer vast dan
--    nodig. Vrijgeven is niet nodig: de volgende geplande run komt pas over een
--    uur.
create table if not exists public.uurjob_slot (
  job       text        primary key,
  bezet_tot timestamptz not null,
  constraint uurjob_slot_job_bekend check (job in ('rollover', 'notificaties'))
);

comment on table public.uurjob_slot is
  'Eén run per uurjob tegelijk (QS8-835): een huurtermijn die neem_uurjob_slot() zet. Geen gebruikersgegevens.';

alter table public.uurjob_slot enable row level security;
revoke all on table public.uurjob_slot from public, anon, authenticated;

drop policy if exists uurjob_slot_select on public.uurjob_slot;
create policy uurjob_slot_select on public.uurjob_slot
  for select to authenticated using (false);
drop policy if exists uurjob_slot_insert on public.uurjob_slot;
create policy uurjob_slot_insert on public.uurjob_slot
  for insert to authenticated with check (false);
drop policy if exists uurjob_slot_update on public.uurjob_slot;
create policy uurjob_slot_update on public.uurjob_slot
  for update to authenticated using (false) with check (false);
drop policy if exists uurjob_slot_delete on public.uurjob_slot;
create policy uurjob_slot_delete on public.uurjob_slot
  for delete to authenticated using (false);

-- Waar als het slot vrij was en nu van de aanroeper is; onwaar als er al een run loopt.
-- ⚠️ `on conflict … do update … where` neemt een rijslot: twee gelijktijdige
--    aanroepen kunnen niet allebei `true` krijgen.
create or replace function public.neem_uurjob_slot(p_job text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_genomen boolean;
begin
  if p_job is null or p_job not in ('rollover', 'notificaties') then
    raise exception 'onbekende uurjob: %', p_job using errcode = '22023';
  end if;

  insert into public.uurjob_slot as s (job, bezet_tot)
  values (p_job, now() + interval '300 seconds')
  on conflict (job) do update
     set bezet_tot = excluded.bezet_tot
   where s.bezet_tot < now()
  returning true into v_genomen;

  return coalesce(v_genomen, false);
end;
$$;

revoke all on function public.neem_uurjob_slot(text) from public, anon, authenticated;
grant execute on function public.neem_uurjob_slot(text) to service_role;

-- ---------------------------------------------------------------------------
-- 6. De planning
-- ---------------------------------------------------------------------------
-- ⚠️ Op :00 en :30, zoals de workflows: de rollover en de meldingen lopen niet
--    tegelijk over dezelfde profielen (zie `notificaties.yml`).
--
-- ⚠️ `cron.schedule()` met een naam werkt een bestaande job bij en maakt geen
--    tweede. Dat maakt dit blok idempotent.
--
-- ⚠️ `koppelen` staat hier niet in. Die Edge Function staat niet op productie
--    (besluit QS8-641); hem inplannen is een eigen migratie, samen met de CHECK
--    `uurjob_aanroepen_job_bekend` en de lijst in `roep_uurjob_aan()`.
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('uurjob-rollover', '0 * * * *', $c$select public.roep_uurjob_aan('rollover')$c$);
    perform cron.schedule('uurjob-notificaties', '30 * * * *', $c$select public.roep_uurjob_aan('notificaties')$c$);
  end if;
end
$$;
