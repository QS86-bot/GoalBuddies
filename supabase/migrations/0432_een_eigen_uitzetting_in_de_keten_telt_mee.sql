-- 0432_een_eigen_uitzetting_in_de_keten_telt_mee.sql — het vervolg van 0428 (QS8-1027): de stempel kijkt per open
-- voltooiing of de eigenaar de laatste stem wegnam die nog kon komen, en een eigen uitzetting in de keten telt mee
-- (besluit Quinten 23-12-2026, "ja, meetellen"; security-review ronde 8 en de herreview verwerkt).
--
-- ⚠️ Batch van ronde 3. B175 schreef dit als bewerking van 0419 op #1064, en dat is in ronde 2 als 0428 op `main`
--    geland. Een gelande migratie bewerk je niet: speelt productie 0428 af vóór deze, dan ging de bewerking verloren.
--    Daarom staat hier het hele lichaam van de nieuwe 0428 nog eens, als eigen migratie. Alles is
--    `create or replace`, of `drop … if exists` vóór een signatuurwijziging, dus dit speelt af op 0428 zoals hij is.
--    `drempel_haalbaar()` krijgt een vijfde argument met `default false`; de aanroep met vier in 0431 (QS8-1053)
--    blijft werken.
--
-- ROLLBACK-PAD (geen gegevens): speel de functies, comments, revokes en triggers van 0428 opnieuw af, en daarna
--   drop function if exists public.drempel_haalbaar(uuid, uuid, uuid, uuid, boolean);
--   drop trigger if exists group_members_uitzetting_in_de_keten on public.group_members;
--   drop trigger if exists groups_uitzetting_in_de_keten on public.groups;
--   drop function if exists public.noteer_uitzetting_in_de_keten();
--   drop function if exists public.uitzetting_in_de_keten(uuid, uuid);
--   drop function if exists public.stempel_dekt_week(uuid);
--   ⚠️ Speel 0428 opnieuw af vóór die drops: 0428 maakt `drempel_haalbaar()` met vier argumenten, en 0431 roept hem aan.
--
-- Het rollback-pad van het origineel, voor de volledigheid (dat zet ook 0428 terug):
-- ROLLBACK-PAD (geen gegevens; alleen functielichamen en één helper):
--   `noteer_ontkoppeling()`, `noteer_beoordelaar_weg_groep()` en `noteer_beoordelaar_weg_lid()` met de lichamen
--   uit 0394, `bevries_goedkeuringsdrempel()` met het lichaam uit 0111, en `groep_had_beoordelaar(uuid, uuid)`
--   opnieuw zoals in 0394 (met zijn comment en revoke); daarna
--   drop function if exists public.beoordelaar_valt_weg(uuid, uuid, uuid, uuid);
--   drop function if exists public.drempel_haalbaar(uuid, uuid, uuid, uuid, boolean);
--   drop trigger if exists group_members_uitzetting_in_de_keten on public.group_members;
--   drop trigger if exists groups_uitzetting_in_de_keten on public.groups;
--   drop function if exists public.noteer_uitzetting_in_de_keten();
--   drop function if exists public.uitzetting_in_de_keten(uuid, uuid);
--   drop function if exists public.stempel_dekt_week(uuid);
--   Signaturen, triggers en grants blijven gelijk. Stempels die deze migratie al zette, blijven staan
--   (`goals.beoordelaar_weggehaald_op` wordt nooit gewist, zie de Laag-rij van 23-12 in docs/ENGINEER-REVIEW.md).
--   ⚠️ Dat zet het quorumgat terug: de week keurt na zeven dagen goed met te weinig stemmen, +2, en opnieuw
--      indienen laat de drempel weer zakken naar wie er na het eruit zetten over is.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten door de security-review van 0394 (QS8-1021) op de lokale stack, en nagemeten in
--    tests/rls/quorumgat.test.ts op 0418: quorum 2, B2 keurt goed (1 van 2), de eigenaar zet B1 eruit met
--    `verwijder_lid()`. `heeft_nog_beoordelaar()` ziet B2 nog, dus geen stempel; `vastgelopen_goedkeuringen()`
--    geeft `geen_beoordelaar` met `beurt_bij_eigenaar = false`, en na zeven dagen is de week `approved`, +2,
--    met één van de twee stemmen. Hetzelfde via ontkoppelen en archiveren zodra een tweede groep alleen nog
--    een buddy heeft die al stemde.
--
--    Productie (alleen gelezen, 23-12-2026): 3 groepen, alle drie `approval_rule = 'any'`. Er valt niets te
--    herstellen.
--
-- ⚠️ **Besluit van Quinten, 23-12-2026:** eerst 4a (een eigen issue, de vorm *per open voltooiing*; 0394 blijft
--    zoals hij is, het slot van 0394 blijft), daarna **optie (a)** op de bevinding van de security-review
--    (reactie op QS8-1027, grens 1): *een week krijgt een stempel zodra het uit de groep zetten van een buddy de
--    bevroren drempel onbereikbaar maakt. De eigenaar moet dan opnieuw indienen.* Beide routes dicht, wat de
--    volgorde ook is: de termijn met te weinig stemmen, en opnieuw indienen waardoor de drempel zakt (0111).
--    *Een eerlijke eigenaar die iemand verwijdert die nooit reageert, moet ook opnieuw indienen; dat is bewust.*
--
-- 📏 De bevinding van de review, nagemeten met echte JWT's: quorum 2, de eigenaar zet B1 eruit **vóór** iemand
--    stemt. Een eerste vorm van 0432 vroeg "kan er nog iemand stemmen" en zag B2: geen stempel. B2 keurt goed,
--    1 van 2, en na zeven dagen `approved`, +2. En: B1 eruit, opnieuw indienen, en `bevries_goedkeuringsdrempel()`
--    bevroor `least(2, 1) = 1` — B2 keurt goed en de week is meteen `approved`, zonder termijn.
--
-- ---------------------------------------------------------------------------
-- De vorm
-- ---------------------------------------------------------------------------
--
-- De drie triggers zijn AFTER-triggers (0110, 0147): wat ze lezen is de toestand ná de handeling. De toestand
-- ervóór is die erna plus wat de handeling weghaalde: de actieve leden van één groep (ontkoppelen, archiveren),
-- of één lid (eruit zetten). Een stempel komt er als de handeling iets van "kan nog" naar "kan niet meer" zet:
--
--   1. het doel in het algemeen: er was een actieve buddy en er is er geen meer. Dat is exact 0394, en het dekt
--      de week die je pas ná de handeling indient.
--   2. een open voltooiing (`superseded_by is null`, week `pending`): de bevroren drempel is erna in geen enkele
--      gekoppelde actieve groep meer te halen (`drempel_haalbaar()`), en de handeling nam iets weg dat nog kon:
--      ervóór was hij nog te halen, óf wie wegviel kon voor deze week nog stemmen of reageren (zie "wie nog kan").
--      Die tweede helft is besluit Quinten 23-12, vraag 1 = (b): 📏 de security-review (ronde 3) mat quorum 3,
--      B3 vertrekt zelf, B1 vraagt toelichting, de eigenaar zet B1 eruit, en zonder stempel keurde de termijn
--      de week goed met één stem van de drie.
--
-- **Te halen** is: `gedaan + wie nog kan >= nodig`, per groep, met `gedaan` en `nodig` precies zoals
-- `bevestigingsstand()` ze telt (de bevroren `approvals_required`). **Wie nog kan** is een actief lid, niet de
-- eigenaar, dat
--
--   a. voor deze voltooiing nog niet gestemd heeft, of
--   b. om toelichting vroeg of een goedkeuring introk: dat lid kan na `dien_opnieuw_in()` opnieuw stemmen, en
--      dat is de tweede helft van `beurt_bij_eigenaar` in `vastgelopen_goedkeuringen()`.
--
-- ⚠️ **(b) is een aanname** (gemeld in de PR en het beslisdocument). Zonder (b) stempelt een `any`-groep een
--    eerlijke eigenaar (B2 vraagt toelichting, de eigenaar zet B1 eruit: "niemand kan nog"), en blijft quorum 2
--    met een B1 die toelichting vroeg open (B1 eruit: "het was al niet te halen", dus geen stempel, en na zeven
--    dagen `approved`). Met (b) raakt de stempel geen `any`-groep waar nog een buddy over is, en op productie
--    bestaan alleen `any`-groepen.
--
-- ⚠️ **Wat dit niet is.** Een stem van iemand die eruit gezet is, blijft tellen: `bevestigingsstand()` telt
--    goedkeuringen zonder naar het lidmaatschap te kijken, dus een buddy die al goedkeurde eruit zetten maakt de
--    drempel niet onbereikbaar. Pad 3 van domeinregel 11 blijft: een buddy die zelf vertrekt zet geen stempel, en
--    wie een buddy eruit zet die niets meer kon doen (hij keurde al goed), ook niet.
--
-- ⚠️ **Een nieuwkomer telt niet als "kon nog" in de toestand ervóór** (security-review ronde 4 en 5). Wie na de
--    indiening toetrad die de drempel bevroor (de open voltooiing zelf; voor de ondergrens de laatste eerdere
--    indiening van de week), bepaalde die drempel niet. 📏 Ronde 5 mat dat "de eerste indiening van de week" te ruim
--    was: B2 trad toe na C1, opnieuw indienen bevroor C2 op 2, en B2 eruit zetten gaf geen stempel en +2.
--    ⚠️ En een nieuwkomer maskeert geen eerdere uitzetting (ronde 6): ervóór telt ook wie de eigenaar eerder zelf
--    eruit zette en er bij de indiening al was. Anders: N treedt toe, B1 eruit (N kan nog), N eruit (N is nieuw).
--    ⚠️⚠️ **Besluit Quinten 23-12-2026, "ja, meetellen"** (na ronde 7): zo'n spook telt in élke gekoppelde groep en
--    bij élke handeling, mits de eigenaar hem eruit zette ná de eerste indiening van de week. Zat er zo'n uitzetting
--    in de keten en is de drempel daarna nergens te halen, dan volgt een stempel, ook als een ander daarna zelf
--    vertrok (`noteer_uitzetting_in_de_keten()`) of de maskering over twee groepen liep. De inperking van ronde 7
--    (alleen de groep van de handeling) is daarmee vervallen: een lege groep ontkoppelen na zo'n uitzetting is nu
--    óók een stempel, en dat is gekozen. 📏 Gemeten: quorum 2, B2 keurt goed, B1
--    vertrekt zelf (pad 3), een vreemde S treedt toe en stemt nooit, de eigenaar zet S eruit, en zonder deze grens
--    kwam er een stempel en een ondergrens van 2: de eigenaar zat voorgoed vast. Erna telt een nieuwkomer wél,
--    want hij kán stemmen. `joined_at` gaat bij opnieuw toelaten niet mee; zo iemand telt als "was er al", en dat
--    is de strenge kant.
--
-- ⚠️ `groep_demping` telt niet mee, net als in `vastgelopen_goedkeuringen()`: dempen is een voorkeur voor
--    meldingen, het neemt niemand de keuring af.
--
-- **De tweede route: opnieuw indienen.** `bevries_goedkeuringsdrempel()` bevriest bij elke indiening per groep
-- minstens de hoogste drempel die eerder voor dezelfde week bevroren is, zolang de groep niet écht kleiner werd. Een
-- lid dat eruit gezet is (`inactive`) telt voor die ondergrens mee, een lid dat uit zichzelf vertrok (de rij is weg)
-- niet. Zo zakt de drempel niet door een eruit gezette buddy, en wel als een buddy zelf gaat. Alleen een uitzetting
-- door de eigenaar zelf telt (de laatste `member_removed` in `group_events`): zette een andere beheerder iemand
-- eruit, dan is de groep voor de eigenaar echt kleiner (security-review ronde 3).
--
-- ⚠️ **"Dezelfde week" is het venster van `vastgelopen_goedkeuringen()`**: zelfde doel, cyclus binnen zeven dagen.
--    Niet alleen de keten van `superseded_by`: 📏 de security-review (ronde 2, K2) mat dat een kopie van het weekdoel
--    in dezelfde week (0394, A) vers bevroor op 1, en B2 keurde hem meteen goed, +2.
--
-- ⚠️ **En opnieuw indienen kan zelf een stempel zetten** (ronde 2, K1). 📏 Quorum 2: B1 keurt goed, de eigenaar zet
--    B1 eruit (zijn stem telt nog: geen stempel), dient opnieuw in (de stem vervalt), B2 keurt goed, en na zeven
--    dagen `approved`, +2. Houdt de ondergrens de drempel hoger dan de groep van nu vraagt, en is hij daardoor nergens
--    meer te halen (`drempel_haalbaar()`), dan stempelt de trigger, alleen als de eigenaar het zelf doet.
--
-- ⚠️ **Gevolg, bewust (besluit (a)):** een eerlijke eigenaar die in een quorum-2-groep een no-show eruit zet en
--    één buddy overhoudt, krijgt een stempel, en opnieuw indienen alleen helpt hem niet: de drempel blijft 2. Wat
--    wel helpt is een buddy erbij, of de goedkeuringsregel van de groep aanpassen en dan opnieuw indienen. Beide
--    zijn zichtbaar voor de groep.
--
-- De vraag per doel en de vraag per groep van 0394 gaan op in `beoordelaar_valt_weg()`; hun regels en het
-- commentaar dat ze uitlegde, vallen bewust weg uit de drie triggerlichamen (registerdrift):
--
-- laat bewust vallen: and groep_had_beoordelaar(old.group_id, owner_id)
-- laat bewust vallen: and not heeft_nog_beoordelaar(id, owner_id)
-- laat bewust vallen: and groep_had_beoordelaar(new.id, g.owner_id)
-- laat bewust vallen: and not heeft_nog_beoordelaar(g.id, g.owner_id);
-- laat bewust vallen: -- ⚠️ Alleen als de eigenaar het zelf doet, er vóór het ontkoppelen in déze
-- laat bewust vallen: -- groep nog een actieve buddy was (0394, B), en er daarna niemand meer
-- laat bewust vallen: -- over is (0147, sectie 2a). Vertrok de buddy al uit zichzelf, dan nam
-- laat bewust vallen: -- de eigenaar niemand weg en loopt de termijn zoals pad 3 bedoelt.
-- laat bewust vallen: -- ⚠️ 0394, B: een groep zonder actieve buddy archiveren neemt niemand weg.
-- laat bewust vallen: -- ⚠️ Zie sectie 2a: een tweede groep met actieve leden houdt het doel
-- laat bewust vallen: -- beoordeelbaar, en dan viel er niets weg.
-- Uit bevries_goedkeuringsdrempel() bewust weg in de derde review van "ja, meetellen" (M1-M3, 018a4d11):
-- laat bewust vallen: or m.joined_at <= (
-- laat bewust vallen: -- een nieuwkomer die er bij geen enkele eerdere indiening van deze week was, bepaalde de drempel
-- laat bewust vallen: -- niet (security-review ronde 4) en telt na een uitzetting niet mee in de ondergrens. de laatste
-- laat bewust vallen: -- eerdere indiening telt, niet de eerste (ronde 5): wie vóór een opnieuw indienen toetrad, verhoogde
-- laat bewust vallen: -- die drempel wél.
-- laat bewust vallen: select max(e2.submitted_at)
-- laat bewust vallen: select e.actor_id
-- laat bewust vallen: order by e.created_at desc
-- laat bewust vallen: limit 1
-- laat bewust vallen: ) = eigenaar
--
-- Uitleg en ijking:
-- docs/decisions/2026-12-23-de-stempel-kijkt-per-open-week.md
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Is de bevroren drempel van deze voltooiing nog te halen?
-- ---------------------------------------------------------------------------
--
-- Zonder `p_groep` de toestand zoals hij is. Met `p_groep` de toestand ervóór: die groep telt mee alsof hij nog
-- gekoppeld en actief is (ontkoppelen en archiveren hebben dat net veranderd), en met `p_lid` telt dat lid mee
-- als actief lid van die groep (eruit zetten heeft hem net op `inactive` gezet).

