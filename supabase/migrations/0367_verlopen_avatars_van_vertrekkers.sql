-- 0367_verlopen_avatars_van_vertrekkers.sql — de profielfoto van een verwijderd account wordt gewist (QS8-970)
--
-- ROLLBACK-PAD:
--   drop function if exists public.verlopen_avatars(integer);
--   (Eerst de rollover zonder de emmer `avatars` deployen. Een al gewist bestand
--   komt niet terug.)
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 22-12-2026 op een lokale stack: na `verwijder_mijn_account()`
-- kwamen chatfoto's, chatdocumenten en bewijsfoto's terug uit hun
-- `verlopen_*()`-functie, en de avatar bleef staan. Niets ruimde hem op. Een
-- halve wissing (AVG art. 17).
--
-- ---------------------------------------------------------------------------
-- De vorm
-- ---------------------------------------------------------------------------
--
-- Dezelfde als 0315: SQL wijst aan, de rollover wist met `storage.remove()`. Een
-- `delete from storage.objects` wordt op productie met 42501 geweigerd.
--
-- Alleen wezen van **verwijderde** accounts: het eerste padsegment is een uuid
-- zonder profiel én zonder `auth.users`-rij. Een foto van een bestaand account
-- wordt niet genoemd, ook niet als zijn profiel er niet meer naar wijst, en ook
-- niet als zijn profielrij ontbreekt (een half teruggezette dump: de wissing is
-- onomkeerbaar, dus "geen profiel" is hier niet genoeg).
--
-- ⚠️ De eerste run wist ook de avatars van eerder verwijderde accounts. Dat is
-- onomkeerbaar en zo besloten door Quinten op 22-12-2026.

create or replace function public.verlopen_avatars(p_limiet integer default 500)
returns table (pad text, reden text)
language sql
security definer
set search_path = public, pg_catalog, pg_temp
as $$
  select o.name, 'wees'::text
  from storage.objects o
  cross join lateral (
    select (storage.foldername(o.name))[1] as eigenaar
  ) s
  where o.bucket_id = 'avatars'
    -- Alleen een eerste segment dat een uuid IS: bij twijfel niet wissen.
    and s.eigenaar ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and not exists (
      select 1 from public.profiles p where p.id = s.eigenaar::uuid
    )
    and not exists (
      select 1 from auth.users u where u.id = s.eigenaar::uuid
    )
  order by o.created_at asc
  limit greatest(coalesce(p_limiet, 500), 1)
$$;

comment on function public.verlopen_avatars(integer) is
  'De paden van profielfoto''s waarvan het account niet meer bestaat '
  '(QS8-970, 0367). Wist zelf niets; de rollover doet dat met storage.remove().';

-- ⚠️ Onwrikbare regel 4: de revoke noemt `authenticated` met zoveel woorden.
revoke all on function public.verlopen_avatars(integer) from public, anon, authenticated;
grant execute on function public.verlopen_avatars(integer) to service_role;
