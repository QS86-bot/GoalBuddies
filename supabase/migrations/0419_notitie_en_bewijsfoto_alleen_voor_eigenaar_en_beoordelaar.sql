-- 0419_notitie_en_bewijsfoto_alleen_voor_eigenaar_en_beoordelaar.sql — een groepsgenoot leest de notitie en de bewijsfoto niet meer
--
-- ROLLBACK-PAD:
--   grant select on public.completions to authenticated;
--   draai `openstaande_beoordelingen()` uit 0229 en `mag_bewijsfoto_lezen()` uit
--   0227 opnieuw, en daarna:
--   drop function if exists public.voltooiing_bewijs(uuid);
--   drop function if exists public.mag_bewijs_zien(uuid);
--
-- ⚠️⚠️ **Uitrolvolgorde: eerst de webclient, dan deze migratie.** De oude client
--    rondt af met `insert … returning *`, en die weigert de database hierna: dan
--    kan niemand een week afronden. De nieuwe client werkt ook op het oude schema.
--    Dit is de omgekeerde volgorde van `docs/DEPLOY.md` §2.3a.
--
-- laat bewust vallen: select 1 from completions c where c.attachment_url = pad
-- laat bewust vallen: c.note as note,
-- laat bewust vallen: c.attachment_url as attachment_url,
-- laat bewust vallen: q.note,
-- laat bewust vallen: q.attachment_url,
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- QS8-954. 📏 Gemeten op productie (22-12-2026, alleen lezend): `authenticated`
-- had SELECT op de hele tabel `completions`, en `completions_select` laat de rij
-- zien aan iedere groepsgenoot van een gekoppeld doel. Die kon dus met één
-- API-verzoek elke notitie en elke bewijsfoto lezen, terwijl de koppeltekst
-- "niet je notities" belooft. Nagespeeld met echte JWT's op de lokale stack.
--
-- ⚠️ RLS beperkt geen kolommen (domeinregel 7). De grens is daarom een
--    kolomgrant, en de twee kolommen komen er alleen nog uit via een definer met
--    een eigen voorwaarde: de eigenaar altijd, een beoordelaar zolang de
--    voltooiing op een oordeel wacht.
--
-- ⚠️ Een kolom die er later bij komt, is voor `authenticated` niet leesbaar tot
--    iemand hem hier bij zet. Dat is de kant waarop dit hoort te falen.
--
-- ---------------------------------------------------------------------------

-- ⚠️ `zelf_bevestigd` erbij in de batch van ronde 2 (23-12-2026). Die kolom kwam met 0387 (QS8-926) in de tabel,
--    vóór dit nummer, en precies de klasse van de waarschuwing hierboven: zonder hem in de grant las de app na het
--    afronden nooit meer "telt meteen" en bleef elke zelf bevestigde week op "wacht op bevestiging" staan. Hij mag in de
--    grant: 0387 legt uit dat hij alleen op een gehaalde week bestaat en een positief signaal is.
revoke select on public.completions from public, anon, authenticated;
grant select (id, weekly_goal_id, user_id, achieved_level, cycle_start_date, superseded_by, submitted_at, zelf_bevestigd)
  on public.completions to authenticated;

-- ---------------------------------------------------------------------------
-- De ene voorwaarde
-- ---------------------------------------------------------------------------
--
-- ⚠️ Dit is `completions_select` (0321) versmald: de groepstakken gelden alleen
--    zolang het weekdoel `pending` is. Het statusfilter dat de policy van
--    `weekly_goals` erfde, staat hier uitgeschreven, want een definer erft niets.

create or replace function public.mag_bewijs_zien(p_completion_id uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from completions c
      join weekly_goals w on w.id = c.weekly_goal_id
      join goals g on g.id = w.goal_id
     where c.id = p_completion_id
       and (
         g.owner_id = (select auth.uid())
         or (
           w.status = 'pending'
           and c.superseded_by is null
           and (shares_group_with_goal(g.id) or aandeel_wacht_op_teamgenoot(g.id))
         )
       )
  );
$$;

comment on function public.mag_bewijs_zien(uuid) is
  'Mag de aanroeper de notitie en de bewijsfoto van deze voltooiing zien? De '
  'eigenaar altijd, een groepsgenoot alleen zolang het weekdoel op een oordeel '
  'wacht (QS8-954).';

create or replace function public.voltooiing_bewijs(p_completion_id uuid)
  returns table (note text, attachment_url text)
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select c.note, c.attachment_url
    from completions c
   where c.id = p_completion_id
     and mag_bewijs_zien(c.id);
$$;

