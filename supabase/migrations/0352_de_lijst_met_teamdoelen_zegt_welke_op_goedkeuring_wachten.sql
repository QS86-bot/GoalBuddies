-- 0352_de_lijst_met_teamdoelen_zegt_welke_op_goedkeuring_wachten.sql — de
-- lijst met teamdoelen leest in één verzoek welke teamdoelen op goedkeuring
-- wachten, zonder ooit te zeggen wie de afronding aanvroeg (QS8-883).
--
-- ⚠️ **Het nummer is voorlopig**, en deze migratie bouwt op 0349 tot en met
--    0351 (QS8-878, QS8-884 en QS8-888, draft-PR's #899, #902 en #904). Wie als
--    tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD (voegt alleen een functie toe; er staat geen data in):
--   drop function if exists public.teamdoelen_wachtend(uuid[]);
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- **Besluit van Quinten (09-12-2026, V18 = A, QS8-883):** geen systeembericht
-- wanneer er een afronding wordt aangevraagd, maar wel een label "wacht op
-- goedkeuring" in de lijst met teamdoelen. Het label noemt geen persoon. De
-- bron is `gevraagd` uit de leesfunctie van 0349, nooit `door_mij` en nooit wie.
--
-- 📏 De lijst (`app/groep/teamdoelen/[id].tsx`) bladert met
--    `TEAMDOELEN_PER_PAGINA = 20`. Per rij `teamdoel_afrondstand()` aanroepen
--    zou twintig verzoeken per bladzijde zijn: de N+1 die regel 12 verbiedt en
--    die de kop van dat scherm al noemt. Daarom één functie per bladzijde, die de
--    ids van die bladzijde krijgt.
--
-- ⚠️ **Wat deze functie teruggeeft, en wat niet.**
--    - Alleen de ids van teamdoelen waarop een aanvraag openstaat. Geen persoon,
--      geen tijdstip, en geen `door_mij`: het label is voor iedereen in de groep
--      hetzelfde.
--    - Alleen teamdoelen in een groep waar je actief lid bent: dezelfde poort
--      (`is_group_member()`) als `teamdoel_afrondstand()` en de RPC's van 0326.
--      Een id van een teamdoel buiten jouw groepen geeft niets terug, net als
--      een id dat niet bestaat. De functie is dus geen orakel op het bestaan van
--      een teamdoel.
--    - Dezelfde lezing van "openstaand" als 0349: een lopend teamdoel, met een
--      tijdstip én een aanvrager. Een aanvraag die bij vertrek verviel (0351),
--      telt niet.
--
-- ⚠️ **Een grens op het aantal ids.** De client stuurt een bladzijde van twintig.
--    Meer dan honderd weigert de functie, zodat één verzoek niet de hele tabel
--    kan aflopen. Een lege of ontbrekende lijst geeft niets.
--
-- ---------------------------------------------------------------------------

create or replace function public.teamdoelen_wachtend(p_team_goal_ids uuid[])
returns setof uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_team_goal_ids), 0) > 100 then
    raise exception 'Te veel teamdoelen in één verzoek' using errcode = '22023';
  end if;

  return query
    select t.id
      from public.team_goals t
     where t.id = any (coalesce(p_team_goal_ids, '{}'::uuid[]))
       and t.status = 'active'
       and t.afronding_gevraagd_op is not null
       and t.afronding_gevraagd_door is not null
       and public.is_group_member(t.group_id)
     order by t.id;
end;
$$;

revoke all on function public.teamdoelen_wachtend(uuid[]) from public, anon, authenticated;
grant execute on function public.teamdoelen_wachtend(uuid[]) to authenticated;

comment on function public.teamdoelen_wachtend(uuid[]) is
  'Welke van deze teamdoelen op goedkeuring wachten, voor het label in de lijst. '
  'Alleen ids, nooit wie of wanneer; alleen in groepen waar je actief lid bent; '
  'hoogstens honderd ids per verzoek (QS8-883, 0352).';
