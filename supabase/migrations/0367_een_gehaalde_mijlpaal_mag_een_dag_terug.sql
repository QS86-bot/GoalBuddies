-- 0367_een_gehaalde_mijlpaal_mag_een_dag_terug.sql — een gehaalde mijlpaal gaat
-- binnen 24 uur terug naar open, daarna niet meer, en nooit naar `dropped`
-- (QS8-919, besluit Quinten 22-12-2026, optie a). Is het doel al afgerond, dan
-- helemaal niet meer (V4).
--
-- ROLLBACK-PAD:
--   drop trigger if exists mijlpaal_terugzetvenster on public.milestones;
--   drop function if exists public.bewaak_mijlpaal_terugzetten();
--
--   Er gaan geen gegevens verloren: de migratie voegt alleen een weigering toe.
--
-- ⚠️ Domeinregel 10 zegt dat voortgang alleen omhoog loopt. Tot hier kon een
--    gehaalde mijlpaal onbeperkt terug naar `todo` of `dropped` met één PATCH.
--    Het herstel van een mis-tik is de benoemde uitzondering; het venster is de
--    grens ervan. Uitleg in
--    `docs/decisions/2026-12-22-een-gehaalde-mijlpaal-mag-een-dag-terug.md`.
--
-- ⚠️ Een trigger en geen policy: een policy ziet de oude en de nieuwe rij niet
--    naast elkaar, en weigert op UPDATE deels stil. Deze trigger werpt, en voor
--    elke rol, ook `service_role` (dezelfde keuze als 0196).
--
-- ⚠️ Een eigen functie en geen extra tak in `stempel_mijlpaal()` (0196): twee
--    beloftes, twee grendels, elk apart te ijken. Hij leest alleen `old` voor
--    het tijdstip, dus de volgorde ten opzichte van die trigger maakt niet uit.
--
-- ⚠️ De 24 uur staat hier letterlijk en loopt niet via `bedenktijd()` (0046).
--    Dat is de termijn om een heel doel weg te gooien; wie die ooit wijzigt,
--    hoort dit besluit niet ongemerkt mee te wijzigen.

create or replace function public.bewaak_mijlpaal_terugzetten()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from 'todo' then
    raise exception 'Een gehaalde mijlpaal kan alleen terug naar open'
      using errcode = 'check_violation',
            hint = 'Voortgang loopt alleen omhoog (domeinregel 10).';
  end if;

  -- ⚠️ Zonder tijdstempel is niet te zeggen of het venster nog openstaat, en dan
  --    is het dicht. Zonder deze toets is de vergelijking hieronder NULL en
  --    loopt de rij gewoon door.
  if old.completed_at is null
     or old.completed_at < now() - interval '24 hours' then
    raise exception 'Een gehaalde mijlpaal kan tot 24 uur na het afvinken terug naar open'
      using errcode = 'check_violation',
            hint = 'Het venster is er om een mis-tik te herstellen (QS8-919).';
  end if;

  -- ⚠️ Een afgerond doel gaat niet meer open (`rond_doel_af()`, 0057), en zijn
  --    straf is dan al vervallen. Een open mijlpaal eronder zou dat tegenspreken.
  --    Deze toets leest onder de RLS van de aanroeper: `goals_select` moet minstens
  --    zo ruim blijven als `milestones_write`, anders valt hij stil weg.
  if exists (select 1 from goals g where g.id = old.goal_id and g.status = 'completed') then
    raise exception 'Een mijlpaal van een afgerond doel blijft gehaald'
      using errcode = 'check_violation',
            hint = 'Afronden is niet terug te draaien (QS8-919, V4).';
  end if;

  return new;
end;
$$;

revoke all on function public.bewaak_mijlpaal_terugzetten() from public, anon, authenticated;

drop trigger if exists mijlpaal_terugzetvenster on public.milestones;

-- ⚠️ `before update` en niet `before update of status`: de tweede vorm kijkt naar
--    de SET-lijst van de aanroep en mist een status die een andere trigger zet.
create trigger mijlpaal_terugzetvenster
  before update on public.milestones
  for each row
  when (old.status = 'done' and new.status is distinct from 'done')
  execute function public.bewaak_mijlpaal_terugzetten();
