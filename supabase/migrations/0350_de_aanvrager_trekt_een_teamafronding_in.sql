-- 0350_de_aanvrager_trekt_een_teamafronding_in.sql — wie de afronding van een
-- teamdoel aanvroeg, kan die aanvraag intrekken; niemand anders (QS8-884).
--
-- ⚠️ **Het nummer is voorlopig**, en deze migratie bouwt op 0349 (QS8-878,
--    draft-PR #899). Wie als tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD (voegt alleen een functie toe; een ingetrokken aanvraag is een
-- lege `afronding_gevraagd_*`, dezelfde stand als vóór de aanvraag):
--   drop function if exists public.trek_teamdoel_afronding_in(uuid);
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Bij de mock-up van QS8-878 (09-12-2026): 0326 kent `vraag_teamdoel_afronding()`
--    en `keur_teamdoel_goed()`, maar geen weg terug. Een te vroeg of per vergissing
--    gedane aanvraag bleef openstaan tot iemand hem goedkeurde.
--
--    **Besluit van Quinten (09-12-2026 ±11:10 UTC, reactie op QS8-884):**
--    - intrekken: ja, alleen door de aanvrager zelf, met bevestiging, en zonder
--      bericht aan de groep;
--    - afwijzen: nee. Wie het niet eens is, keurt niet goed. Er bestaat dus
--      nergens een stand "afgewezen" die iemand overkomt (domeinregel 7).
--
-- ⚠️ **Alleen de aanvrager.** Een teamgenoot die intrekt, wijst in feite af, en
--    dat is precies wat het besluit uitsluit. De toets staat op
--    `afronding_gevraagd_door = auth.uid()`, ná de lidtoets: wie de groep verliet
--    trekt niets meer in (dezelfde poort als de twee RPC's van 0326).
--
-- ⚠️ **Geen spoor, en dat is de bedoeling.** Er komt geen systeembericht, geen
--    `group_events`-rij en geen tijdstip van intrekken. Een ingetrokken aanvraag
--    is weer de stand van vóór de aanvraag, en `teamdoel_afrondstand()` (0349)
--    geeft daarna `gevraagd = false`. Wie het intrekken wilde zien, kon dat alleen
--    door te pollen, en dat staat als dossierrij QS8-885.
--
-- ⚠️ **Tegen een gelijktijdige goedkeuring:** `for update` op het teamdoel, zoals
--    in `keur_teamdoel_goed()`. Wie als tweede komt, ziet de stand van de eerste:
--    na een goedkeuring `niet_actief`, na een intrekking `niet_gevraagd`.
--
-- ⚠️ **Een tweede keer intrekken geeft `niet_gevraagd`** en verandert niets.
--
-- ---------------------------------------------------------------------------

create or replace function public.trek_teamdoel_afronding_in(p_team_goal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_team public.team_goals%rowtype;
begin
  if v_uid is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;
  select * into v_team from public.team_goals where id = p_team_goal_id for update;
  -- Eén antwoord voor "bestaat niet" en "geen lid", zoals in 0326.
  if not found or not public.is_group_member(v_team.group_id) then
    return jsonb_build_object('ok', false, 'reason', 'niet_toegestaan');
  end if;
  if v_team.status <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'niet_actief');
  end if;
  if v_team.afronding_gevraagd_op is null or v_team.afronding_gevraagd_door is null then
    return jsonb_build_object('ok', false, 'reason', 'niet_gevraagd');
  end if;
  if v_team.afronding_gevraagd_door <> v_uid then
    return jsonb_build_object('ok', false, 'reason', 'niet_eigen_aanvraag');
  end if;

  update public.team_goals
     set afronding_gevraagd_door = null,
         afronding_gevraagd_op   = null
   where id = p_team_goal_id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.trek_teamdoel_afronding_in(uuid) from public, anon, authenticated;
grant execute on function public.trek_teamdoel_afronding_in(uuid) to authenticated;

comment on function public.trek_teamdoel_afronding_in(uuid) is
  'De aanvrager trekt zijn eigen afrondaanvraag in; niemand anders. Geen bericht en '
  'geen spoor: daarna is het teamdoel weer zonder aanvraag (QS8-884, 0350).';
