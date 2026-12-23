-- 0367_een_bewijsfoto_van_een_bestaand_account_wordt_niet_gewist.sql — geen profielrij is niet genoeg om een bewijsfoto te wissen (QS8-972)
--
-- ROLLBACK-PAD:
--   `create or replace` van `verlopen_bewijsfotos()` en zijn comment uit 0315.
--   ⚠️ Daarmee wordt de foto van een account zonder profielrij weer als wees
--   aangewezen, en een al gewist bestand komt niet terug. Geen dump nodig: deze
--   migratie wijzigt geen rijen.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 23-12-2026 op een lokale stack: staat een account in
-- `auth.users` zonder rij in `profiles`, dan noemt `verlopen_bewijsfotos()`
-- (0315) zijn bewijsfoto als wees, en de rollover wist hem met
-- `storage.remove()`. Dat is onomkeerbaar. Op productie waren er op dat moment
-- 0 bewijsfoto's zonder profiel.
--
-- ---------------------------------------------------------------------------
-- De vorm
-- ---------------------------------------------------------------------------
--
-- Het lichaam van 0315 plus één voorwaarde: het account mag ook niet meer in
-- `auth.users` staan. Dezelfde toets als `verlopen_avatars()` (QS8-970). De
-- voorwaarde maakt de verzameling alleen kleiner; er wordt niets gewist dat
-- eerder bleef staan. `verwijder_mijn_account()` wist de `auth.users`-rij, dus de
-- foto van een verwijderd account wordt nog steeds aangewezen.
--
-- Idempotent: `create or replace`, `revoke`/`grant` zijn herhaalbaar.

create or replace function public.verlopen_bewijsfotos(p_limiet integer default 500)
returns table (pad text, reden text)
language sql
security definer
set search_path = public, pg_catalog, pg_temp
as $$
  select o.name, 'wees'::text
  from storage.objects o
  cross join lateral (
    select (storage.foldername(o.name))[2] as eigenaar
  ) s
  where o.bucket_id = 'bewijsfotos'
    -- Alleen een tweede segment dat een uuid IS; zie de kop van 0315.
    and s.eigenaar ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and not exists (
      select 1 from public.profiles p where p.id = s.eigenaar::uuid
    )
    and not exists (
      select 1 from auth.users u where u.id = s.eigenaar::uuid
    )
  order by o.created_at asc
  limit greatest(coalesce(p_limiet, 500), 1)
$$;

comment on function public.verlopen_bewijsfotos(integer) is
  'De paden van bewijsfoto''s waarvan het account niet meer bestaat '
  '(QS8-692, QS8-972). Wist zelf niets; de rollover doet dat met storage.remove().';

-- ⚠️ Onwrikbare regel 4: de revoke noemt `authenticated` met zoveel woorden.
revoke all on function public.verlopen_bewijsfotos(integer) from public, anon, authenticated;
grant execute on function public.verlopen_bewijsfotos(integer) to service_role;
