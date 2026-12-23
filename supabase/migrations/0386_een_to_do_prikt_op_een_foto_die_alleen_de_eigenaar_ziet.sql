-- 0386_een_to_do_prikt_op_een_foto_die_alleen_de_eigenaar_ziet.sql — een foto in To-do met actiepunten als spelden
-- erop, en alles daarvan is alleen voor de eigenaar (QS8-901).
--
-- ROLLBACK-PAD (⚠️ gooit de foto's en de plek van elke speld weg; de taken zelf blijven):
--   ⚠️ Eerst de webversie en de `rollover` zonder deze emmer deployen, dan pas dit.
--   drop function if exists public.verlopen_todofotos(integer);
--   drop trigger if exists todo_details_speld on public.todo_details;
--   drop function if exists public.zet_speldmoment();
--   alter table public.todo_details
--     drop column if exists foto_id, drop column if exists speld_x,
--     drop column if exists speld_y, drop column if exists geprikt_op;
--   drop table if exists public.todo_fotos;
--   drop function if exists public.begrens_todo_fotos();
--   drop function if exists public.todo_fotos_plafond();
--   drop trigger if exists todofotos_aantal_begrensd on storage.objects;
--   drop trigger if exists todofotos_aantal_begrensd_verhuisd on storage.objects;
--   drop function if exists public.bewaak_todofoto_aantal();
--   drop policy if exists todofotos_select on storage.objects;
--   drop policy if exists todofotos_insert on storage.objects;
--   drop policy if exists todofotos_delete on storage.objects;
--   delete from storage.buckets where id = 'todofotos';   -- ⚠️ alleen als de emmer leeg is
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluit van Quinten op 14-12-2026 (QS8-896): je kiest een foto, bijvoorbeeld van je moodboard, en prikt er
-- actiepunten op. **De foto en de plek blijven altijd prive**, ook als de taak gedeeld is.
--
-- ⚠️⚠️ **De plek staat op `todo_details` en niet op `todo_items`.** Die laatste leest de groep zodra de taak gedeeld
--    is, en RLS kan geen kolommen beperken. `todo_details` heeft sinds 0367 alleen de eigenaar als lezer.
--
-- ⚠️ **De foto heeft een eigen rij en een eigen emmer.** Een pad in `todo_details` alleen zou een foto zonder speld
--    onvindbaar maken, en de bestaande emmers hebben een ander publiek: een chatfoto en een avatar leest de groep.


-- 1. De emmer: prive, 1 MB, en geen SVG (dat is HTML met script erin).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('todofotos', 'todofotos', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public             = excluded.public,
    file_size_limit    = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Het pad is `<eigenaar>/<naam>.<ext>`. ⚠️ Geen tak voor de groep, en dat is de belofte. Geen update-policy, zoals bij
-- elke emmer sinds 0239: een ander bestand is een nieuwe foto.
drop policy if exists todofotos_select on storage.objects;
create policy todofotos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'todofotos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists todofotos_insert on storage.objects;
create policy todofotos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'todofotos'
    and array_length(storage.foldername(name), 1) = 1
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '/[A-Za-z0-9._-]{1,80}\.(jpg|jpeg|png|webp)$'
  );

drop policy if exists todofotos_delete on storage.objects;
create policy todofotos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'todofotos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );


-- 2. Tien uploads per etmaal. De teller overleeft een delete (0233); anders is wissen en opnieuw uploaden gratis.
create or replace function public.bewaak_todofoto_aantal()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  uploader text := (storage.foldername(new.name))[1];
begin
  if new.bucket_id <> 'todofotos' or uploader is null then
    return new;
  end if;

  -- ⚠️ Een trigger draait voor de policy. Zonder deze regel vertelt de foutcode of een ander aan zijn grens zit; nu
  --    weigert de policy met dezelfde 42501 als altijd.
  if (select auth.uid()) is not null and uploader is distinct from (select auth.uid())::text then
    return new;
  end if;

  -- TODO(paid-tier): tien per etmaal is een rem tegen het vollopen van de gratis tier en geen productkeuze.
  perform tel_dagteller('todofotos', 'uploader', uploader, 10, interval '1 day',
                        'foto''s in To-do vandaag');
  return new;
end;
$$;

revoke all on function public.bewaak_todofoto_aantal() from public, anon, authenticated;

drop trigger if exists todofotos_aantal_begrensd on storage.objects;
create trigger todofotos_aantal_begrensd
  before insert on storage.objects
  for each row
  when (new.bucket_id = 'todofotos')
  execute function public.bewaak_todofoto_aantal();

drop trigger if exists todofotos_aantal_begrensd_verhuisd on storage.objects;
create trigger todofotos_aantal_begrensd_verhuisd
  before update of bucket_id, name on storage.objects
  for each row
  when (new.bucket_id = 'todofotos'
        and (old.bucket_id is distinct from new.bucket_id
             or (storage.foldername(old.name))[1] is distinct from (storage.foldername(new.name))[1]))
  execute function public.bewaak_todofoto_aantal();


-- 3. todo_fotos — een rij per bewaarde foto.
create table if not exists public.todo_fotos (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references public.profiles (id) on delete cascade,
  pad        text        not null,
  created_at timestamptz not null default now(),

  -- Hier wijst de samengestelde foreign key van een speld naar.
  constraint todo_fotos_id_user_uniek unique (id, user_id),
  constraint todo_fotos_pad_uniek unique (pad),
  constraint todo_fotos_pad_lengte check (char_length(pad) <= 200),
  -- ⚠️ Een pad wijst altijd naar je eigen map; een vreemd adres past niet in deze vorm.
  constraint todo_fotos_eigen_pad
    check (pad ~ ('^' || user_id::text || '/[A-Za-z0-9._-]{1,80}\.(jpg|jpeg|png|webp)$'))
);

create index if not exists todo_fotos_van_idx on public.todo_fotos (user_id, created_at);

comment on table public.todo_fotos is
  'De foto''s waar iemand actiepunten op prikt (QS8-901). Altijd alleen van de eigenaar, ook als een taak erop gedeeld '
  'is. Een foto blijft staan tot de eigenaar hem verwijdert of zijn account opzegt.';

alter table public.todo_fotos enable row level security;

drop policy if exists todo_fotos_select on public.todo_fotos;
create policy todo_fotos_select on public.todo_fotos
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ⚠️ Het bestand moet er al staan. Zo is er geen rij zonder foto, en begrenst de dagteller op de emmer ook deze tabel.
drop policy if exists todo_fotos_insert on public.todo_fotos;
create policy todo_fotos_insert on public.todo_fotos
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from storage.objects o
       where o.bucket_id = 'todofotos' and o.name = todo_fotos.pad
    )
  );

