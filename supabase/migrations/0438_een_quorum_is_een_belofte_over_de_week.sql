-- 0438_een_quorum_is_een_belofte_over_de_week.sql — de drempel die bij het indienen gold, blijft voor die week gelden,
-- en een wijziging van de goedkeuringsregel laat een spoor na (QS8-1048, besluit A van Quinten, 23-12-2026).
--
-- ⚠️ Gebouwd op de ronde-3-tak (1ce47843) plus QS8-1050 (0437). `bevries_goedkeuringsdrempel()` en
--    `beoordelaar_valt_weg()` komen van de laatste definitie, 0432 (QS8-1027, "ja, meetellen"), en niet van 0428:
--    een kopie van 0428 haalde de uitzetting in de keten en `stempel_dekt_week()` zonder melding weg. 0437 raakt geen
--    van deze functies.
--
-- ROLLBACK-PAD:
--   drop trigger if exists groups_goedkeuringsregel_gemeld on public.groups;
--   drop function if exists public.meld_goedkeuringsregel();
--   drop trigger if exists goal_group_links_weekvloer on public.goal_group_links;
--   drop function if exists public.koppeling_krijgt_weekvloer();
--   `beoordelaar_valt_weg()` met het lichaam uit 0432;
--   `bevries_goedkeuringsdrempel()` met het lichaam uit 0432, daarna
--   drop function if exists public.bevroren_drempel(uuid, uuid, boolean);
--   drop function if exists public.weekvloer_voor_groep(uuid, uuid, boolean);
--   drop function if exists public.weekvloer(uuid, boolean);
--   alter table public.completion_approval_rules drop constraint if exists completion_approval_rules_bron_bekend;
--   alter table public.completion_approval_rules drop column if exists bron;
--   De allowlists `group_events_type_valid` en `chat_messages_system_event_bekend` zoals in 0397, nádat de rijen met
--   'approval_rule_changed' weg zijn (`delete from group_events where event_type = 'approval_rule_changed'` en
--   `delete from chat_messages where system_event = 'approval_rule_changed'`; ⚠️ dat wist het spoor van elke
--   regelwijziging, dus eerst `pg_dump --data-only -t public.group_events -t public.chat_messages`).
--   ⚠️ Dat zet scenario 1 tot en met 3 en M1 terug open: een later gekoppelde groep of een verlaagde regel maakt een
--      al ingediende week weer makkelijker, en een regelwijziging gebeurt weer stil.
--
-- REGISTERDRIFT: `bevries_goedkeuringsdrempel()` is herschreven tot een aanroep van `bevroren_drempel()`; het
-- meeneemblok staat daar woordelijk, op twee plekken na. Wat er met opzet uit verdwijnt, is de regel van de groep
-- van nu in de begrenzing van de ondergrens (M1):
--   -- laat bewust vallen: de regel van de groep met eruit gezette leden erbij: zelfde vorm als vereiste_goedkeuringen().
--   -- laat bewust vallen: case gr.approval_rule
--   -- laat bewust vallen: when 'majority' then (n.n / 2) + 1
--   -- laat bewust vallen: when 'quorum' then coalesce(gr.approval_quorum, 1)::int
--   -- laat bewust vallen: join groups gr on gr.id = l.group_id
--   -- laat bewust vallen: group by gr.approval_rule, gr.approval_quorum, n.n
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten door de security-review (ronde 3) van QS8-1027, op de lokale stack met echte JWT's, en nagemeten in
--    tests/rls/quorum-belofte.test.ts op 0431. Dit bestond al vóór 0428.
--
--   1. De eigenaar O koppelt na het indienen een eigen groep H met regel `any`, waar B2 in zit. B2 keurt goed onder
--      H, en de week is meteen `approved`, terwijl de quorumgroep G nog op 0 van 2 stond: H had voor deze voltooiing
--      geen rij in `completion_approval_rules` en volgde zijn regel van nu.
--   2. O ontkoppelt G (dat zet de stempel), koppelt aan H en dient opnieuw in: de drempel voor H wordt 1, B2 keurt
--      goed, `approved`, +2.
--   3. H maskeert eerst de uitzetting uit G, zodat er geen stempel komt. Daarna vertrekt B3 uit H en geeft het beheer
--      aan O. De termijn geeft `approved` met 1 van 2 in G.
--   M1. Een beheerder zet een buddy eruit, verlaagt `approval_rule` naar `any` en de eigenaar dient opnieuw in: de
--      drempel wordt 1, B2 keurt goed, `approved`. In `group_events` staat alleen `member_removed`.
--
--    Productie (alleen gelezen, 23-12-2026): alle groepen staan op `any`. Niemand is geraakt.
--
-- ⚠️ **Besluit van Quinten, 23-12-2026 (reactie op QS8-1048): A. Een quorum is een belofte over de week.** De drempel
--    die bij het indienen gold, blijft voor die voltooiing gelden. Een groep die later gekoppeld wordt of opnieuw
--    ingediend, en een verlaagde `approval_rule`, maken een al ingediende week niet makkelijker. Een wijziging van
--    `approval_rule` wordt zichtbaar: een rij in `group_events` en een systeembericht dat alleen de persoon en de
--    gebeurtenis noemt.
--
-- ---------------------------------------------------------------------------
-- De vorm
-- ---------------------------------------------------------------------------
--
-- **De belofte van de week is de hoogste drempel die bij enige indiening in het weekvenster bevroren werd**
-- (`weekvloer()`). Een groep die bij de laatste indiening met een drempel niet gekoppeld was, krijgt minstens die
-- belofte; een groep die er wel bij was, houdt zijn eigen bevroren drempel, precies zoals vóór deze migratie. Indienen en koppelen rekenen met dezelfde functie,
-- `bevroren_drempel()`: koppelen aan een open voltooiing bevriest wat indienen bevroren had.
--
--   * **Koppelen** (scenario 1 en 3): `koppeling_krijgt_weekvloer()` geeft een groep die later gekoppeld wordt een rij
--     voor elke open voltooiing van het doel, met `greatest(regel van de groep, weekvloer)` en `bron = 'koppeling'`.
--     Zonder rij volgde `bevestigingsstand()` de regel van nu.
--   * **Opnieuw indienen** (scenario 2): `bevries_goedkeuringsdrempel()` geeft zo'n groep dezelfde ondergrens. "Bij de
--     eerste indiening gekoppeld" leest hij aan een rij met `bron = 'indiening'` op die eerste voltooiing. Een rij die
--     de koppeltrigger later op diezelfde voltooiing zette, telt dus niet als oorspronkelijk; dat was het lek van
--     scenario 2 in een eerste vorm.
--   * **Een verlaagde regel** (M1): de ondergrens uit eerdere indieningen werd begrensd door de regel van nu, toegepast
--     op wie nog kan stemmen. Nu begrenst alleen het aantal wie nog kan stemmen hem (de eigenaar telt een buddy die hij
--     zelf eruit zette mee, zoals in 0428). ⚠️ **Gevolg: een meerderheidsgroep waaruit een buddy uit zichzelf vertrekt,
--     houdt bij opnieuw indienen de drempel van toen zolang er genoeg leden zijn** (3 van 4 blijft 3, en wordt niet 2
--     van 3). Dat is de letter van het besluit: de drempel die bij het indienen gold, blijft gelden.
--   * **Zichtbaar** (M1): `meld_goedkeuringsregel()` schrijft bij elke wijziging van `approval_rule` of
--     `approval_quorum` een rij `approval_rule_changed` in `group_events`, met de oude en de nieuwe regel, en plaatst
--     het systeembericht `approval_rule_changed` met alleen de persoon (`subject_id`) en de gebeurtenis.
--
-- ⚠️ **Aannames van de bouw** (staan ook in docs/decisions/2026-12-23-een-quorum-is-een-belofte-over-de-week.md):
--   * "De hoogste, over de hele week" en niet "de laagste van de eerste indiening". De eerste vorm nam de laagste; de
--     security-review vond dat een lege groep die bij het indienen meegekoppeld werd de belofte dan op 1 zette. Ronde 2
--     vond dat een eerdere indiening onder een `any`-groep hetzelfde deed (K3). De hoogste maakt een week nooit makkelijker dan de strengste groep van toen. Prijs: met G op quorum 2
--     en K op `any` bij de eerste indiening vraagt een later gekoppelde groep 2, terwijl K met 1 kan. K houdt zijn 1.
--   * Een week zonder enige gekoppelde indiening heeft geen belofte: een later gekoppelde groep volgt dan zijn eigen
--     regel, zoals vóór deze migratie. Een indiening zonder koppeling neemt een latere belofte niet weg (review K2).
--   * Een regelwijziging zonder `auth.uid()` (service_role, een migratie) schrijft de rij in `group_events` maar plaatst
--     geen bericht: er is geen persoon om te noemen, en "Een oud-lid heeft…" zou iets beweren wat niet gebeurde.
--   * Een later gekoppelde groep met te weinig leden voor de ondergrens kan de week niet alleen goedkeuren. Dat is het
--     besluit; liggen alle groepen dan vast, dan beslist de bestaande keten (stempel, termijn) zoals altijd. De
--     belofte telt daarbij niet als "eruit gezet": opnieuw indienen stempelt er niet om (review H1), en een groep die
--     de belofte nooit kon halen ontkoppelen of een lid ervan weghalen ook niet (`beoordelaar_valt_weg()`, review V1).
--
-- ---------------------------------------------------------------------------

