-- 0400_een_vastgelopen_ai_job_telt_na_een_uur_niet_meer_als_bezig.sql — een
-- AI-job die is blijven hangen, blokkeert dezelfde vraag niet meer (QS8-1005)
--
-- ROLLBACK-PAD:
--   Draai blok 6 uit `0182_het_dagquotum_telt_cent_en_niet_jobs.sql` opnieuw
--   (`create or replace function public.vraag_ai_job`). Er verandert geen rij.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Valt de verbinding weg tussen aanvragen en starten, dan blijft een job op
-- `queued`. Valt de Doelcoach halverwege weg, dan blijft hij op `running`. In
-- beide gevallen gaf `vraag_ai_job()` hem bij dezelfde vraag terug als `bezig`.
--
-- 📏 Gemeten op de lokale stack op 23-12-2026: dat gebeurde bij 10 seconden,
--    30 minuten, 2 uur, 25 uur en 29 dagen, voor allebei de statussen.
-- 📏 Productie, alleen gelezen, zelfde dag: 3 rijen, geen `queued` of `running`.
--
-- ---------------------------------------------------------------------------
-- De keuzes (besluit van Quinten, 23-12-2026: 1A en 2A)
-- ---------------------------------------------------------------------------
--
-- ⚠️ **Een uur, dezelfde grens als de trigger van QS8-979.** Die weigert een job
--    te starten die ouder is. Zou deze grens ruimer zijn, dan kreeg de gebruiker
--    een job terug die nooit meer kan starten. Verander ze dus samen.
--
-- ⚠️ **De oude rij blijft staan en telt mee in het dagbudget.** Hij wordt niet op
--    `failed` gezet en niet gewist. Vastlopen geeft dus geen gratis poging.
--
-- ⚠️ Het lichaam is de versie uit 0182; alleen die ene voorwaarde is erbij. Het
--    slot per gebruiker staat er ongewijzigd in: QS8-1004 neemt hetzelfde slot.
-- ---------------------------------------------------------------------------

