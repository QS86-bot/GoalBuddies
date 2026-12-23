-- 0407_een_verwijderd_account_laat_geen_dagteller_achter.sql — wie zijn account verwijdert neemt zijn dagtellers mee,
-- een token van een verwijderd account telt niet meer, en de bestaande wezen gaan eenmalig weg. QS8-988.
--
-- ⚠️ **Het nummer is voorlopig**: wie als tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD:
--   drop trigger if exists profielen_dagtellers_mee on public.profiles;
--   drop function if exists public.wis_dagtellers_van_vertrekker();
--   drop index if exists public.dagtellers_persoon_idx;
--   -- tel_dagteller() woordelijk terug uit 0234 (sectie 2); zelfde handtekening, de revoke blijft staan.
--   -- ⚠️⚠️ De gewiste rijen (sectie 4) komen hier NIET mee terug: dat is onomkeerbaar. Alleen de dump van vóór deze
--   -- migratie heeft ze nog, en terugzetten heeft geen zin: hun vensters zijn verlopen en hun account bestaat niet.
--   -- Vooraf tellen, dumpen en erna tellen: docs/DEPLOY.md §2.13.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluit Quinten, 22-12 en 23-12-2026 (QS8-988): alles met het id van een verwijderde gebruiker gaat meteen weg, een
-- token van een verwijderd account wordt geweigerd, en alle wezen gaan eenmalig weg, ook als het er meer dan 43 zijn.
--
-- 📏 Productie, alleen lezen, 23-12-2026: 44 rijen, 43 van een account dat niet meer bestaat (push_tokens 19,
--    user_blocks 18, zoek_mensen 6), de nieuwste van 13-12. `dagtellers` heeft geen foreign key, dus niets ruimde ze op.
--
-- ⚠️⚠️ **Waarom een trigger op `profiles` en niet een regel in `verwijder_mijn_account()`.** Een token blijft werken tot
--    het verloopt, ook als het account weg is. 📏 Gemeten op de lokale stack, zoeklimiet 200 per dag, met zo'n token:
--
--      vandaag                                0 zoekopdrachten extra (de teller staat er nog)
--      wissen in verwijder_mijn_account()     200 extra na élke herhaalde aanroep: de limiet is weg
--      wissen in deze trigger, zonder poort   één keer 200 extra
--      deze trigger mét de poort in sectie 2  0 extra
--
--    De trigger gaat af als het profiel echt verdwijnt, dus één keer. En hij dekt ook een account dat via het dashboard
--    of de service-role verwijderd wordt. Een nieuw account krijgt een nieuw id en had dus altijd al een verse limiet.
--
-- Idempotent: `create or replace`, `if not exists`, `drop trigger if exists`; de opruiming vindt de tweede keer niets.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. De tellers van een persoon vinden
-- ---------------------------------------------------------------------------
--
-- Een persoonsid staat er in twee vormen: `<uid>` en `<groep>/<uid>` (chatfotos en chatdocs). In allebei zijn het de
-- laatste 36 tekens. ⚠️ `groep` en `organisatie` doen niet mee: daar staat geen persoon in, en die rem moet blijven.
create index if not exists dagtellers_persoon_idx
  on public.dagtellers (right(sleutel, 36))
  where soort in ('uploader', 'gebruiker');

