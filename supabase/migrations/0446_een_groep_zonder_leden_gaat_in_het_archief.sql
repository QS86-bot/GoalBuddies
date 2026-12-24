-- 0446_een_groep_zonder_leden_gaat_in_het_archief.sql — zodra het laatste lid weg is, gaat de groep in het archief (QS8-1077)
--
-- ⚠️ Gebouwd als voorlopige 0439. In batch R4b (24-12-2026) hernummerd naar 0446, achter 0439–0445 van QS8-1065 en QS8-1066.
--
-- ROLLBACK-PAD:
--   drop trigger if exists group_members_lege_groep_archief on public.group_members;
--   drop function if exists public.archiveer_lege_groep();
--   (Een groep die deze trigger al archiveerde blijft gearchiveerd; terug kan alleen met heropen_groep(), en dat
--   eist een actieve beheerder. Er wordt niets verwijderd, dus het rollback-pad verliest geen gegevens.)
--   De eenmalige inhaalslag onderaan zet je zo terug (elke groep draagt haar eigen spoorrij, `reden: geen_leden_inhaal`):
--     do $rb$ declare r record; begin
--       for r in select e.group_id, e.old_value->>'status' as oud from public.group_events e
--                where e.event_type = 'group_archived' and e.new_value->>'reden' = 'geen_leden_inhaal' loop
--         perform set_config('app.heropent_groep', r.group_id::text, true);
--         update public.groups set status = r.oud where id = r.group_id and status = 'archived';
--       end loop;
--       perform set_config('app.heropent_groep', '', true);
--     end $rb$;
--     delete from public.group_events where event_type = 'group_archived' and new_value->>'reden' = 'geen_leden_inhaal';
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten door Orchestrator U op 24-12-2026: groep 24f0af is automatisch gevormd, alle drie de leden verwijderden
-- hun account, en de groep staat nog op `active` met nul leden. 📏 Op productie (alleen gelezen, 24-12-2026): precies
-- **één** groep die niet gearchiveerd is en geen lid meer heeft met een status anders dan `inactive`, en dat is die.
--
-- Besluit van Quinten (reactie op QS8-1077, 24-12-2026): een groep zonder leden wordt gearchiveerd zodra het laatste
-- lid weg is, voor **alle** groepen, en er wordt niets verwijderd.
--
-- ---------------------------------------------------------------------------
-- Waarom het gat er was terwijl 0102 dit al deed
-- ---------------------------------------------------------------------------
--
-- `verlaat_groep()` (§6b) en `verwijder_mijn_account()` (de lus over de sologroepen, laatst in 0403) archiveren al een
-- groep waarvan de vertrekker het laatste lid is. Allebei via `archiveer_groep()`, en die eist een **actieve
-- beheerder**. In `verlaat_groep()` staat het archiveren bovendien in de tak `v_rol = 'admin'`.
--
-- Een automatisch gevormde groep heeft geen beheerder. Daar weigert `archiveer_groep()` met `not_admin`, het
-- resultaat wordt met `perform` weggegooid, en de groep blijft levend achter. Dat is de klasse van vraag 5 van regel
-- 18: elk onderdeel klopt, en de keten loopt op waardeniveau dood. Hetzelfde gat had een gewoon lid dat als laatste
-- vertrekt nadat de beheerder al weg was, en een account dat buiten de app om verwijderd wordt (dashboard,
-- `service_role`): dan loopt er helemaal geen functie, alleen de cascade.
--
-- ---------------------------------------------------------------------------
-- Waarom een trigger op `group_members` en niet een derde plek in een functie
-- ---------------------------------------------------------------------------
--
-- "Het laatste lid is weg" is een eigenschap van de tabel `group_members` en niet van een handeling: er zijn minstens
-- vier wegen naartoe (zelf vertrekken, verwijderd worden, je account opzeggen, een cascade van `auth.users`). Een
-- trigger dekt ze alle vier, ook de vijfde die er later bijkomt. Zelfde redenering als de trigger van 0412.
--
-- ⚠️ **De trigger vervangt de bestaande aanroepen niet.** `verlaat_groep()` en `verwijder_mijn_account()` archiveren
--    een beheerde groep nog steeds zelf, met de vertrekker als `actor_id`. Daarna vindt deze trigger een groep die al
--    gearchiveerd is en doet niets. Er komt dus geen tweede `group_archived`-rij.
--
-- ⚠️ **Een eigen schrijfopdracht op `groups.status`, en dus een rij in het register van `pin:controle`.** Hergebruik
--    van `archiveer_groep()` kan hier niet: die eist een actieve beheerder, en die is er per definitie niet meer. De
--    waarden zijn hardgecodeerd (`archived`) en de rij komt uit `old.group_id`, dezelfde begrenzing als `wek_groep`.
--
-- ⚠️ **Eerst vergrendelen, dan tellen.** Vertrekken de laatste twee leden tegelijk, dan ziet zonder slot elke
--    transactie de ander nog als lid, en archiveert geen van beide. Met het slot wacht de tweede, en zijn tweede
--    telling (een nieuw statement, dus een nieuwe momentopname) ziet het vertrek van de eerste. Het slot is
--    `for no key update`, omdat `for update` botst met het `for key share` dat `verwijder_mijn_account()` sinds 0403
--    op al je groepen houdt: twee leden die tegelijk opzeggen liepen daarop vast (40P01, nagespeeld in de
--    securityreview van dit issue). Twee keer `for no key update` botst wel met elkaar, en dat is de serialisatie die
--    de race dichthoudt.
--
-- ⚠️ **Geen telling vóór het slot**, ook al zou dat een gewoon vertrek het slot besparen. Vertrekken de laatste twee
--    tegelijk, dan ziet elk van beide zonder slot de ander nog als lid (diens delete is nog niet gecommit), stopt, en
--    blijft de groep levend met nul leden: precies de fout van dit issue. Het slot kost een gewoon vertrek een korte
--    wachttijd op de groepsrij; dat is de prijs.
--
-- ⚠️⚠️ **Afwijking van "alle groepen": een teamgroep blijft levend.** 0403 sluit teamgroepen bewust uit (QS8-659,
--    A1): een team is van de organisatie, en een gearchiveerd team kan niemand heropenen, want `heropen_groep()` eist
--    een actieve beheerder in de groep en een organisatiebeheerder telt daar niet. Deze trigger zou dat besluit stil
--    terugdraaien. Dit is de omkeerbare keuze: teams erbij nemen kan later, een gearchiveerd team terughalen niet.
--    Bevestigd door Quinten op 24-12-2026 (via Orchestrator B, reactie op QS8-1077): teams blijven erbuiten.
--
-- ⚠️ **Geen systeembericht en geen melding.** Er is niemand meer om het te lezen. Het spoor staat in `group_events`,
--    met `actor_id null` en `reden: geen_leden`, zodat een archief door een beheerder en een archief door deze
--    trigger uit elkaar te houden zijn.
--
-- ⚠️ **De groepen die al leeg zijn: een eenmalige inhaalslag onderaan.** De trigger vuurt alleen bij een vertrek, dus
--    een groep die vandaag al zonder leden staat, zou levend blijven. Besluit van Quinten (24-12-2026, via
--    Orchestrator B, reactie op QS8-1077): archiveer die in dezelfde migratie eenmalig mee, behalve teams, en
--    verwijder niets. 📏 Op productie is dat er één (24f0af). Elke gearchiveerde groep krijgt een spoorrij met
--    `reden: geen_leden_inhaal`, zodat ze van een archief door de trigger te onderscheiden en terug te zetten is.
--    Idempotent: een tweede run vindt geen levende lege groep meer en schrijft niets.
--
-- ---------------------------------------------------------------------------

