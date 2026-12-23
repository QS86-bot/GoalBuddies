-- 0437_een_slapende_groep_kan_nog_keuren.sql — een slapende groep met leden telt als een groep waarin nog gekeurd
-- kan worden (QS8-1050, besluit A van Quinten, 23-12-2026).
--
-- ROLLBACK-PAD (geen gegevens; alleen functielichamen):
--   `heeft_nog_beoordelaar()` en `vastgelopen_goedkeuringen()` met het lichaam uit 0394,
--   `drempel_haalbaar(uuid, uuid, uuid, uuid, boolean)`, `noteer_beoordelaar_weg_lid()`, `noteer_ontkoppeling()`,
--   `noteer_beoordelaar_weg_groep()` en `noteer_uitzetting_in_de_keten()` met het lichaam uit 0432, en
--   `openstaande_beoordelingen()` met het lichaam uit 0420. Signaturen, triggers en grants blijven gelijk.
--   Stempels die deze migratie al zette, blijven staan (`goals.beoordelaar_weggehaald_op` wordt nooit gewist).
--   ⚠️ Dat zet het gat terug: een week in een slapende groep keurt na zeven dagen goed zonder één stem.
--
-- REGISTERDRIFT: deze regels verdwijnen met opzet. Ze worden `gr.status in ('active', 'sleeping')`, of bij
-- `noteer_beoordelaar_weg_groep()` "alleen een archivering stempelt". Het commentaar eromheen is herschreven:
--   -- laat bewust vallen: gr.status = 'active'
--   -- laat bewust vallen: if auth.uid() is null or new.status = 'active' or old.status <> 'active' then
--   -- laat bewust vallen: if new.status = 'active' or old.status <> 'active' then
--   -- laat bewust vallen: actieve groep zit die net iets terúg heeft gevraagd. dat is geen
--   -- laat bewust vallen: **actief** lid is van een actieve groep waar dit doel aan hangt.
--   -- laat bewust vallen: alleen als de eigenaar het zelf doet, uit een actieve groep, en daarmee de laatste wegnam die dit
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten door de security-review (ronde 4) van QS8-1027, op de lokale stack met echte JWT-claims, en
--    nagemeten in tests/rls/slapende-groep-keurt.test.ts op 0431:
--
--   1. Quorum 2, vier actieve buddies. De eigenaar dient in, niemand stemt, `slaap_stille_groepen()` zet de
--      groep op `sleeping`. `vastgelopen_goedkeuringen()` geeft `geen_actieve_groep`, en na zeven dagen geeft
--      `keur_vastgelopen_goedkeuringen_goed()` de week `approved`, +2, met nul stemmen.
--   2. B1 vraagt toelichting, de groep slaapt, de eigenaar zet B1 eruit: geen stempel, want de lid-trigger eiste
--      `gr.status = 'active'`. Eén chatbericht wekt de groep, B2 keurt goed, en de termijn geeft `approved` met
--      1 van de 2 stemmen.
--
--    Productie (alleen gelezen, 23-12-2026): drie groepen, alle drie op `approval_rule = 'any'`.
--
-- ⚠️ **Besluit van Quinten, 23-12-2026 (reactie op QS8-1050): A.** Een slapende groep met leden telt als een groep
--    waarin nog gekeurd kan worden. In zo'n groep keurt een week niet meer vanzelf goed. Indienen en goedkeuren
--    wekken de groep **niet** (optie B is afgewezen). Pad 3 van domeinregel 11 gaat over een week die niemand meer
--    **kan** keuren; in een slapende groep kan dat nog: de leden zijn er en de goedkeurknop werkt.
--
-- ---------------------------------------------------------------------------
-- De vorm
-- ---------------------------------------------------------------------------
--
-- Overal waar de keten "een groep waarin gekeurd kan worden" toetste als `gr.status = 'active'`, staat nu
-- `gr.status in ('active', 'sleeping')`. Alleen `archived` is een groep zonder beoordelaars. Dat zijn:
--
--   * `heeft_nog_beoordelaar()`, `vastgelopen_goedkeuringen()`, `drempel_haalbaar()` en de lid-trigger
--     `noteer_beoordelaar_weg_lid()`: de vier uit het besluit.
--   * ⚠️ **`noteer_ontkoppeling()` en `noteer_beoordelaar_weg_groep()`: twee meer dan het besluit noemt, en dat is
--     een aanname van de bouw.** Ze hebben dezelfde poort. Zonder deze twee blijft het gat open via een omweg:
--     laat de groep slapen en ontkoppel of archiveer hem dan. Er komt geen stempel, en de termijn keurt de week
--     goed met `geen_koppeling` of `geen_actieve_groep`. De groepstrigger stempelde alleen bij `active` →
--     niet-actief; nu bij elke overgang naar `archived`. Van `active` naar `sleeping` stempelt hij niet meer,
--     want een slapende groep kan nog keuren (en `slaap_stille_groepen()` draait zonder `auth.uid()`, dus die
--     overgang stempelde ook vóór deze migratie nooit).
--   * ⚠️ **`noteer_uitzetting_in_de_keten()` van 0432 (QS8-1027): dezelfde poort op `groups`.** Hij stempelde bij
--     `active` → niet-actief; nu bij elke overgang naar `archived`. Slapen stempelt dus niet meer, ook niet met een
--     eigen uitzetting in de keten: de leden van een slapende groep kunnen nog stemmen. Dat lost de L5-rij van 0432
--     op in docs/ENGINEER-REVIEW.md. Archiveren vanuit `sleeping` stempelt wél, anders was dat de omweg.
--
-- ⚠️ **Gebouwd op de lichamen van 0432 (QS8-1027, "ja, meetellen"), niet op die van 0428.** Wie deze functies
--    herdefinieert, kopieert ze van de laatste definitie: een kopie van 0428 haalde de uitzetting in de keten
--    zonder melding weg, en een `drempel_haalbaar()` met vier argumenten maakte elke aanroep dubbelzinnig.
--
-- ⚠️ **Wat hier bewust níet verandert:** `te_beoordelen_voor()`. Die voedt de herinneringen (de digest), en een
--    slapende groep krijgt geen herinneringen meer, zo staat het in het systeembericht `group_sleeping`. Dat
--    breekt de spiegel die `vastgelopen_goedkeuringen()` met die functie had. De voorwaarde die de week vasthoudt,
--    zegt nu "er is een lid dat kan stemmen", en de herinnering zegt "en we mogen hem porren". Dat verschil staat
--    in het commentaar van `vastgelopen_goedkeuringen()`.
--
-- ⚠️ **De reden `geen_actieve_groep` houdt zijn naam**, en betekent nu: elke gekoppelde groep is gearchiveerd.
--    Hernoemen raakt elke lezer van de waarde en levert niets op.
--
-- ⚠️ **`openstaande_beoordelingen()` kiest geen gearchiveerde groep meer** (security-review van deze migratie, Middel,
--    📏 gemeten): hing het doel eerst aan groep A en daarna aan G, met de buddy in beide, en werd A gearchiveerd, dan
--    koos de wachtrij A (de oudste koppeling) en faalde de goedkeuring op RLS. Vóór 0437 kwam zo'n week na zeven dagen
--    los via het gat; nu G slapend kan keuren, bleef hij voorgoed open. Rechten blijven: invoker, `authenticated`.
--
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.heeft_nog_beoordelaar(p_goal_id uuid, p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 stable
 security definer
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (
    select 1
    from goal_group_links l
    join groups        gr on gr.id = l.group_id
    join group_members m  on m.group_id = l.group_id
    where l.goal_id  = p_goal_id
      and gr.status  in ('active', 'sleeping')
      and m.status   = 'active'
      and m.user_id <> p_owner
  );
$function$

;

CREATE OR REPLACE FUNCTION public.vastgelopen_goedkeuringen()
 returns table (
  completion_id     uuid,
  goal_id           uuid,
  owner_id          uuid,
  cycle_start_date  date,
  reden             text,
  beurt_bij_eigenaar boolean
)
 LANGUAGE sql
 stable
 security definer
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select
    c.id,
    g.id,
    g.owner_id,
    c.cycle_start_date,
    case
      when not exists (select 1 from goal_group_links l where l.goal_id = g.id)
        then 'geen_koppeling'
      when not exists (
        select 1 from goal_group_links l
        join groups gr on gr.id = l.group_id
        where l.goal_id = g.id and gr.status in ('active', 'sleeping')
      ) then 'geen_actieve_groep'
      -- ⚠️ **De vierde waarde, en die corrigeert een onwaarheid.** Vroeg een
      --    buddy om toelichting, of trok hij zijn goedkeuring in, dan telt hij
      --    hieronder als "heeft gestemd" en viel deze rij door naar
      --    `geen_beoordelaar` — terwijl er een actieve beoordelaar in een
      --    actieve of slapende groep (0437) zit die net iets terúg heeft gevraagd. Dat is geen
      --    verloren beoordelaar maar een beurt.
      when exists (
        select 1
        from completion_approvals a
        where a.completion_id = c.id
          and (
            a.status = 'more_info'
            or exists (
              select 1 from approval_withdrawals x where x.completion_id = c.id
            )
          )
      ) then 'wacht_op_indiener'
      else 'geen_beoordelaar'
    end,
    -- ⚠️ **Een kolom erbij en geen rij eruit, en dat is de correctie na de
    --    testsuite.** Deze functie is twee dingen tegelijk: het rapport van 0109
    --    (élke route waarlangs een week zijn beoordelaars kwijtraakt moet
    --    zíchtbaar worden, zodat route zeven opvalt) én de werklijst van 0135.
    --    Een eerdere versie van 0147 filterde de rij wég, en toen viel de halve
    --    suite van 0109 om — terecht: onzichtbaar maken is geen reparatie maar
    --    een tweede probleem. De rij blijft dus staan, met een vlag erbij, en
    --    `keur_vastgelopen_goedkeuringen_goed()` slaat hem over.
    (
      (
        g.beoordelaar_weggehaald_op is not null
        and c.submitted_at is not null
        -- ⚠️ **De eerste indiening van deze week, niet de actieve** (0393, QS8-1015).
        --    `dien_opnieuw_in()` geeft een nieuwe `submitted_at`; met `c.submitted_at`
        --    schoof de eigenaar zijn eigen handeling zo het venster uit.
        -- ⚠️⚠️ **Van de wéék en niet van het weekdoel** (0394, QS8-1021, besluit A).
        --    Er staat geen unieke constraint op `(goal_id, cycle_start_date)` (0083,
        --    0198), dus een tweede weekdoel in dezelfde week was "voor het eerst
        --    ingediend". Een week is hier elk weekdoel van hetzelfde doel waarvan de
        --    cyclus minder dan zeven dagen van deze afligt: dat dekt ook de omweg via
        --    een verzette startdag, want `zet_week_startdag()` laat een pending week
        --    op haar oude datum staan.
        and g.beoordelaar_weggehaald_op > (
          select min(e.submitted_at)
          from completions  e
          join weekly_goals we on we.id = e.weekly_goal_id
          where we.goal_id = w.goal_id
            and we.cycle_start_date > w.cycle_start_date - 7
            and we.cycle_start_date < w.cycle_start_date + 7
        ) - interval '7 days'
      )
      -- ⚠️ **De tweede helft, en die dekt route 8 en 9.** `more_info` en een
      --    ingetrokken goedkeuring laten de rij van de beoordelaar stáán, en
      --    `completion_approvals_one_vote` staat één stem per beoordelaar toe.
      --    Die buddy kán dus niet nog eens stemmen; de weg vooruit is
      --    `dien_opnieuw_in()`, en dat is een handeling van de **eigenaar**.
      --    Zonder deze helft keurt de termijn precies dát af waar de eigenaar
      --    zelf niets mee deed — gemeten, allebei: week `approved`, punten
      --    geboekt, nul geldige goedkeuringen.
      --
      -- ⚠️⚠️ **`m.status = 'active'` is de reparatie van de tweede reviewronde,
      --    en zonder die regel hangt de eerlijke gebruiker voorgoed.** "De beurt
      --    ligt bij de eigenaar" klopt alleen zolang er íemand is die op zijn
      --    antwoord wacht. Vroeg je buddy om toelichting en verliet hij daarna
      --    de groep **uit zichzelf**, dan wachtte er niemand meer — en toch bleef
      --    de vlag staan. Gemeten: geen stempel (de eigenaar deed niets), reden
      --    `wacht_op_indiener`, rollover 0, week `pending`, nul punten, en dat
      --    bleef zo na zestig dagen. Dat is precies het geval waarvoor 0135
      --    bestaat. De beurt ligt dus bij de eigenaar zolang de vrager nog een
      --    **actief** lid is van een actieve of slapende groep (0437) waar dit doel aan hangt.
      --
      -- ⚠️ **`m.status = 'active'` is vandaag niet te breken, en dat staat hier
      --    in plaats van dat het verzwegen wordt.** `gr.status` wél: de test
      --    *"de buddy vroeg om toelichting en daarna viel de groep in slaap"*
      --    wordt rood zodra je die regel weghaalt. Voor `m.status` is er geen
      --    pad: `verlaat_groep()` **verwijdert** de rij (dan grijpt de join al
      --    mis), en de enige route die hem op `inactive` zet is
      --    `verwijder_lid()` door een beheerder — in de standaardopstelling de
      --    eigenaar zelf, en dan sluit de éérste helft van de vlag hem al.
      --    Er is geen functie om iemand anders tot beheerder te maken, dus een
      --    derde die de vrager deactiveert bestaat niet.
      --    **Wordt toetsbaar zodra er een pad is om een tweede beheerder aan te
      --    stellen** — schrijf dan de test die deze regel breekt. Tot die tijd
      --    is hij verdedigend en geen bewezen grendel (QS8-262, vraag 3).
      or exists (
        select 1
        from completion_approvals a
        join goal_group_links l  on l.goal_id   = g.id
        join groups           gr on gr.id       = l.group_id
        join group_members    m  on m.group_id  = l.group_id
                                and m.user_id   = a.approver_id
        where a.completion_id = c.id
          and gr.status in ('active', 'sleeping')
          and m.status  = 'active'
          and (
            a.status = 'more_info'
            or exists (
              select 1 from approval_withdrawals x where x.approval_id = a.id
            )
          )
      )
    )
  from completions  c
  join weekly_goals w on w.id = c.weekly_goal_id
  join goals        g on g.id = w.goal_id
  where c.superseded_by is null
    and w.status = 'pending'
    -- ⚠️ De spiegel van `te_beoordelen_voor()`: bestaat er íémand voor wie die
    --    functie deze voltooiing zou teruggeven? Zo niet, dan ligt hij vast.
    --    Bewust dezelfde vier voorwaarden, want twee lijsten die hetzelfde
    --    horen te zeggen lopen uiteen — dat is de fout die 0032/0034 maakte.
    -- ⚠️⚠️ **Op één voorwaarde na, sinds 0437 (QS8-1050, besluit A).** Hier telt
    --    ook een slapende groep: haar leden kunnen nog stemmen, dus de week ligt
    --    niet vast. `te_beoordelen_voor()` laat een slapende groep weg, want die
    --    krijgt geen herinneringen meer. Dat verschil is bewust: de ene vraagt
    --    "kan iemand stemmen", de andere "mogen we hem porren".
    and not exists (
      select 1
      from goal_group_links l
      join groups        gr on gr.id = l.group_id
      join group_members m  on m.group_id = l.group_id
      where l.goal_id  = g.id
        and gr.status  in ('active', 'sleeping')
        and m.status   = 'active'
        and m.user_id <> g.owner_id
        and not exists (
          select 1 from completion_approvals a
          where a.completion_id = c.id and a.approver_id = m.user_id
        )
    )
    ;
$function$

;

-- ⚠️ De vijf functies hieronder komen woordelijk uit 0432 (QS8-1027, "ja, meetellen"), met alleen de
--    `sleeping`-uitbreiding erbij. `drempel_haalbaar()` houdt zijn vijf argumenten: er komt geen vorm met vier terug.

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
      -- ⚠️ 0437 (QS8-1050, besluit A): een slapende groep kan nog keuren. Alleen `archived` heeft geen beoordelaars.
      and gr.status in ('active', 'sleeping')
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
  'Is de bevroren drempel van deze voltooiing in een gekoppelde actieve of slapende groep nog te halen: gedaan plus wie nog '
  'kan stemmen (niet gestemd, of om toelichting gevraagd) tegen approvals_required. Met p_groep/p_lid de toestand '
  'vóór de handeling; met p_spoken: alleen te halen dankzij wie de eigenaar in deze week zelf eruit zette (0432, QS8-1027). Een slapende groep telt mee sinds 0437 (QS8-1050).';

revoke all on function public.drempel_haalbaar(uuid, uuid, uuid, uuid, boolean) from public, anon, authenticated;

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
         -- ⚠️ Alleen als de eigenaar het zelf doet, uit een groep die nog kon keuren (actief of slapend, 0437), en
         --    daarmee de laatste wegnam die dit
         --    doel of een open week ervan nog kon beoordelen (0428). Vertrok de buddy al uit zichzelf, of had
         --    iedereen in deze groep al gestemd terwijl er elders nog een stem kan komen, dan nam de eigenaar
         --    niemand weg.
         beoordelaar_weggehaald_op =
           case
             when auth.uid() = owner_id
              and exists (select 1 from groups gr where gr.id = old.group_id and gr.status in ('active', 'sleeping'))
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
  -- ⚠️ 0437 (QS8-1050, besluit A): alleen archiveren neemt beoordelaars weg. Een slapende groep kan nog keuren,
  --    dus archiveren vanuit `sleeping` stempelt ook, en `active` → `sleeping` stempelt niet.
  if auth.uid() is null or new.status <> 'archived' or old.status = 'archived' then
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
                  where l.goal_id = g.id and l.group_id = v_groep and gr.status in ('active', 'sleeping'))
     -- ⚠️ 0428: per open week. Een lid dat al stemde eruit zetten terwijl er nog een stem kan komen, neemt
     --    niemand weg; het lid dat nog kon stemmen wel, ook als er een ander lid blijft dat al stemde.
     and beoordelaar_valt_weg(g.id, g.owner_id, v_groep, v_lid);

  return coalesce(new, old);
