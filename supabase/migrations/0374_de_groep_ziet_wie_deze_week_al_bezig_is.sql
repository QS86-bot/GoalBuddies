-- 0374_de_groep_ziet_wie_deze_week_al_bezig_is.sql — QS8-927: per lid dat ja zei, of het deze groepsweek al iets deed.
--
-- ⚠️ Stapelt op 0370 (QS8-925) en landt daarna, na prompt E. Wie als tweede merget, hernummert.
--
-- ROLLBACK-PAD (voegt alleen een functie toe, er gaan geen gegevens verloren; vóór het rollback-pad van 0370):
--   drop function if exists public.groep_deze_week(uuid, date);
--
-- ---------------------------------------------------------------------------
-- Wat dit doet
-- ---------------------------------------------------------------------------
--
-- Besluit Quinten 21-12-2026 (QS8-923, domeinregel 7 op Habit Huddle-niveau) en 22-12-2026 (q4: de groepsweek).
--
-- ⚠️⚠️ **Geen rij is iets anders dan `false`.** `false` is "nog niet". Geen rij is "geen ja, net ja, met pauze, of geen
--    doel dat de hele week al in deze groep staat", en welke het is zegt de functie niet. Wie een lid zonder ja als
--    `false` teruggeeft, maakt van een weigering een publieke lege week.
-- ⚠️ Een oplettend lid kan na een volle week wel vermoeden wie dit niet deelt: gekoppelde doelen zijn voor de groep
--    leesbaar. Dat is met dit oppervlak niet te voorkomen en staat in rij 70 van 002.
--
-- ⚠️ **Alleen de lopende groepsweek.** De client rekent de week uit (correctheidsregel 7) en de database toetst die ene
--    datum: de huddledag, en hoogstens zes dagen terug op de kalender van de groep. Met een vrije datum las iemand in
--    een lus elke gemiste week van een ander terug.
--
-- ⚠️ **Het ja werkt niet terug.** Alleen wat ná `sinds` ingediend of afgevinkt is telt, en "nog niet" bestaat pas in een groepsweek
--    die helemaal na het ja ligt. Anders staat wie maandag iets deed en dinsdag ja zei, onterecht op "nog niet".
--
-- ⚠️ **Het moment van indienen of afvinken telt, niet de persoonlijke week** (domeinregel 1: twee klokken). En de status van een
--    beoordeling telt niet mee: een ingetrokken goedkeuring of een vraag om meer info mag hier niet aan af te lezen
--    zijn (q5).
--
-- ⚠️ **"Nog niet" vraagt een hele week met dezelfde klok en hetzelfde doel** (security-review M1 en M2). Verzet een
--    beheerder de huddledag, dan schuift de lopende week tot zes dagen terug over een week die al dicht was; tot de
--    volgende groepsweek zegt niemand dan "nog niet", en telt alleen wat ná het verzetten gebeurt. Zonder dat tweede is
--    aan een ontbrekende rij alsnog af te lezen wie de vorige week niets deed. Hetzelfde geldt voor een doel dat deze week pas gekoppeld is, en
--    voor een doel met een adempauze: tot QS8-929 "pauze" toont, mag een pauze geen lege week lijken.
--
-- ⚠️ De toetsen op organisatie, automatisch en vindbaar staan óók in `groep_deelleden()`. Dit is het tweede slot: een
--    latere herdefinitie van die helper opent dit oppervlak niet stil.

begin;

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
    select d.user_id, d.sinds, w.grens, w.verzet_op
    from week w
    cross join lateral public.groep_deelleden(w.id) d
    join group_members m on m.group_id = w.id and m.user_id = d.user_id and m.status <> 'inactive'
    -- `greatest()` negeert NULL: zonder deze regel telt een lege `sinds` als "altijd al ja".
    where d.sinds is not null
  ),
  -- De eigen doelen van een lid in déze groep. Een aandeel in een teamdoel telt nooit, ook niet voor de eigenaar zelf:
  -- je eigen rij toont precies wat de groep van je ziet.
  doelen as (
    select l.user_id, go.id as goal_id,
      go.status = 'active' and k.linked_at <= l.grens and not exists (
        -- `ends_cycle` is de eerste dag van de laatste pauzeweek; overlap met de groepsweek is genoeg.
        select 1 from breathers b
        where b.goal_id = go.id and b.starts_cycle <= p_period_start + 6 and b.ends_cycle + 6 >= p_period_start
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
  where s.bezig or (s.hele_week and s.heeft_doel)
  order by s.user_id
  limit 50;
$$;

revoke all on function public.groep_deze_week(uuid, date) from public, anon, authenticated;
grant execute on function public.groep_deze_week(uuid, date) to authenticated;

comment on function public.groep_deze_week(uuid, date) is
  'Per lid dat ja zei (QS8-925): deed het deze groepsweek al iets? Geen rij betekent niet "nog niet". Alleen de lopende '
  'groepsweek; niets in een teamgroep, een automatische of een vindbare groep (QS8-927).';

commit;
