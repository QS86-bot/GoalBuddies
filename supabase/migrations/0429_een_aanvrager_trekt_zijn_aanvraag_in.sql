-- 0429_een_aanvrager_trekt_zijn_aanvraag_in.sql — wie lidmaatschap aanvroeg, kan dat terugnemen, en dan verdwijnt zijn naam bij de beheerder (QS8-1028)
--
-- ⚠️ VOORLOPIG NUMMER, net als 0425 op deze tak. De batch hernummert
--    (`npm run migratie:hernummer`).
--
-- ROLLBACK-PAD:
--   drop function if exists public.trek_lidmaatschapsaanvraag_in(uuid);
--   update public.group_join_requests set status = 'declined' where status = 'withdrawn';
--     -- ⚠️ alleen als je de CHECK terug wilt; dat verliest het onderscheid
--     --    tussen afgewezen en ingetrokken, dus liever de CHECK laten staan.
--   alter table public.group_join_requests drop constraint if exists group_join_requests_status_valid;
--   alter table public.group_join_requests add constraint group_join_requests_status_valid
--     check (status in ('pending', 'accepted', 'declined'));
--
--   Verruimt alleen een CHECK en voegt één functie toe. Geen rij verandert
--   door deze migratie zelf.
--
-- ---------------------------------------------------------------------------
-- Het besluit (Quinten, 23-12-2026, op QS8-1028)
-- ---------------------------------------------------------------------------
--
-- Een aanvrager mag zijn aanvraag intrekken, en dan verdwijnt zijn naam meteen
-- bij de beheerder. 📏 Vóór deze migratie bestond er geen route:
-- `group_join_requests_delete` en `_update` zijn `false` (0144), en de enige
-- functie die de tabel bijwerkt is `beslis_lidmaatschapsverzoek()`, voor de
-- beheerder.
--
-- ⚠️ **Een status en geen `delete`.** 0144: "een aanvraag is geschiedenis en
--    verdwijnt niet." `withdrawn` houdt de rij, en daarmee de dagteller van
--    `lidmaatschapsverzoeken_over()` eerlijk: intrekken en opnieuw aanvragen
--    kost een nieuwe aanvraag, anders is de dagrem met twee tikken te omzeilen.
--
-- ⚠️ **"Meteen weg bij de beheerder" volgt uit wat er al staat.**
--    `aanvragers_van_groep()` (0425) en de lijst in de app lezen alleen
--    `pending`; `beslis_lidmaatschapsverzoek()` weigert alles wat niet `pending`
--    is met `already_decided`. Er hoeft daar niets te veranderen, en de test op
--    de naad bewijst het.
--
-- ⚠️ **Het bericht gaat mee weg.** De aanvrager leest vóór het intrekken
--    "de beheerder ziet je naam en je bericht dan niet meer". 📏 De security-
--    review mat dat dat zonder deze regel niet waar was: de beheerderstak van
--    `group_join_requests_select` kent geen status, en `authenticated` mag
--    `bericht` lezen, dus één PostgREST-verzoek gaf de tekst van een ingetrokken
--    aanvraag terug. `bericht = null` mag van elke CHECK op de kolom. Wat de
--    beheerder buiten de app nog wél leest: dát er een aanvraag was, de
--    `user_id`, de status `withdrawn` en wanneer.
--
-- ⚠️ **Op `p_group_id` en niet op een aanvraag-id.** De aanvrager kent de groep;
--    de partiële unieke index `group_join_requests_een_openstaand` maakt dat er per
--    groep hooguit één openstaande aanvraag van hem is. Een id van een ander
--    meegeven kan zo per constructie niet.
--
-- ⚠️ **Geen systeembericht en geen `group_events`-rij.** Een aanvraag kreeg er
--    ook geen (rij 29 in 002): de groep weet niet dat iemand aanklopte, dus ook
--    niet dat hij het terugnam. `decided_by` en `decided_at` dragen het spoor.

alter table public.group_join_requests
  drop constraint if exists group_join_requests_status_valid;
alter table public.group_join_requests
  add constraint group_join_requests_status_valid
  check (status in ('pending', 'accepted', 'declined', 'withdrawn'));

create or replace function public.trek_lidmaatschapsaanvraag_in(p_group_id uuid)
  returns jsonb
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Niet ingelogd';
  end if;

  update group_join_requests
     set status     = 'withdrawn',
         bericht    = null,
         decided_by = (select auth.uid()),
         decided_at = now()
   where group_id = p_group_id
     and user_id  = (select auth.uid())
     and status   = 'pending';

  if not found then
    -- Eén reden voor "bestaat niet", "al beslist" en "niet van jou": de
    -- aanvrager hoeft het verschil niet te weten, en een ander leert er niets uit.
    return jsonb_build_object('ok', false, 'reason', 'not_pending');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.trek_lidmaatschapsaanvraag_in(uuid) from public, anon, authenticated;
grant execute on function public.trek_lidmaatschapsaanvraag_in(uuid) to authenticated;

comment on function public.trek_lidmaatschapsaanvraag_in(uuid) is
  'De eigen openstaande lidmaatschapsaanvraag bij deze groep intrekken: status withdrawn, bericht leeg. '
  'Daarna geeft aanvragers_van_groep() de naam niet meer. Geen systeembericht. QS8-1028, besluit Quinten 23-12-2026.';
