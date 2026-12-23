-- 0401_ai_tekst_wordt_na_dertig_dagen_gewist_en_het_bedrag_blijft.sql — de tekst
-- van een AI-aanvraag wordt 30 dagen bewaard, het bedrag blijft (QS8-971)
--
-- ROLLBACK-PAD:
--   -- ⚠️ Terugdraaien stopt het wissen. Wat al gewist is, komt alleen terug uit
--   --    een dump van vóór de uitrol.
--   do $$ begin
--     if to_regnamespace('cron') is not null then
--       perform cron.unschedule(jobid) from cron.job where jobname = 'wis-oude-ai-teksten';
--     end if;
--   end $$;
--   drop trigger if exists ai_jobs_geen_lege_vraag on public.ai_jobs;
--   drop function if exists public.weiger_lege_ai_vraag();
--   drop function if exists public.ai_teksten_over_termijn();
--   drop function if exists public.wis_oude_ai_teksten(integer);
--   drop function if exists public.ai_tekst_bewaartermijn();
--   drop index if exists public.ai_jobs_draagt_tekst_idx;
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Wat iemand aan de Doelcoach vraagt en wat die antwoordt, bleef in `ai_jobs`
-- staan tot het account weg was. Bij een gezondheidsdoel is dat een bijzonder
-- persoonsgegeven (AVG art. 9), langer bewaard dan nodig (art. 5 lid 1e).
--
-- **Besluit van Quinten, 22-12-2026** (twee reacties op QS8-971): na 30 dagen
-- gaat bij álle soorten aanvragen de tekst weg: `input`, `output`, `input_hash`
-- en `error`. Bij een mijlpaaltip blijft het mijlpaal-id in `input` staan, en de
-- tip in `milestone_tips` ook. Gebruiker, doel-id, soort, status, model, tokens,
-- bedrag en tijden blijven (onwrikbare regel 6: kosten per user-id).
--
-- 📏 Gemeten op productie op 22-12-2026, alleen gelezen: 2 rijen, allebei ouder
--    dan 30 dagen, soort `plan`, status `done`, samen 4,4181 cent.
--
-- ⚠️⚠️ **Toepassen is wissen.** De eerste cronrun, binnen een uur na deze
--    migratie, leegt die twee rijen. Dat mag volgens het besluit.
--
-- ---------------------------------------------------------------------------
-- De keuzes
-- ---------------------------------------------------------------------------
--
-- ⚠️ **De hash gaat mee, en dat is meer dan privacy.** `vraag_ai_job()` geeft
--    een aanvraag die nog `queued` of `running` is terug op grond van
--    `input_hash`, zonder datumgrens. Bleef de hash staan, dan kreeg dezelfde
--    zin na 30 dagen de gewiste rij terug. Een lege hash matcht nooit: `md5()`
--    geeft nooit een lege string.
--
-- ⚠️⚠️ **En een gewiste `queued` rij is niet te starten.** Wie het oude job-id
--    nog heeft, kan de Doelcoach er rechtstreeks mee aanroepen, en die zou dan
--    betalen voor een lege vraag. De trigger `ai_jobs_geen_lege_vraag` weigert
--    daarom de stap van `queued` naar `running` zolang `input` leeg is. De
--    Doelcoach claimt met precies die update vóór hij het model aanroept, en
--    stopt met 409 als er niets geclaimd is. Dit werkt dus zonder deploy.
--
-- ⚠️ **De uitvoer is het signaal, niet de run.** Een geslaagde cronrun bewijst
--    niet dat er gewist is. `ai_teksten_over_termijn()` telt rijen die te lang
--    tekst dragen; `npm run uurjobs:controle` is rood boven nul. Drie uur
--    speling, want tussen twee uurruns is een rij van 30 dagen en 40 minuten
--    normaal.
--
-- ⚠️ **Invoker en geen definer.** `pg_cron` draait als de eigenaar van de tabel,
--    en `service_role` leest `ai_jobs` al. Een definer geeft hier alleen extra
--    recht weg.

-- 1. De termijn, op één plek. `stable` en niet `immutable`: zie 0254.
create or replace function public.ai_tekst_bewaartermijn()
returns interval
language sql
stable
set search_path to 'pg_catalog', 'pg_temp'
as $$ select interval '30 days' $$;

comment on function public.ai_tekst_bewaartermijn() is
  'Hoe lang de tekst van een AI-aanvraag in ai_jobs blijft staan, vanaf created_at '
  '(QS8-971, besluit Quinten 22-12-2026). De privacyverklaring noemt dit getal.';

revoke all on function public.ai_tekst_bewaartermijn() from public, anon, authenticated;
grant execute on function public.ai_tekst_bewaartermijn() to service_role;

