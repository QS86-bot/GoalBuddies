-- 0421_stilte_in_de_heldenlijst_alleen_met_ja_van_het_lid.sql — `groep_helden()` toont `stilte` alleen nog van een lid
-- dat ja zei op "meer laten zien". QS8-989.
--
-- ⚠️ Voorlopig nummer voor ronde 2 van E2 (op sein van Orchestrator B, 23-12-2026; 0419 en 0420 zijn van QS8-1027 en
--    QS8-1028). Leunt op 0370 (`lid_deelt_met_groep()`, batch #1055). BATCH-R2 merget en hernummert.
--
-- ROLLBACK-PAD:
--   create or replace function public.groep_helden(uuid, integer, integer) … met het lichaam van 0321, dus zonder de
--   kolom `deelt` in de CTE `leden` en zonder `and (a.trigger = 'mijlpaal' or l.deelt)` in de CTE `laatste`
--   (en zonder de join op `leden`).
--
-- laat bewust vallen: select m.user_id as user_id, p.display_name as display_name
--   (dezelfde regel staat er nog, met een komma erachter: de kolom `deelt` komt erbij.)
--   ⚠️ Dat zet "stilte" weer open voor elk lid van een open groep, ook zonder ja. Alleen met een besluit erbij.
--
-- ⚠️ Raakt geen rij en geen kolom: één `create or replace` met dezelfde handtekening, dus de grant van 0268 blijft.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Besluit Quinten 22-12-2026 (QS8-989, via MC bij Orchestrator B). B81 vond het tijdens QS8-969: na die reparatie
-- zegt de weekweergave van een lid zonder ja niet meer "nog niets gedaan", maar de heldenlijst zei het nog wel.
-- `stilte` (⇔ lucerna) betekent drie dagen niets, over álle doelen van iemand. Onder A41 mocht een open groep dat
-- zien; onder het besluit van 22-12 (QS8-923, optie (b) van QS8-925) gaat meer zichtbaarheid alleen per lid open,
-- met een ja. De heldenlijst was het oppervlak dat daar nog omheen liep.
--
-- 📏 Gemeten vóór deze migratie (lokale stack, 0418): een lid van een open groep zonder rij in `groep_toestemming`
--    met één `stilte`-verschijning van vandaag staat in `groep_helden()` van een groepsgenoot, met `trigger = 'stilte'`.
--    De toets staat in `tests/rls/stilte-in-de-heldenlijst.test.ts`.
--
-- ---------------------------------------------------------------------------
-- De vorm, en waarom het filter vóór `distinct on` staat
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **Het filter staat in de CTE `laatste`, vóór de keuze van de nieuwste rij, en niet erna.** Erna zou een lid
--    zonder ja wiens nieuwste verschijning `stilte` is, uit de lijst verdwijnen. Dat is zelf het signaal: `mijlpaal`
--    wordt bij élke weekafsluiting geschreven (0279), dus een lid dat er niet staat terwijl zijn groepsgenoten wél
--    staan, heeft "de laatste tijd stilte". Zo is dat de tweede vraag van domeinregel 7 — af te leiden met één
--    verzoek. Met het filter ervóór ziet de groep van een lid zonder ja alleen zijn mijlpalen, en de nieuwste daarvan:
--    of er daarna nog stilte kwam, is niet uit de rij te halen. `totaal` telt dan ook alleen wat er staat.
--
-- ⚠️ **Geen uitzondering voor jezelf.** De heldenlijst is wat de groep van je ziet; wie zichzelf er met `stilte` ziet
--    staan terwijl de groep dat niet ziet, leest een belofte die niet waar is. Je eigen verschijningen lees je via
--    `hero_appearances` (eigenaar-only, 0264).
--
-- ⚠️ **`lid_deelt_met_groep()` brengt zijn eigen grenzen mee, en die zijn hier bedoeld:** geen organisatie, niet
--    automatisch, nooit vindbaar geweest, actief lid, geen blokkade tussen kijker en lid. Een open groep die ooit
--    vindbaar was, toont daardoor van níémand nog `stilte` — groepen van onbekenden blijven beschermd (domeinregel 7).
--    De teamtoets van 0321 blijft er los naast staan: een teamgroep heeft helemaal geen heldenlijst.
--
-- ⚠️ **Intrekken werkt vanaf de volgende lezing**, zoals bij elk oppervlak van 0370. Er wordt niets gekopieerd.
-- ---------------------------------------------------------------------------

begin;

create or replace function public.groep_helden(p_group_id uuid, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
 RETURNS TABLE(user_id uuid, display_name text, hero_key text, trigger text, totaal bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with leden as (
    select m.user_id as user_id, p.display_name as display_name,
           -- QS8-989: één keer per lid en niet per verschijning. De helper is `security definer` en wordt dus niet
           -- ingeplakt; per rij in `laatste` zou hij `groep_deelleden()` voor elke verschijning opnieuw draaien.
           public.lid_deelt_met_groep(p_group_id, m.user_id) as deelt
    from group_members m
    join profiles p on p.id = m.user_id
    where m.group_id = p_group_id
      and m.status <> 'inactive'
  ),
  laatste as (
    select distinct on (a.user_id)
      a.user_id  as user_id,
      a.hero_key as hero_key,
      a.trigger  as trigger
    from hero_appearances a
    join leden l on l.user_id = a.user_id
    where a.user_id in (select l.user_id from leden l)
      and a.trigger = any (array['mijlpaal', 'stilte'])
      -- QS8-989: `stilte` alleen van een lid dat ja zei. Vóór `distinct on`, zie de kop: erna verraadt het
      -- wegvallen van een lid dat zijn nieuwste verschijning `stilte` was.
      and (a.trigger = 'mijlpaal' or l.deelt)
      and a.shown_at >= date_trunc('day', now(), 'UTC') - interval '7 days'
    order by a.user_id, a.shown_at desc, a.id desc
  ),
  samen as (
    select
      l.user_id                    as user_id,
      l.display_name               as display_name,
      h.hero_key                   as hero_key,
      h.trigger                    as trigger,
      -- ⚠️ Het aantal léden met een zichtbare verschijning, en niet het aantal
      --    leden van de groep. De paginering telt wat er in deze lijst staat;
      --    dat tweede getal staat in `groep_klassement()` en hoort daar.
      count(*) over ()             as totaal
    from leden l
    join laatste h on h.user_id = l.user_id
  )
  select s.user_id, s.display_name, s.hero_key, s.trigger, s.totaal
  from samen s
  where lid_van_open_groep(p_group_id)
    -- QS8-661 (review H3): geen helden in een teamgroep, ook niet in een open.
    -- `stilte` meet over álle doelen van iemand, ook privédoelen, en tegenover
    -- collega's is dat tegenslag per persoon (domeinregel 7, besluit 21). Dicht
    -- tot Quinten anders besluit; een eigen voorwaarde, zoals bij het klassement.
    and not exists (select 1 from groups gr
                     where gr.id = p_group_id and gr.organization_id is not null)
  -- ⚠️ Op naam en niet op tijd. Een sortering op `shown_at` geeft het tijdstip
  --    niet prijs maar wél de volgorde, en dat is "wie miste het laatst iets" —
  --    een kolom die met opzet niet in de handtekening staat, alsnog afleidbaar
  --    uit de rijvolgorde. `user_id` erachter houdt de paginering deterministisch
  --    bij gelijke namen, zelfde reden als in `groep_klassement()`.
  order by s.display_name asc, s.user_id asc
  limit greatest(0, least(coalesce(p_limit, 20), 50))
  offset greatest(0, coalesce(p_offset, 0));
$function$;

commit;
