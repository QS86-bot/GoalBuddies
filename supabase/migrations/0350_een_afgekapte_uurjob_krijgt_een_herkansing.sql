-- 0350_een_afgekapte_uurjob_krijgt_een_herkansing.sql — `pg_cron` plant per job een
-- herkansing een kwartier na de hoofdrun, die alleen de functie aanroept als het uur
-- nog open is (QS8-847).
--
-- ROLLBACK-PAD (geen gebruikersgegevens; logboek en slot zijn alleen een hartslag):
--   select cron.unschedule('uurjob-rollover-herkansing');
--   select cron.unschedule('uurjob-notificaties-herkansing');
--   drop function if exists public.herkans_uurjob(text);
--   drop function if exists public.uurjob_hartslag(integer);
--   -- en `uurjob_hartslag()` opnieuw uit 0345 §5 (zonder de kolom herkansingen),
--   -- met dezelfde revoke en grant; daarna:
--   alter table public.uurjob_aanroepen drop column if exists herkansing;
--   `uurjobs:controle` leest een ontbrekende kolom `herkansingen` als onbekend en
--   niet als nul, dus hij blijft na de rollback werken.
--
-- REGISTERDRIFT: `uurjob_hartslag()` krijgt een laatste kolom erbij. Twee regels van
-- 0345 staan er nog, alleen met een komma erachter; de controle vergelijkt per regel.
--   -- laat bewust vallen: laatste_geslaagd timestamptz
--   -- laat bewust vallen: max(a.aangevraagd_op) filter (where a.geslaagd)
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 **Security-review van QS8-846, bevinding L2.** Sinds 0349 sluit een uurjob zijn
--    UTC-uur alleen na een volledige run; een afgekapte run laat het open voor een
--    herkansing. Maar `pg_cron` riep elke job één keer per uur aan (0345 §6), dus de
--    herkansing kwam alleen van het reservenet van GitHub, en alleen als dat meer dan
--    300 s later viel. Na stap 11 van `docs/DEPLOY.md` §2.10 draait dat elke 6 uur.
--
-- **Besluit Orchestrator B (06-12-2026): bouwen.** Afweging in
-- `docs/decisions/2026-12-06-de-uurjobs-lopen-op-pg-cron-met-een-eigen-geheim.md` §9.
--
-- ---------------------------------------------------------------------------
-- De vorm
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **De herkansing beslist in SQL, niet in de Edge Function.** `herkans_uurjob()`
--    roept de functie alleen aan als het venster van dit uur nog open is en er geen
--    huur loopt. Riep hij altijd aan, dan antwoordde de functie in een gesloten uur
--    `ok:true, overgeslagen:'loopt_al'`, en `oogst_uurjob_antwoorden()` telt dat als
--    geslaagd. Dan zouden 24 hoofdruns en 24 lege herkansingen samen de grens van
--    `uurjobs:controle` (20 per 24 u) halen terwijl er maar tien uren echt gedraaid
--    hebben. Een herkansing die niets hoeft te doen, schrijft nu geen rij.
--
-- ⚠️ **Een geslaagde herkansing kan een kapotte hoofdrun verbergen.** Raakt elke
--    hoofdrun afgekapt en haalt elke herkansing het wel, dan telt de hartslag 24
--    geslaagd. Daarom draagt het logboek `herkansing`, telt de hartslag ze apart, en
--    wordt `uurjobs:controle` rood boven een grens (`MAX_HERKANSINGEN_PER_24U`).
--
-- ⚠️ **Op :15 en :45**, een kwartier na de hoofdrun. Dat ligt ruim na de huur
--    (300 s) en houdt de scheiding van 0345 §6: rollover en notificaties lopen niet
--    tegelijk over dezelfde profielen. De herkansing van de rollover is om :18 klaar
--    (📏 wandklok ≤ 192 s), de notificaties beginnen om :30; die van de notificaties
--    om :48, de rollover om :00. Een melding in het exacte lokale uur haalt :45 nog.
--
-- ⚠️ **Wat een herkansing opnieuw doet, is nagelopen** (QS8-847, op de definities in
--    de database met `pg_get_functiondef`). De profiellus begint op een willekeurige
--    plek en ziet dus ook profielen die de afgekapte run al deed; de stappen erna
--    lopen sowieso opnieuw. Elke stap werkt op toestand en niet op "het is weer een
--    uur": `sluit_verstreken_weken_af` alleen op `todo`/`cancelled` (en `on conflict`
--    op de punten), `maak_straffen_verschuldigd` alleen op `set`,
--    `activeer_weekplanstap` weigert met `al_geactiveerd`, `slaap_stille_groepen`
--    alleen op `active`, `keur_vastgelopen_goedkeuringen_goed` alleen op `pending`,
--    `maak_seizoensrecaps` met `on conflict do nothing` (0158), en de bijlagen alleen
--    wat nog in `storage.objects` staat. De huur sluit een gelijktijdige run uit.
--    De notificaties: `notifications_sent` (unieke indexen per dag en per onderwerp)
--    wordt vóór het versturen geschreven, dus een tweede run verstuurt niets dubbel
--    (`tests/beloftes/notificaties-binnen-de-wandklok.test.ts`, de rem op dubbel
--    versturen; security-review QS8-847, L5).
--
-- ⚠️ **Uitrollen in één transactie** (`psql --single-transaction`): §3 dropt en maakt
--    `uurjob_hartslag()` opnieuw, en daartussen bestaat de RPC anders even niet.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. Het logboek weet of een aanroep een herkansing was
-- ---------------------------------------------------------------------------
alter table public.uurjob_aanroepen add column if not exists herkansing boolean not null default false;