-- 1. Waar een rij vandaan komt ------------------------------------------------
alter table public.completion_approval_rules
  add column if not exists bron text not null default 'indiening';

alter table public.completion_approval_rules drop constraint if exists completion_approval_rules_bron_bekend;
alter table public.completion_approval_rules
  add constraint completion_approval_rules_bron_bekend check (bron in ('indiening', 'belofte', 'koppeling'));

comment on column public.completion_approval_rules.bron is
  'Waar deze bevroren drempel vandaan komt (QS8-1048): ''indiening'' (bij het indienen, zonder de belofte van de week), '
  '''belofte'' (bij het indienen, door de belofte van de week opgetild, want de groep was er bij de vorige indiening '
  'niet bij) of ''koppeling'' (een groep die pas na het indienen gekoppeld werd). Alleen ''indiening'' maakt een groep '
  'oorspronkelijk; voor geen enkele client leesbaar.';

-- 2. De belofte van de week ---------------------------------------------------
create or replace function public.weekvloer(p_completion uuid, p_zelf boolean)
returns table (referentie uuid, vloer int)
language sql
stable
set search_path = public, pg_temp
as $$
  -- Het venster is dat van `vastgelopen_goedkeuringen()` (0394): zelfde doel, cyclus binnen zeven dagen, dus ook een
  -- kopie van het weekdoel en een eerdere indiening van hetzelfde weekdoel.
  --
  -- * `vloer`: de hoogste drempel die bij enige indiening in dat venster bevroren werd (`bron = 'indiening'`). Hij
  --   kan alleen stijgen, dus een eerdere indiening onder een makkelijke groep verlaagt hem niet (review ronde 2, K3:
  --   eerst indienen onder een `any`-groep en daarna onder een quorum gaf anders een belofte van 1).
  -- * `referentie`: de laatste indiening tot en met deze voltooiing die een drempel kreeg. Een groep met een rij
  --   `indiening` dáárop was gekoppeld toen deze week (opnieuw) beloofd werd, en houdt zijn eigen drempel.
  --   `p_zelf` zegt of deze voltooiing zelf mag meetellen: ja bij koppelen (zij is beloofd toen ze werd ingediend),
  --   nee bij indienen, waar de belofte van vóór deze indiening geldt (ook in de stempeltoets, die haar rijen al ziet).
  -- Geen rij als er in het venster nog geen drempel bevroren is: dan is er geen belofte.
  with deze as (
    select w.goal_id, w.cycle_start_date as cyclus, c.submitted_at, c.id
    from completions  c
    join weekly_goals w on w.id = c.weekly_goal_id
    where c.id = p_completion
  ),
  venster as (
    select e.id, e.submitted_at
    from deze d
    join weekly_goals w on w.goal_id = d.goal_id
                       and w.cycle_start_date > d.cyclus - 7
                       and w.cycle_start_date < d.cyclus + 7
    join completions  e on e.weekly_goal_id = w.id
    where exists (
            select 1 from completion_approval_rules r
            where r.completion_id = e.id
              and r.bron in ('indiening', 'belofte')
          )
  )
  select
    (select v.id
       from venster v, deze d
      where (v.submitted_at, v.id) < (d.submitted_at, d.id)
         or (p_zelf and v.id = d.id)
      order by v.submitted_at desc, v.id desc
      limit 1),
    (select max(r.approvals_required)::int
       from venster v
       join completion_approval_rules r on r.completion_id = v.id and r.bron in ('indiening', 'belofte')
      where p_zelf or v.id <> (select id from deze))
  where exists (select 1 from venster v where p_zelf or v.id <> (select id from deze));
$$;

revoke all on function public.weekvloer(uuid, boolean) from public, anon, authenticated;

comment on function public.weekvloer(uuid, boolean) is
  'De belofte van de week van deze voltooiing (QS8-1048, besluit A): de hoogste drempel die bij enige indiening in het '
  'weekvenster bevroren werd, en de laatste indiening tot en met deze voltooiing die een drempel kreeg. Alleen voor triggers.';

create or replace function public.weekvloer_voor_groep(p_completion uuid, p_groep uuid, p_zelf boolean)
returns int
language sql
stable
set search_path = public, pg_temp
as $$
  -- De belofte als deze groep op de referentie-indiening geen eigen drempel kreeg, anders 0. Alleen een rij
  -- `bron = 'indiening'` telt: een rij van de koppeltrigger niet (scenario 2b), en een rij die de belofte zelf optilde
  -- ook niet (`'belofte'`, review ronde 3, K4: anders was de groep een indiening later oorspronkelijk, begrensde het
  -- aantal leden de overdracht, en keurde één sokpop de week goed na twee keer om toelichting te vragen).
  select coalesce((
    select v.vloer
    from weekvloer(p_completion, p_zelf) v
    where v.referentie is null
       or not exists (
            select 1 from completion_approval_rules r0
            where r0.completion_id = v.referentie
              and r0.group_id      = p_groep
              and r0.bron          = 'indiening'
          )
  ), 0);
$$;

revoke all on function public.weekvloer_voor_groep(uuid, uuid, boolean) from public, anon, authenticated;

comment on function public.weekvloer_voor_groep(uuid, uuid, boolean) is
  'De ondergrens die de belofte van de week aan deze groep oplegt: de weekvloer als de groep op de laatste indiening met '
  'een drempel niet gekoppeld was, anders 0 (QS8-1048). Alleen voor triggers.';

-- 3. Eén berekening voor indienen én koppelen ------------------------------------
-- ⚠️ Security-review K1: de koppeltrigger sloeg een groep over die bij de eerste indiening al gekoppeld was, en nam
--    aan dat hij op de huidige voltooiing dan ook een rij had. Na ontkoppelen, opnieuw indienen zonder koppeling en
--    opnieuw koppelen was dat niet zo, en volgde `bevestigingsstand()` de regel van nu (gemeten: `approved`, +2).
--    Daarom rekenen indienen en koppelen nu met dezelfde functie: koppelen aan een open voltooiing bevriest precies
--    wat indienen bevroren had.
create or replace function public.bevroren_drempel(p_completion uuid, p_groep uuid, p_zelf boolean)
returns int
language sql
stable
set search_path = public, pg_temp
as $$
  with v as (
    select g.owner_id as eigenaar, g.id as doel, w.cycle_start_date as cyclus
    from completions  c
    join weekly_goals w on w.id = c.weekly_goal_id
    join goals        g on g.id = w.goal_id
    where c.id = p_completion
  )
  select greatest(
    coalesce(vereiste_goedkeuringen(p_groep, eigenaar), 1),
      coalesce(
        (
          select least(
            max(vorig.approvals_required)::int,
            -- ⚠️ 0438 (QS8-1048, besluit A, M1): alleen het aantal wie nog kan stemmen begrenst de ondergrens, en
            --    niet meer de regel van de groep van nu. Met de regel erbij liet een verlaagde `approval_rule` een al
            --    ingediende week bij opnieuw indienen zakken (gemeten: quorum 2 naar `any`, drempel 1, `approved`).
            --    Een buddy die uit zichzelf vertrok, maakt de groep voor deze week nog steeds kleiner (pad 3).
            greatest(n.n, 1)
          )
          from completion_approval_rules vorig
          join completions  e  on e.id  = vorig.completion_id
          join weekly_goals we on we.id = e.weekly_goal_id
          cross join lateral (
            select count(*)::int as n
            from group_members m
            where m.group_id = p_groep
              and m.user_id <> eigenaar
              -- ⚠️ Een eruit gezet lid telt alleen mee als de eigenaar hem zelf eruit zette (de laatste uitzetting
              --    in `group_events`, geschreven door `meld_uitzetting()`). Zette een andere beheerder hem eruit,
              --    dan haalde de eigenaar niemand weg en is de groep voor hem echt kleiner (security-review ronde 3,
              --    K1: anders kreeg een eerlijke eigenaar die op een vraag om toelichting antwoordde de stempel).
              and (
                m.status <> 'inactive'
                -- Een eruit gezet lid telt alleen als het lid was bij een eerdere indiening van deze week en ná die
                -- indiening door de eigenaar eruit gezet is (security-review ronde 4 en 5; herreview ronde 9). 📏 Ronde 9
                -- mat dat zonder de tweede helft een uitzetting uit een eerdere week meetelde (M3), en dat met alleen
                -- "toegetreden vóór de laatste eerdere indiening" een vreemde die tussen twee indieningen kwam en ging
                -- meetelde (M1). Allebei zetten ze een eerlijke eigenaar vast.
                or exists (
                  select 1
                  from group_events e
                  where e.group_id   = m.group_id
                    and e.subject_id = m.user_id
                    and e.event_type = 'member_removed'
                    and e.actor_id   = eigenaar
                    and e.created_at = (
                      select max(e3.created_at) from group_events e3
                      where e3.group_id = m.group_id and e3.subject_id = m.user_id and e3.event_type = 'member_removed'
                    )
                    and exists (
                      select 1
                      from completions  e2
                      join weekly_goals w2 on w2.id = e2.weekly_goal_id
                      where w2.goal_id = doel
                        and w2.cycle_start_date > cyclus - 7
                        and w2.cycle_start_date < cyclus + 7
                        and e2.id <> p_completion
                        and m.joined_at <= e2.submitted_at
                        and e2.submitted_at < e.created_at
                    )
                )
              )
          ) n
          where vorig.group_id = p_groep
            and e.id <> p_completion
            and we.goal_id = doel
            and we.cycle_start_date > cyclus - 7
            and we.cycle_start_date < cyclus + 7
          group by n.n
        ),
        0
      ),
    weekvloer_voor_groep(p_completion, p_groep, p_zelf)
  )::int
  from v;
$$;

revoke all on function public.bevroren_drempel(uuid, uuid, boolean) from public, anon, authenticated;

comment on function public.bevroren_drempel(uuid, uuid, boolean) is
  'De drempel die voor deze voltooiing in deze groep bevriest (0428 en QS8-1048): de regel van nu, minstens de '
  'eerdere drempel van de groep in deze week (begrensd door wie nog kan stemmen), en minstens de belofte van de week '
  'voor een groep die bij de eerste indiening niet gekoppeld was. Alleen voor triggers.';

create or replace function public.bevries_goedkeuringsdrempel()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  eigenaar uuid;
  doel     uuid;
begin
  select g.owner_id, g.id into eigenaar, doel
  from weekly_goals w join goals g on g.id = w.goal_id
  where w.id = new.weekly_goal_id;

  if eigenaar is null then
    return new;
  end if;

  -- De berekening zelf staat in `bevroren_drempel()`, zodat koppelen precies hetzelfde bevriest (QS8-1048, K1).
  insert into completion_approval_rules (completion_id, group_id, approvals_required, bron)
  select new.id, l.group_id, bevroren_drempel(new.id, l.group_id, false)::smallint,
         case when weekvloer_voor_groep(new.id, l.group_id, false) > 0 then 'belofte' else 'indiening' end
  from goal_group_links l
  where l.goal_id = doel
  on conflict do nothing;

  -- ⚠️ Stempel bij opnieuw indienen (QS8-1027, security-review ronde 2, K1). Houdt de ondergrens de drempel hoger dan
  --    de groep van nu vraagt, dan komt dat door een buddy die eruit gezet is. Is hij daardoor nergens meer te
  --    halen, dan maakte de eigenaar hem onbereikbaar. Alleen als de eigenaar het zelf doet.
  -- ⚠️ 0438 (QS8-1048, security-review H1): de belofte van de week telt hier niet als "eruit gezet". Een later
  --    gekoppelde groep met te weinig leden voor die belofte is geen handeling van de eigenaar, en anders kreeg een
  --    eerlijke eigenaar die op een vraag om toelichting antwoordde een stempel en bleef zijn week voorgoed open.
  -- ⚠️ Security-review ronde 6 (Hoog): zodra een groep de belofte kreeg (`bron = 'belofte'`), was de belofte even hoog
  --    als de ondergrens van een eruit gezette buddy, en zag de eerste toets die buddy niet meer als oorzaak. 📏 Gemeten:
  --    via ontkoppelen, opnieuw indienen en weer koppelen werd G een `belofte`-groep, daarna zette de eigenaar B1 eruit
  --    en diende opnieuw in: geen stempel, en de termijn keurde goed met 1 van 2. Daarom stempelt het óók als de week
  --    alleen dankzij wie de eigenaar in deze week zelf eruit zette nog te halen is ("ja, meetellen", 0432). Zonder
  --    zo'n uitzetting geeft die toets onwaar, dus H1 blijft gedekt.
  if auth.uid() = eigenaar
     and (
       exists (
         select 1 from completion_approval_rules r
         where r.completion_id = new.id
           and r.approvals_required > greatest(
                 vereiste_goedkeuringen(r.group_id, eigenaar),
                 weekvloer_voor_groep(new.id, r.group_id, false)
               )
       )
       or drempel_haalbaar(new.id, eigenaar, null, null, true)
     )
     and not drempel_haalbaar(new.id, eigenaar, null, null)
     -- ⚠️ Herreview ronde 9 van QS8-1027 (m2, uit 0432): een week die de stempel al dekt, zit al vast. Opnieuw
     --    stempelen schoof de stempel naar nu en nam een latere week zonder eigen uitzetting mee.
     and not stempel_dekt_week(new.id)
  then
    update goals set beoordelaar_weggehaald_op = now() where id = doel;
  end if;

  return new;
end;
$function$;

revoke all on function public.bevries_goedkeuringsdrempel() from public, anon, authenticated;

-- 4. Koppelen ----------------------------------------------------------------
create or replace function public.koppeling_krijgt_weekvloer()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Elke actieve voltooiing van dit doel (`superseded_by is null`, week `pending` of `approved`) in een week met een
  -- belofte krijgt voor deze groep de drempel die indienen bevroren had. ⚠️ Ook `approved` (security-review ronde 4):
  -- `trek_goedkeuring_in()` zet een goedgekeurde week terug op `pending` met dezelfde voltooiing, zonder nieuwe
  -- indiening. Een groep die tijdens `approved` gekoppeld werd, volgde dan de regel van nu (gemeten: `approved` met
  -- één stem in een `any`-groep terwijl de quorumgroep op 1 van 2 stond). Een rij op een goedgekeurde week doet verder
  -- niets: wie de stand leest, leest alleen `pending`. Een rij die er al is, blijft (`on conflict do nothing`).
  -- Een week zonder belofte krijgt geen rij: daar volgt de groep zijn regel van nu, zoals vóór 0438.
  insert into completion_approval_rules (completion_id, group_id, approvals_required, bron)
  select c.id, new.group_id, bevroren_drempel(c.id, new.group_id, true)::smallint, 'koppeling'
  from completions  c
  join weekly_goals w on w.id = c.weekly_goal_id
  where w.goal_id = new.goal_id
    and c.superseded_by is null
    and w.status in ('pending', 'approved')
    and exists (select 1 from weekvloer(c.id, true))
  on conflict do nothing;

  return new;
end;
$$;

revoke all on function public.koppeling_krijgt_weekvloer() from public, anon, authenticated;

drop trigger if exists goal_group_links_weekvloer on public.goal_group_links;
create trigger goal_group_links_weekvloer
  after insert on public.goal_group_links
  for each row execute function public.koppeling_krijgt_weekvloer();

comment on function public.koppeling_krijgt_weekvloer() is
  'Een groep die na het indienen gekoppeld wordt, krijgt voor elke open voltooiing de drempel die indienen bevroren '
  'had (QS8-1048, besluit A, scenario 1 en 3, en security-review K1). Zonder rij volgde bevestigingsstand() de regel van nu.';

-- 5. De allowlists ------------------------------------------------------------
-- Lijsten uit de laatste definitie (beide uit 0397), gecontroleerd met pg_get_constraintdef op de lokale stack op 0431,
-- met precies één nieuwe waarde erbij.
alter table public.group_events drop constraint if exists group_events_type_valid;
alter table public.group_events
  add constraint group_events_type_valid
  check (
    event_type = any (array[
      'admin_transferred', 'group_archived', 'member_left', 'visibility_changed',
      'discoverable_changed', 'join_request_decided', 'member_removed',
      'group_reopened',
      'huddle_day_changed',
      'leaderboard_changed',
      'approval_required_changed',
      'challenge_started', 'challenge_stopped',
      'approval_rule_changed'
    ])
  );

alter table public.chat_messages drop constraint if exists chat_messages_system_event_bekend;
alter table public.chat_messages
  add constraint chat_messages_system_event_bekend
  check (
    system_event is null
    or system_event = any (array[
      'chain_milestone', 'commitment_due', 'commitment_unlocked',
      'completion_approved', 'completion_pending', 'deadline_requested',
      'goal_completed', 'group_opened', 'group_protected', 'group_sleeping',
      'member_joined', 'milestone_done', 'season_recap', 'group_discoverable',
      'huddle_day_changed', 'prestatie_gedeeld',
      'team_goal_created', 'team_goal_completed',
      'leaderboard_enabled', 'leaderboard_disabled',
      'organisatie_gearchiveerd',
      'approval_required_on', 'approval_required_off',
      'approval_rule_changed'
    ])
  );

-- 6. Een regelwijziging laat een spoor na --------------------------------------
create or replace function public.meld_goedkeuringsregel()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into group_events (group_id, actor_id, subject_id, event_type, old_value, new_value)
  values (
    new.id,
    auth.uid(),
    auth.uid(),
    'approval_rule_changed',
    jsonb_build_object('regel', old.approval_rule, 'quorum', old.approval_quorum),
    jsonb_build_object('regel', new.approval_rule, 'quorum', new.approval_quorum)
  );

  -- Alleen de persoon (`subject_id`) en de gebeurtenis: geen regel, geen getal, geen week, geen lid (domeinregel 7,
  -- tweede slot). Zonder persoon geen bericht; zie de kop.
  if auth.uid() is not null then
    perform plaats_systeembericht(
      new.id,
      'approval_rule_changed',
      'Iemand heeft de goedkeuringsregel van deze groep veranderd. Een week die al ingediend is, houdt de regel van toen.',
      p_subject_id => auth.uid()
    );
  end if;

  return new;
end;
$$;

revoke all on function public.meld_goedkeuringsregel() from public, anon, authenticated;

drop trigger if exists groups_goedkeuringsregel_gemeld on public.groups;
create trigger groups_goedkeuringsregel_gemeld
  after update of approval_rule, approval_quorum on public.groups
  for each row
  when (old.approval_rule is distinct from new.approval_rule
        or old.approval_quorum is distinct from new.approval_quorum)
  execute function public.meld_goedkeuringsregel();

comment on function public.meld_goedkeuringsregel() is
  'Een wijziging van approval_rule of approval_quorum laat een rij approval_rule_changed in group_events na en een '
  'systeembericht met alleen de persoon en de gebeurtenis (QS8-1048, besluit A, M1).';

-- 7. Een groep die de belofte nooit kon halen, neemt bij weghalen geen stem weg ----------------------------------
-- Het lichaam uit 0432 (QS8-1027, "ja, meetellen"), met één voorwaarde erbij in de derde tak, `exists weg` (security-review ronde 2, V1).
create or replace function public.beoordelaar_valt_weg(
  p_goal_id uuid,
  p_owner   uuid,
  p_groep   uuid,
  p_lid     uuid
)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  -- Wat de handeling weghaalde. Met `p_lid` één lid (na een DELETE staat zijn rij er niet meer, dus hij komt als
  -- parameter); zonder de actieve leden van `p_groep`. De groepsstatus toetst elke trigger zelf.
  with weg as (
    select m.user_id
    from group_members m
    where p_lid is null
      and m.group_id = p_groep
      and m.status   = 'active'
      and m.user_id <> p_owner
    union
    select p_lid
    where p_lid is not null
      and p_lid <> p_owner
  ),
  open_weken as (
    select c.id
    from completions  c
    join weekly_goals w on w.id = c.weekly_goal_id
    where w.goal_id = p_goal_id
      and c.superseded_by is null
      and w.status = 'pending'
  )
  select
    -- 1. Het doel in het algemeen (0394).
    (exists (select 1 from weg) and not heeft_nog_beoordelaar(p_goal_id, p_owner))
    -- 2. Per open voltooiing: erna is de bevroren drempel nergens meer te halen, en de handeling nam iets weg dat
    --    nog kon. Dat is: ervóór was hij nog te halen, óf wie wegviel kon voor deze week nog stemmen of reageren
    --    (besluit Quinten 23-12, vraag 1 = (b), security-review ronde 3: na een vrijwillig vertrek was de drempel
    --    al niet te halen, en dan zette de eigenaar zonder stempel een buddy eruit die om toelichting vroeg).
    or exists (
      select 1
      from open_weken c
      where not drempel_haalbaar(c.id, p_owner, null, null)
        and (
          drempel_haalbaar(c.id, p_owner, p_groep, p_lid)
          -- Besluit "ja, meetellen": met de eerdere eigen uitzettingen (en wie nu wegvalt) was hij te halen.
          or (drempel_haalbaar(c.id, p_owner, p_groep, p_lid, true) and not stempel_dekt_week(c.id))
          or exists (
            select 1
            from weg u
            -- ⚠️ Alleen wie er bij deze indiening al was (security-review ronde 4 en 5): een nieuwkomer
            --    bepaalde de bevroren drempel niet, en hem eruit zetten mag een week die al niet te halen was niet
            --    voorgoed laten hangen. Anders kan een vreemde in een vindbare groep een eigenaar zo vastzetten.
            join group_members gm on gm.group_id = p_groep and gm.user_id = u.user_id
            where gm.joined_at <= (select cc.submitted_at from completions cc where cc.id = c.id)
              -- ⚠️ 0438 (QS8-1048, security-review ronde 2, V1): een groep die na het indienen gekoppeld werd en
              --    door de belofte van de week meer stemmen vraagt dan hij buddies heeft, kon de week nooit halen.
              --    Een lid ervan weghalen, of de groep ontkoppelen, neemt dus geen stem weg die nog kon komen. Zonder
              --    deze regel kreeg een eerlijke eigenaar die zo'n nutteloze groep ontkoppelde een stempel, en bleef
              --    zijn week voorgoed open.
              and not exists (
                    select 1 from completion_approval_rules kr
                    where kr.completion_id = c.id
                      and kr.group_id      = p_groep
                      and kr.bron in ('koppeling', 'belofte')
                      -- ⚠️ De toestand vóór de handeling (review ronde 3): de trigger loopt ná het weghalen, dus
                      --    wie weggehaald wordt telt hier mee. Anders ging een buddy die samen met een nieuwkomer de
                      --    drempel nog kon halen zonder stempel weg, en keurde de termijn de week goed.
                      and kr.approvals_required > (
                            select count(*)
                            from group_members km
                            where km.group_id = p_groep
                              and km.user_id <> p_owner
                              and km.status  = 'active'
                              and km.user_id is distinct from p_lid
                          ) + case when p_lid is not null and p_lid <> p_owner then 1 else 0 end
                  )
              and (not exists (
                    select 1 from completion_approvals a
                    where a.completion_id = c.id and a.approver_id = u.user_id
                  )
               or exists (
                    select 1 from completion_approvals a
                    where a.completion_id = c.id and a.approver_id = u.user_id
                      and (a.status = 'more_info'
                           or exists (select 1 from approval_withdrawals x where x.approval_id = a.id))
                  ))
          )
        )
    );
$$;

revoke all on function public.beoordelaar_valt_weg(uuid, uuid, uuid, uuid) from public, anon, authenticated;
