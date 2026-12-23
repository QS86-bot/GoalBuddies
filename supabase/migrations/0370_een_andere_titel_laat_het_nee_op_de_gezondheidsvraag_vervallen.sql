-- 0370_een_andere_titel_laat_het_nee_op_de_gezondheidsvraag_vervallen.sql — QS8-980: krijgt een doel een andere titel, dan vervalt "nee" of "liever niet" op de gezondheidsvraag en is het doel weer onbeantwoord
--
-- ⚠️ **Draait na 0367, 0368 en 0369.** Zie `docs/DEPLOY.md`.
--
-- ROLLBACK-PAD (voegt alleen een trigger toe; een vervallen antwoord komt niet terug, de gebruiker geeft het opnieuw):
--   drop trigger if exists goals_titel_laat_antwoord_vervallen on public.goals;
--   drop function if exists public.laat_antwoord_vervallen();
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Iemand antwoordt "nee" en maakt er daarna "Stoppen met drinken" van. Dat "nee" ging over een andere titel, maar gold
-- door voor de groepskoppeling, de matcher en de AI.
--
-- ⚠️ **De rij gaat weg, en er komt geen vlag "verlopen".** "Geen rij is niet beantwoord" staat al in 0367, en alles wat
--    iets weigert leest het zo: de trigger op `goal_group_links`, `bevestig_delen()`, de matcher, `zoek_buddies_aan()` en
--    `doelcoach`. Een vlag zou elk van die lezers moeten leren wat verlopen is, en wie hem vergeet laat door.
--
-- ⚠️ **Een "ja" blijft staan.** Dat is het strengste antwoord; het laten vervallen zou een doel losser maken.
--
-- ⚠️ Een bestaande koppeling blijft staan, net als bij 0368.
--
-- ---------------------------------------------------------------------------

-- ⚠️ Definer: `authenticated` mag in `doel_gevoeligheid` niet wissen (0367).
create or replace function public.laat_antwoord_vervallen()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from doel_gevoeligheid d where d.goal_id = new.id and d.antwoord <> 'ja';
  return null;
end;
$$;
revoke all on function public.laat_antwoord_vervallen() from public, anon, authenticated;

-- ⚠️ Hoofdletters en witruimte tellen niet; het scherm vergelijkt hetzelfde (`andereTitel()`).
drop trigger if exists goals_titel_laat_antwoord_vervallen on public.goals;
create trigger goals_titel_laat_antwoord_vervallen
  after update on public.goals
  for each row
  when (lower(btrim(regexp_replace(old.title, '\s+', ' ', 'g')))
        is distinct from lower(btrim(regexp_replace(new.title, '\s+', ' ', 'g'))))
  execute function public.laat_antwoord_vervallen();
