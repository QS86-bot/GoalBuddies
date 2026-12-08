-- 0349_een_gedeeltelijke_index_dekt_een_foreign_key_alleen_met_is_not_null.sql —
-- drie foreign keys krijgen een volledige index, en `indexdekking_bewaking()` telt
-- een gedeeltelijke index alleen nog als dekking als zijn voorwaarde `kolom IS NOT
-- NULL` is (QS8-868).
--
-- ROLLBACK-PAD (geen gegevens; alleen indexen en een bewakingsfunctie):
--   drop index if exists public.weekpas_vensters_user_id_idx;
--   drop index if exists public.completions_weekly_goal_id_idx;
--   drop index if exists public.notifications_sent_user_id_idx;
--   -- en `indexdekking_bewaking()` terug naar het lichaam van 0097 (zonder de
--   -- toets op `indpred`); signatuur, grants en commentaar blijven gelijk.
--   ⚠️ Zet je alleen de functie terug en laat je de indexen staan, dan is dat
--      veilig; andersom meldt de bewaking de drie foreign keys weer, en dat klopt.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 **Audit week 49 (08-12-2026, QS8-868).** `weekpas_vensters.user_id` (0346,
--    `on delete cascade` naar `profiles`) had alleen
--    `weekpas_vensters_user_idx (user_id, venster_tot) WHERE herberekend_op IS NULL`,
--    en `indexdekking_bewaking()` gaf toch 0 rijen. Hij keek naar de kolommen
--    vooraan een index en niet naar `pg_index.indpred`: elke gedeeltelijke index
--    telde als dekking. De grendel van onwrikbare regel 11 was blind voor een
--    hele klasse.
--
-- 📏 **Daarna gemeten over alle foreign keys** (lokale Postgres 16, schema t/m
--    0348): 26 foreign keys worden alleen door een gedeeltelijke index "gedekt".
--    Met `set enable_seqscan = off` en `explain delete from only <kind> where
--    <fk> = $1` (de vorm van een cascade):
--
--    | voorwaarde van de index | plan |
--    |---|---|
--    | `<fk-kolom> IS NOT NULL` (23 van de 26) | Index Scan: gedekt |
--    | `completions.weekly_goal_id`: `superseded_by IS NULL` | **Seq Scan** |
--    | `notifications_sent.user_id`: drie indexen op `kind`/`ref_id` | **Seq Scan** |
--    | `weekpas_vensters.user_id`: `herberekend_op IS NULL` | **Seq Scan** |
--
--    Een index met `kolom IS NOT NULL` wordt wél gebruikt: de planner leidt uit
--    `kolom = $1` af dat de kolom niet null is. Daarom accepteert de bewaking
--    precies die vorm, en geen andere. Drie gedeeltelijke indexen die samen elke
--    rij dekken (`notifications_sent`) tellen niet: een cascade-lookup draagt die
--    voorwaarden niet, dus de planner kan ze niet combineren.
--
-- ⚠️ **Waarom alleen `kolom IS NOT NULL` en geen algemene implicatietoets.** Of
--    een voorwaarde volgt uit `kolom = $1` is in het algemeen een vraag voor de
--    planner, niet voor een catalogusquery. De smalle vorm is de enige die hier
--    voorkomt en goed is; een andere vorm is rood tot iemand hem met een
--    `explain` heeft nagemeten en de bewaking bewust verruimt.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. De drie ontbrekende indexen
-- ---------------------------------------------------------------------------
-- ⚠️ Naast de bestaande gedeeltelijke indexen, niet in plaats ervan: die dienen
--    hun eigen query's (de open vensters, de actieve voltooiing, de
--    ontdubbeling van meldingen).
create index if not exists weekpas_vensters_user_id_idx on public.weekpas_vensters (user_id);
create index if not exists completions_weekly_goal_id_idx on public.completions (weekly_goal_id);
create index if not exists notifications_sent_user_id_idx on public.notifications_sent (user_id);

-- ---------------------------------------------------------------------------
-- 2. De bewaking telt een gedeeltelijke index alleen met `kolom IS NOT NULL`
-- ---------------------------------------------------------------------------
-- ⚠️ Het lichaam van 0097, met één voorwaarde erbij. Zelfde signatuur, dus de
--    grants en het commentaar blijven; ze staan hieronder toch nog eens, zoals
--    `tests/rls/functiegrants.test.ts` dat wil.
create or replace function public.indexdekking_bewaking()
returns table(tabel text, constraint_naam text, kolommen text)
language sql
stable
security definer
set search_path = public, pg_catalog, pg_temp
as $function$
  with fk as (
    select c.conrelid as relid,
           c.conrelid::regclass::text as tabel,
           c.conname::text as constraint_naam,
           c.conkey,
           (select string_agg(a.attname, ', ' order by k.ord)
              from unnest(c.conkey) with ordinality k(attnum, ord)
              join pg_attribute a
                on a.attrelid = c.conrelid and a.attnum = k.attnum) as kolommen
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where c.contype = 'f'
      and n.nspname = 'public'
  )
  select fk.tabel, fk.constraint_naam, fk.kolommen
  from fk
  where not exists (
    select 1
    from pg_index i
    where i.indrelid = fk.relid
      and (i.indkey::int2[])[0:array_length(fk.conkey, 1) - 1] = fk.conkey
      -- QS8-868: een gedeeltelijke index dekt alleen als zijn voorwaarde precies
      -- `<fk-kolom> IS NOT NULL` is (een kolom). Elke andere voorwaarde laat de
      -- rijen buiten de index liggen die een cascade wél moet vinden.
      and (i.indpred is null
           or (array_length(fk.conkey, 1) = 1
               and pg_get_expr(i.indpred, i.indrelid) = '(' || quote_ident(fk.kolommen) || ' IS NOT NULL)'))
  )
  order by 1, 2;
$function$;

revoke all on function public.indexdekking_bewaking() from public, anon, authenticated;
grant execute on function public.indexdekking_bewaking() to service_role;
