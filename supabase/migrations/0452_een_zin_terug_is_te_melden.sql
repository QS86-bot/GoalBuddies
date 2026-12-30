-- 0452_een_zin_terug_is_te_melden.sql — de eigenaar van een week kan een ongewenste zin terug melden (QS8-1073)
--
-- ⚠️ Voorlopig nummer; de batch die hem meeneemt, hernummert als dat nodig is (QS8-318).
--
-- DUMP VOORAF: deze migratie schrijft geen rij. Wel de drie functies bewaren die ze herdefinieert:
--   psql "$PROD_URL" -Atc "select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--     where n.nspname = 'public' and p.proname in ('bevestigingen_van_mijn_weken', 'mag_melding_als_afspraak')"
--     > voor-0452.sql
--
-- ROLLBACK-PAD:
--   drop function if exists public.meld_zin_terug(uuid, text, text);
--   drop function if exists public.bevestigingen_van_mijn_weken(uuid[]);  -- en stap 11 van 0447 opnieuw draaien
--   -- `mag_melding_als_afspraak()` opnieuw uit 0398 stap 6 (alleen `uitdaging`), en daarna:
--   alter table public.reports drop constraint if exists reports_soort_geldig;
--   alter table public.reports add constraint reports_soort_geldig check (soort in ('lid', 'uitdaging'));
--     ⚠️ Faalt zodra er een melding met soort `zin_terug` staat. Die eerst afhandelen of verwijderen is een besluit.
--   alter table public.reports drop constraint if exists reports_goedkeuring_is_zin;
--   drop index if exists public.reports_zin_eenmaal_idx;
--   alter table public.reports drop column if exists approval_id;
--
-- De drie regels hieronder veranderen alleen van vorm (registerdrift, QS8-766):
-- laat bewust vallen: select p_soort = 'uitdaging'
-- laat bewust vallen: beoordelaar_bestaat boolean)
-- laat bewust vallen: select r.weekly_goal_id, r.naam, r.avatar_url, r.zin, r.bevestigd_op, r.beoordelaar_bestaat
-- laat bewust vallen: case when g.ooit_vindbaar then null else a.comment end as zin,
--   `mag_melding_als_afspraak()` kent nu twee soorten; `bevestigingen_van_mijn_weken()` geeft de id van de
--   goedkeuring erbij, en de zin valt ook weg als de lezer hem gemeld heeft.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Security-review van QS8-1065 (K07): wie je week bevestigt, kan er een zin van hoogstens 200 tekens bij zetten die
-- alleen jij leest (0439). `meld()` kent een persoon en een chatbericht, `meld_uitdaging()` een afspraak, maar niets
-- kent een goedkeuring. Een ongewenste zin kon je alleen blokkeren.
--
-- **Besluiten van Quinten, 30-12-2026, via MC bij Orchestrator B (steeds optie A):**
--   V1. Een andere beheerder van de groep leest de melding, met de platformbeheerder als terugval: de routes van de
--       afspraak (0398). Vóór het versturen zegt het scherm "Een beheerder van je groep leest deze zin."
--   V2. Verwijdert de schrijver zijn account, dan gaat de melding mee (`reports.subject_id` cascade, zoals B3).
--   V3. De zin verdwijnt meteen voor de melder, de naam blijft, en daarna vraagt de app "Ook blokkeren?".
--   V4. In een groep die vindbaar is of was blijft er geen zin (0443). Daar is dus ook niets te melden.
--   V5. Melden kan ook nadat je de groep verlaten hebt, en in een gearchiveerde groep: de autorisatie is je eigen week.
--
-- ⚠️ **Domeinregel 7.** De zin terug is privé tussen schrijver en eigenaar. Melden laat hem door een derde lezen, en
--    dat doet alleen de eigenaar zelf, na een tekst die zegt wie hem leest. De beoordelaar leert daarbij twee dingen
--    die hij niet wist: dát de schrijver deze week bevestigde (een positief signaal), en wie meldde, want alleen de
--    eigenaar van de week kan een zin terug melden. Dat laatste geldt niet voor een chatbericht en staat daarom in
--    de uitleg van het scherm ("de schrijver ziet nooit dat je dit gedaan hebt" klopt, "anoniem" zou niet kloppen).
--
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. Welke goedkeuring gemeld is
-- ---------------------------------------------------------------------------
--
-- ⚠️ `on delete set null` zoals `message_id`: de goedkeuring mag weg, de melding niet. In de praktijk gaat een
--    goedkeuring nooit zonder haar schrijver weg, en dan gaat de melding via `subject_id` toch al mee (V2).
alter table public.reports
  add column if not exists approval_id uuid references public.completion_approvals (id) on delete set null;

