-- 0367_een_weekafsluiting_gaat_mee_met_het_account.sql — wie zijn account
-- verwijdert, neemt zijn weekafsluitingen mee, met de reacties eronder en de
-- reacties die hij bij anderen schreef (QS8-987).
--
-- ⚠️ **Het nummer is voorlopig**: wie als tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD:
--   drop trigger if exists profielen_weekreacties_vooraf on public.profiles;
--   drop function if exists public.vergrendel_weekreacties_bij_vertrek();
--   alter table public.week_reviews drop constraint if exists week_reviews_user_id_fkey;
--   alter table public.week_reviews add constraint week_reviews_user_id_fkey
--     foreign key (user_id) references public.profiles (id) on delete set null;
--   alter table public.week_review_replies drop constraint if exists week_review_replies_author_id_fkey;
--   alter table public.week_review_replies add constraint week_review_replies_author_id_fkey
--     foreign key (author_id) references public.profiles (id) on delete set null;
--   comment on column public.week_review_replies.author_id is null;
--   -- en het kolomcommentaar op `week_reviews.user_id` terug uit 0035.
--   -- ⚠️ Dat zet het gedrag terug en niet de tekst: wat een accountverwijdering
--   --    in de tussentijd gewist heeft, komt alleen uit een back-up terug.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluit van Quinten (22 en 23-12-2026). 0035 zette deze twee foreign keys van
-- `cascade` op `set null`, zodat een vertrek geen reacties van buddy's wiste.
-- 📏 Nagespeeld op de lokale stack (23-12-2026, schema 0366): na
-- `verwijder_mijn_account()` bleven "wat zat tegen" van de vertrekker en zijn
-- reactie bij een ander leesbaar voor de groep, zonder naam. Die tekst kan over
-- gezondheid gaan. Een weglating van de naam is dan geen wissing.
--
-- **Dit draait 0035 dus bewust terug, voor deze twee tabellen.** Dat ook de
-- reacties van anderen onder zijn weekafsluiting verdwijnen, is het besluit en
-- geen bijvangst: "Terugnemen" doet hetzelfde. `chain_links` uit 0035 blijft
-- `set null`: daar staat geen tekst in, en De Ketting mag niet krimpen.
--
-- ⚠️ **Twee foreign keys en geen regel in `verwijder_mijn_account()`.** Zo geldt
--    het ook als een account buiten de app om verwijderd wordt, en het is
--    dezelfde transactie. De reacties van anderen gaan via de bestaande cascade
--    op `week_review_replies.week_review_id` (0026).
--
-- ⚠️ **Wat deze migratie níet opruimt:** rijen die al naamloos zijn omdat een
--    account eerder verwijderd is. 📏 Productie had er 0 op 23-12-2026 (0
--    weekafsluitingen en 0 reacties in totaal). Tel ze bij de uitrol opnieuw:
--      select count(*) from week_reviews where user_id is null;
--      select count(*) from week_review_replies where author_id is null;
--    Is een van beide niet 0, dan is wissen een eigen besluit.
--
-- ⚠️ De kolommen blijven nullable, zodat zo'n rij de uitrol niet laat stranden.
--
-- ⚠️⚠️ **Twee buddy's die tegelijk hun account verwijderen (sectie 3).** Elk wist
--    eerst zijn eigen reactie, en daarna de reactie van de ander onder zijn eigen
--    weekafsluiting, die de ander al vasthoudt. 📏 Gevonden en gemeten in de
--    security-review: `40P01` in 20 van 60 rondes, waar `set null` er 0 gaf.
--    Daarom neemt een trigger op `profiles` die reacties vooraf, op volgorde van
--    id: 0 van 100. Geen definer: de foreign key van `profiles` naar `auth.users`
--    voert hem uit als eigenaar van de tabel.
--
-- De naad staat onder test in `tests/rls/weekafsluiting-gaat-mee.test.ts`.
--
-- Idempotent: elke constraint en de trigger worden eerst weggehaald als ze er zijn.
-- ---------------------------------------------------------------------------

alter table public.week_reviews drop constraint if exists week_reviews_user_id_fkey;
alter table public.week_reviews add constraint week_reviews_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete cascade;

comment on column public.week_reviews.user_id is
  'De schrijver. Verwijdert hij zijn account, dan gaat de weekafsluiting mee, met '
  'de reacties eronder (QS8-987, 0367). NULL kan alleen op een rij van vóór 0367.';

alter table public.week_review_replies drop constraint if exists week_review_replies_author_id_fkey;
alter table public.week_review_replies add constraint week_review_replies_author_id_fkey
  foreign key (author_id) references public.profiles (id) on delete cascade;

comment on column public.week_review_replies.author_id is
  'De schrijver. Verwijdert hij zijn account, dan gaat de reactie mee (QS8-987, '
  '0367). NULL kan alleen op een rij van vóór 0367.';

-- ---------------------------------------------------------------------------
-- 3. De reacties vooraf, in vaste volgorde (zie de kop)
-- ---------------------------------------------------------------------------

create or replace function public.vergrendel_weekreacties_bij_vertrek()
  returns trigger
  language plpgsql
  set search_path = public, pg_temp
as $$
begin
  -- Een `union all` en geen `or`: een `or` over subselects leest de hele tabel
  -- (de les van 0362, M1).
  perform 1
    from week_review_replies a
   where a.id in (
           select e.id from week_review_replies e where e.author_id = old.id
           union all
           select o.id from week_review_replies o
             join week_reviews r on r.id = o.week_review_id
            where r.user_id = old.id)
   order by a.id
     for update;
  return old;
end;
$$;

comment on function public.vergrendel_weekreacties_bij_vertrek() is
  'Neemt bij een accountverwijdering eerst alle weekreacties die meegaan, op id, '
  'zodat twee buddy''s die tegelijk vertrekken niet op 40P01 botsen (QS8-987).';

revoke all on function public.vergrendel_weekreacties_bij_vertrek() from public, anon, authenticated;

drop trigger if exists profielen_weekreacties_vooraf on public.profiles;
create trigger profielen_weekreacties_vooraf
  before delete on public.profiles
  for each row execute function public.vergrendel_weekreacties_bij_vertrek();
