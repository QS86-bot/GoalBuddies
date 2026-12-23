-- 0367_een_proefplan_gaat_tijdelijk_mee_naar_het_account.sql — een bezoeker zonder
-- account laat zijn proefplan tijdelijk op de server staan en haalt het op na het
-- aanmelden (QS8-952, besluit Quinten 22-12-2026, optie b).
--
-- ROLLBACK-PAD (wist de proefplannen die op dat moment wachten; ze zijn tijdelijk):
--   select cron.unschedule('wis-verlopen-proefplannen');
--   drop function if exists public.bewaar_proefplan(text, integer, text, text);
--   drop function if exists public.wis_proefplan(text);
--   drop function if exists public.mijn_proefplan(text);
--   drop function if exists public.wis_mijn_proefplan();
--   drop function if exists public.wis_verlopen_proefplannen(integer);
--   drop table if exists public.proefplannen;
--   drop function if exists public.proefplan_bewaartermijn();
--   en `definer_bewaking()` terug naar de versie van 0249: anders meldt haar vijfde tak twee
--   uitzonderingen die niets meer dekken.
--   delete from public.dagtellers where soort = 'iedereen';
--   alter table public.dagtellers drop constraint if exists dagtellers_soort_check;
--   alter table public.dagtellers add constraint dagtellers_soort_check
--     check (soort in ('uploader', 'groep', 'gebruiker', 'organisatie'));
--   ⚠️ EERST de webapp zonder de bewaarknop uitrollen: die roept `bewaar_proefplan()` aan.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- `/proefplan` (QS8-937) bewaarde niets: wie zich daarna aanmeldde, begon opnieuw.
--
-- ⚠️⚠️ **Dit zijn de tweede en derde functie die zonder sessie uitvoerbaar zijn**, na
--    `invite_preview()`, en de eerste die zonder sessie schrijven: bewaren en weer
--    intrekken. Drie grendels:
--
--    1. **De rem is van iedereen samen.** Een rem per bezoeker vraagt een kenmerk
--       van die bezoeker. Een IP-adres bewaren we niet (het besluit), en een header
--       is te vervalsen (0131). De prijs: wie de rem volmaakt, zet het bewaren een
--       uur stil voor iedereen. Het proefplan zelf blijft dan gewoon werken.
--    2. **De sleutel verlaat de server één keer.** De tabel draagt alleen de hash;
--       wie de tabel leest, kan er geen plan mee ophalen.
--    3. **Ophalen vraagt een account**, en het eerste account dat de sleutel toont,
--       krijgt het plan. Daarna geeft dezelfde sleutel een ander niets.
--
-- ⚠️ **De inhoud kan een gezondheidsgegeven zijn** ("stoppen met drinken"). Daarom
--    geen enkel leesrecht op de tabel, ook niet voor de eigenaar: alleen de
--    functies hieronder.
-- ---------------------------------------------------------------------------

-- 1. De termijn, op één plek. Het scherm noemt hetzelfde getal
--    (`PROEFPLAN_BEWAARDAGEN`); een test legt de twee naast elkaar.
create or replace function public.proefplan_bewaartermijn()
returns interval
language sql
stable
set search_path to 'pg_catalog', 'pg_temp'
as $$ select interval '7 days' $$;

comment on function public.proefplan_bewaartermijn() is
  'Hoe lang een proefplan van een bezoeker op de server blijft (QS8-952). Het scherm en de privacyverklaring noemen dit getal.';

revoke all on function public.proefplan_bewaartermijn() from public, anon, authenticated;

-- 2. De tabel.
create table if not exists public.proefplannen (
  id            uuid primary key default gen_random_uuid(),
  sleutel_hash  text not null unique,
  user_id       uuid references public.profiles (id) on delete cascade,
  doel          text not null,
  dagen         integer not null,
  drukte        text not null,
  ervaring      text not null,
  verloopt_op   timestamptz not null,
  constraint proefplannen_doel_len check (char_length(btrim(doel)) >= 3 and char_length(doel) <= 200),
  constraint proefplannen_doel_geen_bidi check (doel = public.zonder_bidi(doel)),
  constraint proefplannen_doel_geen_nul_pixels check (doel = public.zonder_onzichtbaar_middenin(doel)),
  constraint proefplannen_doel_een_regel check (doel = public.zonder_regelovergang(doel)),
  constraint proefplannen_dagen_bereik check (dagen between 1 and 7),
  constraint proefplannen_drukte_bekend check (drukte in ('rustig', 'gewoon', 'vol')),
  constraint proefplannen_ervaring_bekend check (ervaring in ('nieuw', 'opnieuw', 'gewend'))
);

