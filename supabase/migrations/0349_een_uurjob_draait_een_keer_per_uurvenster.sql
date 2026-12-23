-- 0349_een_uurjob_draait_een_keer_per_uurvenster.sql — het slot van de uurjobs
-- houdt niet alleen een gelijktijdige run tegen, maar ook een tweede run in een uur
-- dat al volledig gedraaid heeft (QS8-846).
--
-- ROLLBACK-PAD (geen gebruikersgegevens; `uurjob_slot` is alleen een slot):
--   drop function if exists public.sluit_uurjob_venster(text);
--   -- en `neem_uurjob_slot()` terug naar het lichaam van 0345 §5b (alleen de
--   -- huur van 300 s), daarna:
--   alter table public.uurjob_slot drop column if exists venster_af;
--   alter table public.uurjob_slot drop column if exists venster_lopend;
--   Volgorde: eerst de functie terug, dan de kolommen; andersom faalt de oude
--   `neem_uurjob_slot()` niet (hij leest de kolommen niet), maar de nieuwe wel.
--   ⚠️ Een Edge Function die al `sluit_uurjob_venster` aanroept, krijgt na de
--      rollback `PGRST202` en meldt dat; de run zelf is dan al klaar.
--
-- REGISTERDRIFT: `neem_uurjob_slot()` krijgt het venster erbij; drie regels van
-- 0345 veranderen van vorm en staan hieronder in hun nieuwe vorm.
--   -- laat bewust vallen: insert into uurjob_slot as s (job, bezet_tot)
--   -- laat bewust vallen: values (p_job, now() + interval '300 seconds')
--   -- laat bewust vallen: set bezet_tot = excluded.bezet_tot
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 **Security-review van QS8-842, bevinding K1, nagemeten in 0345 r.374-381.**
--    `neem_uurjob_slot()` zette `bezet_tot = now() + 300 s` en gaf het slot nooit
--    vrij. Het hield dus runs tegen die tegelijk liepen, en niet een run die ná
--    de eerste kwam in hetzelfde uur: het reservenet van GitHub na `pg_cron`, of
--    wie het cron-geheim heeft, elke 301 s.
--
--    Of de stappen van de rollover en de notificaties een tweede run in hetzelfde
--    uur verdragen, is niet nagelopen (kop van 0345, §5b). Een dubbel
--    systeembericht of een dubbele melding in het exacte lokale uur is zichtbaar.
--
-- **Gekozen: een slot per uurvenster (optie 1 van QS8-846), niet het nalopen van
-- elke stap (optie 2).** Optie 2 maakt een eigenschap van het geheel afhankelijk
-- van elke stap afzonderlijk, ook van de stap die volgende maand bijkomt, en geen
-- controle dwingt dat af. Dit is één grendel op één plek. Afweging in
-- `docs/decisions/2026-12-06-de-uurjobs-lopen-op-pg-cron-met-een-eigen-geheim.md`
-- §QS8-846.
--
-- ---------------------------------------------------------------------------
-- De vorm
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **Het venster sluit pas als de run zegt dat hij volledig was.** Een run die
--    halverwege afgekapt wordt (`volledig: false`) laat het uur open: na de huur
--    van 300 s mag de volgende aanroep in hetzelfde uur het opnieuw proberen. Zou
--    `neem_uurjob_slot()` het venster bij het nemen al sluiten, dan mist dat uur
--    zijn werk. Daarom twee stappen: nemen zet `venster_lopend`, en
--    `sluit_uurjob_venster()` aan het eind van een volledige run zet `venster_af`.
--
-- ⚠️ **Het venster is het UTC-uur.** `date_trunc('hour', now(), 'UTC')` en niet de
--    kale vorm: die rekent in de sessietijdzone, en in een zone met een halve-uur-
--    verschuiving (Asia/Kolkata) liggen de grenzen dan op :30.
--
-- ⚠️ **Wat dit niet dichtzet.** Na een afgekapte run draait een tweede run in
--    hetzelfde uur de stappen ná de profiellus opnieuw (stille groepen,
--    seizoensrecaps, vastgelopen goedkeuringen, bijlagen); die liepen in de eerste
--    run ook al. Dat was vóór deze migratie elk uur zo na 300 s; nu alleen na een
--    afgekapte run. De seizoensrecap is daar zelf tegen bestand (`on conflict do
--    nothing` op `season_recaps`, 0158).
--
-- ⚠️ **Een run die langer duurt dan de huur.** Loopt run A (venster 12:00) door
--    tot na 13:05, en neemt run B om 13:04 het slot (venster 13:00), dan sluit A
--    bij zijn einde het venster van B. Dat blokkeert hooguit een herkansing van B
--    in dat uur; het laat nooit een run dubbel lopen. 📏 De langste gemeten
--    wandklok is 192 s, de huur 300 s.
-- ---------------------------------------------------------------------------

