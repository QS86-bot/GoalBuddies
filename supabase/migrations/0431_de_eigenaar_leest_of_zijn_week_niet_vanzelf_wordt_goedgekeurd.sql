-- 0431_de_eigenaar_leest_of_zijn_week_niet_vanzelf_wordt_goedgekeurd.sql — de eigenaar leest welke van zijn open weken niet vanzelf goedgekeurd worden, omdat zijn eigen handeling de bevroren drempel onbereikbaar maakte (QS8-1053, tekst A).
--
-- ⚠️ Nummer van de batch van ronde 2 (was 0420). Leunt op `drempel_haalbaar()` uit 0428 (QS8-1027, was 0419).
--
-- ROLLBACK-PAD:
--   drop function if exists public.mijn_weken_zonder_termijn(uuid[]);
--   Voegt alleen een functie toe; er verandert geen tabel en geen recht op een tabel.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- QS8-1027 (0428) zet de stempel `goals.beoordelaar_weggehaald_op` zodra een handeling van de eigenaar de bevroren
-- drempel van een open week onbereikbaar maakt. Pad 3 (`keur_vastgelopen_goedkeuringen_goed()`) keurt zo'n week dan
-- niet meer vanzelf goed. 📏 Gemeten op de afdrukken van QS8-1027 (`docs/afdrukken/qs8-1027/`): Vandaag liet zo'n week
-- staan onder "Wacht nog op je buddy", met "1 van 2", en zei nergens dat wachten niets meer oplevert. Besluit van
-- Quinten 23-12-2026: tekst A, met de knop "Naar het doel".
--
-- ---------------------------------------------------------------------------
-- Wat deze functie wel en niet geeft
-- ---------------------------------------------------------------------------
--
-- ⚠️ **Alleen de eigenaar, alleen over zijn eigen weken, en alleen een id.** De stempel zelf blijft voor geen enkele
--    client leesbaar (0236): die rij is groepsleesbaar, en een niet-lege waarde is daar een tegenslag-signaal over een
--    ánder. Deze functie geeft geen tijdstip, geen groep en geen persoon terug: alleen welke van de opgegeven
--    weekdoelen van de aanroeper zo vastzitten. Wat de eigenaar daaruit leert, is dat zijn eigen handeling de week
--    vastzette; dat weet hij al.
--
-- ⚠️ **Twee voorwaarden, en ze moeten allebei waar zijn.**
--    1. De stempel valt in het venster van deze week: dezelfde toets als de eerste helft van `beurt_bij_eigenaar` in
--       `vastgelopen_goedkeuringen()` (0393, 0394), zodat de tekst zegt wat de termijn doet.
--    2. De drempel is nu nergens te halen (`drempel_haalbaar()`, 0428). Komt er na de stempel een nieuwe buddy bij, of
--       verlaagt de groep de regel, dan kan de week wél weer goedgekeurd worden, en dan zou tekst A liegen.
--    ⚠️ Een doel zonder enige beoordelaar valt hier ook onder; het scherm toont dan de regel van QS8-1017 en niet
--       deze. Dat onderscheid hoort bij het scherm, niet hier.
--
-- ⚠️ **Een plafond op de invoer.** Honderd weekdoelen is ruim boven wat Vandaag ooit vraagt (`IDS_PER_VERZOEK`); een
--    langere lijst geeft een fout in plaats van een stille afkapping, zodat een aanroeper die te veel vraagt het merkt.
--
-- ---------------------------------------------------------------------------

drop function if exists public.mijn_weken_zonder_termijn(uuid[]);

create function public.mijn_weken_zonder_termijn(p_weekly_goal_ids uuid[])
returns table(weekly_goal_id uuid)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(cardinality(p_weekly_goal_ids), 0) > 100 then
    raise exception 'te_veel_weekdoelen' using errcode = '22023';
  end if;

  return query
  select w.id
  from weekly_goals w
  join goals        g on g.id = w.goal_id
  join completions  c on c.weekly_goal_id = w.id and c.superseded_by is null
  where w.id = any (p_weekly_goal_ids)
    and g.owner_id = (select auth.uid())
    and w.status = 'pending'
    and c.submitted_at is not null
    and g.beoordelaar_weggehaald_op is not null
    and g.beoordelaar_weggehaald_op > (
      select min(e.submitted_at)
      from completions  e
      join weekly_goals we on we.id = e.weekly_goal_id
      where we.goal_id = w.goal_id
        and we.cycle_start_date > w.cycle_start_date - 7
        and we.cycle_start_date < w.cycle_start_date + 7
    ) - interval '7 days'
    and not drempel_haalbaar(c.id, g.owner_id, null, null);
end;
$$;

revoke execute on function public.mijn_weken_zonder_termijn(uuid[]) from public, anon, authenticated;
grant  execute on function public.mijn_weken_zonder_termijn(uuid[]) to authenticated;

comment on function public.mijn_weken_zonder_termijn(uuid[]) is
  'Welke van de opgegeven open weken van de aanroeper niet vanzelf goedgekeurd worden, omdat zijn eigen handeling de '
  'bevroren drempel onbereikbaar maakte. Alleen een id; de stempel blijft onleesbaar (0236). QS8-1053, zie 0431.';
