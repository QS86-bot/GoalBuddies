-- 0418_een_dag_of_week_die_nog_niet_begonnen_is_telt_niet.sql — vooruit afvinken en vooruit indienen worden geweigerd (QS8-944)
--
-- ROLLBACK-PAD:
--   drop trigger if exists completions_begonnen on public.completions;
--   drop function if exists public.voltooiing_niet_vooruit();
--   Zet daarna `afvinking_binnen_de_cyclus()` en zijn comment terug naar 0140 §5,
--   en de comment op `pin_completion_cycle()` naar 0006. Er gaan geen gegevens verloren:
--   deze migratie wijzigt geen enkele rij.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 22-12-2026, als ingelogde gebruiker op de lokale stack:
--   A  op dinsdag de dagen woensdag t/m zondag afvinken en indienen → `ceiling`, na
--      goedkeuring +2;
--   B  hetzelfde voor de week die pas de maandag erna begint → ook +2;
--   C  een gewoon weekdoel (zonder dagen) van die volgende week indienen → `pending`.
--
-- `afvinking_binnen_de_cyclus()` vroeg alleen of de dag in de week viel. Op `completions`
-- keek niets naar de start van de week; de comment van 0006 op `pin_completion_cycle()`
-- beloofde dat wel ("voorkomt vooruitscoren") en is hieronder rechtgezet.
--
-- Besluit Quinten, 22-12-2026 (QS8-944): geen speling, ook een week die nog niet begonnen
-- is weigeren, en bestaande rijen laten staan. 📏 Op productie stonden er die dag nul.
-- Uitleg in docs/decisions/2026-12-22-een-dag-die-nog-moet-komen-telt-niet.md.
--
-- ---------------------------------------------------------------------------
-- Drie keuzes
-- ---------------------------------------------------------------------------
--
-- 1. **`eigenaarsdatum()` is de enige klok.** Dezelfde `profiles.tz` waarmee de client
--    zijn dag bepaalt. Daarom is speling hier een gat en geen vriendelijkheid.
--
-- 2. **Zwijgen als de invoerder niet de eigenaar is** (zelfde regel als 0198). Een
--    before-trigger antwoordt vóór de policy; zonder deze regel leest een ander uit de
--    foutmelding welke dag het bij de eigenaar is, en uit de zevendagentoets wanneer
--    zijn week begint. De policy weigert die rij toch, met 42501.
--
-- 3. **Zonder sessie (`service_role`) geldt de toekomsttoets niet**, zoals in 0198. De
--    zevendagentoets gold daar al wel en blijft dat doen.
--
-- laat bewust vallen: select w.cycle_start_date into start_datum
--   (in `afvinking_binnen_de_cyclus()`: dezelfde select haalt nu ook de eigenaar op.)
--
-- Idempotent: `create or replace`, `drop trigger if exists`.

begin;

-- ---------------------------------------------------------------------------
-- 1. Een afvinking: in de week, en niet na vandaag
-- ---------------------------------------------------------------------------

create or replace function public.afvinking_binnen_de_cyclus()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  v_uid       uuid := (select auth.uid());
  v_eigenaar  uuid;
  start_datum date;
begin
  select w.cycle_start_date, g.owner_id into start_datum, v_eigenaar
  from weekly_goals w
  join goals g on g.id = w.goal_id
  where w.id = new.weekly_goal_id;

  -- ⚠️ Vóór elke `raise`, ook die voor een onbekend weekdoel: anders vertelt het
  --    verschil tussen twee foutcodes een vreemde of een weekdoel bestaat.
  if v_uid is not null and v_eigenaar is distinct from v_uid then
    return new;
  end if;

  if start_datum is null then
    raise exception 'Weekdoel % bestaat niet', new.weekly_goal_id;
  end if;

  if new.local_date < start_datum or new.local_date > start_datum + 6 then
    raise exception
      'Een afvinking van % valt buiten de week die op % begint',
      new.local_date, start_datum
      using errcode = 'check_violation';
  end if;

  -- ⚠️ De client herkent deze zin (`src/modules/completions/afvinken.ts`).
  if v_uid is not null and new.local_date > eigenaarsdatum(v_eigenaar) then
    raise exception 'Deze dag is nog niet begonnen'
      using errcode = 'check_violation',
            hint = 'local_date mag niet na vandaag liggen, in de tijdzone van de eigenaar; zie 0418.';
  end if;

  return new;
end;
$$;

comment on function public.afvinking_binnen_de_cyclus() is
  'Weigert een dagafvinking buiten de zeven dagen van het weekdoel, en een afvinking '
  'op een dag na vandaag in de tijdzone van de eigenaar (eigenaarsdatum). Zwijgt als de '
  'invoerder niet de eigenaar is: dan weigert de policy (0418).';

revoke all on function public.afvinking_binnen_de_cyclus()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Een voltooiing: niet vóór de week begonnen is
-- ---------------------------------------------------------------------------
--
-- ⚠️ Een BEFORE INSERT, dus ook `dien_opnieuw_in()` gaat hierlangs: die voegt een nieuwe
--    rij in.
--
-- ⚠️ De week komt uit `weekly_goals` en niet uit `new.cycle_start_date`: die laatste is
--    invoer van de client tot `completions_pin_cycle` hem overschrijft.
--
-- ⚠️ De triggernaam sorteert met opzet vóór `completions_evidence`. Anders vraagt de app
--    eerst om een notitie of foto voor een week die toch geweigerd wordt.

create or replace function public.voltooiing_niet_vooruit()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  v_uid       uuid := (select auth.uid());
  v_eigenaar  uuid;
  start_datum date;
begin
  if v_uid is null then return new; end if;

  select w.cycle_start_date, g.owner_id into start_datum, v_eigenaar
  from weekly_goals w
  join goals g on g.id = w.goal_id
  where w.id = new.weekly_goal_id;

  if v_eigenaar is distinct from v_uid then return new; end if;

  -- ⚠️ De client herkent deze zin (`src/modules/completions/api.ts`).
  if start_datum > eigenaarsdatum(v_eigenaar) then
    raise exception 'Deze week is nog niet begonnen'
      using errcode = 'check_violation',
            hint = 'Een week is in te dienen vanaf haar eerste dag, in de tijdzone van de eigenaar; zie 0418.';
  end if;

  return new;
end;
$$;

comment on function public.voltooiing_niet_vooruit() is
  'Weigert een voltooiing van een week die in de tijdzone van de eigenaar nog niet '
  'begonnen is (QS8-944). Zwijgt zonder sessie en als de invoerder niet de eigenaar is.';

revoke all on function public.voltooiing_niet_vooruit() from public, anon, authenticated;

drop trigger if exists completions_begonnen on public.completions;
create trigger completions_begonnen
  before insert on public.completions
  for each row execute function public.voltooiing_niet_vooruit();

comment on function public.pin_completion_cycle() is
  'De cyclus van een voltooiing komt uit het weekdoel. Voorkomt backdating van een '
  'gemiste week. Vooruitscoren houdt voltooiing_niet_vooruit() tegen (0418).';

commit;
