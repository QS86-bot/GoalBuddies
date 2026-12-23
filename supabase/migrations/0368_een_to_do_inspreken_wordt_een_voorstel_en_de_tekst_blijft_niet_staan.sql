-- 0368_een_to_do_inspreken_wordt_een_voorstel_en_de_tekst_blijft_niet_staan.sql — QS8-902: de AI splitst een ingesproken tekst in to-do-voorstellen.
--
-- ROLLBACK-PAD:
--   do $$ begin
--     if to_regnamespace('cron') is not null then perform cron.unschedule('todovoorstellen-opruimen'); end if;
--   end $$;
--   drop function if exists public.ruim_todo_voorstellen_op();
--   drop function if exists public.neem_todo_voorstel(uuid);
--   drop function if exists public.vraag_todo_voorstel(text, text);
--   drop function if exists public.todo_voorstel_dag_limiet();
--   drop function if exists public.todo_voorstel_tekst_max();
--   drop trigger if exists ai_jobs_todos_afgerond on public.ai_jobs;
--   drop function if exists public.ai_job_todos_afgerond();
--   drop index if exists public.ai_jobs_todos_open_idx;
--   alter table public.ai_jobs drop constraint if exists ai_jobs_todos_afgerond_zonder_tekst;
--   -- ⚠️ De rijen blijven staan, want ze dragen het kostenspoor. Met rijen van soort
--   --    'todos' in de tabel kan de oude CHECK niet terug; zet hem dan niet terug.
--   alter table public.ai_jobs drop constraint if exists ai_jobs_kind_valid;
--   alter table public.ai_jobs add constraint ai_jobs_kind_valid
--     check (kind in ('milestones', 'weekly_goals', 'milestone_tip', 'plan'));
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- QS8-902. De gebruiker spreekt een lijst in, de AI maakt er losse voorstellen van
-- en de gebruiker keurt elk voorstel goed. Een taak ontstaat pas daarna, langs de
-- gewone insert op `todo_items`: deze migratie schrijft daar niets in.
--
-- ⚠️ **Een eigen RPC en geen vijfde soort in `vraag_ai_job()`.** QS8-1001 herschrijft
--    dat lichaam in een andere tak, en twee herdefinities in twee bestanden mergen
--    schoon terwijl de laagste stil verdwijnt (QS8-358). Slot, dagbudget en kosten
--    zijn wel dezelfde functies.
--
-- ⚠️⚠️ **De ingesproken tekst blijft niet staan.** Een plan-job houdt zijn invoer
--    dertig dagen; hier wist een trigger hem zodra de job klaar of mislukt is, en een
--    CHECK weigert elke rij die dat niet deed. Het voorstel zelf wordt één keer
--    uitgegeven en dan gewist. Wat blijft is soort, stand, tijden, tokens en bedrag.
--
-- ⚠️ Valt de Edge Function halverwege om, dan komt die trigger nooit aan de beurt.
--    `ruim_todo_voorstellen_op()` sluit daarom elk kwartier wat ouder is dan een uur.
--
-- ---------------------------------------------------------------------------

begin;

-- 1. De soort.
alter table public.ai_jobs drop constraint if exists ai_jobs_kind_valid;
alter table public.ai_jobs add constraint ai_jobs_kind_valid
  check (kind in ('milestones', 'weekly_goals', 'milestone_tip', 'plan', 'todos'));

-- 2. De tekst gaat weg zodra de job af is, wie hem ook afrondt.
create or replace function public.ai_job_todos_afgerond()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'pg_temp'
as $$
begin
  new.input      := '{}'::jsonb;
  new.input_hash := '';
  if new.status = 'failed' then
    new.output := null;
  end if;
  return new;
end;
$$;

comment on function public.ai_job_todos_afgerond() is
  'Wist de ingesproken tekst en zijn hash zodra een job van soort todos klaar of '
  'mislukt is. Bedrag, tokens, model en tijden blijven staan (QS8-902).';

revoke all on function public.ai_job_todos_afgerond() from public, anon, authenticated;

drop trigger if exists ai_jobs_todos_afgerond on public.ai_jobs;
create trigger ai_jobs_todos_afgerond
  before insert or update on public.ai_jobs
  for each row
  when (new.kind = 'todos' and new.status in ('done', 'failed'))
  execute function public.ai_job_todos_afgerond();

