-- 0439_een_groep_zonder_leden_gaat_in_het_archief.sql — zodra het laatste lid weg is, gaat de groep in het archief (QS8-1077)
--
-- ⚠️ Voorlopig nummer: deze migratie gaat via de batch van de hoofd, en wie als tweede merget hernummert (QS8-318).
--
-- ROLLBACK-PAD:
--   drop trigger if exists group_members_lege_groep_archief on public.group_members;
--   drop function if exists public.archiveer_lege_groep();
--   (Een groep die deze trigger al archiveerde blijft gearchiveerd; terug kan alleen met heropen_groep(), en dat
--   eist een actieve beheerder. Er wordt niets verwijderd, dus het rollback-pad verliest geen gegevens.)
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
-- ⚠️ **De groepsrij wordt eerst vergrendeld, en pas dan wordt er geteld.** Vertrekken de laatste twee leden tegelijk,
--    dan ziet zonder die lock elke transactie de ander nog als lid, en archiveert geen van beide. Met de lock wacht de
--    tweede, en zijn telling (een nieuw statement, dus een nieuwe momentopname) ziet het vertrek van de eerste.
--
-- ⚠️ **Geen systeembericht en geen melding.** Er is niemand meer om het te lezen. Het spoor staat in `group_events`,
--    met `actor_id null` en `reden: geen_leden`, zodat een archief door een beheerder en een archief door deze
--    trigger uit elkaar te houden zijn.
--
-- ⚠️ **Wat dit níet doet: de bestaande ledenloze groep opruimen.** De trigger vuurt alleen bij een vertrek. De ene
--    groep die er vandaag staat, blijft `active` tot iemand besluit hem mee te nemen; dat is aan Orchestrator B
--    gemeld en staat niet stil in deze migratie.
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
begin
  -- Alleen een lid dat er wás en nu weg is: een rij die verdwijnt, of een status die naar `inactive` gaat.
  if old.status = 'inactive' then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.status <> 'inactive' then
    return null;
  end if;

  select g.status into v_oud
  from groups g
  where g.id = old.group_id
  for update;

  -- Bestaat de groep niet meer (een cascade vanaf `groups`), of is ze al gearchiveerd: niets te doen.
  if v_oud is null or v_oud = 'archived' then
    return null;
  end if;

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
