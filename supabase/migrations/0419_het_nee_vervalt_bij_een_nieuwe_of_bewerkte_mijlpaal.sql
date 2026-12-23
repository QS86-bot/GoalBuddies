-- 0419_het_nee_vervalt_bij_een_nieuwe_of_bewerkte_mijlpaal.sql — QS8-1049: een nieuwe mijlpaal, of een mijlpaal met een andere titel of omschrijving, laat "nee" of "liever niet" op de gezondheidsvraag vervallen; een "ja" blijft staan
--
-- ⚠️ **Het nummer is voorlopig**: wie als tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD (voegt alleen twee triggers toe; een vervallen antwoord komt niet terug, de gebruiker geeft het opnieuw):
--   drop trigger if exists milestones_nieuw_laat_antwoord_vervallen on public.milestones;
--   drop trigger if exists milestones_tekst_laat_antwoord_vervallen on public.milestones;
--   drop function if exists public.laat_antwoord_vervallen_bij_mijlpaal();
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluit van Quinten, 23-12-2026 (reactie e6107a97 op QS8-974, grens 1), M2 uit de security-review van #1074, optie (b).
-- De automatische mijlpaaltip stuurt bij een doel met "nee" ook de titel en omschrijving van de mijlpaal zonder tik naar
-- Anthropic. Het "nee" ging over het doel. "Afbouwen antidepressiva met huisarts" onder "Fitter worden" ging dus mee.
--
-- ⚠️ **Zelfde vorm als 0395, en met opzet.** De rij gaat weg en er komt geen vlag "verlopen": "geen rij is niet beantwoord"
--    (0367), en elke lezer leest het al zo: `doelcoach` (QS8-974), de koppeling, `bevestig_delen()` en de matcher.
--
-- ⚠️ **Een "ja" blijft staan.** Dat is het strengste antwoord; het laten vervallen zou een doel losser maken.
--
-- ⚠️ **De bevestiging per groep (`doel_deelbevestiging`) blijft staan**, anders dan bij een titelwijziging in 0395. Het
--    besluit gaat over het "nee"; de bevestiging hoort bij een "ja", en dat blijft hier staan. Voorgelegd met de PR.
--
-- ⚠️ **Elke nieuwe mijlpaal telt, ook een die de Doelcoach voorstelde.** De server kan niet zien of een titel van de AI kwam
--    of van de gebruiker, en de gebruiker kan hem vóór het toepassen aanpassen. De prijs: na het toepassen vraagt de
--    weekdoel-AI opnieuw. `/doel/plan` bewaart zijn antwoord daarom ná de mijlpalen van het plan
--    (`src/modules/ai/plan-toepassen.ts`), anders verviel het al bij het aanmaken.
--
-- ⚠️ Een update zonder andere tekst telt niet: afvinken, herordenen en een streefdatum. Hoofdletters en witruimte ook niet,
--    zelfde normalisatie als 0395. Verwijderen telt niet: dan gaat er geen nieuwe tekst mee.
--
-- ⚠️ Twee triggers en geen één: in de `when` van een insert-trigger bestaat `old` niet.
--
-- De naad staat onder test in `tests/rls/mijlpaal-laat-antwoord-vervallen.test.ts`.
--
-- Idempotent: `create or replace` en `drop trigger if exists`.
-- ---------------------------------------------------------------------------

-- ⚠️ Definer: `authenticated` mag in `doel_gevoeligheid` niet wissen (0367).
create or replace function public.laat_antwoord_vervallen_bij_mijlpaal()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- ⚠️ Eerst het antwoord vast, zelfde reden als in 0395: `bevestig_delen()` houdt het met `for share` vast.
  perform 1 from doel_gevoeligheid d where d.goal_id = new.goal_id for update;
  delete from doel_gevoeligheid d where d.goal_id = new.goal_id and d.antwoord <> 'ja';
  return null;
end;
$$;

comment on function public.laat_antwoord_vervallen_bij_mijlpaal() is
  'Een nieuwe mijlpaal of een andere mijlpaaltekst laat "nee" en "liever niet" vervallen; een "ja" blijft (QS8-1049).';

revoke all on function public.laat_antwoord_vervallen_bij_mijlpaal() from public, anon, authenticated;

drop trigger if exists milestones_nieuw_laat_antwoord_vervallen on public.milestones;
create trigger milestones_nieuw_laat_antwoord_vervallen
  after insert on public.milestones
  for each row
  execute function public.laat_antwoord_vervallen_bij_mijlpaal();

-- ⚠️ Hoofdletters en witruimte tellen niet; zelfde vergelijking als 0395. Een lege omschrijving is gelijk aan geen.
drop trigger if exists milestones_tekst_laat_antwoord_vervallen on public.milestones;
create trigger milestones_tekst_laat_antwoord_vervallen
  after update of title, description on public.milestones
  for each row
  when (lower(btrim(regexp_replace(old.title, '\s+', ' ', 'g')))
          is distinct from lower(btrim(regexp_replace(new.title, '\s+', ' ', 'g')))
        or lower(btrim(regexp_replace(coalesce(old.description, ''), '\s+', ' ', 'g')))
          is distinct from lower(btrim(regexp_replace(coalesce(new.description, ''), '\s+', ' ', 'g'))))
  execute function public.laat_antwoord_vervallen_bij_mijlpaal();