create or replace function public.archiveer_lege_groep()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  v_oud text;
  v_org uuid;
begin
  -- Alleen een lid dat er wás en nu weg is: een rij die verdwijnt, of een status die naar `inactive` gaat.
  if old.status = 'inactive' then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.status <> 'inactive' then
    return null;
  end if;

  -- ⚠️ `for no key update` en niet `for update`: `verwijder_mijn_account()` houdt sinds 0403 een `for key share` op
  --    al zijn groepen, en `for update` botst daarmee. Twee leden die tegelijk opzeggen, liepen dan vast (40P01,
  --    nagespeeld in de securityreview). `for no key update` botst er niet mee en serialiseert twee aanroepen van
  --    deze trigger nog wel onderling.
  select g.status, g.organization_id into v_oud, v_org
  from groups g
  where g.id = old.group_id
  for no key update;

  -- Bestaat de groep niet meer (een cascade vanaf `groups`), of is ze al gearchiveerd: niets te doen.
  if v_oud is null or v_oud = 'archived' then
    return null;
  end if;

  -- ⚠️ Een teamgroep blijft levend, zoals in 0403 (QS8-659, A1): een team is van de organisatie, en een gearchiveerd
  --    team kan niemand heropenen (`heropen_groep()` eist een actieve beheerder in de groep). Bevestigd door Quinten.
  if v_org is not null then
    return null;
  end if;

  -- Tellen onder het slot: een vertrek dat tegelijk liep en eerder het slot had, is nu zichtbaar (een nieuw statement,
  -- dus een nieuwe momentopname).
  if exists (
    select 1 from group_members m
    where m.group_id = old.group_id
      and m.status <> 'inactive'
  ) then
    return null;
  end if;

  update groups set status = 'archived' where id = old.group_id;

  insert into group_events (group_id, actor_id, event_type, old_value, new_value)
  values (
    old.group_id,
    null,
    'group_archived',
    jsonb_build_object('status', v_oud),
    jsonb_build_object('status', 'archived', 'reden', 'geen_leden')
  );

  return null;