alter table public.ai_jobs drop constraint if exists ai_jobs_todos_afgerond_zonder_tekst;
alter table public.ai_jobs add constraint ai_jobs_todos_afgerond_zonder_tekst check (
  kind <> 'todos'
  or status not in ('done', 'failed')
  or (input = '{}'::jsonb and input_hash = '')
);

comment on constraint ai_jobs_todos_afgerond_zonder_tekst on public.ai_jobs is
  'Grendel achter de trigger ai_jobs_todos_afgerond: een afgeronde todos-job draagt '
  'de ingesproken tekst niet meer (QS8-902).';

-- Voor de opruimer; klein, want hij bevat alleen rijen waar nog tekst in staat.
create index if not exists ai_jobs_todos_open_idx on public.ai_jobs (created_at)
  where kind = 'todos' and (status in ('queued', 'running') or output is not null);

-- 3. De twee grenzen.
create or replace function public.todo_voorstel_dag_limiet()
returns integer
language sql
immutable
set search_path to 'pg_catalog', 'pg_temp'
as $$ select 5; $$;

comment on function public.todo_voorstel_dag_limiet() is
  'Hoe vaak iemand per 24 uur een ingesproken tekst mag laten splitsen. Staat naast '
  'het dagbudget in cent, dat voor alle AI-jobs samen geldt (QS8-902).';

revoke all on function public.todo_voorstel_dag_limiet() from public, anon, authenticated;

create or replace function public.todo_voorstel_tekst_max()
returns integer
language sql
immutable
set search_path to 'pg_catalog', 'pg_temp'
as $$ select 2000; $$;

comment on function public.todo_voorstel_tekst_max() is
  'De langste ingesproken tekst, in codepunten. De kopie voor de app staat in '
  'src/shared/todovoorstel en staat onder test (QS8-902).';

revoke all on function public.todo_voorstel_tekst_max() from public, anon, authenticated;

