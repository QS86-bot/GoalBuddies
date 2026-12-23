-- 0370_titel_vloer_en_plafond_van_de_lopende_week_op_het_profiel.sql — QS8-960: een groepsgenoot ziet op het profiel waar je deze week voor gaat, als je ja zei.
--
-- ⚠️ Stapelt op 0369 (QS8-925) en op 0367 en 0368 (QS8-955 en QS8-977). Voorlopig nummer: wie als tweede merget, hernummert.
--
-- ROLLBACK-PAD (geen gegevens; eerst de webclient terug, want die roept de functie aan):
--   drop function if exists public.profiel_weekdoelen_van_lid(uuid);
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Regelbesluit DR4 "half" (QS8-929, 21-12-2026): titel, vloer en plafond zijn zichtbaar voor de groep, notities en foto's niet.
-- Besluit h7 (22-12-2026): wat bij koppelen al leesbaar is, blijft zoals het is. `profiel_doelen_van_lid()` (0308) geeft de
-- titel van het doel en verder niets over de week; `weekly_goals_select` verandert hier niet.
--
-- ⚠️⚠️ **De functie toont nooit een week die `weekly_goals_select` voor een groepsgenoot verbergt, en dat is de grendel.** De
--    policy verbergt `missed`, `carried`, `cancelled` en `excused`. Zou deze functie die weken laten staan, dan zegt het
--    verschil tussen twee verzoeken dat de week is misgegaan of opgegeven (gevonden door de security-review, domeinregel 7).
--    Dezelfde drie standen als de policy; de lopende week zelf wordt zónder dat filter bepaald, anders valt hij na het
--    verzetten van de startdag terug op een oudere.
--
-- ⚠️ **Nul rijen zegt hier niet waarom:** geen ja, geen weekdoel, afgesloten of niets gekoppeld. Het scherm zegt daar dus
--    niets over. Wie er `weekly_goals` naast legt, kan wél zien dat iemand geen ja zei of hem blokkeerde; dat volgt uit h7
--    en is hier niet op te lossen (`docs/ENGINEER-REVIEW.md`).
--
-- ⚠️ **Het ja en de koppeling gelden voor dezelfde groep.** Een ja in groep A opent niets via groep B.
--
-- ⚠️⚠️ **Eén onbevestigd gezondheids- of verslavingsdoel verbergt alle weken van dat lid voor die groep** (besluiten V1, V5 en
--    V6, 23-12-2026). Alleen dat ene doel weglaten zou het aanwijzen: een beheerder zet de groep open, de bevestiging bij
--    "beschermd" telt niet meer (zelfde regel als `koppelvraag()`, QS8-977), en precies dat doel verliest zijn week. Een doel
--    zonder antwoord op de vraag telt hetzelfde. Hangt een doel ook aan een tweede groep, dan opent die het niet alsnog.
--
-- ⚠️ `lid_deelt_met_groep()` toetst lidmaatschap van beiden, archief, organisatie, automatisch, ooit vindbaar en blokkades.
--    Voor jezelf geldt dezelfde toets: je eigen profiel toont wat je groep ziet.
--
-- ⚠️ DEFINER is noodzaak: de helper heeft bewust geen client-grant. Vandaar de expliciete kolomlijst: geen week-id, geen
--    datum, geen status, geen notitie en geen bewijs.
--
-- ---------------------------------------------------------------------------

begin;

create or replace function public.profiel_weekdoelen_van_lid(p_user uuid)
returns table (
  goal_id        uuid,
  titel          text,
  vloer          text,
  plafond        text,
  vloer_dagen    integer,
  plafond_dagen  integer
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- Eén keer per groep en niet per koppeling: met veel doelen in veel groepen scheelt dat een factor honderd.
  -- `bevestigd`: geen enkel lopend doel van dit lid in die groep wacht nog op een antwoord of een bevestiging.
  with groepen as materialized (
    select m.group_id,
           not exists (
             select 1
             from goal_group_links l
             join goals o on o.id = l.goal_id and o.owner_id = p_user and o.status = 'active'
             left join doel_gevoeligheid a on a.goal_id = o.id
             where l.group_id = m.group_id
               and (
                 a.goal_id is null
                 or (a.gevoelig and not exists (
                   select 1 from doel_deelbevestiging b
                   where b.goal_id = o.id and b.group_id = l.group_id
                     and (b.zichtbaarheid = 'open' or gr.zichtbaarheid = 'beschermd')
                 ))
               )
           ) as bevestigd
    from group_members m
    join groups gr on gr.id = m.group_id
    where m.user_id = p_user
      and public.lid_deelt_met_groep(m.group_id, p_user)
  ),
  doelen as (
    select g.id, public.eigenaarsdatum(g.owner_id) as vandaag
    from goals g
    where g.owner_id = p_user
      and g.status = 'active'
      and exists (
        select 1 from goal_group_links l join groepen k on k.group_id = l.group_id
        where l.goal_id = g.id
      )
      and not exists (
        select 1 from goal_group_links l join groepen k on k.group_id = l.group_id
        where l.goal_id = g.id and not k.bevestigd
      )
      -- Dubbel slot: een aandeel hangt aan zijn teamgroep, en die komt nooit door de poort hierboven.
      and not exists (select 1 from team_goal_shares s where s.goal_id = g.id)
  )
  select d.id, w.title, w.floor_text, w.ceiling_text, w.floor_days, w.ceiling_days
  from doelen d
  join weekly_goals w on w.goal_id = d.id
  -- `cycle_start_date` is al een cyclusstart en een cyclus is zeven dagen; hier staat geen weekberekening. Na het verzetten
  -- van de startdag kunnen er twee starts in het venster vallen, en dan is alleen de laatste de lopende week.
  where w.cycle_start_date = (
    select max(x.cycle_start_date) from weekly_goals x
    where x.goal_id = d.id and x.cycle_start_date between d.vandaag - 6 and d.vandaag
  )
    and w.status in ('todo', 'pending', 'approved')
  order by d.id, lower(w.title), w.id
  limit 100;
$$;

revoke all on function public.profiel_weekdoelen_van_lid(uuid) from public, anon, authenticated;
grant execute on function public.profiel_weekdoelen_van_lid(uuid) to authenticated;

comment on function public.profiel_weekdoelen_van_lid(uuid) is
  'Titel, vloer en plafond van de lopende week, per actief doel dat hangt aan een groep waar de kijker in zit en waar dit lid ja '
  'zei (QS8-925). Nooit een week die weekly_goals_select voor een groepsgenoot verbergt; geen status, datum, notitie of bewijs (QS8-960).';

commit;
