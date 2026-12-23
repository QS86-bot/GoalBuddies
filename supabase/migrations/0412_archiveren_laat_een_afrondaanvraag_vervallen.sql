-- 0412_archiveren_laat_een_afrondaanvraag_vervallen.sql — wie een teamgroep
-- archiveert, laat geen open afrondaanvraag van een teamdoel achter (QS8-892).
--
-- ⚠️ **Hernummerd op 13-12-2026 van 0354 naar 0411 en op 22-12-2026 naar
--    0412**, ná de teamdoelketen
--    0359–0365 op `main` en QS8-886 (#913, 0411). Het nummer is voorlopig:
--    wie als tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD (voegt alleen een functie en een trigger toe; een vervallen
-- aanvraag is dezelfde stand als vóór de aanvraag, en die komt niet terug):
--   drop trigger if exists groups_afronding_vervalt_bij_archief on public.groups;
--   drop function if exists public.afronding_vervalt_bij_archief();
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Securityreview van QS8-883 (Laag 3): in een gearchiveerde teamgroep blijven
-- de lijst en het teamdoel leesbaar (`mag_groep_lezen()`), maar het label en de
-- afrondstand lopen via `is_group_member()`, en die laat een archief niet door.
-- De app toonde dan "niet gevraagd" terwijl de aanvraag in de database open
-- stond.
--
-- **Besluit van Quinten (13-12-2026, keuze op QS8-892):** archiveren laat een
-- open aanvraag vervallen, met dezelfde regel als een vertrek (QS8-888, 0361).
-- App en database zeggen dan hetzelfde. Wordt de groep heropend, dan vraagt een
-- lid opnieuw aan; de oude aanvraag komt niet terug.
--
-- ⚠️ **Een trigger op `groups` en niet in `archiveer_groep()`.** Een teamgroep
--    wordt ook gearchiveerd als haar organisatie gearchiveerd wordt (QS8-880).
--    Elke route zet `groups.status` op `archived`; één trigger vangt ze alle.
--    Zelfde vorm en zelfde reden als `afronding_vervalt_bij_vertrek()` (0361).
--
-- ⚠️ **Lockvolgorde: eerst de groep, dan het teamdoel.** De trigger draait ná
--    de update van de groep, dus met de groep al vergrendeld, en raakt daarna
--    het teamdoel. Dat is dezelfde volgorde als een vertrek (0361) en als
--    `keur_teamdoel_goed()` (0361, 0362).
--    ⚠️ **Eén uitzondering: de accountverwijdering van de aanvrager**
--    (securityreview 22-12-2026, M1). Die houdt het teamdoel vast en vraagt
--    daarna de groep, via de herhaalde foreign-keycontrole. 📏 Gemeten met twee
--    sessies: valt dat precies samen met archiveren, dan breekt Postgres er één
--    af met `40P01`. Er blijft niets half staan en opnieuw proberen werkt. De
--    reparatie hoort in `verwijder_mijn_account()`; zie `docs/ENGINEER-REVIEW.md`.
--
-- ⚠️ **De race hoort bij QS8-886 (#913).** Een aanvraag die binnenkomt terwijl
--    het archiveren nog niet gecommit is, ziet deze trigger niet: die vond de
--    rij in zijn snapshot zonder aanvraag (securityreview, M1; 📏 gemeten op de
--    lokale stack: `ok: true` en daarna een open aanvraag in een archief). Dat
--    sluit de groepslock in `vraag_teamdoel_afronding()` op #913. De twee horen
--    samen: deze trigger voor wat er al stond, #913 voor wat tijdens het
--    archiveren binnenkomt.
--
-- ⚠️ **Geen spoor.** Geen systeembericht, geen `group_events`-rij en geen
--    tijdstip (domeinregel 7); het archiveren zelf laat al een
--    `group_archived`-rij na. Alleen een lopend teamdoel (`status = 'active'`):
--    een afgerond teamdoel is definitief (0326).
--
-- ---------------------------------------------------------------------------

create or replace function public.afronding_vervalt_bij_archief()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from 'archived' or old.status is not distinct from 'archived' then
    return new;
  end if;

  update public.team_goals t
     set afronding_gevraagd_door = null,
         afronding_gevraagd_op   = null
   where t.group_id = new.id
     and t.status   = 'active'
     and t.afronding_gevraagd_op is not null;

  return new;
end;
$$;

revoke all on function public.afronding_vervalt_bij_archief() from public, anon, authenticated;

drop trigger if exists groups_afronding_vervalt_bij_archief on public.groups;
create trigger groups_afronding_vervalt_bij_archief
  after update of status on public.groups
  for each row execute function public.afronding_vervalt_bij_archief();

comment on function public.afronding_vervalt_bij_archief() is
  'Wie een teamgroep archiveert (zelf of via de organisatie), laat geen afrondaanvraag '
  'van een lopend teamdoel achter. Geen bericht en geen spoor (QS8-892, 0412).';

-- ---------------------------------------------------------------------------
-- Aanvragen die al in een archief stonden
-- ---------------------------------------------------------------------------
--
-- Eén keer opruimen met dezelfde regel als de trigger. Idempotent: een tweede
-- run vindt niets.
update public.team_goals t
   set afronding_gevraagd_door = null,
       afronding_gevraagd_op   = null
 where t.status = 'active'
   and t.afronding_gevraagd_op is not null
   and exists (select 1 from public.groups g where g.id = t.group_id and g.status = 'archived');
