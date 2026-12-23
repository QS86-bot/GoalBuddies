-- 0411_een_niet_lid_neemt_geen_lock_op_het_teamdoel.sql — een niet-lid krijgt
-- `niet_toegestaan` vóórdat het teamdoel vergrendeld wordt, ook bij aanvragen
-- en intrekken (QS8-886).
--
-- ⚠️ **Hernummerd op 13-12-2026 van 0354 naar 0366, en op 22-12-2026 naar
--    0411** (0366 op `main` is de indexdekking), ná de teamdoelketen
--    0359–0365 (QS8-878, 884, 888, 891, 890, 880 en 883) op `main`. Wie als
--    tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD (alleen twee functielichamen; geen data):
--   `vraag_teamdoel_afronding()` terugzetten uit 0326 en
--   `trek_teamdoel_afronding_in()` uit 0360. Alleen de vroege toegangstoets en, in `vraag_`, de groepslock
--   vallen dan weg.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Securityreview van QS8-884 (Laag 1): `vraag_teamdoel_afronding()`,
-- `keur_teamdoel_goed()` en `trek_teamdoel_afronding_in()` deden
-- `select … for update` op het teamdoel vóór `is_group_member()`. Een
-- ingelogde gebruiker die geen lid is maar het id kent, nam zo korte
-- rijvergrendelingen; echte aanroepen wachtten even, en die wachttijd
-- verraadde dat het id bestaat.
--
-- `keur_teamdoel_goed()` is al gerepareerd in 0362 (QS8-891, securityreview
-- L1): daar staat de toegangstoets vóór alle locks. Deze migratie geeft de
-- andere twee dezelfde vorm.
--
-- 📏 Gemeten op de lokale stack met `tests/rls/teamafronding-lidtoets.test.ts`:
-- een sessie houdt het teamdoel `for update` vast; een niet-lid dat aanvraagt
-- of intrekt, wachtte vóór deze migratie tot de `lock_timeout` van PostgREST
-- (3 s, `55P03`) en krijgt nu direct `niet_toegestaan`.
--
-- ⚠️ **Na de `for update` wordt het lidmaatschap opnieuw getoetst**, zoals in
--    0362: wie tussen de twee toetsen vertrekt, krijgt alsnog
--    `niet_toegestaan`. De vroege toets is een rem op de lock, niet de poort.
--
-- ⚠️⚠️ **`vraag_teamdoel_afronding()` vergrendelt de groep vóór het teamdoel**
--    (securityreview QS8-892, M1). Zonder die lock overleefde een aanvraag die
--    tíjdens het archiveren binnenkwam dat archief: 📏 gemeten op de lokale
--    stack, met `archiveer_groep()` in een
--    open transactie gaf een aanvraag van een lid `ok: true` na 5 ms, en na de
--    commit stond de groep op `archived` met een open aanvraag op een lopend
--    teamdoel. `for key share` botst met de `for update` van
--    `archiveer_groep()` en `verlaat_groep()`; de aanvraag wacht dan, en de
--    lidtoets na de lock ziet het archief en geeft `niet_toegestaan`. De
--    volgorde groep → teamdoel is dezelfde als in `keur_teamdoel_goed()` (0362),
--    een vertrek (0361) en het archiveren. `trek_` hoeft hem niet: die wist
--    alleen, en elke volgorde eindigt zonder aanvraag.
--    ⚠️ De lock werkt alleen tegen een archivering die zelf eerst `for update`
--    op de groep neemt, zoals `archiveer_groep()` en `archiveer_organisatie()`.
--    Een kale `update groups set status = 'archived'` botst niet met `for key
--    share` (securityreview 22-12-2026, L1, gemeten). Een client kan die niet
--    doen; een nieuwe route die archiveert, neemt dus eerst `for update`.
--    ⚠️ Dit dekt alleen de race. Een aanvraag die er al stond vóór het
--    archiveren laat `archiveer_groep()` staan; dat sluit QS8-892 (#916, de
--    trigger `afronding_vervalt_bij_archief`, besluit van Quinten 13-12-2026).
--    De twee horen samen: zonder #916 overleeft een oudere aanvraag het archief
--    nog steeds (📏 gemeten in de herreview van deze migratie).
--
-- ⚠️ **Eén antwoord voor "bestaat niet" en "geen lid"** blijft staan: een
--    onbekend id geeft `is_group_member(null)` = onwaar en dus
--    `niet_toegestaan`, net als een bekend id van een andere groep.
--
-- ⚠️ **Een herdefinitie van twee lichamen** (de klasse van QS8-358): de
--    lichamen hieronder zijn die van 0326 (`vraag_teamdoel_afronding`, op geen
--    enkele latere tak herdefinieerd) en 0360 (`trek_teamdoel_afronding_in`), met alleen de
--    vroege toets erbij, en in `vraag_` de groepslock. ⚠️ Bij het hernummeren
--    hoort deze migratie ná het nummer van `trek_` op `main`; anders zet die
--    latere migratie het lichaam zonder de toets stil terug.
--
-- ---------------------------------------------------------------------------

