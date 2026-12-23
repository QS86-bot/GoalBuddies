-- 0368_titel_vloer_en_plafond_van_de_lopende_week_op_het_profiel.sql — QS8-960: een groepsgenoot ziet op het profiel waar je deze week voor gaat, als je ja zei.
--
-- ⚠️ Stapelt op 0367 (QS8-925). Voorlopig nummer: wie als tweede merget, hernummert.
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
-- ⚠️ **De status wordt niet gelezen, en dat is de grendel.** Zou de functie alleen "todo, pending en approved" teruggeven, dan
--    verdwijnt een week zodra iemand hem doorschuift of vrijstelt, en dan is de ontbrekende rij het signaal (domeinregel 7).
--    Nu staat de week er tot de volgende begint, wat er ook mee gebeurt.
--
-- ⚠️ **Nul rijen is één antwoord op drie vragen:** geen ja, geen weekdoel, of niets gekoppeld. Het scherm zegt dus niet
--    "geen weekdoel deze week"; dat zou verraden wie nee zei.
--
-- ⚠️ **Het ja en de koppeling gelden voor dezelfde groep.** Een ja in groep A opent niets via groep B.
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
  with doelen as (
    select g.id, public.eigenaarsdatum(g.owner_id) as vandaag
    from goals g
    where g.owner_id = p_user
      and g.status = 'active'
      and exists (
        select 1 from goal_group_links l
        where l.goal_id = g.id
          and public.lid_deelt_met_groep(l.group_id, p_user)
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
  order by d.id, lower(w.title), w.id
  limit 100;
$$;

revoke all on function public.profiel_weekdoelen_van_lid(uuid) from public, anon, authenticated;
grant execute on function public.profiel_weekdoelen_van_lid(uuid) to authenticated;

comment on function public.profiel_weekdoelen_van_lid(uuid) is
  'Titel, vloer en plafond van de lopende week, per actief doel dat hangt aan een groep waar de kijker in zit en waar dit lid ja '
  'zei (QS8-925). Geen status, datum, notitie of bewijs; nul rijen zegt niet waarom (QS8-960).';

commit;