-- Eén melding per melder per zin: een tweede druk is geen tweede klacht, en hij kost ook geen dagquotum (stap 3).
create unique index if not exists reports_zin_eenmaal_idx
  on public.reports (approval_id, reporter_id) where approval_id is not null;

alter table public.reports drop constraint if exists reports_soort_geldig;
alter table public.reports add constraint reports_soort_geldig check (soort in ('lid', 'uitdaging', 'zin_terug'));

-- Een goedkeuring hoort alleen bij een zin terug. Andersom niet: na `set null` blijft een zin-melding zonder id.
alter table public.reports drop constraint if exists reports_goedkeuring_is_zin;
alter table public.reports add constraint reports_goedkeuring_is_zin
  check (approval_id is null or soort = 'zin_terug');

comment on column public.reports.approval_id is
  'De goedkeuring waarvan de zin terug gemeld is (QS8-1073). Alleen bij soort zin_terug; leeg als de goedkeuring weg is.';

-- ---------------------------------------------------------------------------
-- 2. De derde route kent ook de zin terug (V1)
-- ---------------------------------------------------------------------------
--
-- Het lichaam is dat van 0398 stap 6, met één soort erbij.
create or replace function public.mag_melding_als_afspraak(
  p_group_id uuid, p_soort text, p_subject_id uuid, p_reporter_id uuid
)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select p_soort in ('uitdaging', 'zin_terug')
     and public.is_platform_beheerder()
     and not exists (
       select 1 from public.group_members m2
        where m2.group_id = p_group_id and m2.role = 'admin' and m2.status <> 'inactive'
          and m2.user_id not in (p_subject_id, p_reporter_id)
     );
$function$;

revoke all on function public.mag_melding_als_afspraak(uuid, text, uuid, uuid) from public, anon, authenticated;

comment on function public.mag_melding_als_afspraak(uuid, text, uuid, uuid) is
  'Route (c): platformbeheerder, een melding over een afspraak (0398) of een zin terug (0452) die niemand in de groep '
  'behalve de melder kan beoordelen.';

-- ---------------------------------------------------------------------------
-- 3. De lezer: de id van de goedkeuring, en geen zin meer na een melding (V3)
-- ---------------------------------------------------------------------------
--
-- Het lichaam is dat van 0447 stap 11, met de id erbij en één voorwaarde in de zin. `drop` omdat het returntype
-- verandert.
drop function if exists public.bevestigingen_van_mijn_weken(uuid[]);
create or replace function public.bevestigingen_van_mijn_weken(p_weekly_goal_ids uuid[])
returns table (weekly_goal_id uuid, naam text, avatar_url text, zin text, bevestigd_op timestamptz,
               beoordelaar_bestaat boolean, approval_id uuid)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.weekly_goal_id, r.naam, r.avatar_url, r.zin, r.bevestigd_op, r.beoordelaar_bestaat, r.id
  from (
    select c.weekly_goal_id,
           p.display_name as naam,
           p.avatar_url,
           -- In een groep die vindbaar is of was, gaat de zin niet mee: een onbekende zou je
           -- elke week een briefje kunnen sturen dat niemand anders ziet en dat je niet kunt
           -- melden (security-review 24-12, open bij Quinten). De naam blijft.
           -- Sinds 0452 kun je een zin wél melden; de regel blijft (besluit Quinten 30-12-2026, V4).
           -- Een zin die je zelf meldde, zie je niet meer terug (QS8-1073, V3). De naam blijft ook dan.
           case when g.ooit_vindbaar
                  or exists (select 1 from reports m
                             where m.approval_id = a.id and m.reporter_id = (select auth.uid()))
                then null else a.comment end as zin,
           a.created_at   as bevestigd_op,
           a.approver_id is not null as beoordelaar_bestaat,
           a.id,
           row_number() over (partition by c.weekly_goal_id order by a.created_at, a.id) as nr
    from completions c
    join weekly_goals w         on w.id = c.weekly_goal_id
    join completion_approvals a on a.completion_id = c.id
    join groups g               on g.id = a.group_id
    left join profiles p        on p.id = a.approver_id
    where (select auth.uid()) is not null
      -- Een tweedimensionale array zou de slice hieronder omzeilen.
      and coalesce(array_ndims(p_weekly_goal_ids), 1) = 1
      and c.weekly_goal_id = any (p_weekly_goal_ids[1:20])
      and c.superseded_by is null
      and w.status = 'approved'
      and a.subject_id = (select auth.uid())
      and a.status = 'approved'
      and not exists (select 1 from approval_withdrawals x where x.approval_id = a.id)
      and not exists (select 1 from user_blocks b
                      where b.blocker_id = a.subject_id
                        and b.blocked_id = a.approver_id)
  ) r
  where r.nr <= 5
  order by r.weekly_goal_id, r.bevestigd_op, r.id;
$$;