-- ---------------------------------------------------------------------------
-- 2. De herkansing: alleen aanroepen als het uur nog open is
-- ---------------------------------------------------------------------------
-- Geeft het `request_id` als er een aanroep uitging, en `null` als het uur al dicht
-- is of er nog een run loopt.
create or replace function public.herkans_uurjob(p_job text)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id bigint;
begin
  if p_job is null or p_job not in ('rollover', 'notificaties') then
    raise exception 'onbekende uurjob: %', p_job using errcode = '22023';
  end if;

  -- ⚠️ Dezelfde twee toetsen als `neem_uurjob_slot()` (0349), omgekeerd: is het slot
  --    hier niet te nemen, dan zou de functie toch niets doen.
  if exists (
    select 1 from public.uurjob_slot s
     where s.job = p_job
       and (s.bezet_tot >= now() or s.venster_af >= date_trunc('hour', now(), 'UTC'))
  ) then
    return null;
  end if;

  v_id := public.roep_uurjob_aan(p_job);
  update public.uurjob_aanroepen set herkansing = true where request_id = v_id;
  return v_id;
end;
$$;

-- ⚠️ Net als `roep_uurjob_aan()`: alleen de eigenaar (`postgres`, waaronder `pg_cron`
--    draait). Ook geen `service_role`; een job starten loopt via de planning.
revoke all on function public.herkans_uurjob(text) from public, anon, authenticated, service_role;

comment on function public.herkans_uurjob(text) is
  'Herkansing van een uurjob een kwartier na de hoofdrun (QS8-847): roept de Edge Function '
  'alleen aan als het UTC-uur nog niet volledig gedraaid heeft en er geen run loopt. '
  'Alleen voor pg_cron.';

-- ---------------------------------------------------------------------------
-- 3. De hartslag telt de herkansingen apart
-- ---------------------------------------------------------------------------
-- ⚠️ `drop` en niet alleen `create or replace`: het returntype krijgt een kolom, en
--    dat kan `or replace` niet. Het lichaam is dat van 0345 §5 met één kolom erbij.
drop function if exists public.uurjob_hartslag(integer);

create function public.uurjob_hartslag(p_uren integer default 24)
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
-- 4. De planning
-- ---------------------------------------------------------------------------
-- ⚠️ `cron.schedule()` met een naam werkt een bestaande job bij en maakt geen
--    tweede. Dat maakt dit blok idempotent.
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('uurjob-rollover-herkansing', '15 * * * *', $c$select public.herkans_uurjob('rollover')$c$);
    perform cron.schedule('uurjob-notificaties-herkansing', '45 * * * *', $c$select public.herkans_uurjob('notificaties')$c$);
  end if;
end
$$;
