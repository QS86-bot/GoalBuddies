-- 0352_een_goedkeuring_vergrendelt_de_profielen_voor_het_teamdoel.sql — een
-- accountverwijdering valt niet meer om tegen een gelijktijdige teamgoedkeuring
-- (QS8-891).
--
-- ⚠️ **Het nummer is voorlopig**, en deze migratie bouwt op 0349–0351 (QS8-878,
--    QS8-884 en QS8-888, draft-PR's #899, #902 en #904). QS8-890 neemt op een
--    eigen tak óók 0352. Wie als tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD (alleen een functielichaam; geen data):
--   `keur_teamdoel_goed()` terugzetten uit 0351. Alleen de vroege
--   toegangstoets en het blok `perform 1 from profiles … for key share` vallen
--   dan weg.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Herreview van QS8-888 (Laag 1), daar afgeleid en niet gemeten. 📏 Gemeten op
-- de lokale stack (10-12-2026, `tests/rls/teamgoedkeuring-accountverwijdering.test.ts`
-- op 0351): de aanvrager verwijdert zijn account terwijl een teamgenoot
-- goedkeurt. `verwijder_mijn_account()` viel om met `40P01` ("deadlock
-- detected", HTTP 500); de goedkeuring slaagde.
--
-- De cyclus:
-- - de goedkeuring neemt het teamdoel (`for update`) en daarna, bij de bonusrij
--   in `points_ledger`, `profiles` van de aanvrager (`for key share`, de foreign
--   key);
-- - de verwijdering neemt eerst `profiles` (de cascade vanuit `auth.users`) en
--   daarna het teamdoel (`afronding_gevraagd_door … on delete set null`, en de
--   trigger van 0351).
--
-- ⚠️ **De oplossing: een vaste volgorde, `groups` → `profiles` → het teamdoel.**
--    De goedkeuring neemt de profielen die ze straks via een foreign key nodig
--    heeft (de aandeelhouders, de aanvrager en zichzelf) vóór het teamdoel. Een
--    verwijdering die al bezig is, laat de goedkeuring dan wachten vóórdat die
--    het teamdoel heeft; een goedkeuring die al bezig is, laat de verwijdering
--    wachten op `profiles`. Er is geen herpoging nodig.
--    `for key share` is precies de lock die de foreign key zelf al neemt: hij
--    botst alleen met een delete of een sleutelwijziging, niet met een gewone
--    update van een profiel.
--
-- ⚠️ **Twee bijvangsten uit de securityreview, allebei in dit lichaam.**
--    - M1: de profiellock staat als één `in` over een `union all`, zodat hij
--      `profiles_pkey` gebruikt in plaats van heel `profiles` af te lopen.
--    - L1: de toegangstoets staat nu vóór alle locks. Een niet-lid met een
--      bekend id hield anders `groups`, `profiles` en het teamdoel even vast
--      (die klasse bestond al sinds 0326); het antwoord blijft `niet_toegestaan`.
--
-- ⚠️ **Wat dit niet dekt.** Een aandeel dat ontstaat tussen deze lock en die op
--    het teamdoel, heeft zijn profiel niet vooraf vergrendeld; dan valt die ene
--    persoon terug op de oude volgorde. Dat vraagt drie gelijktijdige
--    handelingen van twee mensen (aandeel nemen, account verwijderen,
--    goedkeuren) en is niet gemeten.
--
-- ⚠️ **Een herdefinitie van een lichaam uit 0351**, de klasse van QS8-358. Het
--    lichaam hieronder is dat van 0351 (de nieuwste definitie op elke remote-tak,
--    10-12-2026; vergeleken met `pg_get_functiondef` op de lokale stack), met
--    twee toevoegingen: de vroege toegangstoets en het blok
--    `perform 1 from profiles … for key share`.
--
-- ---------------------------------------------------------------------------

create or replace function public.keur_teamdoel_goed(p_team_goal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid           uuid := (select auth.uid());
  v_team          team_goals%rowtype;
  v_tz            text;
  v_seizoensbegin date;
  r               record;
begin
  if v_uid is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;
  -- ⚠️ QS8-888 (0351): **eerst de groep, dan het teamdoel.** Een vertrek
  --    (`verlaat_groep()`, `verwijder_lid()`, `ruim_teamlidmaatschappen_op()`)
  --    neemt `groups … for update` en raakt via `afronding_vervalt_bij_vertrek()`
  --    daarna het teamdoel. Deze functie nam eerst het teamdoel en daarna, bij de
  --    foreign key van `points_ledger` en `chat_messages`, de groep: de omgekeerde
  --    volgorde, en dus een deadlock waarin het vertrek omviel (securityreview
  --    QS8-888, M1, nagespeeld). `for key share` is de lock die de foreign key
  --    toch al zou nemen; hij botst met `for update` en niet met een ander die hem
  --    ook neemt. Een id dat niet bestaat vindt geen groep en loopt door naar het
  --    bestaande antwoord `niet_toegestaan`.
  -- ⚠️ QS8-891 (0352, securityreview L1): **eerst de toegang, dan de locks.**
  --    Zonder deze toets nam een niet-lid met een bekend id de locks hieronder
  --    (en sinds 0326 het teamdoel) vóór hij `niet_toegestaan` kreeg, en kon hij
  --    zo met een stroom aanroepen een vertrek of accountverwijdering laten
  --    wachten. Na de `for update` wordt het lidmaatschap opnieuw getoetst.
  if not public.is_group_member((select t.group_id from team_goals t where t.id = p_team_goal_id)) then
    return jsonb_build_object('ok', false, 'reason', 'niet_toegestaan');
  end if;
  perform 1 from groups g
   where g.id = (select t.group_id from team_goals t where t.id = p_team_goal_id)
     for key share;
  -- ⚠️ QS8-891 (0352): **dan de profielen, en pas daarna het teamdoel.** De
  --    bonusrij in `points_ledger` en `afronding_goedgekeurd_door` nemen via hun
  --    foreign key `profiles … for key share`. Deed de goedkeuring dat ná het
  --    teamdoel, dan was het de omgekeerde volgorde van een accountverwijdering
  --    (eerst `profiles`, dan het teamdoel), en viel één van de twee om met
  --    `40P01` (gemeten, zie de kop van 0352). Gesorteerd op id, zodat twee
  --    goedkeuringen elkaar hier ook niet kruisen.
  --    ⚠️ Eén `in` over een `union all` en geen `or`-keten (securityreview M1):
  --    📏 met `or` werd het plan een scan over heel `profiles` met een filter;
  --    zo is het een index scan op `profiles_pkey` per id.
  perform 1 from profiles p
   where p.id in (
           select v_uid
           union all
           select s.user_id from team_goal_shares s where s.team_goal_id = p_team_goal_id
           union all
           select t.afronding_gevraagd_door from team_goals t where t.id = p_team_goal_id)
   order by p.id
     for key share;
  select * into v_team from team_goals where id = p_team_goal_id for update;
  if not found or not public.is_group_member(v_team.group_id) then
    return jsonb_build_object('ok', false, 'reason', 'niet_toegestaan');
  end if;
  if v_team.status <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'niet_actief');
  end if;
  if v_team.afronding_gevraagd_op is null then
    return jsonb_build_object('ok', false, 'reason', 'niet_gevraagd');
  end if;
  -- Review M1: de aanvrager heeft zijn account verwijderd. Dan is er geen
  -- aanvraag meer; een ander lid kan opnieuw aanvragen.
  if v_team.afronding_gevraagd_door is null then
    update team_goals set afronding_gevraagd_op = null where id = p_team_goal_id;
    return jsonb_build_object('ok', false, 'reason', 'niet_gevraagd');
  end if;
  -- Besluit van Quinten (18-11-2026, review M2): minstens één gedane stap, ook
  -- op het moment van goedkeuren.
  if not exists (select 1 from team_progress_events e where e.team_goal_id = p_team_goal_id) then
    return jsonb_build_object('ok', false, 'reason', 'nog_geen_stap');
  end if;
  -- Domeinregel 3: nooit jezelf. De trigger en de CHECK houden dit ook tegen;
  -- hier staat het voor een nette reden.
  if v_team.afronding_gevraagd_door = v_uid then
    return jsonb_build_object('ok', false, 'reason', 'eigen_afronding');
  end if;

  update team_goals
     set status                     = 'completed',
         afronding_goedgekeurd_door = v_uid,
         afronding_goedgekeurd_op   = now()
   where id = p_team_goal_id;

  -- Het lopende kwartaal in de tijdzone van de teamgroep (besluit 1).
  -- `seizoensgrens()` geeft het vórige seizoen; het lopende begint de dag na
  -- zijn einde. Altijd 'quarterly', nooit `groups.season_cadence`.
  select g.tz into v_tz from groups g where g.id = v_team.group_id;
  select s.season_end + 1 into v_seizoensbegin
    from public.seizoensgrens(v_tz, 'quarterly', now()) s;

  -- De stand op dit moment (besluit 4): een gekoppeld aandeel, actief lid van
  -- de teamgroep én van de organisatie.
  for r in
    select s.user_id
      from team_goal_shares s
      join goal_group_links l     on l.goal_id = s.goal_id and l.group_id = v_team.group_id
      join group_members m        on m.group_id = v_team.group_id
                                 and m.user_id  = s.user_id
                                 and m.status  <> 'inactive'
      join organization_members o on o.organization_id = v_team.organization_id
                                 and o.user_id = s.user_id
                                 and o.status  = 'active'
     where s.team_goal_id = p_team_goal_id
     order by s.user_id
  loop
    -- ⚠️ Eén persoon tegelijk: zonder deze lock kunnen twee teamdoelen die
    --    tegelijk worden goedgekeurd allebei "nog geen bonus dit seizoen" zien.
    perform pg_advisory_xact_lock(hashtextextended('teambonus:' || r.user_id::text, 0));

    -- Ten hoogste één teambonus per persoon per seizoen (besluit 35). Wie hem
    -- al heeft, ziet niets (besluit 3).
    -- De lock en deze toets geven een nette weg; de grendel is de unieke index
    -- op (user_id, seizoen), en `on conflict do nothing` laat hem zwijgen.
    if exists (
      select 1 from points_ledger pl
       where pl.user_id = r.user_id
         and pl.reason  = 'team_goal_bonus'
         and pl.seizoen = v_seizoensbegin
    ) then
      continue;
    end if;

    -- Eenmalig per persoon per teamdoel: `points_ledger_dedupe_idx` op
    -- (user_id, reason, ref_type, ref_id, ronde). Eenmalig per kwartaallabel:
    -- `points_ledger_teambonus_per_seizoen_idx`.
    insert into points_ledger (user_id, group_id, delta, reason, ref_type, ref_id, seizoen)
    values (r.user_id, v_team.group_id, 2, 'team_goal_bonus', 'team_goal', p_team_goal_id, v_seizoensbegin)
    on conflict do nothing;
  end loop;

  -- Het afrondbericht van 0323: geen persoon, geen titel.
  perform plaats_systeembericht(v_team.group_id, 'team_goal_completed', 'Het team heeft een teamdoel afgerond.');

  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.keur_teamdoel_goed(uuid) from public, anon, authenticated;
grant execute on function public.keur_teamdoel_goed(uuid) to authenticated;
