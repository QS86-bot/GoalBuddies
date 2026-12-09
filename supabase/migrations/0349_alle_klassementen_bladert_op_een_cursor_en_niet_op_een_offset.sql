-- 0349_alle_klassementen_bladert_op_een_cursor_en_niet_op_een_offset.sql — QS8-869: "Alle klassementen" bladert op (joined_at, group_id) en niet op een offset
--
-- ROLLBACK-PAD:
--   drop function if exists public.mijn_klassementen(integer, timestamptz, uuid);
--   -- en daarna de definitie van mijn_klassementen(integer, integer) uit 0338 opnieuw afspelen, met zijn revoke en grant.
--   -- Er komt geen tabel, kolom, index of policy bij of af. Wie terugdraait, moet de app óók terugzetten: de huidige
--   -- `fetchMijnKlassementen()` stuurt `p_na_at`/`p_na_id` en krijgt van de oude functie een PostgREST-fout (PGRST202).
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 De audit van 08-12-2026 (code-critic op main `8378dcc3`), zelf nagelezen: `fetchMijnKlassementen()` gaf de offset in groepen als
-- cursor door aan `mijn_klassementen(p_limit, p_offset)` (0338). Gemeten op de lokale stack (09-12-2026, 0338 als laatste definitie):
-- vijf groepen, `p_limit` 2; bladzijde één gaf groep 0 en 1; de kijker verliet groep 0 (`verlaat_groep`); bladzijde twee op offset 2
-- gaf groep 3 en 4. **Groep 2 werd stil overgeslagen.** Hetzelfde geldt als een beheerder tussendoor het klassement uitzet.
-- `useBladerlijst` belooft dat de cursor een waarde is; met een offset klopte dat niet.
--
-- ---------------------------------------------------------------------------
-- Wat dit doet
-- ---------------------------------------------------------------------------
--
-- `mijn_klassementen(p_limit, p_na_at, p_na_id)` vervangt `mijn_klassementen(p_limit, p_offset)`. Dezelfde vorm als de cursors van
-- 0121 en 0125: zonder cursor (of met een halve) de eerste bladzijde, met cursor alleen de groepen ná `(p_na_at, p_na_id)` in de
-- volgorde van de `ORDER BY` (`joined_at asc, g.id asc`, ongewijzigd). Een groep die tussen twee bladzijden verdwijnt, verschuift
-- niets meer; een groep waar je lid van wordt, komt achteraan.
--
-- ⚠️ **De oude functie gaat weg en blijft niet naast de nieuwe staan.** Twee definities zouden de rangschikking drie keer laten bestaan
--    (hier, in de oude, en in `groep_klassement()`), en de oude houdt de fout in leven voor wie hem nog aanroept. Een webclient van vóór
--    deze migratie krijgt tot de uitrol van de app een foutstaat op het scherm "Alle klassementen", en ziet niets wat hij niet mag zien.
--
-- ⚠️ **Eén nieuwe kolom, `cursor_at`: de eigen `joined_at` van de kijker in die groep, nooit die van een ander lid.** Een cursor op een
--    waarde moet die waarde terug kunnen geven. Hij komt uit `m.joined_at` van de rij met `m.user_id = auth.uid()` en is per groep voor
--    elke rij gelijk. Waarom dat de grendel "geen delta en geen datum" (A54/A57, 0141, domeinregel 10) niet verruimt:
--      1. Die grendel maakt een verloop per lid onmogelijk (`docs/decisions/2026-08-31-ritme-klassement-en-kleur.md` §2: "een grafiek per
--         lid over de tijd — er is geen kolom voor een datum"). `cursor_at` zegt niets over punten en niets over een ander lid.
--      2. Domeinregel 7, vraag 2 (met één verzoek uit te lezen?): `group_members_select` (0003) laat elk lid de rijen van zijn groep
--         lezen, mét `joined_at`, en er is geen kolomgrant die dat beperkt. Er wordt niets leesbaar wat het niet al was.
--      3. Vraag 1 (een gemiste week afleidbaar?): nee, de datum staat los van `points_ledger`.
--    `tests/beloftes/klassementpoort.test.ts` legt vast dat `cursor_at` de énige tijdkolom in de uitvoer is en uit de eigen rij komt.
--
-- ⚠️ **`total_groups` blijft het totaal van al je groepen met een klassement**, niet wat er na de cursor overblijft: het scherm toont
--    het als "Alle (n)". Daarom telt `alle` vóór de cursor en knipt `mijn` erna.
--
-- ⚠️ **De poort is letterlijk die van 0338** (en dus van `groep_klassement()` uit 0333): `lid_van_levende_groep()`, de schakelaar
--    `klassement_aan`, geen teamgroep en geen automatisch gevormde groep. Alleen de knip is veranderd; de rangschikking, de tiebreakers
--    en de vijf zijn regel voor regel dezelfde.
--
-- ⚠️ **De client parseert de cursor nooit als datum.** `timestamptz` heeft microseconden en een JavaScript-`Date` milliseconden; een
--    afgeronde cursor kan een groep in dezelfde milliseconde overslaan of herhalen. `fetchMijnKlassementen()` geeft de tekst van
--    PostgREST ongewijzigd terug.
--
-- ⚠️ Geen index erbij: de `ORDER BY` loopt over de groepen van één gebruiker (`group_members` op `user_id`), zoals in 0338.
--
-- ---------------------------------------------------------------------------

drop function if exists public.mijn_klassementen(integer, integer);
drop function if exists public.mijn_klassementen(integer, timestamptz, uuid);

create function public.mijn_klassementen(
  p_limit integer DEFAULT 10,
  p_na_at timestamptz DEFAULT NULL,
  p_na_id uuid DEFAULT NULL
)
 RETURNS TABLE(group_id uuid, group_name text, user_id uuid, display_name text, punten integer, positie bigint, total_members bigint, total_groups bigint, cursor_at timestamptz)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with alle as (
    select
      g.id                                         as gid,
      g.name                                       as gnaam,
      m.joined_at                                  as sinds
    from group_members m
    join groups g on g.id = m.group_id
    where m.user_id = auth.uid()
      and lid_van_levende_groep(g.id)
      -- A57 (QS8-666): het klassement hangt aan een eigen schakelaar op de groep. Dezelfde drie voorwaarden als
      -- `groep_klassement()` (0333): lidmaatschap en archief hierboven, de schakelaar, en de teamgroep.
      and g.klassement_aan
      -- QS8-661, besluit 22 en 25: nooit een klassement in een teamgroep.
      and g.organization_id is null
      -- Hier expliciet, waar `groep_klassement()` op de CHECK leunt: een automatisch gevormde groep heeft nooit een klassement.
      and not g.automatisch
  ),
  mijn as (
    select
      a.gid,
      a.gnaam,
      a.sinds,
      (select count(*) from alle)                  as aantal_groepen
    from alle a
    -- QS8-869: een cursor op een waarde, niet op een plek. Zonder cursor (of met een halve) de eerste bladzijde, zoals 0121 en 0125.
    where p_na_at is null
       or p_na_id is null
       or (a.sinds, a.gid) > (p_na_at, p_na_id)
    order by a.sinds asc, a.gid asc
    limit greatest(0, least(coalesce(p_limit, 10), 20))
  ),
  sommen as (
    -- Eén aggregaat voor alle paginagroepen, per (groep, lid): alleen de punten die in díe groep verdiend zijn.
    select pl.group_id as gid, pl.user_id as uid, sum(pl.delta) as totaal
    from points_ledger pl
    where pl.group_id in (select gid from mijn)
    group by pl.group_id, pl.user_id
  ),
  standen as (
    select
      mj.gid,
      mj.gnaam,
      mj.sinds,
      mj.aantal_groepen,
      lm.user_id                                    as uid,
      p.display_name                                as naam,
      greatest(coalesce(s.totaal, 0), 0)::integer   as punten
    from mijn mj
    join group_members lm on lm.group_id = mj.gid and lm.status <> 'inactive'
    join profiles p on p.id = lm.user_id
    left join sommen s on s.gid = mj.gid and s.uid = lm.user_id
  ),
  gerangschikt as (
    select
      st.*,
      rank() over (partition by st.gid order by st.punten desc)                                          as positie,
      -- Dezelfde volgorde en tiebreakers als `groep_klassement()`: zonder deterministische volgorde kan één lid op de
      -- vijf staan en een ander met dezelfde stand niet.
      row_number() over (partition by st.gid order by st.punten desc, st.naam asc, st.uid asc)             as volgnr,
      count(*) over (partition by st.gid)                                                                 as ledental
    from standen st
  )
  select
    gr.gid, gr.gnaam, gr.uid, gr.naam, gr.punten, gr.positie, gr.ledental, gr.aantal_groepen, gr.sinds
  from gerangschikt gr
  where gr.volgnr <= 5 or gr.uid = auth.uid()
  order by gr.sinds asc, gr.gid asc, gr.volgnr asc;
$function$;

revoke all on function public.mijn_klassementen(integer, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.mijn_klassementen(integer, timestamptz, uuid) to authenticated;

comment on function public.mijn_klassementen(integer, timestamptz, uuid) is
  'Alle klassementen van de aanroeper in één verzoek (A57b, QS8-666): per groep met een klassement de bovenste vijf plus de eigen plek, '
  'gepagineerd op groepen met een cursor op (joined_at, group_id) van de aanroeper (QS8-869). cursor_at is de eigen joined_at, nooit die '
  'van een ander lid. Dezelfde poort als groep_klassement() plus een toets op automatisch gevormde groepen; nul rijen voor een '
  'niet-lid, een gearchiveerde groep, een uitgezet klassement, een teamgroep. Geen delta en geen datum over punten.';
