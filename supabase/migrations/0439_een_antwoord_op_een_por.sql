-- 0439_een_antwoord_op_een_por.sql — wie gepord wordt, kan antwoorden met "Ik ga ervoor" of "Bedankt" (QS8-1066, K40).
--
-- ⚠️ Voorlopig nummer uit `npm run migratie:nieuw`. Deze migratie landt via de batch-PR van de hoofd; de batchsessie
--    hernummert (besluit Quinten 24-12-2026, via orchestrator B).
--
-- ROLLBACK-PAD (de rijen zijn vluchtig, na zeven dagen weg; een antwoord kwijtraken kost niemand iets):
--   drop function if exists public.mijn_porantwoorden();
--   drop function if exists public.beantwoord_por(uuid, text);
--   alter table public.porren drop constraint if exists porren_antwoord_bekend;
--   alter table public.porren drop constraint if exists porren_antwoord_met_moment;
--   alter table public.porren drop column if exists beantwoord_op;
--   alter table public.porren drop column if exists antwoord;
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- K40 uit de expertronde T5, optie (a), besloten door Quinten op 24-12-2026: twee kolommen op `porren` en twee functies.
-- Een por kon alleen "gezien" worden; wie porde, hoorde nooit iets terug.
--
-- ⚠️ **Geen vierde route voor tegenslag** (domeinregel 7, besloten bij dit besluit). Er zijn twee vaste antwoorden en
--    allebei positief. Een antwoord noemt geen week, geen doel en geen stand. De groep ziet niets: geen teller, geen
--    systeembericht en geen melding. Alleen de gever leest het antwoord, en alleen via `mijn_porantwoorden()`.
--
-- ⚠️ **Nog steeds geen grants op de tabel** (0378). De gever zou anders `gezien_op` lezen, en dat is een leesbevestiging
--    die niemand heeft toegezegd. Een antwoord is wél een uitdrukkelijke handeling van de ontvanger; "gezien" niet.
--    `mijn_porantwoorden()` geeft daarom het antwoord en nooit `gezien_op`.
--
-- ⚠️ **Het antwoord leeft niet langer dan de por zelf.** Dezelfde filters als `mijn_porren()`: beide nog actief lid,
--    de ontvanger heeft nog ja en porren aan, en er staat geen blokkade tussen. Wie na het antwoord blokkeert,
--    vertrekt of porren uitzet, verbergt het antwoord daarmee. ⚠️ **Verbergt, niet wist:** wordt de blokkade binnen 48
--    uur opgeheven of zegt de ontvanger opnieuw ja, dan is het weer te zien (security-review, L1; een handeling van de
--    ontvanger zelf, twee vaste positieve waarden). De opruimtaak van 0378 wist de rij na zeven dagen.

begin;

alter table public.porren add column if not exists antwoord text;
alter table public.porren add column if not exists beantwoord_op timestamptz;

alter table public.porren drop constraint if exists porren_antwoord_bekend;
alter table public.porren add constraint porren_antwoord_bekend
  check (antwoord is null or antwoord in ('ik_ga_ervoor', 'bedankt'));

alter table public.porren drop constraint if exists porren_antwoord_met_moment;
alter table public.porren add constraint porren_antwoord_met_moment
  check ((antwoord is null) = (beantwoord_op is null));

-- Voor `mijn_porantwoorden()`: de gever met zijn recente antwoorden.
create index if not exists porren_gever_antwoord_idx on public.porren (gever_id, beantwoord_op)
  where antwoord is not null;

-- ---------------------------------------------------------------------------
-- beantwoord_por()
-- ---------------------------------------------------------------------------
--
-- Eén keer, alleen door de ontvanger, alleen binnen de 48 uur waarin `mijn_porren()` de por toont. Een antwoord zet de
-- por ook op gezien: hij is dan afgehandeld en verdwijnt van Vandaag.
--
-- ⚠️ Eén vage weigering, zoals `por()`: een vreemde id, een por van een ander, een verlopen of al beantwoorde por geven
--    allemaal `nu_niet`. Zo is met deze functie niet af te tasten welke por-id's bestaan.

create or replace function public.beantwoord_por(p_id uuid, p_antwoord text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ik uuid := auth.uid();
begin
  if v_ik is null then
    return 'not_signed_in';
  end if;
  if p_antwoord is null or p_antwoord not in ('ik_ga_ervoor', 'bedankt') then
    return 'onbekend_antwoord';
  end if;

  update porren
     set antwoord = p_antwoord,
         beantwoord_op = now(),
         gezien_op = coalesce(gezien_op, now())
   where id = p_id
     and ontvanger_id = v_ik
     and antwoord is null
     and created_at > now() - interval '48 hours';

  if not found then
    return 'nu_niet';
  end if;
  return 'ok';
end;
$$;

revoke all on function public.beantwoord_por(uuid, text) from public, anon, authenticated;
grant execute on function public.beantwoord_por(uuid, text) to authenticated;
comment on function public.beantwoord_por(uuid, text) is
  'Antwoord op een por die je kreeg (QS8-1066, K40): ik_ga_ervoor of bedankt. Antwoord: ok, nu_niet, onbekend_antwoord of not_signed_in.';

-- ---------------------------------------------------------------------------
-- mijn_porantwoorden()
-- ---------------------------------------------------------------------------
--
-- ⚠️ Geen `beantwoord_op` in het antwoord: op de microseconde vertelt dat de gever wanneer de ontvanger actief was
--    (security-review QS8-1066, L2). De volgorde gebruikt het wel; de gever ziet het niet.

create or replace function public.mijn_porantwoorden()
returns table (id uuid, ontvanger_id uuid, display_name text, avatar_url text, antwoord text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.ontvanger_id, pr.display_name, pr.avatar_url, p.antwoord
  from porren p
  join profiles pr on pr.id = p.ontvanger_id
  join group_members m on m.group_id = p.group_id and m.user_id = p.gever_id and m.status <> 'inactive'
  join group_members hij on hij.group_id = p.group_id and hij.user_id = p.ontvanger_id and hij.status <> 'inactive'
  join groep_toestemming t on t.group_id = p.group_id and t.user_id = p.ontvanger_id and t.antwoord = 'ja'
  where p.gever_id = auth.uid()
    and p.antwoord is not null
    and p.beantwoord_op > now() - interval '48 hours'
    and not exists (select 1 from por_uit u where u.user_id = p.ontvanger_id)
    and not exists (
      select 1 from user_blocks b
      where (b.blocker_id = p.gever_id and b.blocked_id = p.ontvanger_id)
         or (b.blocker_id = p.ontvanger_id and b.blocked_id = p.gever_id)
    )
  order by p.beantwoord_op desc, p.id
  limit 10;
$$;

revoke all on function public.mijn_porantwoorden() from public, anon, authenticated;
grant execute on function public.mijn_porantwoorden() to authenticated;
comment on function public.mijn_porantwoorden() is
  'De antwoorden op porren die jij gaf, van de laatste 48 uur (QS8-1066, K40). Nooit gezien_op.';

commit;
