-- 0424_een_herberekening_schrijft_het_doel_alleen_als_de_som_verandert.sql — de rij van een doel verschuift niet meer als een week sluit en de som gelijk blijft (QS8-1022)
--
-- ⚠️ Nummer van de batch van ronde 2 (was 0369). Deze tak stapelt op #1006 (QS8-991, 0390/0391) en #998 (QS8-981, 0403/0404), en landt pas na
--    die twee. Het definitieve nummer volgt bij ronde 2 met `npm run migratie:hernummer`.
--
-- ROLLBACK-PAD:
--   Zet `recalc_goal_max_points()` terug naar 0391 van QS8-991 (`een_week_telt_haar_dagen_ook_zonder_plafond`, §2):
--   create or replace, met daarin de onvoorwaardelijke `update goals g set max_points = … where g.id = target`.
--   De trigger `weekly_goals_recalc_max_points` verandert hier niet. Geen data om terug te zetten.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten door de security-reviewer van QS8-1019 in een beschermde groep: een `select` zonder `order` op `goals` gaf
-- vóór `sluit_verstreken_weken_af()` ZZ1, ZZ2, ZZ3 en erna ZZ2, ZZ3, ZZ1. ZZ1 had de gemiste week. De oorzaak is deze
-- functie: ze schreef het doel bij elke wijziging van een weekdoel, ook als de som gelijk bleef, en `todo` → `missed`
-- verandert de som niet (alleen `excused` telt niet mee). Een UPDATE schrijft een nieuwe rijversie, en die komt achteraan.
-- Zo leest een groepsgenoot met één API-verzoek welk doel net een week sloot (domeinregel 7, de tweede vraag).
--
-- Besluit Quinten, 23-12-2026 (QS8-1022, optie A): alleen schrijven als de som verandert, en het slot op het doel houden.
--
-- ⚠️ **Het slot blijft, en dat is de helft van deze migratie.** QS8-981 (0404, `herbereken_reeks()`) rekent erop dat
--    een wijziging van een weekdoel het doel vergrendelt. Dat deed de onvoorwaardelijke UPDATE als bijwerking. Nu het
--    schrijven voorwaardelijk is, neemt een eigen `for no key update` die taak over, vóór de som gelezen wordt. Dezelfde
--    lock als `verdien_weekpassen()` en 0404. Een slot schrijft geen nieuwe rijversie, dus de volgorde blijft staan.
--
-- ⚠️⚠️ **Wat dit níet dicht, en één pad daarvan lekt nog.** Een wijziging die de som wél verandert, verschuift de rij
--    nog. Een plafond aanpassen of een privéwijziging aan `goals` doet alleen de eigenaar, en daar volgt geen gemiste
--    week uit. **Maar een week die op `excused` gaat wel:** een adempauze met terugwerkende kracht (`plan_adempauze()`)
--    zet alleen `missed` of `carried` op `excused`, de som daalt, en het doel springt achteraan. Een pauze is vandaag
--    níet zichtbaar voor de groep (0307 draaide dat terug; QS8-923 is nog niet gebouwd), dus dat verraadt een gemiste
--    week. Open, staat in `docs/ENGINEER-REVIEW.md`; dichtzetten vraagt `max_points` buiten het leesrecht van de groep,
--    en dat is een eigen keuze. Het `xmax`-spoor van het slot dicht QS8-1019 (#1037), niet deze tak.
--
-- ⚠️ **Geen trigger op `goals` verliest hiermee iets.** `goals_touch` zet alleen `updated_at` (pas na QS8-1019, #1037,
--    niet meer leesbaar voor de groep; op deze tak nog wel), en `badges_na_doel` en `goals_systeembericht` vuren alleen
--    op een statuswissel van het doel.
--
-- Idempotent: `create or replace`, dezelfde handtekening.
--
-- De som staat nu in een variabele en de UPDATE heeft een voorwaarde erbij; de som-expressie zelf is die van 0391.
-- Laat bewust vallen: set max_points = coalesce((
-- Laat bewust vallen: ), 0)
-- Laat bewust vallen: where g.id = target;
-- ---------------------------------------------------------------------------

begin;

create or replace function public.recalc_goal_max_points()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  target uuid := coalesce(new.goal_id, old.goal_id);
  som    integer;
begin
  -- Het slot eerst, onvoorwaardelijk: QS8-981 leunt erop.
  perform 1 from goals g where g.id = target for no key update;

  som := coalesce((
    select sum(
      case when w.floor_days is not null and w.ceiling_days is null then w.points_floor else w.points_ceiling end
    )
    from weekly_goals w
    where w.goal_id = target
      and w.status <> 'excused'
  ), 0);

  -- Alleen schrijven als de som verandert: een UPDATE verplaatst de rij, en dat zag de groep (QS8-1022).
  update goals g
     set max_points = som
   where g.id = target
     and g.max_points is distinct from som;

  return coalesce(new, old);
end;
$$;

revoke all on function public.recalc_goal_max_points() from public, anon, authenticated;

commit;
