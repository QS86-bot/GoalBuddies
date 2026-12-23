-- 0375_de_groep_ziet_een_adempauze_en_een_weekpas.sql — QS8-958: per lid dat ja zei, of er een adempauze loopt of net een weekpas is ingezet.
--
-- ⚠️ Stapelt op 0367 (QS8-925) en 0368 (QS8-927) en rolt samen met die twee uit (besluit h4). Wie als tweede merget, hernummert.
--
-- ROLLBACK-PAD (geen gegevens verloren: alleen functies; vóór het rollback-pad van 0368):
--   drop function if exists public.groep_pauzes(uuid);
--   -- en `groep_deze_week()` terug naar het lichaam van 0368 (`create or replace`, dus grants en comment blijven staan).
--   -- ⚠️ Laat `groep_pauzes()` nooit staan zonder de `announced_at`-regel hieronder: samen zijn ze dicht, los niet.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluit Quinten 22-12-2026 (QS8-958): de groep ziet "Adempauze" en "Weekpas" bij de naam, alleen van wie ja zei. Dat de
-- groep aan een weekpas ziet dat een week gemist is, is voorgelegd en bevestigd: een benoemde verruiming van
-- domeinregel 7. Zie `docs/decisions/2026-12-22-de-groep-ziet-een-adempauze-en-een-weekpas.md`.
--
-- ---------------------------------------------------------------------------
-- Wat dit doet
-- ---------------------------------------------------------------------------
--
-- 1. `groep_pauzes(groep)` geeft `user_id` en `soort` (`adempauze` of `weekpas`), hoogstens één rij per lid. Geen datum, geen
--    doel, geen reden, en geen datum van de client. Loopt er een adempauze, dan is dat de soort, ook als er een weekpas is.
--
-- ⚠️⚠️ **De klok is die van het lid en niet de groepsweek.** Een pauze achteraf over de vorige persoonlijke week kan de lopende
--    groepsweek overlappen (weekstart maandag, huddledag woensdag). Op overlap toetsen zou haar tonen, en dan ziet de groep
--    een gemiste week die het lid juist met een pauze rechtzette. `eigenaarsdatum()` binnen de pauze kan dat niet.
--    Er staat geen weekberekening: `starts_cycle` en `ends_cycle` zijn al cyclusstarts en een cyclus is zeven dagen.
--
-- ⚠️ **Een weekpas is te zien in de week ná de week die hij beschermde**, op de klok van het lid. Dat is de week waarin hij
--    wordt ingezet (door de rollover, of achteraf binnen 48 uur). Daarna weg: eerdere weken tonen is niet gekozen (q6).
--    ⚠️ Een teruggegeven pas (0353) blijft staan. Teruggeven gebeurt alleen door een adempauze achteraf, dus een woord dat
--    halverwege de week verdwijnt zou die pauze verraden (security-review 22-12-2026).
--
-- ⚠️ **Het ja werkt voor een weekpas niet terug, en koppelen ook niet.** De beschermde wéék moet na allebei begonnen zijn, en
--    niet alleen het inzetten: de rollover zet de pas pas ná afloop in, dus een ja op maandagochtend zou de week ervoor
--    prijsgeven. Een lopende adempauze gaat over nu en heeft die eis niet.
--
-- 2. `groep_deze_week()` telt een pauze die pas na afloop is ingesteld niet meer mee. Tot nu toe viel zo iemand weg; naast
--    `groep_pauzes()` zou "geen rij en ook geen adempauze" dan een pauze achteraf betekenen, dus een gemiste week.
--    Een geplande pauze telt pas als ze begonnen is: anders verdwijnt "nog niet" zodra iemand een pauze inplant.
--    En wie nu een adempauze heeft, staat er niet in: de RPC geeft dan niet meer dan het scherm (besluit V3).
--    Het lichaam is verder dat van 0368.
--
-- ⚠️ `breathers` en `week_pass_events` blijven alleen voor de eigenaar leesbaar (0307, 0122).
-- ⚠️ De toetsen op organisatie, automatisch en vindbaar staan óók in `groep_deelleden()`: het tweede slot, zoals in 0368.

-- laat bewust vallen: select d.user_id, d.sinds, w.grens, w.verzet_op
-- laat bewust vallen: where s.bezig or (s.hele_week and s.heeft_doel)

begin;

