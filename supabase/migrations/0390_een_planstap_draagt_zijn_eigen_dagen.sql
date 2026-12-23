-- 0390_een_planstap_draagt_zijn_eigen_dagen.sql — een geplande week op een ritme-doel telt dagen (QS8-990)
--
-- ROLLBACK-PAD, in deze volgorde:
--   Zet `weekplanstap_naar_weekdoel(uuid, date)` terug uit 0185 §2 (create or replace, zelfde handtekening).
--   drop trigger if exists weekplanstappen_dagen_bij_ritme on public.weekly_plan_steps;
--   drop function if exists public.weekplanstap_heeft_dagen();
--   alter table public.weekly_plan_steps drop constraint if exists weekly_plan_steps_dagen_geordend;
--   alter table public.weekly_plan_steps drop column if exists floor_days, drop column if exists ceiling_days;
--   ⚠️ De laatste regel gooit de gekozen dagen weg. Weken die al begonnen zijn, houden ze: die staan in `weekly_goals`.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten door QS8-984 op 22-12-2026, met echte JWT's: een week uit het weekplan op een ritme-doel had een lege
-- `ceiling_days`. Dan doet `niveau_uit_dagen()` (0140) niets, en was het plafond met nul afvinkingen in te dienen: +2
-- na goedkeuring. De rollover loopt langs dezelfde functie, dus het gebeurde ook zonder opzet.
--
-- Besluit Quinten, 22-12-2026 (QS8-990): de planstap krijgt eigen dagen, en op een ritme-doel altijd. Zonder dagen
-- wordt opslaan geweigerd. 📏 Op productie stonden die dag nul ritme-doelen en nul planstappen; geen backfill.
-- Uitleg in docs/decisions/2026-12-22-een-planstap-draagt-zijn-eigen-dagen.md.
--
-- ⚠️ De CHECK is niet die van `weekly_goals`. Die laat "vloer 3, plafond leeg" door, want `null between 1 and 7` is NULL
--    en een CHECK keurt NULL goed (📏 gemeten; QS8-991). Hier staat daarom `ceiling_days is not null` erbij.
--
-- RLS verandert niet: de vier policies van 0138 blijven eigenaar-only.
--
-- Idempotent: `if not exists`, `drop … if exists`, `create or replace`.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1. De kolommen
-- ---------------------------------------------------------------------------

alter table public.weekly_plan_steps
  add column if not exists floor_days   integer,
  add column if not exists ceiling_days integer;

alter table public.weekly_plan_steps drop constraint if exists weekly_plan_steps_dagen_geordend;
alter table public.weekly_plan_steps add constraint weekly_plan_steps_dagen_geordend
  check (
    (floor_days is null and ceiling_days is null)
    or (
      ceiling_days is not null
      and ceiling_days between 1 and 7
      and (floor_days is null or (floor_days >= 1 and floor_days <= ceiling_days))
    )
  );

comment on column public.weekly_plan_steps.ceiling_days is
  'Op hoeveel dagen de eigenaar mikt in deze geplande week. Gaat ongewijzigd mee naar weekly_goals zodra de stap '
  'inschuift. Op een ritme-doel verplicht (QS8-990); op een gewoon doel leeg.';
comment on column public.weekly_plan_steps.floor_days is
  'De vloer in dagen van deze geplande week. Optioneel, en alleen naast ceiling_days (QS8-990).';

-- ⚠️ Ook UPDATE, anders dan bij `weekly_goals`: een plan mag je bijstellen tot het begint. De policy
--    `weekly_plan_steps_update` weigert een stap die al ingeschoven is.
grant insert (floor_days, ceiling_days) on public.weekly_plan_steps to authenticated;
grant update (floor_days, ceiling_days) on public.weekly_plan_steps to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Op een ritme-doel altijd dagen
-- ---------------------------------------------------------------------------
--
-- ⚠️ Een trigger en geen CHECK: het ritme staat op `goals`. `goals.ritme` heeft geen UPDATE-grant (0140), dus een stap
--    die klopte kan later niet ongeldig worden.
--
-- ⚠️ Zwijgen als de invoerder niet de eigenaar is. Een before-trigger antwoordt vóór de policy, en dan vertelt de
--    foutmelding een ander of dit doel een ritme heeft. De policy weigert die rij toch, met 42501.
--
-- ⚠️ SECURITY INVOKER met opzet: de eigenaar leest zijn eigen doel, `service_role` leest alles. Meer is niet nodig.
--
-- ⚠️ `update of` de dagkolommen en `goal_id`: een stap die naar een ritme-doel verhuist, heeft ook dagen nodig. Het
--    inschuiven schrijft andere kolommen en mag hier nooit op vastlopen.

create or replace function public.weekplanstap_heeft_dagen()
  returns trigger
  language plpgsql
  security invoker
  set search_path = public, pg_temp
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_eigenaar uuid;
  v_ritme    text;
