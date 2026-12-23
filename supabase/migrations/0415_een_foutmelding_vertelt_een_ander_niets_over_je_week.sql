-- 0415_een_foutmelding_vertelt_een_ander_niets_over_je_week.sql — een niet-eigenaar krijgt op `completions` altijd hetzelfde antwoord (QS8-983)
--
-- ROLLBACK-PAD:
--   Zet `niveau_uit_dagen()` terug naar 0391 (batch M; vóór de batch 0140 §7), `enforce_evidence_policy()` naar 0231 en
--   `pin_completion_cycle()` naar 0006, en daarna:
--   drop function if exists public.weekdoel_van_een_ander(uuid);
--   Er gaan geen gegevens verloren: deze migratie wijzigt geen enkele rij.
--
-- In de batch (M) stond 0391 (QS8-991) vóór deze migratie. Zijn `v_ander` wordt hier `weekdoel_van_een_ander()`:
-- laat bewust vallen: v_ander    boolean;
-- laat bewust vallen: -- Er is een sessie, en het weekdoel is niet van die gebruiker of bestaat niet.
-- laat bewust vallen: v_ander := (select auth.uid()) is not null
-- laat bewust vallen: and not exists (
-- laat bewust vallen: select 1 from goals g where g.id = w.goal_id and g.owner_id = (select auth.uid())
-- laat bewust vallen: if v_ander then return new; end if;
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 22-12-2026, als ingelogde niet-eigenaar op de lokale stack: nul rijen in
-- `day_checkins`, en toch deze foutmelding op een poging om een voltooiing in te voegen:
--
--   Deze week staat op 2 van de 3 dagen en haalt de vloer niet
--
-- Een before-trigger antwoordt vóór de policy. Het id van het weekdoel volstaat, en dat
-- leest een groepsgenoot ook in een beschermde groep. Wie het elke dag herhaalt, ziet
-- welke dagen iemand oversloeg. Rij 27 van `docs/decisions/002-domeinregel7-oppervlakken.md`
-- belooft dat de groep hier niets van ziet.
--
-- ---------------------------------------------------------------------------
-- De regel
-- ---------------------------------------------------------------------------
--
-- Is de invoerder niet de eigenaar van het weekdoel, dan zwijgt de trigger en weigert
-- `completions_insert` de rij met 42501. Zelfde regel als 0198. Er gaat geen handhaving
-- verloren: die policy eist het eigenaarschap toch.
--
-- ⚠️ **Drie triggers en niet één.** Het antwoord moet voor élk weekdoel van een ander
--    hetzelfde zijn. `enforce_evidence_policy()` noemde de bewijseis van de groep, en
--    `pin_completion_cycle()` verklapte of een id bestaat. Eén die blijft praten, is een lek.
--
-- ⚠️ **De regel staat bij elke `raise` en niet bovenaan de functie.** Deze triggers
--    weigeren niet alleen, ze vullen ook `cycle_start_date` en `achieved_level`. 📏 Met de
--    regel bovenaan bleef dat achterwege zodra er onder andermans sessie met verhoogde
--    rechten geschreven werd: 3 RLS-tests rood op een lege `cycle_start_date`.
--
-- ⚠️ Zonder sessie (`service_role`) verandert er niets: dan geldt elke toets zoals altijd.
--
-- Idempotent: alleen `create or replace`.

begin;

create or replace function public.weekdoel_van_een_ander(p_weekdoel uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select (select auth.uid()) is not null
     and not exists (
       select 1
       from weekly_goals w
       join goals g on g.id = w.goal_id
       where w.id = p_weekdoel and g.owner_id = (select auth.uid())
     );
$$;

comment on function public.weekdoel_van_een_ander(uuid) is
  'Waar als er een sessie is en het weekdoel niet van die gebruiker is, of niet bestaat. '
  'Voor before-triggers: die antwoorden vóór de policy en moeten dan zwijgen (0415). '
  'Niet uitvoerbaar voor clients.';

revoke all on function public.weekdoel_van_een_ander(uuid) from public, anon, authenticated;

create or replace function public.niveau_uit_dagen()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  w        weekly_goals%rowtype;
  gehaald  integer;
  ondergrens integer;
begin
  select * into w from weekly_goals where id = new.weekly_goal_id;

  if w.id is null then
    if weekdoel_van_een_ander(new.weekly_goal_id) then return new; end if;
    raise exception 'Weekdoel % bestaat niet', new.weekly_goal_id;
  end if;

  -- Een gewoon weekdoel: niets aan de hand, de gebruiker kiest zelf.
  -- ⚠️ QS8-991 (0391), in de batch erbij: een week met alleen een vloer in dagen telt ook haar dagen.
  if w.floor_days is null and w.ceiling_days is null then
    return new;
  end if;

  select count(*)::integer into gehaald
  from day_checkins d
  where d.weekly_goal_id = new.weekly_goal_id;

  -- ⚠️ Zonder vloer is het plafond de ondergrens. Dat is geen strengheid maar
  --    wat "geen vloer" betekent: er is één niveau, en dat haal je of niet.
  ondergrens := coalesce(w.floor_days, w.ceiling_days);

  if gehaald < ondergrens then
    if weekdoel_van_een_ander(new.weekly_goal_id) then return new; end if;
    raise exception
      'Deze week staat op % van de % dagen en haalt de vloer niet',
      gehaald, ondergrens
      using errcode = 'check_violation';
  end if;

  -- ⚠️ Zonder plafond is `gehaald >= null` NULL en valt `case` op `else`. Dat staat hier met zoveel woorden, want een
  --    vergelijking met NULL die toevallig goed uitvalt, is de fout waar deze migratie voor bestaat.
  new.achieved_level := case
    when w.ceiling_days is not null and gehaald >= w.ceiling_days then 'ceiling'
    else 'floor'
  end;

  return new;
end;
$$;

create or replace function public.enforce_evidence_policy()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  eis text;
begin
  -- De strengste eis van alle gekoppelde groepen wint. Een doel kan aan
  -- meerdere groepen hangen (5.5); anders bepaalt de losste groep hoeveel
  -- bewijs alle andere krijgen.
  select case
           when bool_or(g.evidence_policy = 'note_and_attachment') then 'note_and_attachment'
           when bool_or(g.evidence_policy = 'note_required')       then 'note_required'
           else 'optional'
         end
    into eis
  from weekly_goals w
  join goal_group_links l on l.goal_id = w.goal_id
  join groups g on g.id = l.group_id
  where w.id = new.weekly_goal_id;

  -- Geen groep, geen eis. Solo werken mag, en dan is er niemand die bewijs
  -- vraagt (er is ook niemand die goedkeurt).
  if eis is null or eis = 'optional' then
    return new;
  end if;

  -- Beide eisen vragen een notitie; alleen de strengste vraagt er een bijlage
  -- bovenop. De notitietoets staat daarom vóór de vertakking en niet erin.
  if new.note is null or btrim(new.note) = '' then
    if weekdoel_van_een_ander(new.weekly_goal_id) then return new; end if;
    raise exception 'Deze groep vraagt om een korte notitie bij het afronden'
      using errcode = 'check_violation';
  end if;

  -- ⚠️ Dit is de tak die 0150 heeft weggehaald omdat hij niets deed. Hij toetst
  --    nu écht, en `tests/rls/bewijseis.test.ts` wordt rood als hij verdwijnt.
  --    Let op de vorm: `attachment_url` is `not null`-loos én kan leeg zijn, en
  --    een lege string is geen bijlage.
  if eis = 'note_and_attachment'
     and (new.attachment_url is null or btrim(new.attachment_url) = '') then
    if weekdoel_van_een_ander(new.weekly_goal_id) then return new; end if;
    raise exception 'Deze groep vraagt om een foto als bewijs bij het afronden'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create or replace function public.pin_completion_cycle()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  juiste date;
begin
  select w.cycle_start_date into juiste
  from weekly_goals w
  where w.id = new.weekly_goal_id;

  if juiste is null then
    if weekdoel_van_een_ander(new.weekly_goal_id) then return new; end if;
    raise exception 'Weekdoel % bestaat niet', new.weekly_goal_id;
  end if;

  -- Niet weigeren maar overschrijven. De client heeft hier niets te kiezen, en
  -- een foutmelding zou suggereren dat er iets te kiezen viel.
  new.cycle_start_date := juiste;

  return new;
end;
$$;

revoke all on function public.niveau_uit_dagen() from public, anon, authenticated;
revoke all on function public.enforce_evidence_policy() from public, anon, authenticated;
revoke all on function public.pin_completion_cycle() from public, anon, authenticated;

commit;
