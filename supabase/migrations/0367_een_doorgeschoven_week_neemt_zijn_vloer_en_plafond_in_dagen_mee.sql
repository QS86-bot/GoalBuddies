-- 0367_een_doorgeschoven_week_neemt_zijn_vloer_en_plafond_in_dagen_mee.sql — een doorgeschoven ritme-week blijft een ritme-week (QS8-984)
--
-- ROLLBACK-PAD:
--   Zet `schuif_weekdoel_door(uuid, date)` terug uit 0185 §1 (create or replace, zelfde
--   handtekening) en haal de comment weg. Er gaan geen gegevens verloren: deze migratie
--   wijzigt geen enkele rij.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 22-12-2026 op de lokale stack, met echte JWT's: een gemiste week van 1
-- tot 5 dagen doorschuiven, nul dagen afvinken, het plafond indienen en laten goedkeuren
-- boekte +2 (`completion_approved_ceiling`).
--
-- De insert hieronder komt uit 0091 en noemt zijn kolommen. 0140 voegde `floor_days` en
-- `ceiling_days` toe aan `weekly_goals`, en deze functie nam ze niet over. Met een lege
-- `ceiling_days` doet `niveau_uit_dagen()` niets en kiest het formulier het niveau.
--
-- Het lichaam komt woordelijk uit 0185; er zijn twee kolommen en één aantekening bij.
--
-- ⚠️ Bestaande rijen blijven staan. 📏 Op productie waren er die dag nul ritme-weken en
--    nul doorgeschoven weken.
--
-- Idempotent: `create or replace`.
-- ---------------------------------------------------------------------------

begin;

create or replace function public.schuif_weekdoel_door(
  p_weekly_goal_id   uuid,
  p_cycle_start_date date
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  w     weekly_goals%rowtype;
  nieuw weekly_goals%rowtype;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', 'not_logged_in');
  end if;

  -- ⚠️⚠️ **Hier staat met opzet géén null-toets op `p_cycle_start_date`**, en
  --    dat is een correctie op de eerste versie van deze migratie. Daar stond
  --    er wel een, als "nette vervanging" van de `p_cycle_index is null`-tak
  --    die verdween — en die maakte `tests/rls/doorschuiven.test.ts` rood.
  --
  --    Die test bewijst dat de update naar `carried` en de insert **één
  --    transactie** zijn, en hij doet dat door de insert láát te laten falen:
  --    `cycle_start_date` is `not null`, dus met een null-datum klapt hij ná de
  --    update, en die update rolt mee terug. Een vroege `return` maakt dat pad
  --    onbereikbaar — de test werd rood, en zonder die test zou niets meer
  --    zien of 0091's transactiebelofte nog staat.
  --
  --    Een grendel die eruitziet als een verbetering en een naad-test blind
  --    maakt, is duurder dan de ruwe fout die hij vervangt. De not-null van de
  --    kolom ís de grendel.

  select w2.* into w
  from weekly_goals w2
  join goals g on g.id = w2.goal_id
  where w2.id = p_weekly_goal_id and g.owner_id = auth.uid();

  if w.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_owner');
  end if;

  if w.status <> 'missed' then
    return jsonb_build_object('ok', false, 'reason', 'not_missed');
  end if;

  -- ⚠️ De bovengrens van 0083, hier opnieuw. Deze functie is SECURITY DEFINER en
  --    loopt dus om `weekly_goals_insert` heen; zonder deze regel is doorschuiven
  --    het gat in die limiet.
  if weekdoelen_over() < 1 then
    return jsonb_build_object('ok', false, 'reason', 'te_veel_deze_dag');
  end if;

  -- ⚠️ De opvolger is dezelfde afspraak in een andere week. Komt er een kolom bij op
  --    `weekly_goals`, dan hoort hij hieronder, of bij wat eigen is aan de week;
  --    `tests/rls/doorschuiven-ritme.test.ts` is rood tot iemand dat kiest.
  update weekly_goals set status = 'carried' where id = p_weekly_goal_id;

  insert into weekly_goals (
    goal_id, milestone_id, title, floor_text, ceiling_text,
    floor_days, ceiling_days,
    points_ceiling, points_floor, points_miss,
    cycle_start_date, ai_generated
  )
  values (
    w.goal_id, w.milestone_id, w.title, w.floor_text, w.ceiling_text,
    w.floor_days, w.ceiling_days,
    w.points_ceiling, w.points_floor, w.points_miss,
    p_cycle_start_date, w.ai_generated
  )
  returning * into nieuw;

  return jsonb_build_object('ok', true, 'weekdoel', to_jsonb(nieuw));
end;
$$;

revoke execute on function public.schuif_weekdoel_door(uuid, date)
  from public, anon, authenticated;
grant  execute on function public.schuif_weekdoel_door(uuid, date)
  to authenticated, service_role;

comment on function public.schuif_weekdoel_door(uuid, date) is
  'Zet een gemist weekdoel op carried en maakt de opvolger, in één transactie. De '
  'inhoud komt uit de oude rij, ook de vloer en het plafond in dagen (QS8-984); alleen '
  'de cyclus komt van de client (correctheidsregel 7).';

commit;
