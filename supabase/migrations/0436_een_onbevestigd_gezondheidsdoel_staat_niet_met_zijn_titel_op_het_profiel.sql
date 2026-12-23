-- 0436_een_onbevestigd_gezondheidsdoel_staat_niet_met_zijn_titel_op_het_profiel.sql — QS8-1052 (vervolg op QS8-960): het profiel toont de titel van een gezondheidsdoel pas na bevestiging, met dezelfde regel als de weken in 0373.
--
-- ⚠️ Stapelt op 0308 (QS8-750), 0367 en 0368 (QS8-955 en QS8-977), 0370 (QS8-925) en 0373 (QS8-960). Nummer van de
--    batch van ronde 3 (was 0419). Geen migratie tussen 0308 en deze herdefinieert `profiel_doelen_van_lid()`.
--
-- ROLLBACK-PAD (geen gegevens; vorm en kolommen blijven gelijk, dus de webclient hoeft niet mee terug):
--   de functie uit 0308 opnieuw afspelen: `create or replace function public.profiel_doelen_van_lid(...)` met
--   `security invoker` en zonder de twee toetsen hieronder, plus de revoke en grant uit 0308. ⚠️ Daarmee gaan beide
--   toetsen weg en staat de titel van een onbevestigd gezondheidsdoel weer op het profiel; het aandeel-slot blijft dan
--   via RLS staan.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 In de afdrukken van B187 (23-12-2026) staat op het profiel van een groepsgenoot met een onbevestigd gezondheidsdoel
-- geen enkele week meer (0373, V7), maar wél de titel van dat doel, via `profiel_doelen_van_lid()` (0308). De lijst wees
-- zo precies het doel aan dat de weken verborgen.
--
-- Besluit van Quinten, 23-12-2026 17:47, op QS8-960 (domeinregel 7): bij een gezondheidsdoel zonder bevestiging
-- verdwijnt ook de doeltitel van het profiel, via deze functie, zoals al bij de weken.
--
-- ---------------------------------------------------------------------------
-- Wat er verandert
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **Eén toets: de "wachtend"-regel van 0373, maar ruimer.** Hangt er aan een groep een gevoelig of onbeantwoord
--    doel van dit lid dat voor die groep niet bevestigd is, dan staat er op het profiel geen enkel doel. Dat geldt voor
--    elke kijker en ook voor het lid zelf, met of zonder ja, en voor een lopend of afgerond doel. Wat 0373 verbergt
--    (een lopend doel, in een groep met een ja) valt hier dus helemaal onder.
--    Ruimer dan 0373 moet, om twee redenen. De eerste: 0308 gaf de titel ook zonder ja. De tweede: alleen dát doel
--    weglaten is een orakel (security-review, K2). `goals_select` en `group_overview()` geven dezelfde titel nog, dus wat
--    in de tabel staat en op het profiel ontbreekt, is precies het gevoelige doel. Wie op de titel let, ziet een doel
--    verdwijnen op het moment dat het lid "ja" zet. Met "geen enkel" ziet de kijker hooguit dát er iets wacht, zoals bij
--    V7 (L1 in de review), maar niet wát. De prijs is dezelfde als bij V7: het profiel blijft leeg tot het lid antwoordt
--    of bevestigt.
--    ⚠️ **Aanname, Quinten beslist:** een onbeantwoord doel telt als niet bevestigd, zoals in 0373. Een lid met een
--    gekoppeld doel van vóór 0367 dat nooit beantwoord is, heeft dus een leeg profiel tot het de vraag beantwoordt.
--    Er zijn twee alternatieven:
--    (a) alleen de regel van 0373 (een lopend doel, met ja), zolang de tabel de titel toch geeft;
--    (b) per doel weglaten, maar alleen samen met het dichtzetten van `goals_select` en `group_overview()`.
--
-- ⚠️ **Een bevestiging blijft gelden nadat de groep open ging** (V7 en V8), zoals in 0373. Deze functie leest de stand van
--    de groep niet, anders zou een beheerder het antwoord kunnen uitlokken.
--
-- ⚠️ **DEFINER is noodzaak.** `doel_gevoeligheid`, `doel_deelbevestiging` en `groep_toestemming_events` zijn alleen voor de
--    eigenaar leesbaar. Een invoker leest ze als leeg, en dan gaat toets 1 nooit af. Wat 0308 als invoker van
--    `goals_select` meekreeg, staat nu expliciet in de functie: ingelogd, jezelf of een groepsgenoot
--    (`shares_group_with_user`), een gedeelde, niet-gearchiveerde groep waarin beiden lid zijn, en voor een ander
--    `shares_group_with_goal()` zelf, zodat elke grendel van `goals_select` meekomt (het aandeel-slot van QS8-661 viel
--    eerst weg: K1). De kolomlijst blijft die van 0308. Er gaat geen datum mee, geen weekstatus en geen gevoeligheidsantwoord.
--
-- ⚠️⚠️ **Wat dit níet dichtzet (gemeten op de lokale stack):** via `shares_group_with_goal(id)` laat `goals_select` een
--    groepsgenoot de rij uit `goals` lezen, `title` inbegrepen. Eén verzoek op `goals` geeft de titel dus nog. Het besluit
--    ging over het profiel. Voor de tabel is een eigen besluit nodig onder domeinregel 7, met gevolgen voor de groepspagina.
--    Dit staat als open punt bij QS8-1052.
--
-- laat bewust vallen: security invoker
--   (DEFINER is noodzaak, zie hierboven; de grens van `goals_select` komt mee via `shares_group_with_goal()`.)
--
-- ---------------------------------------------------------------------------

