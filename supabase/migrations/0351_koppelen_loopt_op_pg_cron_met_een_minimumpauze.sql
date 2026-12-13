-- 0351_koppelen_loopt_op_pg_cron_met_een_minimumpauze.sql — `pg_cron` roept ook de
-- koppelpas elk uur aan (op :45), met hetzelfde cron-geheim als 0345, en het slot
-- van `koppelen` is een minimumpauze van 50 minuten in plaats van 300 s (QS8-839).
--
-- ROLLBACK-PAD (geen gebruikersgegevens; logboek en slot zijn alleen een hartslag):
--   ⚠️⚠️ EERST de vorige versie van `koppelen` opnieuw deployen (zonder slot en
--   zonder `CRON_SECRET`), pas DAN de SQL hieronder. Na de SQL kent het slot van
--   0349 'koppelen' niet meer (22023), en de functie van 0351 ziet dat als een
--   fout: elke run, ook die van het reservenet, krijgt dan 503 en de wachtrij
--   loopt niet meer leeg (security-review QS8-839 na de herschrijving, M1).
--   select cron.unschedule('uurjob-koppelen');
--   delete from public.uurjob_aanroepen where job = 'koppelen';
--   delete from public.uurjob_slot where job = 'koppelen';
--   en daarna de objecten hieronder terug naar hun vorige vorm: de twee CHECK's
--   zonder 'koppelen'; `roep_uurjob_aan()` uit 0345; `neem_uurjob_slot()` en
--   `sluit_uurjob_venster()` uit 0349; `uurjob_hartslag()` uit 0350 (allemaal
--   `create or replace`; de handtekeningen en returntypes zijn gelijk gebleven,
--   dus er hoeft niets gedropt te worden).
--   Met de vorige functieversie gedeployd draait het reservenet (`koppelen.yml`)
--   daarna door.
--
--   ⚠️ Terugdraaien zet de koppelpas op het ritme dat QS8-835 voor GitHub mat:
--      ~14 runs per week, met gaten tot 26,5 uur — of, met alleen het reservenet,
--      vier per dag.
--
-- ⚠️ Deze regels van 0345, 0349 en 0350 vallen bewust weg; ze zijn vervangen, niet
--    verloren. De jobfilters krijgen 'koppelen' erbij, de hartslag een derde rij,
--    en de vaste huur van 300 s wordt een termijn per job (`case`, met 300 s voor
--    rollover en notificaties zoals voorheen):
-- laat bewust vallen: if p_job is null or p_job not in ('rollover', 'notificaties') then
-- laat bewust vallen: from (values ('notificaties'), ('rollover')) as j(job)
-- laat bewust vallen: values (p_job, now() + interval '300 seconds', v_venster)
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 **QS8-835 mat dat de GitHub-cron van deze repo ~1 op de 8 geplande runs
--    start**, op elke minuut even slecht (:00, :30, :31, :47). `koppelen.yml`
--    (cron `45 * * * *`, PR #841) zou hetzelfde ritme halen. 0345 zette rollover
--    en notificaties daarom op `pg_cron`; §6 van het beslisdocument van 0345
--    noemde precies deze migratie als wat koppelen nodig heeft.
--
-- ⚠️⚠️ **Gestapeld op 0349 (QS8-846, het uurvenster) en 0350 (QS8-847, de
--    herkansing).** Geschreven als 0346 bovenop 0345; herschreven op 06-12-2026
--    nadat #868 en #869 de slot- en hartslagfuncties veranderden (security-review
--    QS8-847, M1: een herdefinitie vanaf 0345 zette het uurvenster stil terug).
--    De lichamen hieronder zijn gekopieerd van 0349 en 0350, niet van 0345.
--
-- 📏 **Waarom koppelen een minimumpauze krijgt en de andere twee niet.**
--    `vorm_buddygroepen()` (0302) vormt een groep zodra er **drie** verschillende
--    gebruikers in een bak zitten (`having count(distinct q.user_id) >= 3`); hij
--    wacht niet op vijf. Hoe vaak de pas draait, bepaalt dus hoe groot een groep
--    wordt. Bij rollover en notificaties verandert vaker draaien niets aan de
--    uitkomst; hier wel. Het cron-geheim staat in Vault, dus wie het ooit uit de
--    database haalt, kan de pas elke minuut starten — en dan wordt élke groep van
--    onbekenden er een van drie. Het slot van 0345 houdt twee runs **tegelijk**
--    tegen, niet een hoge **frequentie**.
--
-- **Besluit (Orchestrator B, 06-12-2026, conservatief; gaat niet over wat beloofd
-- of in rekening gebracht wordt):** koppelen via hetzelfde `CRON_SECRET`, op :45,
-- met een minimumpauze van 50 minuten. Uitleg in
-- `docs/decisions/2026-12-06-koppelen-loopt-op-pg-cron-met-een-minimumpauze.md`.
--
-- ⚠️⚠️ **De pauze is de huurtermijn van het slot, en geen nieuwe kolom.** Neemt een
--    run het slot van `koppelen`, dan is het 50 minuten bezet; een tweede start
--    daarbinnen krijgt `false` en antwoordt `overgeslagen: te_vroeg`. Dat dekt de
--    gelijktijdigheid van 0345 én de frequentie, met één regel en zonder vorm
--    te veranderen. 50 minuten ligt onder het uur van de planning (`pg_cron` vuurt
--    op de minuut) en ruim boven de wandklok van de functie (📏 192 s).
--
-- ⚠️ **De registers zijn gekopieerd van hun laatste definitie** (0345 voor
--    `roep_uurjob_aan()`, 0349 voor het slot en het venster, 0350 voor de
--    hartslag), en alleen uitgebreid met 'koppelen'. `registerdrift:controle`
--    wordt rood zodra een herdefinitie een rij laat vallen.
--
-- ⚠️⚠️ **Koppelen krijgt het uurvenster én de pauze.** Het venster van 0349 laat
--    hoogstens één volledige run per UTC-uur toe; de huur van 50 minuten houdt
--    twee starts ook over een uurgrens heen 50 minuten uit elkaar (zonder pauze
--    kon een run om :59 en een om :00 allebei). Een koppelpas is altijd volledig
--    als hij slaagt, dus hij sluit het venster na elke geslaagde run.
--
-- ⚠️⚠️ **Koppelen krijgt géén herkansing** (`herkans_uurjob()` kent hem niet).
--    Een herkansing een kwartier later valt binnen de huur van 50 minuten en zou
--    dus altijd een no-op zijn, behalve als de hoofdrun het slot nooit nam. En de
--    wachtrij haalt een gemist uur vanzelf in: `vorm_buddygroepen()` leest wat er
--    wacht, niet wat er in dit uur bijkwam. Dat is anders dan bij de notificaties,
--    waar een melding alleen in het exacte lokale uur gaat. Zonder herkansing
--    staat er geen tweede job om :15 of :00 naast rollover (security-review
--    QS8-847, L4). Zie het beslisdocument, §3.
--
-- ⚠️ **Op een database zonder `pg_cron`, `pg_net` of Vault** (CI, een kale Postgres
--    16) is de planning een no-op; de CHECK's en de functies komen er wél, net als
--    in 0345.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. De twee CHECK's kennen 'koppelen'
-- ---------------------------------------------------------------------------
-- ⚠️ Drop en add in één migratie, met `if exists`: idempotent tegen de vorm van
--    0345 én tegen die van deze migratie. Er staan alleen rijen in met 'rollover'
--    en 'notificaties', dus het toevoegen kan niet op bestaande rijen stuklopen.
alter table public.uurjob_aanroepen drop constraint if exists uurjob_aanroepen_job_bekend;
alter table public.uurjob_aanroepen
  add constraint uurjob_aanroepen_job_bekend check (job in ('rollover', 'notificaties', 'koppelen'));

