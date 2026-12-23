-- 0369_een_straf_van_voor_het_latere_ja_vraagt_of_je_haar_zo_houdt.sql — QS8-982: een straf of weekbelofte die al liep toen het doel "ja, gezondheid of verslaving" kreeg, vraagt de eigenaar één keer of hij haar zo houdt of intrekt
--
-- ⚠️ **Draait na 0367 en 0368.** Zie `docs/DEPLOY.md` §2.5g.
--
-- ROLLBACK-PAD (na uitrol staan er keuzes van gebruikers in `doel_strafvraag`, dus eerst `pg_dump`):
--   drop trigger if exists doel_gevoeligheid_vraagt_naar_straf on public.doel_gevoeligheid;
--   drop function if exists public.vraag_straf_na_ja();
--   drop function if exists public.houd_straf(uuid, boolean);
--   drop table if exists public.doel_strafvraag;
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 22-12-2026 (QS8-982, lokale stack op 0368): een straf die bij "nee" is vastgelegd, wordt na een later
-- "ja" gewoon verschuldigd, en dan leest de getuige de tekst. Niemand vroeg de eigenaar of dat nog zo mag.
--
-- Besluit van Quinten, 23-12-2026 (V5 (a) op QS8-982): de straf of belofte **blijft staan**, en de app vraagt "zo houden
-- of intrekken". **Zonder reactie blijft hij gelden.** Een straf die ná het "ja" komt, vraagt niets (V1 en V2: zo laten).
--
-- ⚠️ **Deze migratie weigert en verandert niets aan een straf.** Of zij verschuldigd wordt, hangt niet van het antwoord
--    af: geen strafpad leest deze tabel. Intrekken loopt over de weg die er al was (`commitments_update`, alleen op `set`).
--
-- ⚠️ **Waarom een tabel en niet afgeleid**, zoals bij de koppeling (0368): "al bestaand" is een vergelijking tussen het
--    moment van het "ja" en dat van de straf, en `doel_gevoeligheid` onthoudt alleen het eerste antwoord. De trigger legt
--    de vraag vast op het moment zelf.
--
-- ⚠️ **Een rij hier zegt dat een doel gevoelig is.** Alleen de eigenaar leest hem, en hij hoort nooit in de
--    realtime-publicatie.
--
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. doel_strafvraag
-- ---------------------------------------------------------------------------

create table if not exists public.doel_strafvraag (
  commitment_id uuid        primary key references public.commitments (id) on delete cascade,
  user_id       uuid        not null references public.profiles (id) on delete cascade,
  gevraagd_op   timestamptz not null default now(),
  -- `null` is: nog niet gereageerd. De straf geldt dan gewoon.
  gehouden_op   timestamptz
);

create index if not exists doel_strafvraag_user_idx on public.doel_strafvraag (user_id);

comment on table public.doel_strafvraag is
  'De vraag "zo houden of intrekken" bij een straf of weekbelofte die al liep toen het doel als gezondheids- of '
  'verslavingsdoel werd aangemerkt (QS8-982, V5). Alleen de eigenaar leest; schrijven kan alleen via de trigger op '
  'doel_gevoeligheid en via houd_straf(). Geen strafpad leest deze tabel: zonder reactie blijft de straf gelden.';

alter table public.doel_strafvraag enable row level security;

drop policy if exists doel_strafvraag_select on public.doel_strafvraag;
create policy doel_strafvraag_select on public.doel_strafvraag
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists doel_strafvraag_insert on public.doel_strafvraag;
create policy doel_strafvraag_insert on public.doel_strafvraag
  for insert to authenticated
  with check (false);

drop policy if exists doel_strafvraag_update on public.doel_strafvraag;
create policy doel_strafvraag_update on public.doel_strafvraag
  for update to authenticated
  using (false) with check (false);

drop policy if exists doel_strafvraag_delete on public.doel_strafvraag;
create policy doel_strafvraag_delete on public.doel_strafvraag
  for delete to authenticated
  using (false);