-- ---------------------------------------------------------------------------
-- 2. Een verwijderd account telt niet meer mee
-- ---------------------------------------------------------------------------
--
-- Het lichaam is dat van 0234, met één poort erbij. Zonder die poort maakt een nog geldig token van een verwijderd
-- account, of een upload die pas daarna afgerond wordt, weer een teller aan: een nieuwe ronde, en een nieuwe wees.
create or replace function public.tel_dagteller(
  p_domein  text,
  p_soort   text,
  p_sleutel text,
  p_plafond integer,
  p_venster interval,
  p_wat     text,
  p_erbij   integer default 1
)
returns integer
language plpgsql
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_aantal  integer;
  -- ⚠️ Exact `<uid>` of `<iets>/<uid>`: een map als `map-<uuid>` draagt geen persoon.
  v_persoon uuid := substring(p_sleutel from '(?:^|/)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid;
begin
  -- ⚠️ **Een handeling die niets toevoegde, kan het plafond niet doorbroken
  --    hebben.** Zelfde tak en dezelfde reden als in 0214: een
  --    `insert … on conflict do update` die volledig op de UPDATE-tak landt, ís
  --    een INSERT-statement en vuurt de trigger dus af — met nul rijen.
  if p_erbij <= 0 then
    return 0;
  end if;

  -- ⚠️⚠️ QS8-988 (0407): een teller op naam van een verwijderd account komt er niet meer.
  -- ⚠️ De toets kijkt naar de persoon in de sleutel en niet naar `auth.uid()`. Storage rondt een upload af als
  --    `service_role`, zonder gebruiker (securityreview, M1). 📏 Met een toets op de sessie gingen er na het verwijderen
  --    nog tien avatars door, en stond er weer een teller.
  -- ⚠️ `for key share`: loopt de verwijdering op dit moment, dan wacht de een op de ander. De volgorde is overal profiel
  --    en dan teller, dus de teller is er vóór de trigger wist, of deze poort ziet het profiel niet meer.
  if p_soort in ('uploader', 'gebruiker') and v_persoon is not null then
    perform 1 from profiles p where p.id = v_persoon for key share;
    if not found then
      raise exception 'Dit account bestaat niet meer.' using errcode = 'insufficient_privilege';
    end if;
  end if;

  insert into dagtellers as t (domein, soort, sleutel, venster_start, aantal)
  values (p_domein, p_soort, p_sleutel, now(), p_erbij)
  on conflict (domein, soort, sleutel) do update
    set venster_start = case
          when t.venster_start < now() - p_venster then now()
          else t.venster_start
        end,
        aantal = case
          when t.venster_start < now() - p_venster then p_erbij
          else t.aantal + p_erbij
        end
  returning t.aantal into v_aantal;

  if v_aantal > p_plafond then
    raise exception 'Te veel % (%).', p_wat, v_aantal
      using errcode = 'check_violation';
  end if;

  return v_aantal;
end;
$$;

revoke execute on function public.tel_dagteller(text, text, text, integer, interval, text, integer)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. De tellers gaan mee met het profiel
-- ---------------------------------------------------------------------------

create or replace function public.wis_dagtellers_van_vertrekker()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog, pg_temp
as $$
begin
  delete from dagtellers
   where soort in ('uploader', 'gebruiker')
     and right(sleutel, 36) = old.id::text;
  return null;
end;
$$;

comment on function public.wis_dagtellers_van_vertrekker() is
  'Wist de dagtellers van een verwijderd account, ook de vorm <groep>/<uid> (QS8-988, 0407). Tellers van een groep of '
  'organisatie blijven staan. ⚠️ Niet naar verwijder_mijn_account() verhuizen: die is met een oud token te herhalen.';

revoke execute on function public.wis_dagtellers_van_vertrekker() from public, anon, authenticated;

-- ⚠️ `after` en niet `before`: de rijlock op het profiel is dan genomen, en daar leunt de poort in sectie 2 op.
drop trigger if exists profielen_dagtellers_mee on public.profiles;
create trigger profielen_dagtellers_mee
  after delete on public.profiles
  for each row execute function public.wis_dagtellers_van_vertrekker();

-- ---------------------------------------------------------------------------
-- 4. De bestaande wezen, eenmalig — ⚠️⚠️ ONOMKEERBAAR (zie de kop)
-- ---------------------------------------------------------------------------
--
-- Een wees draagt een uuid die in `auth.users` niet voorkomt. ⚠️ Wat op een andere vorm eindigt blijft staan: daar is
-- niet van te zeggen of er een account bij hoort. 📏 Op productie zijn dat er nul.
do $$
declare
  v_gewist integer;
begin
  delete from public.dagtellers d
   where d.soort in ('uploader', 'gebruiker')
     and d.sleutel ~ '(^|/)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and not exists (select 1 from auth.users u where u.id::text = right(d.sleutel, 36));
  get diagnostics v_gewist = row_count;
  raise notice 'QS8-988: % dagtellers zonder account gewist.', v_gewist;
end;
$$;
