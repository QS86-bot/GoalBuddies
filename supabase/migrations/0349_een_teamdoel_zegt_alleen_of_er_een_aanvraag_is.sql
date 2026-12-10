-- 0349_een_teamdoel_zegt_alleen_of_er_een_aanvraag_is.sql — een lid leest óf er
-- een afronding is aangevraagd en óf dat zijn eigen aanvraag is, nooit door wie
-- (QS8-878).
--
-- ⚠️ **Het nummer is voorlopig.** Bij het uitdelen droegen negen niet-gelande
--    branches ook een 0349; wie als tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD (voegt alleen een functie toe; er staat geen data in):
--   drop function if exists public.teamdoel_afrondstand(uuid);
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op productie op 09-12-2026, alleen gelezen: de kolomgrant op
--    `team_goals` voor `authenticated` is `id, organization_id, group_id, title,
--    description, target_date, status, created_at`. De vier kolommen
--    `afronding_*` van 0326 staan daar met opzet buiten: wie afrondde is een
--    persoon, en rij 46 in 002 belooft een afronding zonder persoon.
--
--    Het scherm van QS8-878 moet wel weten in welke toestand het staat:
--    aanvragen, wachten op een teamgenoot (je eigen aanvraag), of goedkeuren.
--    Zonder leespad ziet iedereen beide knoppen en weet de aanvrager pas na een
--    druk dat hij zijn eigen aanvraag niet mag goedkeuren.
--
--    **Besluit van Quinten (09-12-2026, V15 = A, via Orchestrator B):** een
--    leesfunctie met precies twee booleans, `gevraagd` en `door_mij`, en nooit
--    wie.
--
-- ⚠️ **Wat deze functie niet teruggeeft, en waarom dat de belofte is.**
--    - Geen persoon en geen tijdstip. Uit een tijdstip plus de chat is af te
--      leiden wie het was, en dat is de omweg die de kolomgrant dichthoudt.
--    - Geen rij voor wie geen actief lid van de teamgroep is: dezelfde poort als
--      `vraag_teamdoel_afronding()` en `keur_teamdoel_goed()` (`is_group_member()`).
--      Een organisatiebeheerder die geen lid is, krijgt dus niets (besluit 36:
--      beheerrechten zonder lid te zijn, en niet meer lezen dan een lid).
--      "Bestaat niet" en "geen lid" geven allebei nul rijen.
--    - `door_mij` zegt alleen iets over de vrager zelf. Is het niet jouw aanvraag,
--      dan weet je dat het een ander lid was, en dat weet je ook uit het feit dat
--      er een aanvraag staat.
--
-- ⚠️ **Dezelfde lezing als de RPC's van 0326.** Een aanvraag van een verwijderd
--    account (`afronding_gevraagd_door` is dan null) telt niet, en een teamdoel
--    dat niet `active` is heeft geen openstaande aanvraag. Anders toont het scherm
--    een goedkeurknop waar `keur_teamdoel_goed()` `niet_gevraagd` op zegt.
--
-- ⚠️ `coalesce(…, false)` op beide kolommen: `null = auth.uid()` is null en geen
--    false, en de generator van `database.types.ts` kan dat niet weten.
--
-- ---------------------------------------------------------------------------

create or replace function public.teamdoel_afrondstand(p_team_goal_id uuid)
returns table (gevraagd boolean, door_mij boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    coalesce(
      t.status = 'active'
        and t.afronding_gevraagd_op is not null
        and t.afronding_gevraagd_door is not null,
      false
    ) as gevraagd,
    coalesce(
      t.status = 'active'
        and t.afronding_gevraagd_op is not null
        and t.afronding_gevraagd_door = (select auth.uid()),
      false
    ) as door_mij
  from public.team_goals t
  where t.id = p_team_goal_id
    and (select auth.uid()) is not null
    and public.is_group_member(t.group_id);
$$;

revoke all on function public.teamdoel_afrondstand(uuid) from public, anon, authenticated;
grant execute on function public.teamdoel_afrondstand(uuid) to authenticated;

comment on function public.teamdoel_afrondstand(uuid) is
  'Of er op dit teamdoel een afronding openstaat, en of dat je eigen aanvraag is. '
  'Nooit wie of wanneer. Nul rijen voor wie geen actief lid van de teamgroep is '
  '(QS8-878, 0349).';