revoke all on function public.bevestigingen_van_mijn_weken(uuid[]) from public, anon, authenticated;
grant execute on function public.bevestigingen_van_mijn_weken(uuid[]) to authenticated;


-- ---------------------------------------------------------------------------
-- 4. Melden
-- ---------------------------------------------------------------------------
--
-- ⚠️ **De aanroeper noemt alleen de goedkeuring.** Schrijver, groep en tekst komen uit de rij, en alleen uit een rij
--    over zijn eigen week (`subject_id`). Zo kan niemand de zin van een ander melden of een melding aan een ander
--    hangen.
--
-- ⚠️ **Alleen wat de eigenaar ook te zien kreeg, en dat vraagt de functie aan de leeskant zelf.** Een zin is alleen te
--    melden als `bevestigingen_van_mijn_weken()` hem nu aan de melder geeft. Dat zijn dan precies dezelfde voorwaarden,
--    ook als die later veranderen: een goedgekeurde week, een niet vervangen voltooiing, een niet ingetrokken
--    goedkeuring, een van de eerste vijf, geen blokkade, en een groep die nooit vindbaar was (V4). Een eigen lijst stond
--    hier eerst, en de security-review vond dat die vier voorwaarden miste. Een zin die de leeskant verbergt, is
--    `unknown_zin`: geen melding over tekst die de melder nooit las.
--
-- ⚠️ **Een tweede melding over dezelfde zin is `ok` en geen nieuwe rij**: de zin is dan al weg voor de melder, en
--    zonder deze tak zou een dubbele tik het dagquotum aanspreken of op de unieke index stuklopen.
create or replace function public.meld_zin_terug(
  p_approval_id uuid,
  p_reden       text default 'other',
  p_toelichting text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $function$
declare
  v_mij       uuid := (select auth.uid());
  v_tekst     text;
  v_schrijver uuid;
  v_groep     uuid;
  v_week      uuid;
begin
  if v_mij is null then
    raise exception 'Niet ingelogd';
  end if;

  select a.comment, a.approver_id, a.group_id, c.weekly_goal_id
    into v_tekst, v_schrijver, v_groep, v_week
    from completion_approvals a
    join completions c on c.id = a.completion_id
   where a.id = p_approval_id
     and a.subject_id = v_mij;

  if v_week is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_zin');
  end if;

  -- Al gemeld: dan geeft de leeskant de zin niet meer, maar de melding staat er. `ok`, zonder rij en zonder quotum.
  if exists (select 1 from reports r where r.approval_id = p_approval_id and r.reporter_id = v_mij) then
    return jsonb_build_object('ok', true, 'onderwerp', v_schrijver);
  end if;

  if not exists (select 1 from bevestigingen_van_mijn_weken(array[v_week]) b
                  where b.approval_id = p_approval_id and b.zin is not null) then
    return jsonb_build_object('ok', false, 'reason', 'unknown_zin');
  end if;
  if v_schrijver is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_subject');
  end if;

  if meldingen_over() <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  -- ⚠️ **Geen lidmaatschapstoets, en dat is een besluit (Quinten 30-12-2026, V5).** Anders dan bij `meld_uitdaging()`:
  --    wie de groep verlaat omdat een groepsgenoot hem met zulke zinnen lastigvalt, ziet de zin nog en moet hem dan
  --    ook kunnen melden. De autorisatie is de eigen week (`subject_id` hierboven). Wie leest blijft zoals in V1, ook
  --    in een gearchiveerde groep (route a geldt daar, 0297).

  insert into reports (reporter_id, subject_id, group_id, approval_id, bericht_kopie, reden, toelichting, soort)
  values (
    v_mij,
    v_schrijver,
    v_groep,
    p_approval_id,
    left(v_tekst, 1000),
    coalesce(p_reden, 'other'),
    nullif(btrim(coalesce(p_toelichting, '')), ''),
    'zin_terug'
  )
  on conflict do nothing;

  -- `onderwerp` is de schrijver, zodat het scherm "Ook blokkeren?" kan vragen (V3). De eigenaar kan hem al lezen in
  -- `completion_approvals.approver_id` (0100); er gaat hier niets nieuws mee.
  return jsonb_build_object('ok', true, 'onderwerp', v_schrijver);
end;
$function$;

revoke all on function public.meld_zin_terug(uuid, text, text) from public, anon, authenticated;
grant execute on function public.meld_zin_terug(uuid, text, text) to authenticated;

comment on function public.meld_zin_terug(uuid, text, text) is
  'Meld de zin terug bij een bevestiging van je eigen week (QS8-1073). De melding gaat over de schrijver en draagt een '
  'kopie van de zin. Nooit in een groep die vindbaar is of was, ook na vertrek uit de groep, met dezelfde dagrem als meld(). Daarna geeft '
  'bevestigingen_van_mijn_weken() die zin niet meer aan de melder.';

commit;
