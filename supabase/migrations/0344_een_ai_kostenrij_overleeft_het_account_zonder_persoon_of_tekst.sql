-- 0344_een_ai_kostenrij_overleeft_het_account_zonder_persoon_of_tekst.sql — een
-- accountverwijdering laat van het AI-kostenlog alleen het bedrag staan (QS8-830)
--
-- ROLLBACK-PAD:
--   -- ⚠️ Eerst de rijen zonder persoon weg: `set not null` weigert zolang ze er
--   --    staan. Dat is precies het kostenlog dat deze migratie bewaart, dus
--   --    terugdraaien wist de bedragen van verwijderde accounts opnieuw (de
--   --    toestand van vóór deze migratie). Alleen met de `pg_dump` van vooraf
--   --    is dat terug te halen.
--   drop trigger if exists ai_jobs_zonder_persoon on public.ai_jobs;
--   drop function if exists public.ai_job_zonder_persoon();
--   alter table public.ai_jobs drop constraint if exists ai_jobs_zonder_persoon_zonder_tekst;
--   delete from public.ai_jobs where user_id is null;
--   alter table public.ai_jobs drop constraint if exists ai_jobs_user_id_fkey;
--   alter table public.ai_jobs add constraint ai_jobs_user_id_fkey
--     foreign key (user_id) references public.profiles(id) on delete cascade;
--   alter table public.ai_jobs alter column user_id set not null;
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op productie op 06-12-2026, alleen gelezen:
--
--   * `ai_jobs_user_id_fkey` = `FOREIGN KEY (user_id) REFERENCES profiles(id)
--     ON DELETE CASCADE`, en `user_id` is NOT NULL. Zo staat het sinds 0001.
--   * `ai_jobs_goal_id_fkey` = `ON DELETE SET NULL` (0182). Die helft is al goed.
--   * Er is **geen ander kostentotaal**. De enige kolommen met kosten of tokens
--     buiten de systeemschema's zijn `ai_jobs.input_tokens`, `output_tokens` en
--     `cost_cents`. `ai_kosten_per_week()` is een som over `ai_jobs` en slaat
--     niets apart op. Een cascade wist de kosten dus overal.
--   * Geen trigger op `ai_jobs`, niet in een realtime-publicatie, één policy
--     (`ai_jobs_select`, `user_id = (select auth.uid())`).
--
-- **Besluit van Quinten, 06-12-2026, optie A** (reactie op QS8-830): na een
-- accountverwijdering blijft alleen het bedrag over. `user_id` en `goal_id`
-- worden null, `input` en `output` worden gewist. `cost_cents`, de tokens,
-- `model`, `kind`, `status` en de tijden blijven staan.
--
-- ---------------------------------------------------------------------------
-- De keuzes
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **Een trigger op `ai_jobs` en geen regel in `verwijder_mijn_account()`.**
--    Een account verdwijnt langs meer dan één route: de RPC, het Supabase-
--    dashboard en de admin-API (`delete from auth.users`). Die komen allemaal
--    uit bij dezelfde cascade naar `profiles`, en die zet nu `user_id` op null.
--    Een regel in één RPC vergeet de volgende route, dezelfde les als 0322.
--    Postgres voert `on delete set null` uit als een UPDATE op `ai_jobs`, en
--    een BEFORE-rijtrigger vuurt daarop.
--
-- ⚠️ **De trigger wist, hij weigert niet.** Een job die op het moment van
--    verwijderen `running` is, wordt daarna nog door de Doelcoach afgerond: die
--    schrijft `output` én `cost_cents` in één update. Een CHECK alleen zou die
--    update weigeren, en dan gaat juist het bedrag verloren dat deze migratie
--    wil bewaren. De trigger vuurt daarom op élke insert en update waarin
--    `user_id` null is, en wist de tekst; de kosten komen gewoon binnen.
--
-- ⚠️ **En de CHECK erachter is de grendel.** De trigger is een schrijver; de
--    belofte is een eigenschap van de rij. `ai_jobs_zonder_persoon_zonder_tekst`
--    weigert een rij zonder persoon die nog tekst draagt, ook als iemand later
--    de trigger dropt of uitzet.
--
-- ⚠️ **Wat er gewist wordt is ruimer dan de vier kolommen uit het besluit, en
--    dat is een aanname (zie het beslisdocument):**
--      * `input_hash` wordt `''`. Het is een hash van de invoer, dus van de tekst
--        van de gebruiker. Een korte doeltitel is uit zo'n hash terug te raden.
--        NOT NULL blijft staan; een lege string is geen hash van iets.
--      * `error` wordt null. De melding komt meestal uit de code, maar een
--        `JSON.parse`-fout citeert een stuk van het antwoord van de AI, en dat
--        antwoord gaat over het doel van de gebruiker.
--    Het besluit somt op wat blijft staan; deze twee staan er niet bij.
--
-- ⚠️ **`input` wordt `'{}'` en niet null.** De kolom is NOT NULL sinds 0001 en
--    die eis laten we staan. `'{}'` past ook binnen de CHECK `ai_jobs_input_len`
--    van 0123 (2 tekens).
--
-- ---------------------------------------------------------------------------
-- Wie een rij zonder persoon nog ziet of telt
-- ---------------------------------------------------------------------------
--
--   * `ai_jobs_select`: `user_id = (select auth.uid())`. Met `user_id` null is
--     dat null, dus voor geen enkele gebruiker waar. `anon` heeft geen SELECT
--     (0261). Alleen `service_role` en de eigenaar van de tabel lezen hem.
--   * `vraag_ai_job()` en `ai_verbruik()` filteren op `user_id = auth.uid()`.
--     Een rij zonder persoon telt dus voor niemands dagquotum, en de dedup
--     hergebruikt hem nooit.
--   * De Doelcoach weigert een job waarvan `user_id` niet de aanroeper is
--     (`niet_jouw_job`). Een `queued` job van een verwijderd account draait dus
--     nooit meer.
--   * `ai_kosten_per_week()` telt de rij mee in `jobs`, de tokens en
--     `kosten_cent`, en niet in `gebruikers` (`count(distinct user_id)` slaat
--     null over). Dat is de bedoeling: de rekening blijft compleet.