-- 2. De rijen die nog tekst dragen, op leeftijd. Na het wissen valt een rij uit
--    de index, dus hij blijft zo groot als een maand aanvragen.
--    ⚠️ Dezelfde voorwaarde staat in de twee functies hieronder; wijkt er één af,
--    dan gebruikt Postgres de index niet. `tests/rls/ai-tekst-bewaartermijn.test.ts`
--    voedt elk veld los.
create index if not exists ai_jobs_draagt_tekst_idx on public.ai_jobs (created_at)
  where input_hash <> '' or output is not null or error is not null
     or (kind <> 'milestone_tip' and input <> '{}'::jsonb);

-- 3. De wisser.
create or replace function public.wis_oude_ai_teksten(p_maximum integer default 5000)
returns integer
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
declare
  v_aantal integer;
begin
  -- `skip locked`: een job die de Doelcoach op dit moment afrondt, komt de
  -- volgende run aan de beurt in plaats van erop te wachten.
  with oud as (
    select j.id
      from public.ai_jobs j
     where j.created_at < now() - public.ai_tekst_bewaartermijn()
       and (j.input_hash <> '' or j.output is not null or j.error is not null
            or (j.kind <> 'milestone_tip' and j.input <> '{}'::jsonb))
     order by j.created_at
     limit p_maximum
     for update skip locked
  )
  update public.ai_jobs j
     set input      = case when j.kind = 'milestone_tip' then j.input else '{}'::jsonb end,
         input_hash = '',
         output     = null,
         error      = null
    from oud
   where j.id = oud.id;

  get diagnostics v_aantal = row_count;
  return v_aantal;
end;
$$;

comment on function public.wis_oude_ai_teksten(integer) is
  'Wist de tekst (input, input_hash, output, error) van AI-aanvragen ouder dan '
  'ai_tekst_bewaartermijn(). Onomkeerbaar. Het bedrag, de gebruiker en het '
  'mijlpaal-id van een tip blijven. Alleen pg_cron roept hem aan (QS8-971).';

-- ⚠️ Ook niet voor `service_role`: onomkeerbaar wissen loopt via de planning.
revoke all on function public.wis_oude_ai_teksten(integer)
  from public, anon, authenticated, service_role;

-- 4. Het signaal: hoeveel rijen dragen te lang tekst?
--    ⚠️ `finished_at` telt mee: een oude tip houdt zijn mijlpaal-id en is dus nog
--    te starten. Zijn verse antwoord is pas bij de volgende run gewist, en zonder
--    deze regel kon een gebruiker de controle zo vals rood maken (security-review).
create or replace function public.ai_teksten_over_termijn()
returns integer
language sql
stable
set search_path to 'public', 'pg_temp'
as $$
  select count(*)::integer
    from public.ai_jobs j
   where j.created_at < now() - public.ai_tekst_bewaartermijn() - interval '3 hours'
     and coalesce(j.finished_at, j.created_at) < now() - interval '3 hours'
     and (j.input_hash <> '' or j.output is not null or j.error is not null
          or (j.kind <> 'milestone_tip' and j.input <> '{}'::jsonb));
$$;

comment on function public.ai_teksten_over_termijn() is
  'Hoeveel AI-aanvragen dragen nog tekst, meer dan drie uur na de bewaartermijn? '
  'Hoort 0 te zijn. Aanroeper: scripts/uurjobs-controle.mjs (QS8-971).';

revoke all on function public.ai_teksten_over_termijn() from public, anon, authenticated;
grant execute on function public.ai_teksten_over_termijn() to service_role;

-- 5. Een aanvraag zonder vraag start niet.
create or replace function public.weiger_lege_ai_vraag()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'pg_temp'
as $$
begin
  raise exception 'ai_vraag_is_leeg' using errcode = '23514';
end;
$$;

comment on function public.weiger_lege_ai_vraag() is
  'Weigert een AI-job zonder invoer te starten: het model zou betaald worden voor '
  'een lege vraag. Ontstaat als wis_oude_ai_teksten() een queued job leegt (QS8-971).';

revoke all on function public.weiger_lege_ai_vraag() from public, anon, authenticated, service_role;

drop trigger if exists ai_jobs_geen_lege_vraag on public.ai_jobs;
create trigger ai_jobs_geen_lege_vraag
  before update of status on public.ai_jobs
  for each row
  when (old.status = 'queued' and new.status = 'running' and new.input = '{}'::jsonb)
  execute function public.weiger_lege_ai_vraag();

-- 6. De planning. Op :20, tussen de uurjobs van :00, :15, :30 en :45.
--    ⚠️ De naam begint met opzet niet met `uurjob-`: dat zijn de jobs die een
--    Edge Function aanroepen en die `PG_CRON_JOBS` telt.
--    `cron.schedule()` met een naam werkt een bestaande job bij: idempotent.
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('wis-oude-ai-teksten', '20 * * * *', $c$select public.wis_oude_ai_teksten()$c$);
  end if;
end
$$;
