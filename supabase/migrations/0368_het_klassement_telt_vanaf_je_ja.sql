-- 0368_het_klassement_telt_vanaf_je_ja.sql — QS8-959 (929-E): in een omgezette groep telt het klassement per lid vanaf zijn ja
--
-- ⚠️ In aanbouw. Deel 1 (sinds wanneer telt een boeking) staat hieronder; de poort in `groep_klassement()` en
--    `mijn_klassementen()` volgt zodra Quinten de vier open vragen beantwoord heeft (gesteld op 23-12-2026).
--
-- ROLLBACK-PAD:
--   drop function if exists public.klassement_boekingen(uuid);
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluiten van Quinten op QS8-929, 22-12-2026: q8 (a) het klassement in een omgezette groep telt alleen punten vanaf het
-- omzetten, h9 (a) per lid vanaf zijn ja, h10 (a) bestaande klassementen worden niet teruggezet.
--
-- ---------------------------------------------------------------------------
-- 1. Sinds wanneer telt een boeking
-- ---------------------------------------------------------------------------
--
-- Een gewone boeking telt op haar eigen moment. Een correctie telt op het moment van de boeking die ze terugdraait, in
-- dezelfde groep: anders laat een intrekking ná het startmoment een lid zakken om punten die nooit meetelden.
-- Vindt ze haar oorspronkelijke boeking niet (het weekdoel is weg, of het punt viel in een andere groep), dan is
-- `telt_op` null en telt ze niet mee.
--
-- ⚠️ **Twee soorten correcties, twee wegen terug** (`trek_goedkeuring_in()`, 0266):
--      weekpunt         ref 'weekly_goal' op beide rijen; van meer rondes geldt de laatste goedkeuring vóór de correctie.
--      beoordelingspunt de correctie draagt de voltooiing, het punt zelf (0094) de buddy en de week. Via de voltooiing.
create or replace function public.klassement_boekingen(p_group_id uuid)
returns table (user_id uuid, delta integer, telt_op timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select pl.user_id,
         pl.delta,
         case
           when pl.reason <> 'correction' then pl.created_at
           when pl.ref_type = 'weekly_goal' then (
             select max(o.created_at)
             from points_ledger o
             where o.user_id = pl.user_id
               and o.group_id = pl.group_id
               and o.ref_type = 'weekly_goal'
               and o.ref_id = pl.ref_id
               and o.reason in ('completion_approved_floor', 'completion_approved_ceiling')
               and o.created_at <= pl.created_at
           )
           when pl.ref_type = 'completion' then (
             select max(o.created_at)
             from completions c
             join weekly_goals w on w.id = c.weekly_goal_id
             join goals d on d.id = w.goal_id
             join points_ledger o
               on o.user_id = pl.user_id
              and o.group_id = pl.group_id
              and o.reason = 'review_given'
              and o.ref_type = 'buddy_cycle'
              and o.ref_id = d.owner_id
              and o.cycle_start_date = w.cycle_start_date
             where c.id = pl.ref_id
           )
         end
  from points_ledger pl
  where pl.group_id = p_group_id;
$$;

revoke all on function public.klassement_boekingen(uuid) from public, anon, authenticated;

comment on function public.klassement_boekingen(uuid) is
  'De boekingen van een groep met het moment waarop ze voor het klassement tellen (QS8-959). Een correctie telt op het '
  'moment van haar oorspronkelijke boeking, of niet als die er niet is. Geen client-grant: dit zijn delta''s met een datum, '
  'precies wat A54/A57 een groep nooit geeft.';
