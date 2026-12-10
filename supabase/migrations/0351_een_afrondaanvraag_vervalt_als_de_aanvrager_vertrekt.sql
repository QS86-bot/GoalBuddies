-- 0351_een_afrondaanvraag_vervalt_als_de_aanvrager_vertrekt.sql — wie de
-- groep, de organisatie of zijn account verlaat, laat geen afrondaanvraag van
-- een teamdoel achter (QS8-888).
--
-- ⚠️ **Het nummer is voorlopig**, en deze migratie bouwt op 0349 en 0350
--    (QS8-878 en QS8-884, draft-PR's #899 en #902). Wie als tweede merget,
--    hernummert (QS8-318).
--
-- ROLLBACK-PAD (voegt alleen een functie en een trigger toe; een vervallen
-- aanvraag is dezelfde stand als vóór de aanvraag, en die komt niet terug):
--   drop trigger if exists group_members_afronding_vervalt on public.group_members;
--   drop function if exists public.afronding_vervalt_bij_vertrek();
--   -- en `keur_teamdoel_goed()` terugzetten uit 0326 (alleen de regel
--   -- `perform 1 from groups … for key share` valt dan weg).
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten in `tests/rls/teamafronding-intrekken.test.ts` (QS8-884, 09-12-2026):
--    een aanvrager die de groep verlaat, kan zijn aanvraag niet meer intrekken.
--    Geen ander lid kan opnieuw aanvragen (`al_gevraagd`), maar een teamgenoot
--    kan de aanvraag nog wel goedkeuren.
--
--    **Besluit van Quinten (09-12-2026 ±11:55 UTC, QS8-888):** de aanvraag
--    vervalt bij vertrek. Daarna kan een ander lid opnieuw aanvragen, en er
--    komt geen bericht of spoor in de groep (domeinregel 7).
--
-- ⚠️ **Waarom een trigger op `group_members` en niet in elke RPC.** Gemeten op
--    de lokale stack (09-12-2026): alle vier de vertrekroutes landen op die
--    tabel.
--    - `verlaat_groep()` haalt de rij weg (`delete from group_members`);
--      een uitzetting (`verwijder_lid()`) zet `status` op `inactive`.
--      ⚠️ Versmal de trigger dus niet tot `update of status`: dan valt de
--      gewoonste route weg (securityreview QS8-888, L3).
--    - `verlaat_organisatie()` zet via `ruim_teamlidmaatschappen_op()` (0317) het
--      lidmaatschap van elke teamgroep op `inactive`.
--    - Een accountverwijdering haalt de rij weg via de cascade vanuit
--      `profiles`, en zet `afronding_gevraagd_door` op het teamdoel via de
--      foreign key op null.
--    Eén trigger vangt ook een vijfde route die er morgen bij komt. Dezelfde
--    vorm als `sluit_gedeelde_taken()` (0248), om dezelfde reden: bewust geen
--    toets op `old.status`, want tweemaal laten vervallen is een lege UPDATE.
--
-- ⚠️ **Een accountverwijdering: de foreign key is eerst.** 📏 Gemeten op de
--    lokale stack (09-12-2026): wanneer deze trigger bij een accountverwijdering
--    vuurt, heeft `afronding_gevraagd_door … on delete set null` de aanvrager al
--    op null gezet. Zonder de tak `afronding_gevraagd_door is null` bleef het
--    tijdstip staan (de aanvraag telde al niet, 0326 M1 en 0349, maar er bleef
--    een tijdstip zonder persoon achter). Die tak laat alleen in dezelfde groep
--    een aanvraag zonder aanvrager vervallen.
--
-- ⚠️ **Een groep die zelf verdwijnt.** `bewaak_teamdoel()` weigert een UPDATE
--    op een teamdoel zonder groep. Daarom raakt de trigger niets aan als de
--    groep niet meer bestaat. 📏 Gemeten: zonder die toets blijft het verwijderen
--    van een groep toch slagen, omdat de teamdoelen dan al weg zijn
--    (`team_goals.group_id … on delete cascade`). De toets is een vangnet voor de
--    andere volgorde, en lokaal niet rood te krijgen.
--
-- ⚠️ **Geen spoor.** Geen systeembericht, geen `group_events`-rij, geen
--    tijdstip. Alleen een lopend teamdoel (`status = 'active'`): een afgerond
--    teamdoel is definitief (0326), en daar blijven vrager en goedkeurder staan.
--
-- ---------------------------------------------------------------------------

create or replace function public.afronding_vervalt_bij_vertrek()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lid   uuid := coalesce(new.user_id, old.user_id);
  v_groep uuid := coalesce(new.group_id, old.group_id);
begin
  -- `status` kent alleen `active` en `inactive` (`group_members_status_valid`).
  if tg_op = 'UPDATE' and new.status <> 'inactive' then
    return new;
  end if;
  -- Een cascade vanuit `groups`: de teamdoelen gaan met de groep mee.
  if not exists (select 1 from public.groups g where g.id = v_groep) then
    return coalesce(new, old);
  end if;

  update public.team_goals t
     set afronding_gevraagd_door = null,
         afronding_gevraagd_op   = null
   where t.group_id = v_groep
     and t.status   = 'active'
     and t.afronding_gevraagd_op is not null
     and (t.afronding_gevraagd_door = v_lid or t.afronding_gevraagd_door is null);

  return coalesce(new, old);
end;
$$;

revoke all on function public.afronding_vervalt_bij_vertrek() from public, anon, authenticated;

drop trigger if exists group_members_afronding_vervalt on public.group_members;
create trigger group_members_afronding_vervalt
  after delete or update of status on public.group_members
  for each row execute function public.afronding_vervalt_bij_vertrek();

comment on function public.afronding_vervalt_bij_vertrek() is
  'Wie een teamgroep verlaat (eigen vertrek, uitzetting, organisatievertrek of '
  'accountverwijdering), laat geen afrondaanvraag van een lopend teamdoel achter. '
  'Geen bericht en geen spoor (QS8-888, 0351).';

-- ---------------------------------------------------------------------------
-- Aanvragen die al bleven hangen (securityreview QS8-888, L1)
-- ---------------------------------------------------------------------------
--
-- Een aanvrager die vóór deze migratie vertrok, liet een aanvraag achter die de
-- trigger niet meer ziet. Eén keer opruimen, met dezelfde regel als de trigger:
-- een lopend teamdoel waarvan de aanvrager geen actief lid van de teamgroep is,
-- of geen aanvrager meer heeft. Idempotent: een tweede run vindt niets.
update public.team_goals t
   set afronding_gevraagd_door = null,
       afronding_gevraagd_op   = null
 where t.status = 'active'
   and t.afronding_gevraagd_op is not null
   and (t.afronding_gevraagd_door is null
        or not exists (
          select 1 from public.group_members m
           where m.group_id = t.group_id
             and m.user_id  = t.afronding_gevraagd_door
             and m.status  <> 'inactive'));

-- ---------------------------------------------------------------------------
-- De lockvolgorde van `keur_teamdoel_goed()` (securityreview QS8-888, M1)
-- ---------------------------------------------------------------------------
--
-- ⚠️ **Een herdefinitie van een lichaam uit 0326**, en dat is de klasse van
--    QS8-358. Het lichaam hieronder is dat van 0326 (de enige eerdere definitie,
--    09-12-2026 nagelezen met `pg_get_functiondef` op de lokale stack), met
--    één toevoeging: de groepsvergrendeling vóór het teamdoel. Verder niets.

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
  perform 1 from groups g
   where g.id = (select t.group_id from team_goals t where t.id = p_team_goal_id)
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
