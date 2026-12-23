-- 0389_een_gehaalde_mijlpaal_blijft_staan.sql — een gehaalde mijlpaal is niet los
-- te verwijderen (QS8-914, besluit Quinten 14-12-2026).
--
-- ROLLBACK-PAD:
--   drop trigger if exists milestones_gehaald_blijft on public.milestones;
--   drop function if exists public.gehaalde_mijlpaal_blijft();
--
--   Er gaan geen gegevens verloren: de migratie voegt alleen een weigering toe.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Een gehaalde mijlpaal kon met één DELETE weg, en dan daalde de voortgang.
-- Domeinregel 10: voortgang loopt alleen omhoog.
--
-- Gemeten op productie (23-12-2026): er zijn vier routes. Eén is de losse DELETE
-- van een client; de andere drie (`verwijder_doel()`, `neem_aandeel()` bij een
-- dubbel aandeel, en accountverwijdering) komen via de cascade vanaf `goals`.
-- Alleen de eerste hoort te weigeren.
--
-- ⚠️ Een trigger en geen policy: een DELETE-policy weigert stil (nul rijen, geen
--    fout), en geldt niet voor `service_role` of een definer-functie.
--
-- ⚠️ **De toets is "bestaat het doel nog" en niet de triggerdiepte** (de vorm van
--    0320). Bij een cascade is de doelrij al weg als deze trigger vuurt, via welke
--    route dan ook. De diepte zou ook elke losse delete vanuit een andere trigger
--    doorlaten.
--
-- ⚠️ Invoker: hij leest alleen `goals`, onder de RLS van de aanroeper.
--    `goals_select` moet minstens zo ruim blijven als `milestones_write`, anders
--    ziet hij het doel niet en laat hij de delete door.
--
-- Wat dit niet is: een gehaalde mijlpaal terugzetten naar open is QS8-919. Een
-- getelde mijlpaal in een teambalk blijft ook ná terugzetten staan (0320).
-- Uitleg in `docs/decisions/2026-12-23-een-gehaalde-mijlpaal-blijft-staan.md`.
-- ---------------------------------------------------------------------------

create or replace function public.gehaalde_mijlpaal_blijft()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.status = 'done'
     and exists (select 1 from goals g where g.id = old.goal_id) then
    raise exception 'Een gehaalde mijlpaal blijft staan'
      using errcode = 'check_violation',
            hint = 'Voortgang loopt alleen omhoog (domeinregel 10).';
  end if;
  return old;
end;
$$;

revoke all on function public.gehaalde_mijlpaal_blijft() from public, anon, authenticated;

drop trigger if exists milestones_gehaald_blijft on public.milestones;
create trigger milestones_gehaald_blijft
  before delete on public.milestones
  for each row execute function public.gehaalde_mijlpaal_blijft();