alter table public.uurjob_slot add column if not exists venster_lopend timestamptz;
alter table public.uurjob_slot add column if not exists venster_af timestamptz;

comment on table public.uurjob_slot is
  'Eén run per uurjob tegelijk (QS8-835) en één volledige run per UTC-uur (QS8-846): '
  'neem_uurjob_slot() zet een huur van 300 s en het lopende venster, '
  'sluit_uurjob_venster() sluit het venster na een volledige run. Geen gebruikersgegevens.';

-- Waar als het slot vrij was en nu van de aanroeper is; onwaar als er al een run
-- loopt, of als dit uur al volledig gedraaid heeft.
-- ⚠️ Zelfde signatuur en returntype als 0345: de Edge Functions (`slotUit()` in
--    `src/shared/aanroeper`) lezen `true` als vrij en elke andere waarde als bezet.
-- ⚠️ `on conflict … do update … where` neemt een rijslot: twee gelijktijdige
--    aanroepen kunnen niet allebei `true` krijgen.
create or replace function public.neem_uurjob_slot(p_job text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_venster timestamptz := date_trunc('hour', now(), 'UTC');
  v_genomen boolean;
begin
  if p_job is null or p_job not in ('rollover', 'notificaties') then
    raise exception 'onbekende uurjob: %', p_job using errcode = '22023';
  end if;

  insert into public.uurjob_slot as s (job, bezet_tot, venster_lopend)
  values (p_job, now() + interval '300 seconds', v_venster)
  on conflict (job) do update
     set bezet_tot      = excluded.bezet_tot,
         venster_lopend = excluded.venster_lopend
   where s.bezet_tot < now()
     and (s.venster_af is null or s.venster_af < v_venster)
  returning true into v_genomen;

  return coalesce(v_genomen, false);
end;
$$;

revoke all on function public.neem_uurjob_slot(text) from public, anon, authenticated;
grant execute on function public.neem_uurjob_slot(text) to service_role;

-- Sluit het venster van de run die het slot het laatst nam. Waar als er iets
-- veranderde; onwaar als het al dicht was of er nooit een slot genomen is.
-- ⚠️ Alleen aanroepen na een volledige run (`volledig: true`, geen fout). De
--    beoordeling staat in `vensterSluitbaar()` (`src/shared/uurvenster`).
create or replace function public.sluit_uurjob_venster(p_job text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_gesloten boolean;
begin
  if p_job is null or p_job not in ('rollover', 'notificaties') then
    raise exception 'onbekende uurjob: %', p_job using errcode = '22023';
  end if;

  update public.uurjob_slot
     set venster_af = venster_lopend
   where job = p_job
     and venster_lopend is not null
     and venster_af is distinct from venster_lopend
  returning true into v_gesloten;

  return coalesce(v_gesloten, false);
end;
$$;

revoke all on function public.sluit_uurjob_venster(text) from public, anon, authenticated;
grant execute on function public.sluit_uurjob_venster(text) to service_role;

comment on function public.sluit_uurjob_venster(text) is
  'Sluit het UTC-uur van de lopende run van een uurjob, zodat neem_uurjob_slot() '
  'in dat uur geen tweede run meer toelaat (QS8-846). Alleen na een volledige run; '
  'alleen voor service_role.';
