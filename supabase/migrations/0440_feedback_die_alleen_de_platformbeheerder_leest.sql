-- 0440_feedback_die_alleen_de_platformbeheerder_leest.sql — een feedbackformulier met een eigen tabel, een
-- daglimiet en een leesroute zonder indiener (QS8-1065, K48; open punt B2).
--
-- ROLLBACK-PAD:
--   drop function if exists public.feedback_voor_beheerder(integer, timestamptz, uuid);
--   drop function if exists public.stuur_feedback(text);
--   drop table if exists public.feedback;
--   ⚠️ Dat laatste wist de ingezonden feedback; eerst `pg_dump --data-only -t public.feedback`.
--   delete from public.dagtellers where domein = 'feedback';
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- * De indiener leest zijn eigen rijen (alleen id, tekst, datum). Niemand schrijft de tabel rechtstreeks: insert,
--   update en delete zijn dicht, `stuur_feedback()` is de enige weg in.
-- * De platformbeheerder (0296) leest via `feedback_voor_beheerder()`: tekst en datum, **geen indiener**. Daar
--   belooft het formulier dus ook geen antwoord.
-- * Vijf per dag via `tel_dagteller()` (0407). De teller met soort `gebruiker` gaat mee met het account, en de
--   rijen zelf via `on delete cascade`.

create table if not exists public.feedback (
  id          uuid        primary key default gen_random_uuid(),
  indiener_id uuid        not null references public.profiles (id) on delete cascade,
  tekst       text        not null,
  created_at  timestamptz not null default now()
);

alter table public.feedback drop constraint if exists feedback_tekst_lengte;
alter table public.feedback add constraint feedback_tekst_lengte
  check (char_length(btrim(tekst, E' \t\r\n')) >= 1 and char_length(tekst) <= 2000
         -- Geen richtingstekens (security-review 24-12).
         and tekst = public.zonder_bidi(tekst));

create index if not exists feedback_indiener_idx on public.feedback (indiener_id, created_at desc);
create index if not exists feedback_nieuwste_idx on public.feedback (created_at desc, id desc);

comment on table public.feedback is
  'Feedback van gebruikers. Schrijven alleen via stuur_feedback(), lezen door de indiener en (zonder indiener) '
  'door de platformbeheerder via feedback_voor_beheerder(). QS8-1065.';

alter table public.feedback enable row level security;

drop policy if exists feedback_select on public.feedback;
create policy feedback_select on public.feedback
  for select to authenticated
  using (indiener_id = (select auth.uid()));

drop policy if exists feedback_insert on public.feedback;
create policy feedback_insert on public.feedback
  for insert to authenticated with check (false);

drop policy if exists feedback_update on public.feedback;
create policy feedback_update on public.feedback
  for update to authenticated using (false) with check (false);

drop policy if exists feedback_delete on public.feedback;
create policy feedback_delete on public.feedback
  for delete to authenticated using (false);

revoke all on table public.feedback from public, anon, authenticated;
grant select (id, tekst, created_at) on table public.feedback to authenticated;

create or replace function public.stuur_feedback(p_tekst text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  mij     uuid := (select auth.uid());
  -- Richtingstekens gaan eruit vóór de toets, zodat de CHECK hieronder nooit een dagteller kost.
  v_tekst text := btrim(public.zonder_bidi(p_tekst), E' \t\r\n');
begin
  if mij is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  if v_tekst = '' then
    return jsonb_build_object('ok', false, 'reason', 'leeg');
  end if;

  if char_length(v_tekst) > 2000 then
    return jsonb_build_object('ok', false, 'reason', 'te_lang');
  end if;

  -- Het eigen blok draait de teller terug als de zesde geweigerd wordt.
  begin
    perform tel_dagteller('feedback', 'gebruiker', mij::text, 5, interval '1 day', 'feedbackberichten');
  exception when check_violation then
    return jsonb_build_object('ok', false, 'reason', 'limiet');
  end;

  insert into feedback (indiener_id, tekst) values (mij, v_tekst);

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.stuur_feedback(text) from public, anon, authenticated;
grant execute on function public.stuur_feedback(text) to authenticated;

-- ⚠️ Geen `indiener_id` in de uitvoer, en die kolom hoort er niet bij te komen (B2).
create or replace function public.feedback_voor_beheerder(
  p_limit integer default 20,
  p_na_at timestamptz default null,
  p_na_id uuid default null
)
returns table (id uuid, tekst text, created_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select f.id, f.tekst, f.created_at
  from feedback f
  where (select public.is_platform_beheerder())
    and (p_na_at is null or p_na_id is null or (f.created_at, f.id) < (p_na_at, p_na_id))
  order by f.created_at desc, f.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

revoke all on function public.feedback_voor_beheerder(integer, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.feedback_voor_beheerder(integer, timestamptz, uuid) to authenticated;