create or replace function public.groep_pauzes(p_group_id uuid)
returns table (user_id uuid, soort text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with leden as (
    select d.user_id, d.sinds, public.eigenaarsdatum(d.user_id) as vandaag, p.tz
    from groups g
    cross join lateral public.groep_deelleden(g.id) d
    join group_members m on m.group_id = g.id and m.user_id = d.user_id and m.status <> 'inactive'
    join profiles p on p.id = d.user_id
    where g.id = p_group_id
      and public.lid_van_levende_groep(p_group_id)
      and g.organization_id is null
      and not g.automatisch
      and not g.ontdekbaar
      and not g.ooit_vindbaar
      and d.sinds is not null
  ),
  -- De eigen, actieve doelen van een lid in déze groep. Een aandeel in een teamdoel telt nooit.
  doelen as (
    select l.user_id, l.sinds, l.vandaag, l.tz, go.id as goal_id, k.linked_at
    from leden l
    join goal_group_links k on k.group_id = p_group_id
    join goals go on go.id = k.goal_id and go.owner_id = l.user_id and go.status = 'active'
    where not exists (select 1 from team_goal_shares s where s.goal_id = go.id)
  ),
  stand as (
    select
      d.user_id,
      -- Eén gepauzeerd doel is genoeg (besluit V2). `ends_cycle` is de eerste dag van de laatste pauzeweek.
      bool_or(exists (
        select 1 from breathers b
        where b.goal_id = d.goal_id and b.user_id = d.user_id
          and d.vandaag between b.starts_cycle and b.ends_cycle + 6
      )) as adempauze,
      bool_or(exists (
        select 1 from week_pass_events e
        where e.goal_id = d.goal_id and e.user_id = d.user_id and e.event = 'spent'
          and d.vandaag between e.cycle_start_date + 7 and e.cycle_start_date + 13
          and (greatest(d.sinds, d.linked_at) at time zone d.tz)::date <= e.cycle_start_date
      )) as weekpas
    from doelen d
    group by d.user_id
  )
  select s.user_id, case when s.adempauze then 'adempauze' else 'weekpas' end
  from stand s
  where s.adempauze or s.weekpas
  order by s.user_id
  limit 50;
$$;

revoke all on function public.groep_pauzes(uuid) from public, anon, authenticated;
grant execute on function public.groep_pauzes(uuid) to authenticated;

comment on function public.groep_pauzes(uuid) is
  'Per lid dat ja zei (QS8-925): loopt er nu een adempauze, of is er net een weekpas ingezet? Geen datum en geen doel. Niets in '
  'een teamgroep, een automatische of een vindbare groep (QS8-958).';

create or replace function public.groep_deze_week(p_group_id uuid, p_period_start date)
returns table (user_id uuid, bezig boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with week as (
    select g.id, (p_period_start::timestamp at time zone g.tz) as grens,
      (
        select max(e.created_at) from group_events e
        where e.group_id = g.id and e.event_type = 'huddle_day_changed'
          and e.created_at > (p_period_start::timestamp at time zone g.tz)
      ) as verzet_op
    from groups g
    where g.id = p_group_id
      and public.lid_van_levende_groep(p_group_id)
      and g.organization_id is null
      and not g.automatisch
      and not g.ontdekbaar
      and not g.ooit_vindbaar
      and extract(dow from p_period_start)::integer = g.huddle_day
      and p_period_start between public.groepsdatum(g.id) - 6 and public.groepsdatum(g.id)
  ),
  leden as (
    select d.user_id, d.sinds, w.grens, w.verzet_op, p.tz, public.eigenaarsdatum(d.user_id) as vandaag
    from week w
    cross join lateral public.groep_deelleden(w.id) d
    join group_members m on m.group_id = w.id and m.user_id = d.user_id and m.status <> 'inactive'
    join profiles p on p.id = d.user_id
    -- `greatest()` negeert NULL: zonder deze regel telt een lege `sinds` als "altijd al ja".
    where d.sinds is not null
  ),
  -- De eigen doelen van een lid in déze groep. Een aandeel in een teamdoel telt nooit, ook niet voor de eigenaar zelf:
  -- je eigen rij toont precies wat de groep van je ziet.
  doelen as (
    select l.user_id, go.id as goal_id,
      -- Zelfde toets als in `groep_pauzes()`.
      go.status = 'active' and exists (
        select 1 from breathers b
        where b.goal_id = go.id and l.vandaag between b.starts_cycle and b.ends_cycle + 6
      ) as pauzeert_nu,
      go.status = 'active' and k.linked_at <= l.grens and not exists (
        -- `ends_cycle` is de eerste dag van de laatste pauzeweek; overlap met de groepsweek is genoeg.
        select 1 from breathers b
        where b.goal_id = go.id and b.starts_cycle <= p_period_start + 6 and b.ends_cycle + 6 >= p_period_start
          -- ⚠️ 0375: een pauze die pas na afloop is ingesteld telt hier niet. Zou ze een lid laten verdwijnen, dan is een
          --    lid zonder rij én zonder "adempauze" in `groep_pauzes()` iemand met een gemiste week.
          and (b.announced_at at time zone l.tz)::date <= b.ends_cycle + 6
          and b.starts_cycle <= l.vandaag
      ) as hele_week_open
    from leden l
    join goal_group_links k on k.group_id = p_group_id
    join goals go on go.id = k.goal_id and go.owner_id = l.user_id
    where not exists (select 1 from team_goal_shares s where s.goal_id = go.id)
  ),
  stand as (
    select
      l.user_id,
      l.sinds <= l.grens and l.verzet_op is null as hele_week,
      exists (select 1 from doelen d where d.user_id = l.user_id and d.hele_week_open) as heeft_doel,
      exists (
        select 1
        from doelen d
        join weekly_goals w on w.goal_id = d.goal_id
        -- ⚠️ De enige plek die zegt wat "iets gedaan" is (besluit Quinten 22-12-2026): een ingediende week of een
        --    dagvinkje. Alleen het tijdstip van de server telt; de dag en het aantal gaan niet naar buiten.
        cross join lateral (
          select c.submitted_at as moment from completions c
          where c.weekly_goal_id = w.id and c.user_id = l.user_id
          union all
          select dc.created_at from day_checkins dc where dc.weekly_goal_id = w.id
        ) gedaan
        where d.user_id = l.user_id
          and gedaan.moment >= greatest(l.grens, l.sinds, l.verzet_op)
      ) as bezig
    from leden l
  )
  select s.user_id, s.bezig
  from stand s
  where (s.bezig or (s.hele_week and s.heeft_doel))
    and not exists (select 1 from doelen d where d.user_id = s.user_id and d.pauzeert_nu)
  order by s.user_id
  limit 50;
$$;

commit;