end;
$$;

revoke all on function public.noteer_beoordelaar_weg_lid() from public, anon, authenticated;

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
    -- ⚠️ 0437 (QS8-1050, besluit A): alleen archiveren neemt beoordelaars weg, ook vanuit `sleeping`. Slapen zelf
    --    neemt niemand weg en stempelt dus niet meer (de L5-rij van 0432 in docs/ENGINEER-REVIEW.md).
    if new.status <> 'archived' or old.status = 'archived' then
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

-- De wachtrij van de buddy (security-review van deze migratie, Middel): de groep waarin hij keurt is nooit een gearchiveerde.
CREATE OR REPLACE FUNCTION public.openstaande_beoordelingen(p_limit integer DEFAULT 20, p_na_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_na_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(completion_id uuid, weekly_goal_id uuid, group_id uuid, owner_id uuid, owner_name text, owner_avatar text, goal_title text, weekly_title text, floor_text text, ceiling_text text, achieved_level text, note text, attachment_url text, submitted_at timestamp with time zone, approvals_done integer, approvals_required integer, total_open bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with wachtrij as materialized (
    select
      c.id             as completion_id,
      w.id             as weekly_goal_id,
      k.group_id       as group_id,
      g.owner_id       as owner_id,
      p.display_name   as owner_name,
      p.avatar_url     as owner_avatar,
      g.title          as goal_title,
      w.title          as weekly_title,
      w.floor_text     as floor_text,
      w.ceiling_text   as ceiling_text,
      c.achieved_level as achieved_level,
      -- ⚠️ De week en niet het indienmoment (QS8-969). De naam blijft: de cursor van de client hangt eraan.
      (c.cycle_start_date::timestamp at time zone 'UTC') as submitted_at,
      s.gedaan         as approvals_done,
      s.nodig          as approvals_required
    from completions c
    join weekly_goals w on w.id = c.weekly_goal_id
    join goals g on g.id = w.goal_id
    join profiles p on p.id = g.owner_id
    join lateral (
      select l.group_id
      from goal_group_links l
      join group_members m on m.group_id = l.group_id
      join groups gr on gr.id = l.group_id
      where l.goal_id = g.id
        and m.user_id = auth.uid()
        and m.status <> 'inactive'
        -- ⚠️ 0437 (QS8-1050, security-review): nooit een gearchiveerde groep. Hing het doel eerst aan een groep die
        --    later gearchiveerd werd, dan koos de wachtrij die (de oudste koppeling), faalde de goedkeuring op RLS, en
        --    bleef de week voorgoed open zodra de andere groep sliep: niet vastgelopen, want er kan nog iemand stemmen.
        and gr.status <> 'archived'
      order by l.linked_at asc
      limit 1
    ) k on true
    join lateral (
      select
        (select count(*)::int
           from completion_approvals a
          where a.completion_id = c.id
            and a.group_id      = k.group_id
            and a.status        = 'approved'
            and not exists (
              select 1 from approval_withdrawals x where x.approval_id = a.id
            )) as gedaan,
        coalesce(
          (select r.approvals_required::int
             from completion_approval_rules r
            where r.completion_id = c.id
              and r.group_id      = k.group_id),
          vereiste_goedkeuringen(k.group_id, g.owner_id)::int
        ) as nodig
    ) s on true
    where c.superseded_by is null
      and w.status = 'pending'
      and c.user_id <> auth.uid()
      and not exists (
        select 1 from completion_approvals a
        where a.completion_id = c.id
          and a.approver_id = auth.uid()
          -- Een ingetrokken oordeel telt niet als oordeel (Q-TODO A19).
          and not exists (
            select 1 from approval_withdrawals x where x.approval_id = a.id
          )
      )
  )
  select
    q.completion_id,
    q.weekly_goal_id,
    q.group_id,
    q.owner_id,
    q.owner_name,
    q.owner_avatar,
    q.goal_title,
    q.weekly_title,
    q.floor_text,
    q.ceiling_text,
    q.achieved_level,
    b.note,
    b.attachment_url,
    q.submitted_at,
    q.approvals_done,
    q.approvals_required,
    (select count(*) from wachtrij) as total_open
  from wachtrij q
  left join lateral public.voltooiing_bewijs(q.completion_id) b on true
  where
    p_na_at is null
    or p_na_id is null
    or (q.submitted_at, q.completion_id) > (p_na_at, p_na_id)
  order by q.submitted_at asc, q.completion_id asc
  limit greatest(0, least(coalesce(p_limit, 20), 50));
$function$
;

-- Rechten zoals ze waren: alleen `service_role` (en de eigenaar). `create or replace` laat ze staan; de revoke staat
-- er voor een database die deze functies nog niet had.
revoke all on function public.heeft_nog_beoordelaar(uuid, uuid) from public, anon, authenticated;
revoke all on function public.vastgelopen_goedkeuringen() from public, anon, authenticated;
grant execute on function public.vastgelopen_goedkeuringen() to service_role;
revoke all on function public.drempel_haalbaar(uuid, uuid, uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.noteer_uitzetting_in_de_keten() from public, anon, authenticated;
revoke all on function public.noteer_beoordelaar_weg_lid() from public, anon, authenticated;
revoke all on function public.noteer_ontkoppeling() from public, anon, authenticated;
revoke all on function public.noteer_beoordelaar_weg_groep() from public, anon, authenticated;
