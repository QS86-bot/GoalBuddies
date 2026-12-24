-- 0427_een_gevoelig_doel_deelt_pas_na_bevestiging_voor_die_groep.sql — QS8-962, vervolg in de batch van ronde 2
--
-- ⚠️ Leunt op 0423 (QS8-962) en 0368 (QS8-977). Zonder die twee mislukt hij.
--
-- ⚠️ Uitrolvolgorde: in hetzelfde venster als 0423, direct erna. De client leest `bevestigd` optioneel en valt
--    zonder deze migratie terug op de oude stand; de database weigert dan nog niet.
--
-- De drie regels hieronder staan er nog, verlengd: een `;` werd een vervolgregel, een kolom kreeg een komma.
-- laat bewust vallen: and (d.user_id = ik.user_id or d.zichtbaar_vanaf >= ik.joined_at);
-- laat bewust vallen: completion_id  uuid
-- laat bewust vallen: mijn.completion_id
--
-- ROLLBACK-PAD (geen gegevens; er wordt niets geschreven of gewist):
--   draai `zichtbare_delingen()` en `zet_weekdeling()` uit 0423 opnieuw, en
--   drop function if exists public.mijn_weekdelingen(uuid);  -- daarna die uit 0423 opnieuw, met zijn grant
--
-- ---------------------------------------------------------------------------
-- Waarom
-- ---------------------------------------------------------------------------
--
-- Security-review van de batch (bevinding 2), code-critic noemde het blokkerend. Een doel dat al aan een groep hing
-- en later "ja, gevoelig" kreeg, heeft voor die groep geen `doel_deelbevestiging`. `profiel_weekdoelen_van_lid()`
-- (0373) toont in die toestand niets; 0423 liet de eigenaar toch een notitie of foto delen. Op één doel zeiden twee
-- oppervlakken dus iets anders over een gezondheidsdoel (domeinregel 4, uitdrukkelijke toestemming).
--
-- Besluit Quinten 23-12-2026 (op QS8-962): `zet_weekdeling()` weigert dan, met `not_confirmed`, tot het delen voor
-- die groep bevestigd is. Dezelfde toets als de CTE `wachtend` in 0373, maar alleen de tak "gevoelig zonder
-- bevestiging": een onbeantwoord doel blokkeert hier niet (besluit Quinten 23-12-2026, M2 van de review).
--
-- ⚠️ **Ook in `zichtbare_delingen()`** (voorgesteld door de batch, bevestigd door Quinten 23-12-2026 op QS8-962). Een
--    doel kan gevoelig wórden nadat er al iets gedeeld is. Zonder de toets daar bleef dat zichtbaar. De voorwaarde
--    staat in die ene functie, dus de lijst en de opslagpolicy van de foto volgen allebei (zie de kop van 0423).
--    Bevestigen maakt het weer zichtbaar binnen de zeven dagen.
--
-- ⚠️ **Een bevestiging bij "beschermd" dekt geen open groep** (V5, besluit Quinten 22-12-2026, 0368; security-review
--    van de batch, M1). `doel_deelbevestiging.zichtbaarheid` legt vast hoe de groep stond; ging ze daarna open, dan
--    vraagt `koppelvraag()` in de app opnieuw, en dan telt ze hier ook niet. Andersom wel: een beschermde groep ziet
--    minder. ⚠️ De CTE `wachtend` in 0373 kijkt hier niet naar; dat staat als rij in ENGINEER-REVIEW.
--
-- ⚠️ `mijn_weekdelingen()` krijgt een kolom erbij, `bevestigd`, zodat het scherm zegt waarom delen niet kan. Een
--    returntype verandert niet met `or replace`, dus eerst droppen.
--
-- ---------------------------------------------------------------------------

begin;