alter table public.uurjob_slot drop constraint if exists uurjob_slot_job_bekend;
alter table public.uurjob_slot
  add constraint uurjob_slot_job_bekend check (job in ('rollover', 'notificaties', 'koppelen'));

-- ---------------------------------------------------------------------------
-- 2. Eén job aanroepen — lichaam van 0345, lijst met 'koppelen'
-- ---------------------------------------------------------------------------
-- ⚠️ Zelfde timeout (240 s), zelfde Vault-geheimen, zelfde vaste projecthost. De
--    koppelpas is korter dan de rollover, maar één getal voor alle jobs is één
--    getal dat niemand per job hoeft na te rekenen.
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
  if p_job is null or p_job not in ('rollover', 'notificaties', 'koppelen') then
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

-- ⚠️ Herhaald uit 0345 en niet geërfd: `create or replace` houdt de rechten, maar
--    een recht zonder regel in de migratie die de functie het laatst vormt, is
--    niet te lezen zonder de geschiedenis (`tests/rls/functiegrants.test.ts`).
revoke all on function public.roep_uurjob_aan(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. De hartslag — lichaam van 0350 (met `herkansingen`), en een rij voor 'koppelen'
-- ---------------------------------------------------------------------------
-- ⚠️ Een job die in de `values` ontbreekt, krijgt geen rij, en een ontbrekende rij
--    ziet `uurjobs:controle` als "geen hartslag": rood, niet stil groen.
-- ⚠️ `create or replace` kan hier, omdat het returntype gelijk is aan dat van 0350.
--    Tegen 0345 faalt deze definitie luid op dat type, en dat is bedoeld.
create or replace function public.uurjob_hartslag(p_uren integer default 24)
returns table (
  job              text,
  aangevraagd      integer,
  geslaagd         integer,
  mislukt          integer,
  open             integer,
  laatste_geslaagd timestamptz,
  herkansingen     integer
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
           max(a.aangevraagd_op) filter (where a.geslaagd),
           (count(a.id) filter (where a.herkansing))::integer
      from (values ('koppelen'), ('notificaties'), ('rollover')) as j(job)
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
-- 4. Het slot — lichaam van 0349 (het uurvenster), en voor 'koppelen' een huur van 50 minuten
-- ---------------------------------------------------------------------------
-- ⚠️⚠️ **De termijn verschilt per job, en dat is de minimumpauze.** Voor rollover
--    en notificaties blijft het 300 s (0345): een run die halverwege wordt
--    afgekapt, houdt het slot niet langer vast dan nodig. Voor koppelen is het
--    50 minuten: de pas mag niet vaker dan het uur van de planning draaien, wie
--    hem ook aanroept — `pg_cron`, het reservenet van GitHub, een handmatige run,
--    of iemand met een gelekt cron-geheim. Zie de kop van dit bestand.
--
-- ⚠️ Een onbekende job blijft een fout en geen standaardtermijn: een vergeten
--    tak in de `case` mag niet stil 300 s worden voor een job die meer nodig had.
create or replace function public.neem_uurjob_slot(p_job text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_venster timestamptz := date_trunc('hour', now(), 'UTC');
  v_termijn interval;
  v_genomen boolean;
begin
  v_termijn := case p_job
                 when 'rollover'     then interval '300 seconds'
                 when 'notificaties' then interval '300 seconds'
                 when 'koppelen'     then interval '50 minutes'
               end;
  if v_termijn is null then
    raise exception 'onbekende uurjob: %', p_job using errcode = '22023';
  end if;

  insert into public.uurjob_slot as s (job, bezet_tot, venster_lopend)
  values (p_job, now() + v_termijn, v_venster)
  on conflict (job) do update
     set bezet_tot      = excluded.bezet_tot,
         venster_lopend = excluded.venster_lopend
   where s.bezet_tot < now()
     and (s.venster_af is null or s.venster_af < v_venster)
  returning true into v_genomen;

  return coalesce(v_genomen, false);
end;
$$;

revoke all on function public.neem_uurjob_slot(text) from public, anon, authenticated;
grant execute on function public.neem_uurjob_slot(text) to service_role;

-- ---------------------------------------------------------------------------
-- 4b. Het venster sluiten — lichaam van 0349, lijst met 'koppelen'
-- ---------------------------------------------------------------------------
-- ⚠️ Zonder 'koppelen' hier zou de koppelpas het venster nooit kunnen sluiten, en
--    hield alleen de huur van 50 minuten hem tegen.
create or replace function public.sluit_uurjob_venster(p_job text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_gesloten boolean;
begin
  if p_job is null or p_job not in ('rollover', 'notificaties', 'koppelen') then
    raise exception 'onbekende uurjob: %', p_job using errcode = '22023';
  end if;

  update public.uurjob_slot
     set venster_af = venster_lopend
   where job = p_job
     and venster_lopend is not null
     and venster_af is distinct from venster_lopend
  returning true into v_gesloten;

  return coalesce(v_gesloten, false);
end;
$$;

revoke all on function public.sluit_uurjob_venster(text) from public, anon, authenticated;
grant execute on function public.sluit_uurjob_venster(text) to service_role;

-- ---------------------------------------------------------------------------
-- 5. De planning: koppelen op :45
-- ---------------------------------------------------------------------------
-- ⚠️ Op :45, zoals `koppelen.yml` uit #841: rollover op :00 en notificaties op :30.
--    Om :45 staat ook de herkansing van de notificaties (0350), maar die roept
--    alleen aan na een afgekapte hoofdrun (security-review QS8-847, L4).
--    Drie jobs op hetzelfde moment delen dezelfde `max_connections` (60 voor de
--    hele database). Anders dan bij GitHub maakt de minuut bij `pg_cron` wél uit:
--    hij vuurt op de minuut.
--
-- ⚠️ `cron.schedule()` met een naam werkt een bestaande job bij en maakt geen
--    tweede. Dat maakt dit blok idempotent.
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('uurjob-koppelen', '45 * * * *', $c$select public.roep_uurjob_aan('koppelen')$c$);
  end if;
end
$$;
