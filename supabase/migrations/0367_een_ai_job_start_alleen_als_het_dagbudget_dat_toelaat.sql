-- 0367_een_ai_job_start_alleen_als_het_dagbudget_dat_toelaat.sql — het dagbudget
-- wordt ook bij de start van een AI-job getoetst, en niet alleen bij de aanvraag
-- (QS8-1004)
--
-- ROLLBACK-PAD:
--   drop trigger if exists ai_jobs_start_binnen_budget on public.ai_jobs;
--   drop function if exists public.weiger_ai_start_boven_budget();
--   drop function if exists public.ai_job_reservering_cent();
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- `vraag_ai_job()` (0182) toetst het dagbudget bij het aanvragen. Een wachtende
-- job telt daar voor het voorschot van 3 cent. Bij de start keek niemand meer.
--
-- 📏 Gemeten op de lokale stack op 23-12-2026, met gelijktijdige verzoeken door
--    PostgREST: tien jobs klaargezet, alle tien gestart. Aan 8,8 cent per job is
--    dat 88 cent bij een budget van 30. Na elkaar starten gaf hetzelfde, dus het
--    is niet alleen een race. De kop van 0182 noemt ongeveer 43 als plafond.
--
-- ---------------------------------------------------------------------------
-- De keuzes
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **Een lopende job telt voor het dure geval en niet voor het voorschot.**
--    Zijn bedrag is pas bekend als hij klaar is, en dan is hij betaald. Is hij
--    klaar, dan telt zijn echte bedrag. Wie jobs na elkaar draait, houdt daarom
--    tien gewone jobs per dag; tegelijk passen er vier.
--    Plafond: het budget plus één dure job, 38,8 cent. ⚠️ Dat is een schatting: de
--    uitvoer is begrensd door MAX_TOKENS, de invoer is op 4.000 tokens geschat.
--
-- ⚠️⚠️ **Zonder het slot is dit een suggestie.** 📏 Zonder slot kwamen er bij tien
--    gelijktijdige starts vijf tot zeven door in plaats van vier. Het is hetzelfde
--    slot als in `vraag_ai_job()`: dezelfde sleutel, per gebruiker.
--
-- ⚠️ **Wachtende jobs tellen hier niet mee.** Ze hebben nog niets gekost en
--    moeten zelf ook langs deze poort. Telden ze wel mee, dan hield een volle
--    wachtrij zichzelf tegen.
--
-- ⚠️⚠️ **De trigger gooit een fout en zet de job niet stil op `failed`.** De
--    Doelcoach claimt met `update … set status = 'running'` en leest of er een rij
--    terugkomt. Bij een stille omzetting komt die rij terug en roept hij het model
--    alsnog aan. Bij een fout stopt hij. De poort werkt dus ook met de oude
--    Doelcoach. De nieuwe herkent `ai_budget_op` en zegt de gebruiker waarom;
--    verander die tekst niet zonder `doelcoach/index.ts`.
--
-- ⚠️ **`vraag_ai_job()` en `ai_verbruik()` veranderen niet.** De meter toont een
--    lopende job dus nog als 3 cent.
--
-- ⚠️ Wat dit niet dicht: een job ouder dan een dag valt buiten het venster
--    (QS8-979). Zie
--    `docs/decisions/2026-12-23-het-ai-budget-geldt-ook-bij-de-start.md`.

-- 1. Wat een lopende job hoogstens kost. `stable` en niet `immutable`: zie 0254.
create or replace function public.ai_job_reservering_cent()
returns numeric
language sql
stable
set search_path to 'pg_catalog', 'pg_temp'
as $$ select 8.8::numeric; $$;

comment on function public.ai_job_reservering_cent() is
  'Wat één AI-job in het dure geval kost, in dollarcent: MAX_TOKENS uitvoer plus '
  'een ruim geschatte invoer van 4.000 tokens, tegen de prijs in doelcoach/index.ts. '
  'Zoveel telt een lopende job bij de start van de volgende (QS8-1004). Verandert '
  'het model of MAX_TOKENS, dan wordt tests/beloftes/doelcoach-reservering.test.ts rood.';

revoke all on function public.ai_job_reservering_cent() from public, anon, authenticated;
grant execute on function public.ai_job_reservering_cent() to service_role;

-- 2. De poort bij de start.
create or replace function public.weiger_ai_start_boven_budget()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
declare
  gestart_cent numeric;
begin
  -- Een job zonder persoon (account verwijderd, 0344) heeft geen budget om uit te
  -- betalen. Zonder deze regel telt hieronder niets mee en start hij altijd.
  if new.user_id is null then
    raise exception 'ai_job_zonder_persoon' using errcode = '23514';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));

  select coalesce(sum(
           case when j.status = 'running'
                then greatest(ai_jobkosten_cent(j.cost_cents), ai_job_reservering_cent())
                else ai_jobkosten_cent(j.cost_cents)
           end), 0)
    into gestart_cent
    from ai_jobs j
   where j.user_id = new.user_id
     and j.id <> new.id
     and j.status <> 'queued'
     and j.created_at > now() - interval '1 day';

  if gestart_cent >= ai_dag_budget_cent() then
    raise exception 'ai_budget_op' using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function public.weiger_ai_start_boven_budget() is
  'Weigert een AI-job te starten als de al gestarte jobs, aangevraagd in de laatste 24 uur, het dagbudget vullen. '
  'Een lopende job telt voor ai_job_reservering_cent(). Serialiseert per gebruiker '
  'met hetzelfde slot als vraag_ai_job() (QS8-1004).';

revoke all on function public.weiger_ai_start_boven_budget()
  from public, anon, authenticated, service_role;

drop trigger if exists ai_jobs_start_binnen_budget on public.ai_jobs;
create trigger ai_jobs_start_binnen_budget
  before update of status on public.ai_jobs
  for each row
  when (new.status = 'running' and old.status <> 'running')
  execute function public.weiger_ai_start_boven_budget();