-- ⚠️ `security definer` is hier nieuw (0227 koos bewust invoker): de kolom is
--    niet meer leesbaar voor de aanroeper, dus de opzoeking op pad kan niet
--    anders. De voorwaarde staat daarom hierboven uitgeschreven.
create or replace function public.mag_bewijsfoto_lezen(pad text)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select exists (
    select 1 from completions c
     where c.attachment_url = pad
       and mag_bewijs_zien(c.id)
  );
$$;

revoke all on function public.mag_bewijs_zien(uuid) from public, anon, authenticated;
revoke all on function public.voltooiing_bewijs(uuid) from public, anon, authenticated;
revoke all on function public.mag_bewijsfoto_lezen(text) from public, anon, authenticated;
grant execute on function public.voltooiing_bewijs(uuid) to authenticated;
grant execute on function public.mag_bewijsfoto_lezen(text) to authenticated;

-- ---------------------------------------------------------------------------
-- De wachtrij: zelfde functie, zelfde rechten, twee kolommen via de definer
-- ---------------------------------------------------------------------------
--
-- ⚠️ Ze blijft invoker: welke rijen erin staan beslist de RLS, zoals voorheen.

CREATE OR REPLACE FUNCTION public.openstaande_beoordelingen(p_limit integer DEFAULT 20, p_na_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_na_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(completion_id uuid, weekly_goal_id uuid, group_id uuid, owner_id uuid, owner_name text, owner_avatar text, goal_title text, weekly_title text, floor_text text, ceiling_text text, achieved_level text, note text, attachment_url text, submitted_at timestamp with time zone, approvals_done integer, approvals_required integer, total_open bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with wachtrij as materialized (
    select
      c.id             as completion_id,
      w.id             as weekly_goal_id,
      k.group_id       as group_id,
      g.owner_id       as owner_id,
      p.display_name   as owner_name,
      p.avatar_url     as owner_avatar,
      g.title          as goal_title,
      w.title          as weekly_title,
      w.floor_text     as floor_text,
      w.ceiling_text   as ceiling_text,
      c.achieved_level as achieved_level,
      c.submitted_at   as submitted_at,
      s.gedaan         as approvals_done,
      s.nodig          as approvals_required
    from completions c
    join weekly_goals w on w.id = c.weekly_goal_id
    join goals g on g.id = w.goal_id
    join profiles p on p.id = g.owner_id
    join lateral (
      select l.group_id
      from goal_group_links l
      join group_members m on m.group_id = l.group_id
      where l.goal_id = g.id
        and m.user_id = auth.uid()
        and m.status <> 'inactive'
      order by l.linked_at asc
      limit 1
    ) k on true
    join lateral (
      select
        (select count(*)::int
           from completion_approvals a
          where a.completion_id = c.id
            and a.group_id      = k.group_id
            and a.status        = 'approved'
            and not exists (
              select 1 from approval_withdrawals x where x.approval_id = a.id
            )) as gedaan,
        coalesce(
          (select r.approvals_required::int
             from completion_approval_rules r
            where r.completion_id = c.id
              and r.group_id      = k.group_id),
          vereiste_goedkeuringen(k.group_id, g.owner_id)::int
        ) as nodig
    ) s on true
    where c.superseded_by is null
      and w.status = 'pending'
      and c.user_id <> auth.uid()
      and not exists (
        select 1 from completion_approvals a
        where a.completion_id = c.id
          and a.approver_id = auth.uid()
          -- Een ingetrokken oordeel telt niet als oordeel (Q-TODO A19).
          and not exists (
            select 1 from approval_withdrawals x where x.approval_id = a.id
          )
      )
  )
  select
    q.completion_id,
    q.weekly_goal_id,
    q.group_id,
    q.owner_id,
    q.owner_name,
    q.owner_avatar,
    q.goal_title,
    q.weekly_title,
    q.floor_text,
    q.ceiling_text,
    q.achieved_level,
    b.note,
    b.attachment_url,
    q.submitted_at,
    q.approvals_done,
    q.approvals_required,
    (select count(*) from wachtrij) as total_open
  from wachtrij q
  left join lateral public.voltooiing_bewijs(q.completion_id) b on true
  where
    p_na_at is null
    or p_na_id is null
    or (q.submitted_at, q.completion_id) > (p_na_at, p_na_id)
  order by q.submitted_at asc, q.completion_id asc
  limit greatest(0, least(coalesce(p_limit, 20), 50));
$function$;

revoke execute on function public.openstaande_beoordelingen(integer, timestamptz, uuid) from public, anon, authenticated;
grant  execute on function public.openstaande_beoordelingen(integer, timestamptz, uuid) to authenticated;