create index if not exists proefplannen_user_idx on public.proefplannen (user_id) where user_id is not null;
create index if not exists proefplannen_verloopt_idx on public.proefplannen (verloopt_op);

comment on table public.proefplannen is
  'Proefplannen van bezoekers, tijdelijk (QS8-952). Geen policy: alleen de proefplanfuncties. Geen IP-adres, geen apparaatkenmerk.';

alter table public.proefplannen enable row level security;
revoke all on table public.proefplannen from public, anon, authenticated;

-- 3. De rem telt voor iedereen samen; dat soort kende de dagteller nog niet.
alter table public.dagtellers drop constraint if exists dagtellers_soort_check;
alter table public.dagtellers add constraint dagtellers_soort_check
  check (soort in ('uploader', 'groep', 'gebruiker', 'organisatie', 'iedereen'));

-- 4. Bewaren, zonder account.
create or replace function public.bewaar_proefplan(
  p_doel text, p_dagen integer, p_drukte text, p_ervaring text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  c_per_uur constant integer := 120;
  v_sleutel text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  -- ⚠️ Eigen blok: een volle rem en een geweigerde rij geven allebei
  --    `check_violation`, en het scherm zegt bij die twee iets anders.
  begin
    perform tel_dagteller('proefplan', 'iedereen', 'bewaren', c_per_uur, interval '1 hour', 'proefplannen');
  exception when check_violation then
    return jsonb_build_object('ok', false, 'reason', 'vol');
  end;

  begin
    insert into proefplannen (sleutel_hash, doel, dagen, drukte, ervaring, verloopt_op)
    values (
      encode(sha256(convert_to(v_sleutel, 'UTF8')), 'hex'),
      p_doel, p_dagen, p_drukte, p_ervaring, now() + proefplan_bewaartermijn()
    );
  exception when check_violation or not_null_violation then
    -- ⚠️ Zonder de foutmelding van Postgres: die draagt de rij, en dus het doel.
    return jsonb_build_object('ok', false, 'reason', 'ongeldig');
  end;

  return jsonb_build_object('ok', true, 'sleutel', v_sleutel);
end;
$$;

comment on function public.bewaar_proefplan(text, integer, text, text) is
  'Bewaart een proefplan zonder account en geeft de sleutel één keer terug. 120 per uur voor iedereen samen (QS8-952).';

revoke all on function public.bewaar_proefplan(text, integer, text, text) from public, anon, authenticated;
grant execute on function public.bewaar_proefplan(text, integer, text, text) to anon;

-- 4b. Intrekken, zonder account: wie zich bedenkt vóór het aanmelden (security-review).
--     ⚠️ Altijd hetzelfde antwoord: of de sleutel bestond, is er niet uit af te lezen.
--     ⚠️ `user_id is null`: hangt het plan aan een account, dan beslist dat account.
--     Geen rem: hij schrijft alleen met een sleutel die niet te raden is, en zoekt op een unieke index.
create or replace function public.wis_proefplan(p_sleutel text)
returns void
language sql
security definer
set search_path to 'public', 'pg_temp'
as $$
  delete from proefplannen
   where user_id is null
     and sleutel_hash = encode(sha256(convert_to(left(p_sleutel, 100), 'UTF8')), 'hex')
$$;

comment on function public.wis_proefplan(text) is
  'Trekt een bewaard proefplan in vóór het aan een account hangt, met de sleutel (QS8-952).';

revoke all on function public.wis_proefplan(text) from public, anon, authenticated;
grant execute on function public.wis_proefplan(text) to anon;

-- 5. Ophalen, met account. De sleutel komt van de pagina of uit de aanmelding zelf
--    (`raw_user_meta_data`): een bevestigingsmail opent vaak op een ander toestel.
create or replace function public.mijn_proefplan(p_sleutel text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  mij uuid := auth.uid();
  v_aanmelding text;
begin
  if mij is null then
    return null;
  end if;

  select u.raw_user_meta_data ->> 'proefplan' into v_aanmelding from auth.users u where u.id = mij;

  -- ⚠️ `user_id is null` staat in de WHERE van de schrijfopdracht en niet in een
  --    lezing ervoor: twee accounts met dezelfde sleutel krijgen zo nooit allebei het plan.
  update proefplannen p
     set user_id = mij
   where p.user_id is null
     and p.verloopt_op > now()
     and p.sleutel_hash in (
       encode(sha256(convert_to(left(p_sleutel, 100), 'UTF8')), 'hex'),
       encode(sha256(convert_to(left(v_aanmelding, 100), 'UTF8')), 'hex')
     );

  return (
    select jsonb_build_object(
      'id', p.id, 'doel', p.doel, 'dagen', p.dagen, 'drukte', p.drukte,
      'ervaring', p.ervaring, 'verloopt_op', p.verloopt_op
    )
      from proefplannen p
     where p.user_id = mij and p.verloopt_op > now()
     order by p.verloopt_op desc, p.id
     limit 1
  );
end;
$$;

comment on function public.mijn_proefplan(text) is
  'Het proefplan dat op dit account wacht, of null. Koppelt eerst het plan van de meegegeven sleutel (QS8-952).';

revoke all on function public.mijn_proefplan(text) from public, anon, authenticated;
grant execute on function public.mijn_proefplan(text) to authenticated;

-- 6. Weg ermee: na het aanmaken van het doel, of als de gebruiker het weggooit.
create or replace function public.wis_mijn_proefplan()
returns void
language sql
security definer
set search_path to 'public', 'pg_temp'
as $$ delete from proefplannen where user_id = auth.uid() $$;

comment on function public.wis_mijn_proefplan() is
  'Wist elk proefplan dat aan dit account hangt (QS8-952).';

revoke all on function public.wis_mijn_proefplan() from public, anon, authenticated;
grant execute on function public.wis_mijn_proefplan() to authenticated;

-- 7. Na de termijn. Ophalen weigert een verlopen plan al; dit haalt de rij weg.
create or replace function public.wis_verlopen_proefplannen(p_maximum integer default 5000)
returns integer
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
declare
  v_aantal integer;
begin
  delete from proefplannen p
   where p.id in (
     select o.id from proefplannen o
      where o.verloopt_op <= now()
      order by o.verloopt_op
      limit p_maximum
      for update skip locked
   );
  get diagnostics v_aantal = row_count;
  return v_aantal;
end;
$$;

comment on function public.wis_verlopen_proefplannen(integer) is
  'Wist proefplannen na proefplan_bewaartermijn(). Alleen pg_cron roept hem aan (QS8-952).';

revoke all on function public.wis_verlopen_proefplannen(integer)
  from public, anon, authenticated, service_role;

-- ⚠️ Op :25, naast `wis-oude-ai-teksten` op :20 en de uurjobs op :00, :15, :30 en :45.
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('wis-verlopen-proefplannen', '25 * * * *', $c$select public.wis_verlopen_proefplannen()$c$);
  end if;
end
$$;

-- 8. De bewaking kent de twee functies die bewust voor `anon` openstaan. Lichaam van 0249,
--    met alleen twee rijen in het register erbij.
CREATE OR REPLACE FUNCTION public.definer_bewaking()
 RETURNS TABLE(naam text, bezwaar text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with recursive
  -- Elk lichaam één keer, zonder commentaarregels.
  lichaam as (
    select p.oid,
           p.proname::text as fnaam,
           regexp_replace(pg_get_functiondef(p.oid), '--[^' || chr(10) || ']*', '', 'g') as body
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  ),
  -- ⚠️⚠️ **Wie de aanroeper toetst, maar dat niet dóórgeeft** — QS8-181.
  --    De recursie hieronder zegt: wie een toetser aanroept, erft diens toets.
  --    Dat klopt bij een functie waarvan de hele uitkomst achter `auth.uid()`
  --    hangt, zoals `is_group_member()`. Het klopt níet bij een functie waarvan
  --    de toets één tak van een disjunctie is: `vereiste_goedkeuringen()` laat
  --    sinds 0249 óók door wanneer `auth.uid()` leeg is (de rollover) of gelijk
  --    aan het subject. Wie hém aanroept, weet daarmee niets over zijn eigen
  --    aanroeper.
  --
  --    📏 Zonder deze lijst werd `goedkeuringsdrempel_gehaald()` stil een
  --    "toetser" zodra 0249 landde — via `bevestigingsstand()` — en dan meldt
  --    tak 4 hem niet meer als iemand zijn EXECUTE terugzet. Die stille
  --    verzwakking is gemeten met de tweede helft van
  --    `tests/rls/definer-aanroepertoets.test.ts`.
  geen_delegatie(fnaam) as (
    values ('vereiste_goedkeuringen')
  ),
  -- Wie de aanroeper toetst: zelf, of via een functie die het doet.
  toetsers as (
    select l.oid, l.fnaam
    from lichaam l
    where l.body like '%auth.uid()%'
    union
    select l.oid, l.fnaam
    from lichaam l
    join toetsers t on l.oid <> t.oid
                   and l.body ~ ('\m' || t.fnaam || '[[:space:]]*\(')
                   and t.fnaam not in (select g.fnaam from geen_delegatie g)
  ),
  -- Het register: bekend, benoemd, met reden en datum.
  --
  -- ⚠️ Een regel hier is een schuld en geen vrijstelling. Verdwijnt de reden,
  --    dan hoort de regel weg — en tak 5 wordt rood zodra hij niets meer dekt.
  uitzonderingen(fnaam, reden, sinds) as (
    values
      ('invite_preview',
       'bewust open voor anon: een uitnodigingslink werkt vóór het inloggen (0019, 0080)',
       '2026-08-16'),
      ('bewaar_proefplan',
       'bewust open voor anon: een bezoeker bewaart een proefplan vóór hij een account heeft, met een rem — QS8-952',
       '2026-12-23'),
      ('wis_proefplan',
       'bewust open voor anon: wie zonder account bewaart, moet het ook zonder account kunnen intrekken; alleen met de sleutel — QS8-952',
       '2026-12-23'),
      ('groepsdatum',
       'zit in group_overview() (INVOKER) en in de policy chain_links_select; een policy draait onder het recht van de aanroeper — QS8-289 deel B',
       '2026-09-06')
  )
  select p.proname::text, 'geen set search_path'
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search\_path=%')
  union all
  select p.proname::text, 'pg_temp hoort achteraan in het zoekpad'
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join lateral (
    select c from unnest(coalesce(p.proconfig, '{}')) c where c like 'search\_path=%' limit 1
  ) g(regel)
  cross join lateral (select btrim(substring(g.regel from 13))) v(pad)
  cross join lateral (select string_to_array(v.pad, ',')) d(delen)
  where n.nspname = 'public'
    and v.pad <> '""'
    and (
      coalesce(array_length(d.delen, 1), 0) < 2
      or btrim(d.delen[array_length(d.delen, 1)]) <> 'pg_temp'
    )
  union all
  select p.proname::text, 'uitvoerbaar door anon'
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and has_function_privilege('anon', p.oid, 'execute')
    and p.proname not in (select u.fnaam from uitzonderingen u)
  union all
  -- Tak 4 — de klasse van QS8-287/QS8-289.
  select l.fnaam, 'definer, uitvoerbaar door authenticated, en toetst de aanroeper niet'
  from lichaam l
  join pg_proc p on p.oid = l.oid
  where p.prosecdef
    and has_function_privilege('authenticated', p.oid, 'execute')
    and not exists (select 1 from toetsers t where t.oid = l.oid)
    and l.fnaam not in (select u.fnaam from uitzonderingen u)
  union all
  -- Tak 5 — het register mag niet rotten.
  select u.fnaam, 'staat als uitzondering geregistreerd (' || u.sinds || ') maar is geen bezwaar meer'
  from uitzonderingen u
  where not exists (
    select 1
    from lichaam l
    join pg_proc p on p.oid = l.oid
    where l.fnaam = u.fnaam
      and p.prosecdef
      and (
        has_function_privilege('anon', p.oid, 'execute')
        or (
          has_function_privilege('authenticated', p.oid, 'execute')
          and not exists (select 1 from toetsers t where t.oid = l.oid)
        )
      )
  )
  order by 1, 2;
$function$;
