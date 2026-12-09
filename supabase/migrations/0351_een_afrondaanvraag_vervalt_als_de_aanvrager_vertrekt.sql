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
--    - `verlaat_groep()` en een uitzetting (`verwijder_lid()`) zetten `status`
--      op `inactive`.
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
