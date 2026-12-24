-- 0444_een_groep_met_onbekenden_vraagt_altijd_bevestiging.sql — QS8-1065 (M4): ook een groep die vindbaar was of vanaf een profiel uitnodigde, vraagt bevestiging door een buddy
--
-- ROLLBACK-PAD (geen gegevens):
--   alter table public.groups drop constraint if exists groups_vindbaar_goedkeuring_verplicht;
--   alter table public.groups add constraint groups_vindbaar_goedkeuring_verplicht
--     check (not ontdekbaar or goedkeuring_verplicht);
--   `zet_groepsgoedkeuring()` terug op het lichaam van 0387.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- De security-review van 0442 (M4) vond dat de CHECK `groups_vindbaar_goedkeuring_verplicht` (0387) en
-- `zet_groepsgoedkeuring()` alleen `ontdekbaar` lezen. Een groep die via een uitnodiging vanaf een profiel "met
-- onbekenden" werd (`ooit_vindbaar`, 0442), kon dus goedkeuren uit hebben, en een vindbare groep niet. Quinten koos op
-- 24-12-2026 "ja, weigeren": ook `ooit_vindbaar` vraagt bevestiging. `nodig_uit_voor_groep()` weigert daarom met
-- `goedkeuring_uit` zolang goedkeuren uit staat (0442).
--
-- 📏 Productie, alleen lezend, 24-12-2026: 0 groepen met `ooit_vindbaar` en goedkeuren uit (0 met `ooit_vindbaar`,
--    4 groepen in totaal). De CHECK valideert dus zonder te falen. Staat er bij de uitrol toch een rij, dan faalt
--    deze migratie zichtbaar en raakt ze niets aan.
--
-- ⚠️ Een automatisch gevormde groep is ook `ooit_vindbaar` (0370), maar vraagt al bevestiging
--    (`groups_automatisch_goedkeuring_verplicht`). Daar verandert niets.
--
-- De select leest nu ook `ooit_vindbaar`; de oude regel staat er niet meer zo (`registerdrift:controle`):
--   -- laat bewust vallen: select g.goedkeuring_verplicht, g.status, g.ontdekbaar into v_oud, v_status, v_vindbaar

begin;

alter table public.groups drop constraint if exists groups_vindbaar_goedkeuring_verplicht;
alter table public.groups
  add constraint groups_vindbaar_goedkeuring_verplicht
  check (not (ontdekbaar or ooit_vindbaar) or goedkeuring_verplicht);