revoke all on table public.doel_strafvraag from public, anon, authenticated;
grant select on table public.doel_strafvraag to authenticated;

-- ---------------------------------------------------------------------------
-- 2. De vraag ontstaat bij het "ja"
-- ---------------------------------------------------------------------------
--
-- ⚠️ Alleen de overgang náár "ja". Opnieuw "ja" bewaren vraagt niets over een straf die er pas na het eerste "ja" kwam.
-- ⚠️ Alleen een lopende straf (`set`) met een getuige: een beloning blijft zoals ze is (V4), en zonder getuige leest niemand mee.
-- ⚠️ `on conflict do nothing`: wie al "zo houden" koos en later van "nee" weer op "ja" komt, krijgt die straf niet opnieuw.
create or replace function public.vraag_straf_na_ja()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.antwoord <> 'ja' or (tg_op = 'UPDATE' and old.antwoord = 'ja') then
    return null;
  end if;

  insert into doel_strafvraag (commitment_id, user_id)
  select c.id, g.owner_id
  from commitments c
  join goals g on g.id = c.goal_id
  where c.goal_id = new.goal_id
    and c.type = 'penalty'
    and c.status = 'set'
    and (c.beneficiary_group_id is not null or c.beneficiary_user_id is not null)
  on conflict (commitment_id) do nothing;

  return null;
end;
$$;
revoke all on function public.vraag_straf_na_ja() from public, anon, authenticated;

drop trigger if exists doel_gevoeligheid_vraagt_naar_straf on public.doel_gevoeligheid;
create trigger doel_gevoeligheid_vraagt_naar_straf
  after insert or update of antwoord on public.doel_gevoeligheid
  for each row execute function public.vraag_straf_na_ja();

-- Wie al "ja" zei tussen 0367 en deze migratie. `aangemaakt_op` is het eerste antwoord.
-- ⚠️ Daardoor mist dit "nee", dan een straf, dan "ja": het moment van het "ja" is nergens bewaard. Rol 0369 daarom in
--    dezelfde ronde uit als 0367 (`docs/DEPLOY.md` §2.5g); dan is er geen tussentijd en valt er niets te missen.
insert into public.doel_strafvraag (commitment_id, user_id)
select c.id, g.owner_id
from public.commitments c
join public.goals g on g.id = c.goal_id
join public.doel_gevoeligheid d on d.goal_id = c.goal_id and d.gevoelig
where c.type = 'penalty'
  and c.status = 'set'
  and (c.beneficiary_group_id is not null or c.beneficiary_user_id is not null)
  and c.created_at < d.aangemaakt_op
on conflict (commitment_id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. houd_straf()
-- ---------------------------------------------------------------------------
--
-- Legt "zo houden" vast, met de tijd van de database. Verandert niets aan de straf zelf.
create or replace function public.houd_straf(p_commitment_id uuid, p_bevestigd boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_stand text;
begin
  if v_uid is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;

  -- ⚠️ Eén antwoord voor "niet jouw straf", "geen vraag" en "bestaat niet": elk verschil zegt dat er een vraag ligt, en
  --    een vraag zegt dat het doel gevoelig is. Het slot laat een gelijktijdig intrekken of verschuldigd worden voorgaan,
  --    en ligt op de straf en niet op de vraag: wissen loopt ook van straf naar vraag.
  select c.status into v_stand
  from doel_strafvraag s
  join commitments c on c.id = s.commitment_id
  join goals g on g.id = c.goal_id
  where s.commitment_id = p_commitment_id and s.user_id = v_uid and g.owner_id = v_uid
  for share of c;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if v_stand <> 'set' then
    return jsonb_build_object('ok', false, 'reason', 'al_beslist');
  end if;

  -- ⚠️ `is not true` en niet `= false`: `null` is geen keuze.
  if p_bevestigd is not true then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  update doel_strafvraag set gehouden_op = coalesce(gehouden_op, now()) where commitment_id = p_commitment_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.houd_straf(uuid, boolean) from public, anon, authenticated;
grant execute on function public.houd_straf(uuid, boolean) to authenticated;
