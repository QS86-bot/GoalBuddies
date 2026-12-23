-- 0420_een_beheerder_ziet_de_naam_van_een_onbekende_aanvrager.sql — de naam van wie aanklopt, voor de beheerder, zolang de aanvraag openstaat (QS8-1028)
--
-- ⚠️ VOORLOPIG NUMMER. B175 heeft 0419; de batchsessie hernummert zo nodig
--    (`npm run migratie:hernummer`).
--
-- ROLLBACK-PAD:
--   drop function if exists public.aanvragers_van_groep(uuid);
--
--   Voegt alleen toe: één leesfunctie, geen tabel, geen kolom, geen policy. Er
--   gaan geen gegevens verloren. Zonder deze functie valt de app terug op
--   `ontdek.onbekend_lid` ("Iemand") voor elke aanvrager, de stand van vóór dit
--   issue voor een vreemde.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Na QS8-1023 laadt de lijst met aanvragen weer, met de naam ingebed via
-- `profiles!group_join_requests_user_id_fkey(display_name)`. Die embed volgt
-- `profiles_select`: de eigen rij, of `shares_group_with_user()`. Iemand die
-- zich via de zoeklijst aanmeldt deelt per definitie nog geen groep met de
-- beheerder, en kwam dus door als "Iemand". 📏 Gemeten in
-- `tests/rls/verzoeken-laden-via-postgrest.test.ts`.
--
-- ---------------------------------------------------------------------------
-- Het besluit (Quinten, 23-12-2026, optie A op QS8-1028)
-- ---------------------------------------------------------------------------
--
--   * alleen zolang de aanvraag `pending` is;
--   * alleen voor een actieve beheerder van díé groep;
--   * via een DEFINER-functie die alleen `request_id` en `display_name` geeft;
--   * de aanvrager leest vooraf: "De beheerder van deze groep ziet je naam en
--     leest dit." (`ontdek.bericht_hint`).
--
-- ⚠️ **Een functie en geen extra tak op `profiles_select`.** RLS kan geen
--    kolommen beperken: een tak "een beheerder mag het profiel van een aanvrager
--    lezen" gaf de héle profielrij weg (avatar, voorkeuren, alles wat er later
--    bij komt), en bleef bovendien gelden voor wie het profiel buiten de lijst om
--    opvraagt. Hier gaat er één kolom over, en alleen in combinatie met een
--    aanvraag-id van een openstaande aanvraag bij een groep die de aanroeper
--    beheert.
--
-- ⚠️ **Geen `user_id` in de uitvoer.** De client heeft het al uit
--    `group_join_requests` (die policy noemt de beheerder), maar deze functie
--    hoeft het niet opnieuw te geven: wat ze koppelt is de aanvraag, niet de
--    persoon. Zo blijft de kolomlijst het besluit, letterlijk.
--
-- ⚠️ **Een niet-beheerder krijgt nul rijen en geen fout**, dezelfde vorm als
--    `verzoekers_eerder_lid()` (0219). Een fout zou verraden dat de groep bestaat
--    of aanvragen heeft.
--
-- ⚠️ **`pending` staat in de functie en niet in de client.** Na `accepted` deelt
--    de nieuwe lid een groep met de beheerder en volgt de naam weer gewoon
--    `profiles_select`; na `declined` of een ingetrokken (verwijderde) aanvraag
--    is er geen reden meer om de naam van een vreemde te tonen.
--
-- ⚠️ **Een blokkade trekt de naam in.** 📏 De security-review mat dat een aanvrager
--    die de beheerder na het aanvragen blokkeert, zijn naam daar zonder deze toets
--    voorgoed liet staan: aannemen weigert dan met `blocked`, en intrekken bestaat
--    niet. De toets is `blokkade_met_groep()`, dezelfde als bij het aannemen.
--
-- Domeinregel 7, de twee vragen (rij 29 in 002):
--   1. Kan hieruit iemands gemiste week worden afgeleid? Nee: een weergavenaam
--      draagt niets over doelen, weken of reeksen.
--   2. Kan iemand het buiten de UI om uitlezen? Alleen een actieve beheerder van
--      een niet-gearchiveerde groep, alleen voor wie zelf bij die groep aanklopte,
--      en alleen de naam. Getoetst met echte JWT's in
--      `tests/rls/naam-van-een-aanvrager.test.ts`.

create or replace function public.aanvragers_van_groep(p_group_id uuid)
returns table (request_id uuid, display_name text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.id as request_id, p.display_name
    from group_join_requests r
    join profiles p on p.id = r.user_id
   where r.group_id = p_group_id
     and r.status   = 'pending'
     and is_group_admin(p_group_id)
     -- ⚠️ Een blokkade trekt de naam in (security-review QS8-1028). Dezelfde toets
     --    waarmee `beslis_lidmaatschapsverzoek()` het aannemen weigert: is er een
     --    blokkade tussen de aanvrager en een actief lid, dan kan de aanvraag niet
     --    meer slagen en is er geen reden om de naam nog te tonen. De aanvrager kan
     --    zijn aanvraag niet intrekken (`group_join_requests_delete` is `false`),
     --    dus blokkeren is zijn enige weg terug.
     and not blokkade_met_groep(p_group_id, r.user_id)
   order by r.created_at, r.id
   -- Dezelfde bovengrens als de lijst in `fetchOpenstaandeVerzoeken()` en wat
   -- marge erbij (onwrikbare regel 10).
   limit 100;
$$;

-- ⚠️ **`authenticated` met zoveel woorden** — beveiligingsregel 4. In Supabase
--    deelt `alter default privileges` élke nieuwe functie uit aan `anon`,
--    `authenticated` én `service_role`; `from public, anon` houdt precies de rol
--    over waaronder iedere ingelogde gebruiker draait.
revoke all on function public.aanvragers_van_groep(uuid) from public, anon, authenticated;
grant execute on function public.aanvragers_van_groep(uuid) to authenticated;

comment on function public.aanvragers_van_groep(uuid) is
  'Per openstaande lidmaatschapsaanvraag: request_id en display_name van de aanvrager. '
  'Alleen voor een actieve beheerder van een niet-gearchiveerde groep en alleen bij status pending; '
  'een ander krijgt nul rijen. Geeft bewust niets anders terug — QS8-1028, besluit Quinten 23-12-2026 (optie A).';