begin;

-- 1. `user_id` mag leeg zijn. Idempotent: `drop not null` op een kolom die al
--    nullable is, doet niets.
alter table public.ai_jobs alter column user_id drop not null;

-- 2. Een verwijderd profiel laat de rij staan.
alter table public.ai_jobs drop constraint if exists ai_jobs_user_id_fkey;
alter table public.ai_jobs add constraint ai_jobs_user_id_fkey
  foreign key (user_id) references public.profiles(id) on delete set null;

comment on constraint ai_jobs_user_id_fkey on public.ai_jobs is
  'set null en niet cascade sinds 0344: een kostenrij overleeft het account. De '
  'trigger ai_jobs_zonder_persoon wist dan de tekst; alleen het bedrag blijft '
  '(QS8-830, besluit Quinten 06-12-2026, optie A).';

-- 3. De trigger die de tekst wist.
create or replace function public.ai_job_zonder_persoon()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'pg_temp'
as $$
begin
  new.goal_id    := null;
  new.input      := '{}'::jsonb;
  new.input_hash := '';
  new.output     := null;
  new.error      := null;
  return new;
end;
$$;

comment on function public.ai_job_zonder_persoon() is
  'Wist bij een ai_jobs-rij zonder persoon alles wat van de gebruiker kwam: '
  'goal_id, input, input_hash, output en error. Het bedrag, de tokens, model, '
  'kind, status en de tijden blijven staan (QS8-830).';

revoke all on function public.ai_job_zonder_persoon() from public, anon, authenticated;

drop trigger if exists ai_jobs_zonder_persoon on public.ai_jobs;
create trigger ai_jobs_zonder_persoon
  before insert or update on public.ai_jobs
  for each row
  when (new.user_id is null)
  execute function public.ai_job_zonder_persoon();

-- 4. De grendel: een rij zonder persoon draagt geen tekst.
alter table public.ai_jobs drop constraint if exists ai_jobs_zonder_persoon_zonder_tekst;
alter table public.ai_jobs add constraint ai_jobs_zonder_persoon_zonder_tekst check (
  user_id is not null
  or (    goal_id is null
      and input = '{}'::jsonb
      and input_hash = ''
      and output is null
      and error is null)
);

comment on constraint ai_jobs_zonder_persoon_zonder_tekst on public.ai_jobs is
  'Een kostenrij van een verwijderd account draagt geen doel en geen tekst meer. '
  'Grendel achter de trigger ai_jobs_zonder_persoon (QS8-830).';

commit;