create or replace function public.vraag_teamdoel_afronding(p_team_goal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_team team_goals%rowtype;
begin
  if v_uid is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;
  -- ⚠️ QS8-886 (0411): **eerst de toegang, dan de lock.** Zonder deze toets nam
  --    een niet-lid met een bekend id het teamdoel `for update` vóór hij
  --    `niet_toegestaan` kreeg. Na de lock wordt opnieuw getoetst.
  if not public.is_group_member((select t.group_id from team_goals t where t.id = p_team_goal_id)) then
    return jsonb_build_object('ok', false, 'reason', 'niet_toegestaan');
  end if;
  -- ⚠️ QS8-886 (0411, securityreview QS8-892 M1): **dan de groep, en pas daarna
  --    het teamdoel.** Een archief of vertrek dat nog niet gecommit is, houdt de
  --    groep `for update`; zonder deze lock zag de toets hieronder de groep nog
  --    als levend en overleefde de aanvraag het archief.
  perform 1 from groups g
   where g.id = (select t.group_id from team_goals t where t.id = p_team_goal_id)
     for key share;
  select * into v_team from team_goals where id = p_team_goal_id for update;
  -- ⚠️ Eén antwoord voor "bestaat niet" en "geen lid", zoals bij `neem_aandeel()`.
  if not found or not public.is_group_member(v_team.group_id) then
    return jsonb_build_object('ok', false, 'reason', 'niet_toegestaan');
  end if;
  if v_team.status <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'niet_actief');
  end if;
  -- ⚠️ Een aanvraag van een verwijderd account telt niet meer (securityreview
  --    M1): de foreign key zet de aanvrager op null, en zonder deze regel bleef
  --    het teamdoel voorgoed vastzitten op `al_gevraagd`.
  if v_team.afronding_gevraagd_op is not null and v_team.afronding_gevraagd_door is not null then
    return jsonb_build_object('ok', false, 'reason', 'al_gevraagd');
  end if;
  -- Besluit van Quinten (18-11-2026, review M2): minstens één gedane stap.
  if not exists (select 1 from team_progress_events e where e.team_goal_id = p_team_goal_id) then
    return jsonb_build_object('ok', false, 'reason', 'nog_geen_stap');
  end if;

  update team_goals
     set afronding_gevraagd_door = v_uid,
         afronding_gevraagd_op   = now()
   where id = p_team_goal_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.vraag_teamdoel_afronding(uuid) from public, anon, authenticated;
grant execute on function public.vraag_teamdoel_afronding(uuid) to authenticated;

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
  -- ⚠️ QS8-886 (0411): **eerst de toegang, dan de lock**, zoals hierboven.
  if not public.is_group_member((select t.group_id from public.team_goals t where t.id = p_team_goal_id)) then
    return jsonb_build_object('ok', false, 'reason', 'niet_toegestaan');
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