end;
$$;

revoke all on function public.archiveer_lege_groep() from public, anon, authenticated;

comment on function public.archiveer_lege_groep() is
  'QS8-1077: archiveert een groep zodra er geen lid meer is met een status anders dan inactive. Een trigger op '
  'group_members omdat er meer wegen naar "het laatste lid is weg" zijn dan functies; archiveer_groep() kan het niet, '
  'want die eist een actieve beheerder.';

drop trigger if exists group_members_lege_groep_archief on public.group_members;
create trigger group_members_lege_groep_archief
  after delete or update of status on public.group_members
  for each row
  execute function public.archiveer_lege_groep();

-- ---------------------------------------------------------------------------
-- Eenmalige inhaalslag: de groepen die nu al zonder leden staan (besluit Quinten, 24-12-2026)
-- ---------------------------------------------------------------------------
-- Dezelfde definitie als de trigger: niet gearchiveerd, geen team, en geen lid met een status anders dan `inactive`.
-- `guard_group_update()` stapt opzij omdat de migratie niet als `authenticated` draait.

with leeg as (
  select g.id, g.status as oud
  from public.groups g
  where g.status <> 'archived'
    and g.organization_id is null
    and not exists (
      select 1 from public.group_members m
      where m.group_id = g.id
        and m.status <> 'inactive'
    )
  for no key update of g
),
gearchiveerd as (
  update public.groups g
  set status = 'archived'
  from leeg
  where g.id = leeg.id
  returning g.id, leeg.oud
)
insert into public.group_events (group_id, actor_id, event_type, old_value, new_value)
select a.id, null, 'group_archived',
       jsonb_build_object('status', a.oud),
       jsonb_build_object('status', 'archived', 'reden', 'geen_leden_inhaal')
from gearchiveerd a;