create or replace function public.vraag_ai_job(p_kind text, p_goal_id uuid, p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  hash          text;
  gebruikt_cent numeric;
  bestaande     ai_jobs%rowtype;
  nieuwe_id     uuid;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  -- 0136: 'plan' erbij — één zin en een datum, zonder bestaand doel.
  if p_kind not in ('milestones', 'weekly_goals', 'milestone_tip', 'plan') then
    return jsonb_build_object('ok', false, 'reason', 'unknown_kind');
  end if;

  -- 0120: tien jobs per dag is pas een quotum als één job begrensd is.
  -- 0182: en een budget per dag is pas een budget als die grens er nog staat —
  --       hij begrenst wat de láátste toegelaten job er nog overheen kan doen.
  if p_input is null or char_length(p_input::text) > ai_invoer_max() then
    return jsonb_build_object(
      'ok', false, 'reason', 'invoer_te_groot', 'max', ai_invoer_max()
    );
  end if;

  if p_goal_id is not null and not exists (
    select 1 from goals g where g.id = p_goal_id and g.owner_id = auth.uid()
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_your_goal');
  end if;

  if p_kind = 'milestone_tip' then
    if p_input is null
       or jsonb_typeof(p_input) <> 'object'
       or (select count(*) from jsonb_object_keys(p_input)) <> 1
       or p_input->>'milestone_id' is null then
      return jsonb_build_object('ok', false, 'reason', 'ongeldige_invoer');
    end if;

    if not exists (
      select 1 from milestones m
      where m.id      = (p_input->>'milestone_id')::uuid
        and m.goal_id = p_goal_id
        and m.status  = 'todo'
    ) then
      return jsonb_build_object('ok', false, 'reason', 'mijlpaal_onbruikbaar');
    end if;

    if exists (
      select 1 from milestone_tips mt
      where mt.milestone_id = (p_input->>'milestone_id')::uuid
    ) then
      return jsonb_build_object('ok', true, 'hergebruikt', true, 'reason', 'al_aanwezig');
    end if;

    if (
      select count(*) from ai_jobs j
      where j.user_id = auth.uid()
        and j.kind    = 'milestone_tip'
        and j.input->>'milestone_id' = p_input->>'milestone_id'
    ) >= 3 then
      return jsonb_build_object('ok', false, 'reason', 'opgegeven');
    end if;
  end if;

  hash := md5(p_input::text);

  select * into bestaande
  from ai_jobs j
  where j.user_id    = auth.uid()
    and j.kind       = p_kind
    and j.input_hash = hash
    and j.status     = 'done'
    and j.created_at > now() - interval '1 day'
  order by j.created_at desc
  limit 1;

  if found then
    return jsonb_build_object(
      'ok', true, 'job_id', bestaande.id, 'hergebruikt', true, 'reason', 'cache'
    );
  end if;

  select * into bestaande
  from ai_jobs j
  where j.user_id    = auth.uid()
    and j.kind       = p_kind
    and j.input_hash = hash
    and j.status in ('queued', 'running')
    -- 0400: ouder dan een uur is vervallen. Zie de kop.
    and j.created_at >= now() - interval '1 hour'
  order by j.created_at desc
  limit 1;

  if found then
    return jsonb_build_object(
      'ok', true, 'job_id', bestaande.id, 'hergebruikt', true, 'reason', 'bezig'
    );
  end if;

  -- ⚠️⚠️ **Zonder dit slot telt de poort N keer opnieuw bij N verzoeken tegelijk.**
  --    Hij leest wat er verbruikt is en schrijft daarna pas; PostgREST geeft elk
  --    HTTP-verzoek zijn eigen transactie, dus twee gelijktijdige verzoeken zien
  --    allebei hetzelfde oude getal en komen allebei door. 📏 Gemeten met twintig
  --    parallelle aanvragen op een leeg venster: **13 tot 14 toegelaten waar er
  --    10 passen**. Bij vijftig verbindingen is het budget vijftig keer zo groot.
  --
  --    De lock is per gebruiker (`auth.uid()` gehasht) en valt vrij bij commit,
  --    dus er is geen wachtrij tussen gebruikers en niets om op te ruimen.
  --
  -- ⚠️ Dit was géén regressie — de `count(*)`-poort van vóór 0182 was even
  --    raceable — maar het is wél precies de belofte die deze migratie doet, en
  --    een eerdere versie van deze kop beweerde dat een burst er niet langs kwam.
  --    Gevonden door de security-review, en de zin is rechtgezet.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));

  -- 0182: het quotum weegt cent en telt geen rijen.
  select coalesce(sum(ai_jobkosten_cent(j.cost_cents)), 0) into gebruikt_cent
  from ai_jobs j
  where j.user_id = auth.uid()
    and j.created_at > now() - interval '1 day';

  -- ⚠️ **Geen getal in het antwoord, en dat is met opzet.** De oude versie gaf
  --    `limiet` en `gebruikt` mee zodat de melding het plafond niet zelf hoefde
  --    te noemen. Een plafond in cent is geen getal dat een gebruiker mag zien —
  --    en het aantal jobs zegt niets meer, want de één loopt bij drie tegen deze
  --    muur en de ander bij tien. Wie de cijfers nodig heeft, roept
  --    `ai_verbruik()` aan; die is er precies voor.
  if gebruikt_cent >= ai_dag_budget_cent() then
    return jsonb_build_object('ok', false, 'reason', 'quota_reached');
  end if;

  insert into ai_jobs (user_id, goal_id, kind, input, input_hash)
  values (auth.uid(), p_goal_id, p_kind, p_input, hash)
  returning id into nieuwe_id;

  return jsonb_build_object(
    'ok', true, 'job_id', nieuwe_id, 'hergebruikt', false, 'reason', 'queued'
  );
end;
$function$;

comment on function public.vraag_ai_job(text, uuid, jsonb) is
  'De poort voor elke AI-job: budget, dedup, invoergrens en eigendom. ⚠️ Het '
  'quotum weegt sinds 0182 dollarcent (ai_dag_budget_cent()) en telt geen rijen; '
  'quota_reached geeft daarom geen getal terug — cent hoort niet op het scherm en '
  'een aantal jobs zegt niets meer. Zie ai_verbruik(). ⚠️ Vier '
  'soorten sinds 0136: milestones, weekly_goals, milestone_tip en plan. Een soort '
  'erbij vraagt hier én in de CHECK op ai_jobs.kind én in de kopie in '
  'src/modules/ai/jobs.ts, die onder test staat. ⚠️ Een job die '
  'na een uur nog queued of running is, telt sinds 0400 als vervallen: dezelfde '
  'vraag geeft dan een nieuwe job (QS8-1005).';

-- `or replace` laat de rechten staan; dit is voor wie hem ooit dropt (regel 4).
revoke all on function public.vraag_ai_job(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.vraag_ai_job(text, uuid, jsonb) to authenticated;
