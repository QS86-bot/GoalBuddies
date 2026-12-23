-- 0376_de_groep_ziet_xp_en_niveau_van_wie_dat_deelt.sql — QS8-957: per lid dat ja zei, het XP-totaal en het niveau.
--
-- ⚠️ Stapelt op 0367 (QS8-925) en landt daarna. Wie als tweede merget, hernummert.
--
-- ROLLBACK-PAD (voegt alleen een functie toe, er gaan geen gegevens verloren):
--   drop function if exists public.groep_xp(uuid, integer, integer);
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluit Quinten 21-12-2026 (QS8-923, domeinregel 10) en 22-12-2026 (QS8-929, q7: "rang" is het niveau bij een
-- XP-drempel). Een benoemde verruiming van "XP nooit voor een groepslid" (19-11-2026, 0304).
--
-- ---------------------------------------------------------------------------
-- Wat dit doet
-- ---------------------------------------------------------------------------
--
-- ⚠️ **`xp_grootboek` en `points_ledger` blijven alleen voor de eigenaar leesbaar.** Een groepstak in de policy zou bron,
--    weekdoel, bedrag en datum meegeven, en RLS kan geen kolommen beperken. Uit losse rijen is per week af te lezen
--    of ze gehaald is, en of het de vloer of het plafond was.
--
-- ⚠️ **Geen rij zegt niets.** Wie geen ja gaf, ontbreekt zonder reden, en wie ja zei maar nog onder de eerste drempel zit
--    ontbreekt óók. Een rij met nul zou zeggen dat iemand ja zei, en daarmee van wie ontbreekt dat hij dat niet deed. Dat
--    weglaten hoort hier en niet in het scherm, en vóór het bladeren, anders verraadt een korte pagina het alsnog.
--
-- ⚠️ **Wat hier wél uit te halen valt:** wie het totaal steeds opnieuw opvraagt, ziet aan de stap wat erbij kwam: 10 is een
--    vloer of een gewone badge, 20 een plafond, meer een zeldzamer badge. Dat gaat over álle doelen van het lid, ook die
--    deze groep niet ziet, en stilstand over een hele week wijst op een week zonder goedkeuring. Het zegt niet welk doel.
--    Dat volgt uit het besluit om het totaal te tonen en niet uit deze functie. Zie rij 55 in 002.
--
-- ⚠️ **Werk telt niet mee** (besluit Quinten, 23-12-2026): geen week op een aandeel in een teamdoel en geen teambonus. Een
--    collega die ook in de vriendengroep zit, las anders aan de stap af dat een aandeel goedgekeurd was (domeinregel 4).
--    Voor wie teamdoelen heeft, is dit getal dus lager dan op het eigen scherm. Een badge telt wel mee: die zegt niet
--    waar hij vandaan komt.
--
-- ⚠️ De toetsen op organisatie, automatisch en vindbaar staan óók in `groep_deelleden()`. Dit is het tweede slot, zoals
--    in 0368: een latere herdefinitie van die helper opent dit oppervlak niet stil.
--
-- De volgorde is die van `user_id` en niet van het totaal: dit is geen klassement.

begin;

create or replace function public.groep_xp(p_group_id uuid, p_limit integer default 20, p_offset integer default 0)
returns table (user_id uuid, totaal integer, niveau integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with leden as (
    select d.user_id
    from groups g
    cross join lateral public.groep_deelleden(g.id) d
    join group_members m on m.group_id = g.id and m.user_id = d.user_id and m.status <> 'inactive'
    where g.id = p_group_id
      and public.lid_van_levende_groep(p_group_id)
      and g.organization_id is null
      and not g.automatisch
      and not g.ontdekbaar
      and not g.ooit_vindbaar
  ),
  standen as (
    select l.user_id, coalesce(sum(x.bedrag), 0)::integer as totaal
    from leden l
    left join xp_grootboek x on x.user_id = l.user_id
      and x.bron <> 'teambonus'
      and not exists (
        select 1 from weekly_goals w join team_goal_shares s on s.goal_id = w.goal_id where w.id = x.weekdoel_id
      )
    group by l.user_id
  )
  select s.user_id, s.totaal, public.xp_niveau(s.totaal)
  from standen s
  where public.xp_niveau(s.totaal) > 0
  order by s.user_id
  limit greatest(0, least(coalesce(p_limit, 20), 50))
  offset greatest(0, coalesce(p_offset, 0));
$$;

revoke all on function public.groep_xp(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.groep_xp(uuid, integer, integer) to authenticated;

comment on function public.groep_xp(uuid, integer, integer) is
  'XP-totaal en niveau per lid dat ja zei (QS8-925). Geen bron, bedrag of datum, geen XP uit teamdoelen, en geen rij voor wie niets deelt of onder de eerste drempel zit. Niets '
  'in een teamgroep, een automatische of een vindbare groep (QS8-957).';

commit;