-- 4. De poort.
create or replace function public.vraag_todo_voorstel(p_tekst text, p_toestemming text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  ik         uuid := auth.uid();
  invoer     jsonb;
  hash       text;
  bestaande  uuid;
  nieuwe     uuid;
begin
  if ik is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  -- ⚠️ Zelfde lijst als `AI_TOESTEMMINGEN` in src/shared/aitoestemming. Er is geen
  --    waarde voor "gevoelig, zonder toestemming": dan hoort er geen rij te zijn.
  if p_toestemming is null
     or p_toestemming not in ('niet_gevoelig', 'gevoelig_met_toestemming') then
    return jsonb_build_object('ok', false, 'reason', 'toestemming_ontbreekt');
  end if;

  if p_tekst is null or p_tekst !~ '\S' then
    return jsonb_build_object('ok', false, 'reason', 'lege_tekst');
  end if;

  if char_length(p_tekst) > todo_voorstel_tekst_max() then
    return jsonb_build_object('ok', false, 'reason', 'invoer_te_groot');
  end if;

  -- ⚠️ Hetzelfde slot als `vraag_ai_job()` (0182), en vóór élke telling: zonder dit
  --    tellen gelijktijdige verzoeken allemaal hetzelfde oude getal.
  perform pg_advisory_xact_lock(hashtextextended(ik::text, 0));

  invoer := jsonb_build_object('tekst', p_tekst, 'toestemming', p_toestemming);
  hash   := md5(invoer::text);

  -- Een dubbele tik is geen tweede betaalde job. Ouder dan een uur is vastgelopen.
  select j.id into bestaande
  from ai_jobs j
  where j.user_id = ik
    and j.kind = 'todos'
    and j.input_hash = hash
    and j.status in ('queued', 'running')
    and j.created_at > now() - interval '1 hour'
  order by j.created_at desc
  limit 1;

  if found then
    return jsonb_build_object('ok', true, 'job_id', bestaande, 'hergebruikt', true);
  end if;

  -- ⚠️ Een mislukte job telt hier niet mee en in het budget eronder wel: een storing
  --    kost je geen beurt, maar eindeloos opnieuw proberen kan ook niet.
  if (
    select count(*) from ai_jobs j
    where j.user_id = ik
      and j.kind = 'todos'
      and j.status <> 'failed'
      and j.created_at > now() - interval '1 day'
  ) >= todo_voorstel_dag_limiet() then
    return jsonb_build_object('ok', false, 'reason', 'dag_limiet');
  end if;

  if (
    select coalesce(sum(ai_jobkosten_cent(j.cost_cents)), 0)
    from ai_jobs j
    where j.user_id = ik
      and j.created_at > now() - interval '1 day'
  ) >= ai_dag_budget_cent() then
    return jsonb_build_object('ok', false, 'reason', 'quota_reached');
  end if;

  -- ⚠️ Stuurtekens groeien in JSON. Zonder deze toets weigert de CHECK `ai_jobs_input_len`
  --    ze, en een CHECK zet het begin van de tekst in de foutmelding en in het log.
  if char_length(invoer::text) > ai_invoer_max() then
    return jsonb_build_object('ok', false, 'reason', 'invoer_te_groot');
  end if;

  insert into ai_jobs (user_id, goal_id, kind, input, input_hash)
  values (ik, null, 'todos', invoer, hash)
  returning id into nieuwe;

  return jsonb_build_object('ok', true, 'job_id', nieuwe, 'hergebruikt', false);
end;
$$;

comment on function public.vraag_todo_voorstel(text, text) is
  'De poort voor het splitsen van een ingesproken tekst: toestemming, lengte, '
  'daglimiet en hetzelfde dagbudget en slot als vraag_ai_job(). Maakt een job en '
  'nooit een taak (QS8-902).';

revoke all on function public.vraag_todo_voorstel(text, text) from public, anon, authenticated;
grant execute on function public.vraag_todo_voorstel(text, text) to authenticated;

-- 5. De uitgifte: één keer, en dan is het voorstel hier weg.
create or replace function public.neem_todo_voorstel(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  job ai_jobs%rowtype;
begin
  if auth.uid() is null then
    return jsonb_build_object('stand', 'onbekend');
  end if;

  -- ⚠️ `for update`: twee tabbladen tegelijk krijgen het voorstel niet allebei.
  select * into job
  from ai_jobs j
  where j.id = p_job_id
    and j.user_id = auth.uid()
    and j.kind = 'todos'
  for update;

  if not found then
    return jsonb_build_object('stand', 'onbekend');
  end if;

  if job.status in ('queued', 'running') then
    return jsonb_build_object('stand', 'bezig');
  end if;

  if job.status = 'failed' then
    return jsonb_build_object('stand', 'mislukt', 'reden', job.error);
  end if;

  if job.output is null then
    return jsonb_build_object('stand', 'al_opgehaald');
  end if;

  update ai_jobs set output = null where id = job.id;
  return jsonb_build_object('stand', 'klaar', 'voorstel', job.output);
end;
$$;

comment on function public.neem_todo_voorstel(uuid) is
  'Geeft de stand van een eigen todos-job, en bij klaar het voorstel zelf, één keer: '
  'daarna staat het niet meer in de database (QS8-902).';

revoke all on function public.neem_todo_voorstel(uuid) from public, anon, authenticated;
grant execute on function public.neem_todo_voorstel(uuid) to authenticated;

-- 6. Wat bleef liggen.
create or replace function public.ruim_todo_voorstellen_op()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  gesloten integer;
  gewist   integer;
begin
  update ai_jobs
  set status = 'failed', error = 'verlopen', finished_at = now()
  where kind = 'todos'
    and status in ('queued', 'running')
    and created_at < now() - interval '1 hour';
  get diagnostics gesloten = row_count;

  update ai_jobs
  set output = null
  where kind = 'todos'
    and output is not null
    and created_at < now() - interval '1 hour';
  get diagnostics gewist = row_count;

  return gesloten + gewist;
end;
$$;

comment on function public.ruim_todo_voorstellen_op() is
  'Sluit vastgelopen todos-jobs en wist voorstellen die niemand ophaalde, een uur na '
  'het aanmaken. Draait elk kwartier via pg_cron (QS8-902).';

revoke all on function public.ruim_todo_voorstellen_op() from public, anon, authenticated;
grant execute on function public.ruim_todo_voorstellen_op() to service_role;

-- ⚠️ `cron.schedule()` met een naam werkt een bestaande job bij en maakt geen tweede.
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('todovoorstellen-opruimen', '*/15 * * * *', $c$select public.ruim_todo_voorstellen_op()$c$);
  end if;
end
$$;

commit;
