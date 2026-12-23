-- 0357_de_route_naar_een_adempauze_achteraf.sql — QS8-874: welke gemiste week Vandaag nog als adempauze achteraf mag aanbieden
--
-- ⚠️ Gebouwd op 0356 (QS8-875) en 0353 (QS8-861), die zelf nog niet op `main` staan. Hernummerd op
--    13-12-2026 van 0351 naar 0357, in de landvolgorde van de keten (opdracht Orchestrator B, 09-12-2026).
--
-- ROLLBACK-PAD:
--   drop function if exists public.open_adempauzeroutes();
--   -- Leesfunctie; schrijft niets en verandert geen bestaande functie. Dump vooraf is de gewone pg_dump.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Naadreview van de weekpasketen (08-12-2026, B24). Een adempauze achteraf kan tot het einde van
-- de lopende week (0330, `te_ver_terug`) en levert sinds 0353 het minpunt én een verbruikte weekpas
-- terug. De enige knop ernaartoe op Vandaag stond in het weekpasaanbod, en dat aanbod bestaat alleen
-- bij een open venster mét een weekpas in voorraad (`weekpasAanbod()`). 📏 Nagelopen in de code: bij
-- een automatisch ingezette pas (het vaakste geval) en zonder voorraad was er geen route.
--
-- ---------------------------------------------------------------------------
-- Wat deze functie teruggeeft
-- ---------------------------------------------------------------------------
--
-- Per eigen doel hoogstens één rij: de laatst gesloten cyclus, als
--   1. daar een weekdoel op `missed` of `carried` staat (precies wat `plan_adempauze()` vrijstelt);
--   2. er geen adempauze overlapt (anders weigert `plan_adempauze()` met `overlapt`);
--   3. er geen weekbelofte op die week ligt (zelfde predicaat als `weekpas_achteraf_belet()`, 0346);
--   4. ⚠️⚠️ **de reeks nog niet gevallen is**: er is op die week een weekpas verbruikt, of het
--      achteraf-venster staat nog open (`weekpas_vensters`, 0346 — dan telt de week neutraal).
--
-- ⚠️⚠️ **Voorwaarde 4 is een keuze en ligt als meerkeuze bij Orchestrator B.** Na het venster, zonder
--    pas, staat de reeks op 0, en dat ziet de groep (A15, `group_visible_streaks`). Een adempauze
--    achteraf zet die week op `excused`, `herbereken_reeks()` telt hem neutraal, en de reeks springt
--    terug naar N. "Gevallen en daarna hersteld" is het patroon dat 0346 punt 2 met zoveel woorden
--    wegnam omdat het een afleidbare gemiste week is (domeinregel 7). Deze route promoot dat patroon
--    dus niet. `plan_adempauze()` zelf staat het nog steeds toe (via het doelscherm); dat is
--    ongewijzigd en buiten dit issue.
--
-- ⚠️ Voorwaarde 3 is strenger dan `plan_adempauze()`, met opzet: een route op Vandaag mag een
--    commitment niet uitnodigen om losser te worden (domeinregel 5). Wie het toch wil, kan via het
--    doelscherm; dat is de bestaande toestand.
--
-- ⚠️ **De laatst gesloten cyclus komt uit de klok van de eigenaar**, op dezelfde manier als
--    `plan_adempauze()` (`eigenaarsdatum()` en `week_start_day`): dat is de grens van `te_ver_terug`.
--    `tests/rls/adempauze-route.test.ts` legt de route naast een echte aanroep van `plan_adempauze()`.
--
-- ⚠️ Privé: alleen `auth.uid()`. Een route verraadt een gemiste week; niets hiervan gaat naar een groep.
-- ---------------------------------------------------------------------------

create or replace function public.open_adempauzeroutes()
  returns table (goal_id uuid, cycle_start_date date, pas_terug boolean)
  language plpgsql
  stable
  security definer
  set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid      uuid := auth.uid();
  v_startdag smallint;
  v_vandaag  date;
  v_gesloten date;
begin
  if v_uid is null then
    return;
  end if;

  select p.week_start_day into v_startdag from profiles p where p.id = v_uid;
  if v_startdag is null then
    return;
  end if;

  -- Zelfde rekenwijze als `plan_adempauze()` (0330/0356): de lopende cyclus van de eigenaar, één terug.
  v_vandaag  := coalesce(eigenaarsdatum(v_uid), current_date);
  v_gesloten := v_vandaag - ((extract(dow from v_vandaag)::int - v_startdag + 7) % 7) - 7;

  -- ⚠️ **`pas_terug` volgt de teruggave van `plan_adempauze()` (0353/0356), niet alleen de `spent`-rij.**
  --    Security-review van QS8-874: met een volle voorraad (`weekpas_maximum()`) geeft de adempauze de
  --    pas niet terug, en dan zei de route het wél. 📏 Gemeten: `pas_verbruikt = t` naast
  --    `{"ok": true, "hersteld": 1, "teruggegeven": 0}`. Zelfde drie toetsen als de lus daar: een
  --    `spent`-rij, nog geen `returned`-rij, en de voorraad onder het maximum.
  return query
  select g.id,
         v_gesloten,
         exists (
           select 1 from week_pass_events e
            where e.goal_id = g.id
              and e.user_id = v_uid
              and e.event = 'spent'
              and e.cycle_start_date = v_gesloten
              and not exists (
                select 1 from week_pass_events r
                 where r.goal_id = g.id
                   and r.user_id = v_uid
                   and r.event = 'returned'
                   and r.cycle_start_date = v_gesloten
              )
         )
         and (
           select coalesce(sum(case when x.event = 'spent' then -1 else 1 end), 0)
             from week_pass_events x
            where x.user_id = v_uid
              and x.goal_id = g.id
         ) < weekpas_maximum()
    from goals g
   where g.owner_id = v_uid
     and exists (
       select 1 from weekly_goals w
        where w.goal_id = g.id
          and w.cycle_start_date = v_gesloten
          and w.status in ('missed', 'carried')
     )
     and not exists (
       select 1 from breathers b
        where b.goal_id = g.id
          and b.user_id = v_uid
          and b.starts_cycle <= v_gesloten
          and b.ends_cycle   >= v_gesloten
     )
     and not exists (
       select 1 from commitments c
        where c.goal_id = g.id
          and c.type = 'penalty'
          and c.periode_start is not null
          and v_gesloten >= c.periode_start
          and v_gesloten <  c.periode_einde
     )
     and (
       exists (
         select 1 from week_pass_events e
          where e.goal_id = g.id
            and e.user_id = v_uid
            and e.event = 'spent'
            and e.cycle_start_date = v_gesloten
       )
       or exists (
         select 1 from weekpas_vensters v
          where v.goal_id = g.id
            and v.user_id = v_uid
            and v.cycle_start_date = v_gesloten
            and v.herberekend_op is null
            and v.venster_tot > now()
       )
     )
   order by g.id
   limit 200;
end;
$$;

revoke all on function public.open_adempauzeroutes() from public, anon, authenticated;
grant execute on function public.open_adempauzeroutes() to authenticated;

comment on function public.open_adempauzeroutes() is
  'De eigen doelen waarvan de laatst gesloten week nog als adempauze achteraf kan, zolang de reeks '
  'nog niet gevallen is (verbruikte pas of open venster) en er geen weekbelofte op ligt (QS8-874). '
  'Alleen eigen rijen; schrijft niets.';
