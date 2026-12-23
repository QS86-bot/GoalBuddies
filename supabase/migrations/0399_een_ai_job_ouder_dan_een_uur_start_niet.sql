-- 0399_een_ai_job_ouder_dan_een_uur_start_niet.sql — een AI-job start binnen een
-- uur na de aanvraag, of nooit: anders draait hij buiten het dagbudget (QS8-979)
--
-- ROLLBACK-PAD:
--   drop trigger if exists ai_jobs_te_oud_om_te_starten on public.ai_jobs;
--   drop function if exists public.weiger_oude_ai_job();
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Het dagbudget (0182) telt jobs op `created_at`, over de laatste 24 uur. Een job
-- die langer op `queued` stond, telde dus niet meer mee, maar was met een
-- rechtstreeks verzoek aan de Doelcoach nog wel te starten.
--
-- 📏 Gemeten op de lokale stack op 23-12-2026: tien jobs klaargezet, 25 uur later
--    een vol budget opgemaakt (30 van 30 cent), en daarna startten de tien oude
--    alsnog. Aan 8,8 cent per oude job is dat 118 cent, terwijl `ai_verbruik()` 30 bleef
--    zeggen. Wie dagen spaart, spaart tien jobs per dag: er was geen bovengrens.
-- 📏 Productie, alleen gelezen, zelfde dag: 3 rijen, geen `queued` of `running`.
--
-- ---------------------------------------------------------------------------
-- De keuzes
-- ---------------------------------------------------------------------------
--
-- ⚠️ **Een uur en niet een dag.** Met een dag start je alles op 23:59 en telt het
--    een minuut later niet meer mee. Met een uur blijft een gestarte job minstens
--    23 uur meetellen. De app start een job direct na het aanmaken en start een
--    hergebruikte `queued` job nooit, dus een gebruiker merkt hier niets van.
--
-- ⚠️⚠️ **De trigger gooit een fout en zet de job niet op `failed`.** De Doelcoach
--    claimt met `update … set status = 'running'` en leest of er een rij
--    terugkomt. Zou de trigger de status stil omzetten, dan kwam die rij terug en
--    riep de Doelcoach het model alsnog aan. Bij een fout stopt hij met 409. Dit
--    werkt dus zonder deploy.
--
-- ⚠️ Wat dit niet dicht: tien verse jobs die tegelijk gestart worden. Die tellen
--    bij de start elk voor het voorschot, ook als ze meer gaan kosten. Zie
--    `docs/decisions/2026-12-23-een-ai-job-start-binnen-een-uur-of-nooit.md`.

create or replace function public.weiger_oude_ai_job()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'pg_temp'
as $$
begin
  raise exception 'ai_job_te_oud' using errcode = '23514';
end;
$$;

comment on function public.weiger_oude_ai_job() is
  'Weigert een AI-job te starten die langer dan een uur geleden is aangevraagd: hij '
  'zou buiten het venster van het dagbudget kunnen draaien (QS8-979).';

revoke all on function public.weiger_oude_ai_job() from public, anon, authenticated, service_role;

drop trigger if exists ai_jobs_te_oud_om_te_starten on public.ai_jobs;
create trigger ai_jobs_te_oud_om_te_starten
  before update of status on public.ai_jobs
  for each row
  when (new.status = 'running' and old.status <> 'running'
        and old.created_at < now() - interval '1 hour')
  execute function public.weiger_oude_ai_job();