-- Een foto verandert niet; een andere foto is een nieuwe rij.
drop policy if exists todo_fotos_update on public.todo_fotos;
create policy todo_fotos_update on public.todo_fotos
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists todo_fotos_delete on public.todo_fotos;
create policy todo_fotos_delete on public.todo_fotos
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.todo_fotos from public, anon, authenticated;
grant select on table public.todo_fotos to authenticated;
grant insert (user_id, pad) on table public.todo_fotos to authenticated;
grant delete on table public.todo_fotos to authenticated;


-- 4. Hoogstens zoveel foto's tegelijk per persoon.
-- ⚠️ `stable` en niet `immutable`: anders vouwt het plan hem weg (QS8-433, 0254).
create or replace function public.todo_fotos_plafond() returns integer
  language sql stable
  set search_path = public, pg_temp as $$ select 10 $$;

comment on function public.todo_fotos_plafond() is
  'Hoeveel foto''s iemand tegelijk in To-do bewaart (QS8-901). Een foto is hoogstens 1 MB en de gratis tier heeft 1 GB.';

revoke all on function public.todo_fotos_plafond() from public, anon, authenticated;

-- ⚠️ `security definer` omdat hij `todo_fotos_plafond()` leest, die voor geen client uitvoerbaar is.
-- ⚠️ De advisory lock maakt "tel en voeg toe" een geheel; zonder lock halen twee gelijktijdige uploads samen elf.
create or replace function public.begrens_todo_fotos()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- ⚠️ Zelfde reden als in `bewaak_todofoto_aantal()`: over een ander zegt deze trigger niets, de policy weigert.
  if (select auth.uid()) is not null and new.user_id is distinct from (select auth.uid()) then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('todo_fotos:' || new.user_id::text, 0));
  if (select count(*) from todo_fotos f where f.user_id = new.user_id) >= todo_fotos_plafond() then
    raise exception 'Te veel foto''s in To-do (plafond %)', todo_fotos_plafond()
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.begrens_todo_fotos() from public, anon, authenticated;

drop trigger if exists todo_fotos_plafond on public.todo_fotos;
create trigger todo_fotos_plafond
  before insert on public.todo_fotos
  for each row execute function public.begrens_todo_fotos();


-- 5. De speld: op welke foto, en waar.
--
-- ⚠️ Een fractie van 0 tot 1 en geen pixels, zodat de plek op elk scherm klopt.
alter table public.todo_details
  add column if not exists foto_id    uuid,
  add column if not exists speld_x    numeric(6, 5),
  add column if not exists speld_y    numeric(6, 5),
  add column if not exists geprikt_op timestamptz;

comment on column public.todo_details.foto_id is
  'De foto waar deze taak op geprikt is (QS8-901), of null. Alleen de eigenaar leest hem, ook bij een gedeelde taak.';
comment on column public.todo_details.geprikt_op is
  'Wanneer de speld gezet is; bepaalt het nummer op de foto. Gezet door de trigger en door geen enkele client.';