-- Lichaam van 0387, met één tak erbij (`met_onbekenden`) en `ooit_vindbaar` in de select.
create or replace function public.zet_groepsgoedkeuring(p_group_id uuid, p_aan boolean, p_bevestigd boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_oud       boolean;
  v_status    text;
  v_vindbaar  boolean;
  v_onbekend  boolean;
begin
  if auth.uid() is null then
    raise exception 'Niet ingelogd';
  end if;

  if p_aan is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_state');
  end if;

  -- Teamgroep en automatisch gevormde groep eerst, en alleen voor wie de groep mag lezen: zie `zet_groepsklassement()` (0336).
  if mag_groep_lezen(p_group_id) then
    if exists (select 1 from groups g2 where g2.id = p_group_id and g2.organization_id is not null) then
      return jsonb_build_object('ok', false, 'reason', 'teamgroep');
    end if;

    if exists (select 1 from groups g2 where g2.id = p_group_id and g2.automatisch) then
      return jsonb_build_object('ok', false, 'reason', 'automatisch');
    end if;
  end if;

  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.status = 'archived')
     and mag_groep_lezen(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'archived');
  end if;

  if not is_group_admin(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'not_admin');
  end if;

  -- Nogmaals zonder ledentoets: `is_group_admin()` is sinds 0317 ook waar voor een organisatiebeheerder.
  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.organization_id is not null) then
    return jsonb_build_object('ok', false, 'reason', 'teamgroep');
  end if;

  if exists (select 1 from groups g2 where g2.id = p_group_id and g2.automatisch) then
    return jsonb_build_object('ok', false, 'reason', 'automatisch');
  end if;

  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  -- ⚠️ `for update`: twee beheerders die tegelijk omzetten zouden anders allebei dezelfde oude stand lezen.
  select g.goedkeuring_verplicht, g.status, g.ontdekbaar, g.ooit_vindbaar into v_oud, v_status, v_vindbaar, v_onbekend
  from groups g
  where g.id = p_group_id
  for update;

  if v_oud is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_group');
  end if;

  if v_status = 'archived' then
    return jsonb_build_object('ok', false, 'reason', 'archived');
  end if;

  if v_oud = p_aan then
    return jsonb_build_object('ok', false, 'reason', 'unchanged');
  end if;

  -- Een vindbare groep bestaat uit mensen die elkaar niet kennen: daar blijft goedkeuring verplicht (CHECK). Dit is de
  -- uitleg, de CHECK is de grendel.
  if not p_aan and v_vindbaar then
    return jsonb_build_object('ok', false, 'reason', 'vindbaar');
  end if;

  -- QS8-1065, besluit Quinten 24-12-2026 (M4): een groep die vindbaar was of vanaf een profiel uitnodigde, kan
  -- onbekenden bevatten, en vraagt dus ook altijd bevestiging. Een eigen reden, want "zet eerst vindbaar uit" helpt
  -- hier niet: `ooit_vindbaar` gaat nooit terug.
  if not p_aan and v_onbekend then
    return jsonb_build_object('ok', false, 'reason', 'met_onbekenden');
  end if;

  -- H3 (besloten, zie 7b): zolang een gekoppeld doel van een actief lid een straf op `set` draagt, of een doelstraf op `due` (die via een goedgekeurd
  -- uitstelverzoek terug naar `set` kan, H4), gaat goedkeuren niet uit. De
  -- reden zegt niet van wie en niet welk doel.
  if not p_aan and exists (
    select 1
      from goal_group_links l
      join goals gl on gl.id = l.goal_id
      join group_members m on m.group_id = l.group_id and m.user_id = gl.owner_id and m.status = 'active'
      join commitments c on c.goal_id = l.goal_id and c.type = 'penalty'
                        and (c.status = 'set' or (c.status = 'due' and c.periode_start is null))
     where l.group_id = p_group_id
  ) then
    return jsonb_build_object('ok', false, 'reason', 'straf_loopt');
  end if;

  -- `current_user` is hier de eigenaar van deze functie, dus `pin_groepsgoedkeuring()` laat de kolom staan.
  update groups set goedkeuring_verplicht = p_aan where id = p_group_id;

  insert into group_events (group_id, actor_id, event_type, old_value, new_value)
  values (
    p_group_id,
    auth.uid(),
    'approval_required_changed',
    jsonb_build_object('goedkeuring', v_oud),
    jsonb_build_object('goedkeuring', p_aan)
  );

  -- Alleen de beheerder (`subject_id`) en de gebeurtenis: geen titel, geen lid, geen week (domeinregel 7, tweede slot).
  perform plaats_systeembericht(
    p_group_id,
    case when p_aan then 'approval_required_on' else 'approval_required_off' end,
    case when p_aan
         then 'Een voltooiing in deze groep vraagt weer om goedkeuring van een buddy.'
         else 'Een voltooiing in deze groep vraagt niet meer om goedkeuring van een buddy.'
    end,
    p_subject_id => auth.uid()
  );

  -- Aanzetten: elke open week van de gekoppelde doelen vraagt weer goedkeuring. Uitzetten: alleen weken die nog niet
  -- begonnen zijn worden vrijgelaten (zie `ververs_goedkeuring_vereist()`). Eén statement, geen lus per week.
  perform public.ververs_goedkeuring_vereist(
    array(select l.goal_id from goal_group_links l where l.group_id = p_group_id)
  );

  return jsonb_build_object('ok', true, 'goedkeuring', p_aan);
end;
$function$;

revoke all on function public.zet_groepsgoedkeuring(uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public.zet_groepsgoedkeuring(uuid, boolean, boolean) to authenticated;

comment on function public.zet_groepsgoedkeuring(uuid, boolean, boolean) is
  'Zet of een voltooiing in een groep goedkeuring van een buddy vraagt (QS8-926): alleen een actieve beheerder, met '
  'bevestiging, een rij in group_events en een systeembericht. Nooit voor een teamgroep, een automatisch gevormde of een '
  'gearchiveerde groep; uitzetten nooit voor een vindbare groep of een groep die vindbaar was of vanaf een profiel '
  'uitnodigde (QS8-1065, 0444).';

commit;