-- ⚠️ Een vijfde argument sinds het besluit van Quinten van 23-12 ("ja, meetellen"), met een standaard, zodat elke
--    aanroep met vier argumenten blijft werken. De oude handtekening gaat eerst weg: anders zijn er twee functies en
--    is een aanroep met vier argumenten dubbelzinnig.
drop function if exists public.drempel_haalbaar(uuid, uuid, uuid, uuid);
-- ⚠️ Een vorm met zes argumenten bestond kort op deze tak en is nooit uitgerold; de drop houdt een lokale stack schoon.
drop function if exists public.drempel_haalbaar(uuid, uuid, uuid, uuid, boolean, timestamptz);

create or replace function public.drempel_haalbaar(
  p_completion_id uuid,
  p_owner         uuid,
  p_groep         uuid,
  p_lid           uuid,
  p_spoken        boolean default false
)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  -- De indiening die deze drempel bevroor: de voltooiing zelf (security-review ronde 5; niet de eerste van de week,
  -- want na opnieuw indienen bepaalde wie er tussendoor bij kwam de drempel wél).
  with eerste as (
    select c.submitted_at as op
    from completions c
    where c.id = p_completion_id
  ),
  -- Elke indiening in het weekvenster. ⚠️ Herreview ronde 9 (M1): een spook moet lid geweest zijn bij een indiening
  --    in dit venster, en ná die indiening eruit gezet zijn. 📏 Met alleen "toegetreden vóór deze indiening" en
  --    "eruit gezet na de eerste" telde een vreemde die tussen twee indieningen kwam en ging als spook, en zette het
  --    opnieuw indienen een eerlijke eigenaar voorgoed vast. Dat was de regressie van ronde 4 en 5 opnieuw.
  venster as (
    select e.submitted_at as op
    from completions  c
    join weekly_goals w  on w.id = c.weekly_goal_id
    join weekly_goals we on we.goal_id = w.goal_id
                        and we.cycle_start_date > w.cycle_start_date - 7
                        and we.cycle_start_date < w.cycle_start_date + 7
    join completions  e  on e.weekly_goal_id = we.id
    where c.id = p_completion_id
      and e.submitted_at is not null
  ),
  -- De groepen waarin een spook kan zitten: elke groep die nu gekoppeld is (ook gearchiveerd of slapend), en elke
  -- groep die bij deze indiening een bevroren drempel kreeg. ⚠️ Security-review ronde 8 (M1) mat dat de eigenaar
  -- anders de groep van het spook ontkoppelt of archiveert terwijl een tweede groep de week openhoudt, en dat de
  -- uitzetting dan uit de keten valt: +2 met nul stemmen. Zo'n groep telt hieronder alleen mee als er een spook in zit.
  kring as (
    select l.group_id
    from completions      c
    join weekly_goals     w on w.id = c.weekly_goal_id
    join goal_group_links l on l.goal_id = w.goal_id
    where p_spoken and c.id = p_completion_id
    union
    -- ⚠️ De regels van élke indiening in het weekvenster, niet alleen van deze: herreview ronde 8 (M1') mat dat
    --    opnieuw indienen na het ontkoppelen anders de groep van het spook uit de kring haalde (+2, nul stemmen).
    select r.group_id
    from completions  c
    join weekly_goals w  on w.id = c.weekly_goal_id
    join weekly_goals we on we.goal_id = w.goal_id
                        and we.cycle_start_date > w.cycle_start_date - 7
                        and we.cycle_start_date < w.cycle_start_date + 7
    join completions  e  on e.weekly_goal_id = we.id
    join completion_approval_rules r on r.completion_id = e.id
    where p_spoken and c.id = p_completion_id
  ),
  -- ⚠️⚠️ **Besluit Quinten 23-12-2026, "ja, meetellen"** (na security-review ronde 7; vervangt de ronde-6- en
  --    ronde-7-tak). Met `p_spoken` telt ook elk lid dat de eigenaar zelf eruit zette ná de eerste indiening van
  --    deze week en dat er bij deze indiening al was, in élke gekoppelde groep. Zat er zo'n uitzetting in de keten
  --    en is de drempel daarna nergens te halen, dan is dat een stempel: ook als een ander daarna zelf vertrok, en
  --    ook bij maskering over twee groepen. Wie zelf vertrok heeft geen rij meer en telt nooit. `kan_nog` filtert
  --    daarna op wie nog kon stemmen of reageren.
  spoken as (
    select m.group_id, m.user_id
    from group_members m
    where p_spoken
      and m.group_id in (select k.group_id from kring k)
      and m.status   = 'inactive'
      and m.user_id <> p_owner
      and exists (
        select 1
        from group_events e
        where e.group_id   = m.group_id
          and e.subject_id = m.user_id
          and e.event_type = 'member_removed'
          and e.actor_id   = p_owner
          and exists (select 1 from venster v where m.joined_at <= v.op and v.op < e.created_at)
          and e.created_at = (
            select max(e2.created_at) from group_events e2
            where e2.group_id = m.group_id and e2.subject_id = m.user_id and e2.event_type = 'member_removed'
          )
      )
  ),
  groepen as (
    select l.group_id
    from completions      c
    join weekly_goals     w  on w.id = c.weekly_goal_id
    join goal_group_links l  on l.goal_id = w.goal_id
    join groups           gr on gr.id = l.group_id
    where c.id = p_completion_id
      and gr.status = 'active'
    union
    select p_groep where p_groep is not null
    union
    select distinct s.group_id from spoken s
  ),
  -- ⚠️ In de toestand ervóór (met `p_groep`) telt uit die groep alleen wie er bij deze indiening al was
  --    (security-review ronde 4). Een nieuwkomer bepaalde de bevroren drempel niet; hem eruit zetten mag een week
  --    die zonder hem al niet te halen was niet voorgoed laten hangen. Erna (zonder `p_groep`) telt iedereen die
  --    nu actief is, ook een nieuwkomer: die kán stemmen.
  kandidaten as (
    select m.group_id, m.user_id, false as spook
    from group_members m
    join groepen g on g.group_id = m.group_id
    where m.status   = 'active'
      and m.user_id <> p_owner
      and (p_groep is null or m.group_id <> p_groep or m.joined_at <= (select op from eerste))
    union
    select m.group_id, m.user_id, false
    from group_members m
    where p_groep is not null and p_lid is not null and p_lid <> p_owner
      and m.group_id = p_groep
      and m.user_id  = p_lid
      and m.joined_at <= (select op from eerste)
    union
    select s.group_id, s.user_id, true from spoken s
  ),
  -- (a) nog niet gestemd, of (b) om toelichting gevraagd of ingetrokken: kan (na opnieuw indienen) nog stemmen.
  kan_nog as (
    select k.group_id,
           count(*)::int                                as n,
           (count(*) filter (where not k.spook))::int   as n_zonder
    from kandidaten k
    where not exists (
            select 1 from completion_approvals a
            where a.completion_id = p_completion_id and a.approver_id = k.user_id
          )
       or exists (
            select 1 from completion_approvals a
            where a.completion_id = p_completion_id and a.approver_id = k.user_id
              and (a.status = 'more_info'
                   or exists (select 1 from approval_withdrawals x where x.approval_id = a.id))
          )
    group by k.group_id
  ),
  per_groep as (
    select
      (select count(*)::int
         from completion_approvals a
        where a.completion_id = p_completion_id
          and a.group_id      = g.group_id
          and a.status        = 'approved'
          and not exists (select 1 from approval_withdrawals x where x.approval_id = a.id)) as gedaan,
      coalesce(k.n, 0)        as kan_nog,
      coalesce(k.n_zonder, 0) as kan_nog_zonder_spoken,
      coalesce(
        (select r.approvals_required
           from completion_approval_rules r
          where r.completion_id = p_completion_id
            and r.group_id      = g.group_id),
        -- ⚠️ Met `p_spoken`, voor een groep zonder regel voor déze indiening (ontkoppeld vóór het opnieuw indienen):
        --    de hoogste bevroren regel van de week. 📏 Herreview ronde 8 (M1'): anders gold `vereiste_goedkeuringen()`
        --    met alleen wie er over is (1 in plaats van 2), leek de groep zonder het spook haalbaar, en was het spook
        --    geen oorzaak meer.
        (select max(r.approvals_required)::int
           from completions  c
           join weekly_goals w  on w.id = c.weekly_goal_id
           join weekly_goals we on we.goal_id = w.goal_id
                               and we.cycle_start_date > w.cycle_start_date - 7
                               and we.cycle_start_date < w.cycle_start_date + 7
           join completions  e  on e.weekly_goal_id = we.id
           join completion_approval_rules r on r.completion_id = e.id
          where p_spoken
            and c.id       = p_completion_id
            and r.group_id = g.group_id),
        vereiste_goedkeuringen(g.group_id, p_owner),
        1
      ) as nodig
    from groepen g
    left join kan_nog k on k.group_id = g.group_id
  )
  -- ⚠️ Met `p_spoken`: het spook moet de oorzaak zijn. Herreview ronde 8 (R1) mat dat een groep die alleen via een
  --    spook meetelt, anders met al haar actieve leden terugkwam: een overbodige uitzetting (G bleef haalbaar via B2)
  --    gevolgd door G ontkoppelen zette een eerlijke eigenaar vast. Dus: te halen mét de spoken, en met dezelfde
  --    groepen zónder de spoken nergens.
  select
    exists (select 1 from per_groep p where p.gedaan + p.kan_nog >= p.nodig)
    and not (p_spoken and exists (select 1 from per_groep p where p.gedaan + p.kan_nog_zonder_spoken >= p.nodig))
$$;

comment on function public.drempel_haalbaar(uuid, uuid, uuid, uuid, boolean) is
  'Is de bevroren drempel van deze voltooiing in een gekoppelde actieve groep nog te halen: gedaan plus wie nog '
  'kan stemmen (niet gestemd, of om toelichting gevraagd) tegen approvals_required. Met p_groep/p_lid de toestand '
  'vóór de handeling; met p_spoken: alleen te halen dankzij wie de eigenaar in deze week zelf eruit zette (0432, QS8-1027).';

revoke all on function public.drempel_haalbaar(uuid, uuid, uuid, uuid, boolean) from public, anon, authenticated;

-- Dekt de stempel deze open voltooiing al? Dezelfde toets als `beurt_bij_eigenaar` in `vastgelopen_goedkeuringen()`.
-- Herreview ronde 8 (M2 en M2'): een week die al gedekt is, zit al vast. Een nieuwe stempel voor zo'n week voegt
-- niets toe en neemt latere weken mee, want de stempel geldt per doel.
create or replace function public.stempel_dekt_week(p_completion_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select coalesce((
    select g.beoordelaar_weggehaald_op > (
             select min(e.submitted_at)
             from completions  e
             join weekly_goals we on we.id = e.weekly_goal_id
             where we.goal_id = w.goal_id
               and we.cycle_start_date > w.cycle_start_date - 7
               and we.cycle_start_date < w.cycle_start_date + 7
           ) - interval '7 days'
    from completions  c
    join weekly_goals w on w.id = c.weekly_goal_id
    join goals        g on g.id = w.goal_id
    where c.id = p_completion_id
  ), false);
$$;

comment on function public.stempel_dekt_week(uuid) is
  'Valt de stempel van het doel in het venster van deze voltooiing (de toets van vastgelopen_goedkeuringen())? '
  '(0432, QS8-1027, herreview ronde 8.)';

revoke all on function public.stempel_dekt_week(uuid) from public, anon, authenticated;

create or replace function public.beoordelaar_valt_weg(
  p_goal_id uuid,
  p_owner   uuid,
  p_groep   uuid,
  p_lid     uuid
)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  -- Wat de handeling weghaalde. Met `p_lid` één lid (na een DELETE staat zijn rij er niet meer, dus hij komt als
  -- parameter); zonder de actieve leden van `p_groep`. De groepsstatus toetst elke trigger zelf.
  with weg as (
    select m.user_id
    from group_members m
    where p_lid is null
      and m.group_id = p_groep
      and m.status   = 'active'
      and m.user_id <> p_owner
    union
    select p_lid
    where p_lid is not null
      and p_lid <> p_owner
  ),
  open_weken as (
    select c.id
    from completions  c
    join weekly_goals w on w.id = c.weekly_goal_id
    where w.goal_id = p_goal_id
      and c.superseded_by is null
      and w.status = 'pending'
  )
  select
    -- 1. Het doel in het algemeen (0394).
    (exists (select 1 from weg) and not heeft_nog_beoordelaar(p_goal_id, p_owner))
    -- 2. Per open voltooiing: erna is de bevroren drempel nergens meer te halen, en de handeling nam iets weg dat
    --    nog kon. Dat is: ervóór was hij nog te halen, óf wie wegviel kon voor deze week nog stemmen of reageren
    --    (besluit Quinten 23-12, vraag 1 = (b), security-review ronde 3: na een vrijwillig vertrek was de drempel
    --    al niet te halen, en dan zette de eigenaar zonder stempel een buddy eruit die om toelichting vroeg).
    or exists (
      select 1
      from open_weken c
      where not drempel_haalbaar(c.id, p_owner, null, null)
        and (
          drempel_haalbaar(c.id, p_owner, p_groep, p_lid)
          -- Besluit "ja, meetellen": met de eerdere eigen uitzettingen (en wie nu wegvalt) was hij te halen.
          or (drempel_haalbaar(c.id, p_owner, p_groep, p_lid, true) and not stempel_dekt_week(c.id))
          or exists (
            select 1
            from weg u
            -- ⚠️ Alleen wie er bij deze indiening al was (security-review ronde 4 en 5): een nieuwkomer
            --    bepaalde de bevroren drempel niet, en hem eruit zetten mag een week die al niet te halen was niet
            --    voorgoed laten hangen. Anders kan een vreemde in een vindbare groep een eigenaar zo vastzetten.
            join group_members gm on gm.group_id = p_groep and gm.user_id = u.user_id
            where gm.joined_at <= (select cc.submitted_at from completions cc where cc.id = c.id)
              and (not exists (
                    select 1 from completion_approvals a
                    where a.completion_id = c.id and a.approver_id = u.user_id
                  )
               or exists (
                    select 1 from completion_approvals a
                    where a.completion_id = c.id and a.approver_id = u.user_id
                      and (a.status = 'more_info'
                           or exists (select 1 from approval_withdrawals x where x.approval_id = a.id))
                  ))
          )
        )
    );
$$;

comment on function public.beoordelaar_valt_weg(uuid, uuid, uuid, uuid) is
  'Maakte deze handeling het doel onbeoordeelbaar, of de bevroren drempel van een open voltooiing onbereikbaar? '
  'Ervoor = erna plus p_lid (of de actieve leden van p_groep); zie drempel_haalbaar() (0432, QS8-1027 (a)).';

revoke all on function public.beoordelaar_valt_weg(uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- De drie stempeltriggers, overgenomen uit 0394 met alleen de vraag vervangen
-- ---------------------------------------------------------------------------

create or replace function public.noteer_ontkoppeling()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_owner uuid;
begin
  select g.owner_id into v_owner from goals g where g.id = old.goal_id;

  if v_owner is not null and auth.uid() = v_owner then
    perform wacht_op_eigen_beoordelaarshandelingen();
  end if;

  update goals
     set losgekoppeld_op = now(),
         -- ⚠️ Alleen als de eigenaar het zelf doet, uit een actieve groep, en daarmee de laatste wegnam die dit
         --    doel of een open week ervan nog kon beoordelen (0428). Vertrok de buddy al uit zichzelf, of had
         --    iedereen in deze groep al gestemd terwijl er elders nog een stem kan komen, dan nam de eigenaar
         --    niemand weg.
         beoordelaar_weggehaald_op =
           case
             when auth.uid() = owner_id
              and exists (select 1 from groups gr where gr.id = old.group_id and gr.status = 'active')
              and beoordelaar_valt_weg(id, owner_id, old.group_id, null)
               then now()
             else beoordelaar_weggehaald_op
           end
   where id = old.goal_id;

  return old;
end;
$$;

revoke all on function public.noteer_ontkoppeling() from public, anon, authenticated;

create or replace function public.noteer_beoordelaar_weg_groep()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if auth.uid() is null or new.status = 'active' or old.status <> 'active' then
    return new;
  end if;

  perform wacht_op_eigen_beoordelaarshandelingen();

  update goals g
     set beoordelaar_weggehaald_op = now()
   where g.owner_id = auth.uid()
     and exists (select 1 from goal_group_links l
                  where l.goal_id = g.id and l.group_id = new.id)
     -- ⚠️ 0428: de leden van deze groep vallen weg; stempel als dat de laatste waren die dit doel of een open
     --    week ervan nog konden beoordelen.
     and beoordelaar_valt_weg(g.id, g.owner_id, new.id, null);

  return new;
end;
$$;

revoke all on function public.noteer_beoordelaar_weg_groep() from public, anon, authenticated;

create or replace function public.noteer_beoordelaar_weg_lid()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_lid   uuid := coalesce(new.user_id, old.user_id);
  v_groep uuid := coalesce(new.group_id, old.group_id);
begin
  if auth.uid() is null or auth.uid() = v_lid then
    return coalesce(new, old);
  end if;

  -- ⚠️ 0394, B: alleen een lid dat vóór de handeling actief wás, is een buddy die
  --    wegvalt. Een al inactief lid verwijderen neemt niemand weg.
  if old.status <> 'active' or (tg_op = 'UPDATE' and new.status = 'active') then
    return coalesce(new, old);
  end if;

  perform wacht_op_eigen_beoordelaarshandelingen();

  update goals g
     set beoordelaar_weggehaald_op = now()
   where g.owner_id = auth.uid()
     and g.owner_id <> v_lid
     and exists (select 1 from goal_group_links l
                  join groups gr on gr.id = l.group_id
                  where l.goal_id = g.id and l.group_id = v_groep and gr.status = 'active')
     -- ⚠️ 0428: per open week. Een lid dat al stemde eruit zetten terwijl er nog een stem kan komen, neemt
     --    niemand weg; het lid dat nog kon stemmen wel, ook als er een ander lid blijft dat al stemde.
     and beoordelaar_valt_weg(g.id, g.owner_id, v_groep, v_lid);

  return coalesce(new, old);
end;
$$;

revoke all on function public.noteer_beoordelaar_weg_lid() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- De tweede route: opnieuw indienen laat de drempel niet zakken door een eruit gezette buddy
-- ---------------------------------------------------------------------------
--
-- ⚠️ Overgenomen uit 0111 (de enige definitie), met één ondergrens erbij. Bij een gewone indiening verandert er
--    niets. Bij `dien_opnieuw_in()` draagt de nieuwe rij `superseded_by = oud.id` tot de functie hem rechtzet, en
--    dan is de drempel per groep minstens `least(vorige drempel, wat de regel geeft als eruit gezette leden nog
--    meetellen)`. Een lid dat zelf vertrok, heeft geen rij meer en verlaagt de ondergrens dus wel.

-- ---------------------------------------------------------------------------
-- Een uitzetting door de eigenaar in de keten, en de laatste stap is van een ander
-- ---------------------------------------------------------------------------
--
-- ⚠️⚠️ **Besluit Quinten 23-12-2026, "ja, meetellen"** (security-review ronde 7, M1). 📏 Gemeten: quorum 2, de
--    eigenaar zet no-show B1 eruit terwijl B3 de drempel nog haalbaar houdt (geen stempel), B3 vertrekt daarna zelf,
--    B2 keurt goed, en de termijn gaf `approved` met 1 van 2 en +2. In de omgekeerde volgorde was het een stempel. De
--    laatste stap is hier niet van de eigenaar, dus de drie triggers hierboven zien hem niet.
--
--    Deze trigger draait na élke handeling die een lid of groep weghaalt, wie hem ook doet: zelf vertrekken, een
--    andere beheerder, een accountverwijdering, archiveren of slapen. Is een open week daarna nergens te halen, maar
--    mét de eigen uitzettingen van de eigenaar in deze week wel, dan zet hij de stempel van díe eigenaar.
--    Zonder eigen uitzetting in de keten gebeurt er niets: pad 3 blijft zoals het was.

-- ⚠️ Vormen met vier en vijf argumenten bestonden kort op deze tak en zijn nooit uitgerold; de drops houden een lokale
--    stack schoon.
drop function if exists public.uitzetting_in_de_keten(uuid, uuid, uuid, uuid);
drop function if exists public.uitzetting_in_de_keten(uuid, uuid, uuid, uuid, timestamptz);

create or replace function public.uitzetting_in_de_keten(p_goal_id uuid, p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  -- ⚠️ Een week die de stempel al dekt, slaat hij over. Security-review ronde 8 (M2) mat dat de stempel anders bij
  --    élke ledenwijziging (ook een vreemde die lid wordt en weer vertrekt) naar nu schoof zolang er één oude week
  --    terecht vastzat, en daarmee een latere week zonder eigen uitzetting meenam: `beurt_bij_eigenaar` kijkt per
  --    doel. "Dekt" is dezelfde toets als in `vastgelopen_goedkeuringen()`: de stempel valt na de eerste indiening
  --    van die week min zeven dagen.
  --    ⚠️ Geen voor-en-na-toets zoals in `beoordelaar_valt_weg()`: die negeert een nieuwkomer die vertrekt (ronde 4),
  --    en juist zo'n nieuwkomer kan een eigen uitzetting maskeren (M1 van ronde 8). Het besluit telt de keten.
  select exists (
    select 1
    from completions  c
    join weekly_goals w on w.id = c.weekly_goal_id
    where w.goal_id = p_goal_id
      and c.superseded_by is null
      and w.status = 'pending'
      and c.submitted_at is not null
      and not stempel_dekt_week(c.id)
      and not drempel_haalbaar(c.id, p_owner, null, null)
      and drempel_haalbaar(c.id, p_owner, null, null, true)
  );
$$;

comment on function public.uitzetting_in_de_keten(uuid, uuid) is
  'Is een open week van dit doel die de stempel nog niet dekt nergens meer te halen, terwijl hij mét de leden die '
  'de eigenaar in die week zelf eruit zette wel te halen is? Besluit Quinten 23-12-2026, "ja, meetellen" (0432, '
  'QS8-1027).';

revoke all on function public.uitzetting_in_de_keten(uuid, uuid) from public, anon, authenticated;

create or replace function public.noteer_uitzetting_in_de_keten()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_groep uuid;
begin
  if tg_table_name = 'groups' then
    if new.status = 'active' or old.status <> 'active' then
      return new;
    end if;
    v_groep := new.id;
  else
    if old.status <> 'active' or (tg_op = 'UPDATE' and new.status = 'active') then
      return coalesce(new, old);
    end if;
    v_groep := old.group_id;
  end if;

  update goals g
     set beoordelaar_weggehaald_op = now()
   where exists (select 1 from goal_group_links l where l.goal_id = g.id and l.group_id = v_groep)
     and uitzetting_in_de_keten(g.id, g.owner_id);

  return coalesce(new, old);
end;
$$;

revoke all on function public.noteer_uitzetting_in_de_keten() from public, anon, authenticated;

drop trigger if exists group_members_uitzetting_in_de_keten on public.group_members;
create trigger group_members_uitzetting_in_de_keten
  after update of status or delete on public.group_members
  for each row execute function public.noteer_uitzetting_in_de_keten();

drop trigger if exists groups_uitzetting_in_de_keten on public.groups;
create trigger groups_uitzetting_in_de_keten
  after update of status on public.groups
  for each row execute function public.noteer_uitzetting_in_de_keten();


create or replace function public.bevries_goedkeuringsdrempel()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  eigenaar uuid;
  doel     uuid;
  cyclus   date;
begin
  select g.owner_id, g.id, w.cycle_start_date into eigenaar, doel, cyclus
  from weekly_goals w join goals g on g.id = w.goal_id
  where w.id = new.weekly_goal_id;

  if eigenaar is null then
    return new;
  end if;

  -- ⚠️ De ondergrens komt uit élke eerdere indiening van dezelfde week, en niet alleen uit `superseded_by`: een
  --    kopie van het weekdoel in dezelfde week (0394, A) of een verschoven week-startdag is ook opnieuw indienen.
  --    Het venster is dat van `vastgelopen_goedkeuringen()`: zelfde doel, cyclus binnen zeven dagen.
  insert into completion_approval_rules (completion_id, group_id, approvals_required)
  select
    new.id,
    l.group_id,
    greatest(
      vereiste_goedkeuringen(l.group_id, eigenaar),
      coalesce(
        (
          select least(
            max(vorig.approvals_required)::int,
            -- De regel van de groep met eruit gezette leden erbij: zelfde vorm als vereiste_goedkeuringen().
            greatest(1, least(
              case gr.approval_rule
                when 'majority' then (n.n / 2) + 1
                when 'quorum'   then coalesce(gr.approval_quorum, 1)::int
                else 1
              end,
              greatest(n.n, 1)
            ))
          )
          from completion_approval_rules vorig
          join completions  e  on e.id  = vorig.completion_id
          join weekly_goals we on we.id = e.weekly_goal_id
          join groups       gr on gr.id = l.group_id
          cross join lateral (
            select count(*)::int as n
            from group_members m
            where m.group_id = l.group_id
              and m.user_id <> eigenaar
              -- ⚠️ Een eruit gezet lid telt alleen mee als de eigenaar hem zelf eruit zette (de laatste uitzetting
              --    in `group_events`, geschreven door `meld_uitzetting()`). Zette een andere beheerder hem eruit,
              --    dan haalde de eigenaar niemand weg en is de groep voor hem echt kleiner (security-review ronde 3,
              --    K1: anders kreeg een eerlijke eigenaar die op een vraag om toelichting antwoordde de stempel).
              and (
                m.status <> 'inactive'
                -- Een eruit gezet lid telt alleen als het lid was bij een eerdere indiening van deze week en ná die
                -- indiening door de eigenaar eruit gezet is (security-review ronde 4 en 5; herreview ronde 9). 📏 Ronde 9
                -- mat dat zonder de tweede helft een uitzetting uit een eerdere week meetelde (M3), en dat met alleen
                -- "toegetreden vóór de laatste eerdere indiening" een vreemde die tussen twee indieningen kwam en ging
                -- meetelde (M1). Allebei zetten ze een eerlijke eigenaar vast.
                or exists (
                  select 1
                  from group_events e
                  where e.group_id   = m.group_id
                    and e.subject_id = m.user_id
                    and e.event_type = 'member_removed'
                    and e.actor_id   = eigenaar
                    and e.created_at = (
                      select max(e3.created_at) from group_events e3
                      where e3.group_id = m.group_id and e3.subject_id = m.user_id and e3.event_type = 'member_removed'
                    )
                    and exists (
                      select 1
                      from completions  e2
                      join weekly_goals w2 on w2.id = e2.weekly_goal_id
                      where w2.goal_id = doel
                        and w2.cycle_start_date > cyclus - 7
                        and w2.cycle_start_date < cyclus + 7
                        and e2.id <> new.id
                        and m.joined_at <= e2.submitted_at
                        and e2.submitted_at < e.created_at
                    )
                )
              )
          ) n
          where vorig.group_id = l.group_id
            and e.id <> new.id
            and we.goal_id = doel
            and we.cycle_start_date > cyclus - 7
            and we.cycle_start_date < cyclus + 7
          group by gr.approval_rule, gr.approval_quorum, n.n
        ),
        0
      )
    )::smallint
  from goal_group_links l
  where l.goal_id = doel
  on conflict do nothing;

  -- ⚠️ Stempel bij opnieuw indienen (QS8-1027, security-review ronde 2, K1). Houdt de ondergrens de drempel hoger dan
  --    de groep van nu vraagt, dan komt dat door een buddy die eruit gezet is. Is hij daardoor nergens meer te
  --    halen, dan maakte de eigenaar hem onbereikbaar: eerst iemand laten goedkeuren, hem eruit zetten (zijn stem
  --    telt dan nog) en opnieuw indienen (dan vervalt die stem). Alleen als de eigenaar het zelf doet.
  if auth.uid() = eigenaar
     and exists (
       select 1 from completion_approval_rules r
       where r.completion_id = new.id
         and r.approvals_required > vereiste_goedkeuringen(r.group_id, eigenaar)
     )
     and not drempel_haalbaar(new.id, eigenaar, null, null)
     -- ⚠️ Herreview ronde 9 (M2): een week die de stempel al dekt, zit al vast. Opnieuw stempelen schoof de stempel
     --    naar nu en nam een latere week zonder eigen uitzetting mee.
     and not stempel_dekt_week(new.id)
  then
    update goals set beoordelaar_weggehaald_op = now() where id = doel;
  end if;

  return new;
end;
$$;

revoke all on function public.bevries_goedkeuringsdrempel() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- De vraag van 0394 heeft geen aanroeper meer
-- ---------------------------------------------------------------------------
--
-- `groep_had_beoordelaar()` vroeg "had deze groep een actieve buddy", en dat is tak 1 van de helper hierboven.
-- Een helper zonder aanroeper is een tweede waarheid die niemand toetst. `heeft_nog_beoordelaar()` blijft: tak 1
-- leunt erop, en `src/modules/goals/weekly.ts` en tests/rls/wachtende-weken.test.ts spiegelen hem.

drop function if exists public.groep_had_beoordelaar(uuid, uuid);