alter table public.todo_details drop constraint if exists todo_details_speld_bereik;
alter table public.todo_details add constraint todo_details_speld_bereik
  check (speld_x between 0 and 1 and speld_y between 0 and 1);

-- Alles of niets: een foto zonder plek, of een plek zonder foto, is geen speld.
alter table public.todo_details drop constraint if exists todo_details_speld_heel;
alter table public.todo_details add constraint todo_details_speld_heel
  check (num_nonnulls(foto_id, speld_x, speld_y, geprikt_op) in (0, 4));

-- ⚠️ Samengesteld met `user_id`: je prikt alleen op je eigen foto, en een vreemd id geeft dezelfde 23503 als een
--    verzonnen id. Gaat de foto weg, dan blijft de taak; alleen de speld verdwijnt.
alter table public.todo_details drop constraint if exists todo_details_op_eigen_foto;
alter table public.todo_details add constraint todo_details_op_eigen_foto
  foreign key (foto_id, user_id)
  references public.todo_fotos (id, user_id)
  on delete set null (foto_id);

create index if not exists todo_details_foto_idx
  on public.todo_details (foto_id, user_id);

-- ⚠️ Geen statistiek, zoals op de andere kolommen sinds 0367: met `count=planned` telt de planner ook andermans rijen.
do $$
declare v_kolom record;
begin
  for v_kolom in
    select a.attrelid::regclass as tabel, a.attname as naam
      from pg_attribute a
     where a.attrelid in ('public.todo_details'::regclass, 'public.todo_fotos'::regclass)
       and a.attnum > 0 and not a.attisdropped
  loop
    execute format('alter table %s alter column %I set statistics 0', v_kolom.tabel, v_kolom.naam);
  end loop;
end $$;

grant insert (foto_id, speld_x, speld_y) on table public.todo_details to authenticated;
grant update (foto_id, speld_x, speld_y) on table public.todo_details to authenticated;

-- ⚠️ Deze trigger draait ook bij de `on delete set null` van de foreign key, en ruimt dan de rest van de speld op.
--    Zonder hem weigert `todo_details_speld_heel` het verwijderen van elke foto met een speld.
create or replace function public.zet_speldmoment()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.foto_id is null then
    new.speld_x    := null;
    new.speld_y    := null;
    new.geprikt_op := null;
  elsif tg_op = 'INSERT' or new.foto_id is distinct from old.foto_id then
    new.geprikt_op := now();
  end if;
  return new;
end;
$$;

revoke all on function public.zet_speldmoment() from public, anon, authenticated;

drop trigger if exists todo_details_speld on public.todo_details;
create trigger todo_details_speld
  before insert or update of foto_id on public.todo_details
  for each row execute function public.zet_speldmoment();


-- 6. Wat de opruimpas mag wissen.
--
-- ⚠️⚠️ **SQL wijst aan en de `rollover` wist met `storage.remove()`.** Een delete op `storage.objects` weigert
--    productie met 42501, en dan mislukt de hele accountverwijdering (QS8-692).
--
-- Twee redenen, en verder niets:
--   'wees'  het account bestaat niet meer: geen profiel en geen `auth.users`-rij. Allebei, want na een half
--           teruggezette dump kan alleen het profiel ontbreken, en wissen is niet terug te draaien (QS8-972);
--   'los'   het account bestaat, maar geen rij in `todo_fotos` noemt het bestand, al een dag lang. De eigenaar heeft
--           de foto verwijderd, of het opslaan van de rij mislukte. Een dag, omdat het bestand er eerder staat dan de rij.
create or replace function public.verlopen_todofotos(p_limiet integer default 500)
returns table (pad text, reden text)
language sql
security definer
set search_path = public, pg_catalog, pg_temp
as $$
  select o.name, case when p.id is null then 'wees' else 'los' end
  from storage.objects o
  cross join lateral (
    select case
      when (storage.foldername(o.name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then ((storage.foldername(o.name))[1])::uuid
    end as eigenaar
  ) s
  left join public.profiles p on p.id = s.eigenaar
  where o.bucket_id = 'todofotos'
    and s.eigenaar is not null
    and (
      (p.id is null and not exists (select 1 from auth.users u where u.id = s.eigenaar))
      or (
        p.id is not null
        and o.created_at < now() - interval '1 day'
        and not exists (select 1 from public.todo_fotos f where f.pad = o.name)
      )
    )
  order by o.created_at asc
  limit greatest(coalesce(p_limiet, 500), 1)
$$;

comment on function public.verlopen_todofotos(integer) is
  'De paden van to-do-foto''s die weg mogen: van een verwijderd account, of al een dag zonder rij in todo_fotos '
  '(QS8-901). Wist zelf niets; de rollover doet dat met storage.remove().';

revoke all on function public.verlopen_todofotos(integer) from public, anon, authenticated;
grant execute on function public.verlopen_todofotos(integer) to service_role;
