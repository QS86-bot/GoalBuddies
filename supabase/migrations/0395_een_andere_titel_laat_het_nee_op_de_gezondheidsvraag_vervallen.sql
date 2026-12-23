-- 0395_een_andere_titel_laat_het_nee_op_de_gezondheidsvraag_vervallen.sql — QS8-980: krijgt een doel een andere titel, dan vervalt "nee" of "liever niet" op de gezondheidsvraag en is het doel weer onbeantwoord; de bevestiging per groep vervalt altijd
--
-- ⚠️ **Draait na 0367, 0368 en 0369.** Zie `docs/DEPLOY.md`.
--
-- ROLLBACK-PAD (voegt alleen twee triggers toe; een vervallen antwoord of bevestiging komt niet terug, de gebruiker geeft het opnieuw):
--   drop trigger if exists goals_titel_laat_antwoord_vervallen on public.goals;
--   drop function if exists public.laat_antwoord_vervallen();
--   drop trigger if exists goal_group_links_doel_eerst_vast on public.goal_group_links;
--   drop function if exists public.zet_doel_vast_bij_ontkoppelen();
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Iemand antwoordt "nee" en maakt er daarna "Stoppen met drinken" van. Dat "nee" ging over een andere titel, maar gold
-- door voor de groepskoppeling en de matcher.
--
-- ⚠️ **De rij gaat weg, en er komt geen vlag "verlopen".** "Geen rij is niet beantwoord" staat al in 0367, en alles wat
--    iets weigert leest het zo: de trigger op `goal_group_links`, `bevestig_delen()`, de matcher en `zoek_buddies_aan()`.
--    Een vlag zou elk van die lezers moeten leren wat verlopen is, en wie hem vergeet laat door.
--
-- ⚠️ **Een "ja" blijft staan.** Dat is het strengste antwoord; het laten vervallen zou een doel losser maken.
--
-- ⚠️ Een bestaande koppeling blijft staan, net als bij 0368. **De bevestiging per groep niet**, ook niet bij
--    een "ja" dat blijft staan (besluit Quinten, 23-12-2026): ze ging over de oude titel. De app vraagt het daarna per groep.
--
-- ⚠️ `doelcoach` leest deze tabel nog niet; dat is QS8-974.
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
  -- ⚠️ Eerst het antwoord vast, ook een "ja" dat blijft: `bevestig_delen()` houdt het met `for share` vast. Zonder dit slot ziet
  --    de laatste delete een bevestiging niet die nog loopt, en geldt die voor de nieuwe titel.
  perform 1 from doel_gevoeligheid d where d.goal_id = new.id for update;
  delete from doel_gevoeligheid d where d.goal_id = new.id and d.antwoord <> 'ja';
  delete from doel_deelbevestiging b where b.goal_id = new.id;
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

-- ⚠️⚠️ **Ontkoppelen pakt het doel nu vóór de bevestiging.** Zonder deze trigger wist de cascade eerst de bevestiging en raakt
--    `noteer_ontkoppeling()` pas daarna `goals` aan, precies andersom dan hierboven. Zet een beheerder iemand uit de groep
--    terwijl die de titel wijzigt, dan is dat een deadlock, en de uitzetting kan de verliezer zijn. Gemeten, 23-12-2026.
create or replace function public.zet_doel_vast_bij_ontkoppelen()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform 1 from goals g where g.id = old.goal_id for no key update;
  return old;
end;
$$;
revoke all on function public.zet_doel_vast_bij_ontkoppelen() from public, anon, authenticated;

drop trigger if exists goal_group_links_doel_eerst_vast on public.goal_group_links;
create trigger goal_group_links_doel_eerst_vast
  before delete on public.goal_group_links
  for each row execute function public.zet_doel_vast_bij_ontkoppelen();