begin
  if new.ceiling_days is not null then return new; end if;

  select g.owner_id, g.ritme into v_eigenaar, v_ritme
  from goals g
  where g.id = new.goal_id;

  if v_uid is not null and v_eigenaar is distinct from v_uid then return new; end if;

  -- ⚠️ De client herkent deze zin (`meldingZonderDagen()` in `src/modules/goals/weekplan-schemas.ts`).
  if v_ritme is not null and v_ritme <> 'weekly' then
    raise exception 'Een planstap op een ritme-doel heeft dagen nodig'
      using errcode = 'check_violation',
            hint = 'Vul ceiling_days (en eventueel floor_days); zie 0390.';
  end if;

  return new;
end;
$$;

comment on function public.weekplanstap_heeft_dagen() is
  'Weigert een planstap zonder ceiling_days op een doel met ritme times_per_week of daily (QS8-990). Zwijgt als de '
  'invoerder niet de eigenaar is: dan weigert de policy.';

revoke all on function public.weekplanstap_heeft_dagen() from public, anon, authenticated;

drop trigger if exists weekplanstappen_dagen_bij_ritme on public.weekly_plan_steps;
create trigger weekplanstappen_dagen_bij_ritme
  before insert or update of goal_id, floor_days, ceiling_days on public.weekly_plan_steps
  for each row execute function public.weekplanstap_heeft_dagen();

-- ⚠️ De trigger toetst geen rijen die er al liggen. Zo'n stap schuift in zonder dagen, en dat is de fout van QS8-990.
--    Repareren kan niet: de keuze is van de gebruiker. Wel hardop tellen. Een aantal boven nul hoort bij Quinten.
do $$
declare
  v_aantal integer;
begin
  select count(*) into v_aantal
  from weekly_plan_steps s join goals g on g.id = s.goal_id
  where s.activated_cycle is null and s.ceiling_days is null and g.ritme <> 'weekly';

  if v_aantal > 0 then
    raise warning '0390: % open planstappen op een ritme-doel hebben geen dagen', v_aantal;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. De dagen gaan mee zodra de week begint
-- ---------------------------------------------------------------------------
--
-- Woordelijk 0185 §2, met twee kolommen erbij. Zowel de rollover (`activeer_weekplanstap`) als "start deze nu"
-- (`start_weekplanstap`) loopt hierlangs.
--
-- ⚠️ Geen drop: de handtekening is gelijk, en een drop deelt opnieuw rechten uit aan `service_role` (0185 §2).

create or replace function public.weekplanstap_naar_weekdoel(
  p_step_id          uuid,
  p_cycle_start_date date
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  stap  weekly_plan_steps%rowtype;
  nieuw weekly_goals%rowtype;
begin
  if p_cycle_start_date is null then
    return jsonb_build_object('ok', false, 'reason', 'ongeldige_cyclus');
  end if;

  -- ⚠️ `for update` en niet een kale select. Twee rollover-rondes die elkaar
  --    overlappen — en die overlappen, want de job draait elk uur en kan
  --    uitlopen — lezen anders allebei dezelfde onverbruikte stap. De unieke
  --    index vangt dat alsnog, maar dan als een storingsmelding in het log in
  --    plaats van als een nette `al_geactiveerd`.
  select * into stap
  from weekly_plan_steps
  where id = p_step_id
  for update;

  if stap.id is null then
    return jsonb_build_object('ok', false, 'reason', 'onbekend');
  end if;

  if stap.activated_cycle is not null then
    return jsonb_build_object('ok', false, 'reason', 'al_verbruikt');
  end if;

  -- De grendel uit de kop, hier als vraag in plaats van als botsing. Twee
  -- stappen van hetzelfde doel in dezelfde cyclus is precies wat dit hele
  -- ontwerp voorkomt.
  if exists (
    select 1 from weekly_plan_steps
    where goal_id = stap.goal_id and activated_cycle = p_cycle_start_date
  ) then
    return jsonb_build_object('ok', false, 'reason', 'al_geactiveerd');
  end if;

  -- ⚠️ Alleen voor een lopend doel. Een gearchiveerd of afgerond doel dat nog
  --    een plan heeft liggen, zou anders elke week een weekdoel krijgen dat de
  --    eigenaar nooit gevraagd heeft — en dat kost hem een minpunt zodra de week
  --    verstrijkt.
  if not exists (
    select 1 from goals g where g.id = stap.goal_id and g.status = 'active'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'doel_niet_actief');
  end if;

  insert into weekly_goals (
    goal_id, milestone_id, title, floor_text, ceiling_text,
    floor_days, ceiling_days,
    cycle_start_date, ai_generated
  )
  values (
    stap.goal_id, stap.milestone_id, stap.title, stap.floor_text, stap.ceiling_text,
    stap.floor_days, stap.ceiling_days,
    p_cycle_start_date, stap.ai_generated
  )
  returning * into nieuw;

  update weekly_plan_steps
     set weekly_goal_id  = nieuw.id,
         activated_cycle = p_cycle_start_date
   where id = stap.id;

  return jsonb_build_object('ok', true, 'weekdoel', to_jsonb(nieuw));
end;
$$;

revoke execute on function public.weekplanstap_naar_weekdoel(uuid, date)
  from public, anon, authenticated, service_role;

commit;