create or replace function public.zichtbare_delingen(p_group_id uuid)
returns table (completion_id uuid, soort text, zichtbaar_vanaf timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select d.completion_id, d.soort, d.zichtbaar_vanaf
    from week_delingen d
    join public.groep_deelleden(p_group_id) l on l.user_id = d.user_id
    join completions c on c.id = d.completion_id and c.superseded_by is null
    join weekly_goals w on w.id = c.weekly_goal_id and w.goal_id = d.goal_id
    join group_members ik on ik.group_id = d.group_id and ik.user_id = (select auth.uid())
   where d.group_id = p_group_id
     and w.status = 'approved'
     and d.zichtbaar_vanaf > now() - interval '7 days'
     and (d.user_id = ik.user_id or d.zichtbaar_vanaf >= ik.joined_at)
     -- 0427: een gevoelig doel zonder bevestiging voor deze groep deelt niets, ook niet wat al gedeeld was.
     and not exists (
         select 1 from doel_gevoeligheid v
          where v.goal_id = d.goal_id and v.gevoelig
            and not exists (select 1 from doel_deelbevestiging b join groups bg on bg.id = b.group_id
                         where b.goal_id = d.goal_id and b.group_id = d.group_id
                           and (b.zichtbaarheid = 'open' or bg.zichtbaarheid <> 'open')));
$$;

revoke all on function public.zichtbare_delingen(uuid) from public, anon, authenticated;

create or replace function public.zet_weekdeling(
  p_weekly_goal_id uuid,
  p_group_id       uuid,
  p_notitie        boolean,
  p_foto           boolean,
  p_completion_id  uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ik      uuid := auth.uid();
  v_status  text;
  v_doel    uuid;
  v_week    completions%rowtype;
  v_nieuw   text[];
begin
  if v_ik is null then
    raise exception 'Niet ingelogd';
  end if;

  select w.status, w.goal_id into v_status, v_doel
    from weekly_goals w join goals g on g.id = w.goal_id
   where w.id = p_weekly_goal_id and g.owner_id = v_ik
     for share of w;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select * into v_week from completions c
   where c.weekly_goal_id = p_weekly_goal_id and c.superseded_by is null;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'nothing_submitted');
  end if;

  -- Uitgezet of verlopen: weg.
  delete from week_delingen d
   where d.completion_id = v_week.id and d.group_id = p_group_id
     and ((d.soort = 'notitie' and p_notitie is false)
       or (d.soort = 'foto' and p_foto is false)
       or d.zichtbaar_vanaf <= now() - interval '7 days');

  -- Het paneel toonde een andere indiening: niets aanzetten van een notitie of foto die daar niet stond.
  if (p_notitie or p_foto) and p_completion_id is not null and p_completion_id <> v_week.id then
    return jsonb_build_object('ok', false, 'reason', 'stale');
  end if;

  if (p_notitie and btrim(coalesce(v_week.note, '')) = '') or (p_foto and v_week.attachment_url is null) then
    return jsonb_build_object('ok', false, 'reason', 'nothing_to_share');
  end if;

  select array_agg(s) into v_nieuw
    from unnest(array[
      case when p_notitie then 'notitie' end,
      case when p_foto then 'foto' end]) s
   where s is not null
     and not exists (select 1 from week_delingen d
                      where d.completion_id = v_week.id and d.group_id = p_group_id and d.soort = s);
  if v_nieuw is null then
    return jsonb_build_object('ok', true);
  end if;

  if v_status not in ('pending', 'approved') then
    return jsonb_build_object('ok', false, 'reason', 'not_submitted');
  end if;
  if not exists (select 1 from goal_group_links k where k.goal_id = v_doel and k.group_id = p_group_id)
     or not public.lid_deelt_met_groep(p_group_id, v_ik) then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;
  -- 0427 (besluit Quinten 23-12-2026, QS8-962): een gevoelig doel deelt pas iets met een groep die bevestigd is.
  if exists (
         select 1 from doel_gevoeligheid v
          where v.goal_id = v_doel and v.gevoelig
            and not exists (select 1 from doel_deelbevestiging b join groups bg on bg.id = b.group_id
                         where b.goal_id = v_doel and b.group_id = p_group_id
                           and (b.zichtbaarheid = 'open' or bg.zichtbaarheid <> 'open'))) then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  insert into week_delingen (completion_id, group_id, soort, user_id, goal_id, zichtbaar_vanaf)
  select v_week.id, p_group_id, s, v_ik, v_doel, case when v_status = 'approved' then now() end
    from unnest(v_nieuw) s
  on conflict (completion_id, group_id, soort) do nothing;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.zet_weekdeling(uuid, uuid, boolean, boolean, uuid) from public, anon, authenticated;
grant execute on function public.zet_weekdeling(uuid, uuid, boolean, boolean, uuid) to authenticated;

comment on function public.zet_weekdeling(uuid, uuid, boolean, boolean, uuid) is
  'Deel je notitie of foto van één eigen week met één groep, of trek dat in (QS8-962). Aanzetten alleen met je ja op '
  '"mag de groep meer van je zien", en bij een gevoelig doel alleen voor een bevestigde groep (0427); uitzetten altijd.';

drop function if exists public.mijn_weekdelingen(uuid);

create or replace function public.mijn_weekdelingen(p_weekly_goal_id uuid)
returns table (
  group_id       uuid,
  group_name     text,
  mag_delen      boolean,
  heeft_notitie  boolean,
  heeft_foto     boolean,
  deelt_notitie  boolean,
  deelt_foto     boolean,
  gevoelig       boolean,
  completion_id  uuid,
  bevestigd      boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with mijn as (
    select w.goal_id, c.id as completion_id, c.note, c.attachment_url
      from weekly_goals w
      join goals g on g.id = w.goal_id
      left join completions c on c.weekly_goal_id = w.id and c.superseded_by is null
     where w.id = p_weekly_goal_id
       and g.owner_id = (select auth.uid())
  ),
  lopend as (
    select d.group_id, d.soort
      from week_delingen d
      join mijn on mijn.completion_id = d.completion_id
     where d.zichtbaar_vanaf is null or d.zichtbaar_vanaf > now() - interval '7 days'
  )
  select gr.id,
         gr.name,
         coalesce(t.antwoord = 'ja', false),
         coalesce(btrim(mijn.note) <> '', false),
         mijn.attachment_url is not null,
         exists (select 1 from lopend l where l.group_id = gr.id and l.soort = 'notitie'),
         exists (select 1 from lopend l where l.group_id = gr.id and l.soort = 'foto'),
         exists (select 1 from doel_gevoeligheid v where v.goal_id = mijn.goal_id and v.gevoelig),
         mijn.completion_id,
         -- 0427: niet gevoelig, of gevoelig en voor deze groep bevestigd.
         not exists (
           select 1 from doel_gevoeligheid v
            where v.goal_id = mijn.goal_id and v.gevoelig
              and not exists (select 1 from doel_deelbevestiging b join groups bg on bg.id = b.group_id
                         where b.goal_id = mijn.goal_id and b.group_id = gr.id
                           and (b.zichtbaarheid = 'open' or bg.zichtbaarheid <> 'open')))
    from mijn
    join goal_group_links k on k.goal_id = mijn.goal_id
    join groups gr on gr.id = k.group_id
    join group_members m on m.group_id = gr.id and m.user_id = (select auth.uid()) and m.status <> 'inactive'
    left join groep_toestemming t on t.group_id = gr.id and t.user_id = m.user_id
   where gr.status <> 'archived'
     and gr.organization_id is null
     and not gr.automatisch
     and not gr.ooit_vindbaar
   order by gr.name, gr.id
   limit 50;
$$;

revoke all on function public.mijn_weekdelingen(uuid) from public, anon, authenticated;
grant execute on function public.mijn_weekdelingen(uuid) to authenticated;

comment on function public.mijn_weekdelingen(uuid) is
  'Wat je van één eigen week met welke groep deelt (QS8-962). Voor de week van een ander: nul rijen. `bevestigd` is '
  'onwaar bij een gevoelig doel zonder bevestiging voor die groep (0427).';

commit;