begin;

create or replace function public.profiel_doelen_van_lid(
  p_user   uuid,
  p_limit  integer default 20,
  p_offset integer default 0
)
returns table (
  goal_id          uuid,
  titel            text,
  categorie        text,
  voltooid         boolean,
  mijlpalen_totaal bigint,
  mijlpalen_klaar  bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ik    uuid := (select auth.uid());
  v_limit integer;
begin
  if v_ik is null then
    raise exception 'Niet ingelogd' using errcode = 'insufficient_privilege';
  end if;

  if p_user is null or (p_user <> v_ik and not public.shares_group_with_user(p_user)) then
    return;
  end if;

  -- De toets: de wachtend-regel van 0373 zonder de voorwaarde van het ja, en ook voor een afgerond doel. Geen enkel doel
  -- zolang er één gevoelig of onbeantwoord doel aan een groep hangt waarvoor het niet bevestigd is. Hij hangt niet af van
  -- wie kijkt, en hij werkt niet per doel.
  if exists (
    select 1
    from goals o
    join goal_group_links l on l.goal_id = o.id
    left join doel_gevoeligheid a on a.goal_id = o.id
    left join doel_deelbevestiging b on b.goal_id = o.id and b.group_id = l.group_id
    where o.owner_id = p_user
      and o.status in ('active', 'completed')
      and (a.goal_id is null or (a.gevoelig and b.goal_id is null))
  ) then
    return;
  end if;

  -- Harde randen: een client die 10000 vraagt, krijgt 50.
  v_limit := least(greatest(coalesce(p_limit, 20), 1), 50);

  return query
    select d.id,
           d.title,
           d.category,
           (d.status = 'completed'),
           (select count(*) from milestones ms
             where ms.goal_id = d.id and ms.status <> 'dropped'),
           (select count(*) from milestones ms
             where ms.goal_id = d.id and ms.status = 'done')
      from goals d
     where d.owner_id = p_user
       -- ⚠️ `archived` valt af: een doel dat je opgaf is tegenslag, en het zou
       --    alleen als *afwezigheid* zichtbaar zijn (rij 25: een ontbrekende rij
       --    is het signaal). `active` en `completed` zijn de twee positieve
       --    toestanden.
       and d.status in ('active', 'completed')
       -- K1 van de security-review: de grendels van `goals_select` erven in plaats van ze na te bootsen. Zonder deze regel
       -- gaf de DEFINER het aandeel van een collega in een teamgroep terug, met zijn mijlpaaltellers (besluit 11 en 21).
       and (d.owner_id = v_ik or public.shares_group_with_goal(d.id))
       -- ⚠️⚠️ **Een gedeelde groep, en niet "een groep van de eigenaar".** Een doel
       --    kan aan meerdere groepen hangen (rij 24). Hangt het aan A (waar de
       --    aanroeper niet in zit) en B (waar hij wel in zit), dan is het doel
       --    zichtbaar *omdat* het in B staat. Hangt het alleen aan A, dan niet.
       and exists (
         select 1
           from goal_group_links l
           join groups g on g.id = l.group_id and g.status <> 'archived'
           join group_members mine
             on mine.group_id = l.group_id
            and mine.user_id = v_ik
            and mine.status <> 'inactive'
           join group_members theirs
             on theirs.group_id = l.group_id
            and theirs.user_id = p_user
            and theirs.status <> 'inactive'
          where l.goal_id = d.id
       )
     -- Afgeronde doelen eerst, dan op naam. Geen datum in de volgorde: een
     -- volgorde op "laatst afgerond" is een datum die door de achterdeur komt.
     order by (d.status = 'completed') desc, lower(d.title), d.id
     limit v_limit
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

comment on function public.profiel_doelen_van_lid(uuid, integer, integer) is
  'De actieve en afgeronde doelen van jezelf of een groepsgenoot die aan een gedeelde groep hangen: titel, categorie, '
  'afgerond ja/nee en twee mijlpaaltellers. Niets zolang een gevoelig of onbeantwoord doel van dit lid aan een groep '
  'hangt waarvoor het niet bevestigd is (QS8-1052). Gepagineerd (max 50). QS8-750.';

revoke all on function public.profiel_doelen_van_lid(uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.profiel_doelen_van_lid(uuid, integer, integer) to authenticated;

commit;
