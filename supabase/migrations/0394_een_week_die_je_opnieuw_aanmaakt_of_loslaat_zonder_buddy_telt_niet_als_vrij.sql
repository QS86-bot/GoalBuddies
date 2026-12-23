-- 0394_een_week_die_je_opnieuw_aanmaakt_of_loslaat_zonder_buddy_telt_niet_als_vrij.sql
-- — drie vervolggaten van ontkoppelen na 0393 (QS8-1021).
--
-- ROLLBACK-PAD (geen gegevens; alleen functielichamen en twee helpers):
--   `vastgelopen_goedkeuringen()` met het lichaam uit 0393, en
--   `noteer_ontkoppeling()`, `noteer_beoordelaar_weg_groep()` en
--   `noteer_beoordelaar_weg_lid()` met de lichamen uit 0147; daarna
--   drop function if exists public.groep_had_beoordelaar(uuid, uuid);
--   drop function if exists public.wacht_op_eigen_beoordelaarshandelingen();
--   Signaturen, triggers en grants blijven gelijk.
--   ⚠️ Dat zet A en C terug (een week zonder buddy wordt dan goedgekeurd, +2) en
--      B ook (een eerlijke gebruiker van wie de buddy zelf vertrok blijft open).
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 23-12-2026 op de lokale stack, met echte JWT's, op 0393:
--
--   A. ontkoppelen, acht dagen wachten, in hetzelfde doel een nieuw weekdoel met
--      dezelfde `cycle_start_date` maken en indienen   -> approved, +2, nul stemmen
--   B. de buddy verlaat zelf de groep, daarna ontkoppelt de eigenaar
--                                                       -> stempel, week blijft open
--   C. het doel hangt aan twee groepen, twee gelijktijdige DELETE's via PostgREST
--                                                       -> geen stempel, approved
--
--   Op productie (0366, alleen gelezen): 0 gestempelde doelen, 0 dubbele weken,
--   0 doelen in meer dan één groep. Er valt niets te herstellen.
--
-- ⚠️ **Besluit van Quinten, 23-12-2026** (A en B: reactie op QS8-1015; de
--    uitwerking en C: MC via Orchestrator B, zie QS8-1021).
--
--   A. Een week die je opnieuw aanmaakt telt als al ingediend en blijft open.
--   B. "Zelf je buddy weggehaald" alleen als er vóór de handeling nog een actieve
--      buddy was. Anders keurt de termijn de week na zeven dagen goed (pad 3).
--   C. De handelingen van één eigenaar die een buddy weghalen lopen na elkaar.
--
-- ⚠️ `keur_vastgelopen_goedkeuringen_goed()` verandert niet (QS8-981 herschrijft
--    dat lichaam). Pad 3 van domeinregel 11 blijft zoals het is: een buddy die
--    zelf vertrekt, een groep die in slaap valt, een doel zonder groep.
--
-- laat bewust vallen: where e.weekly_goal_id = c.weekly_goal_id
--
-- Uitleg en ijking:
-- docs/decisions/2026-12-23-een-week-zonder-buddy-is-niet-opnieuw-te-maken.md
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- A. De eerste indiening van de week, en niet van het weekdoel
-- ---------------------------------------------------------------------------

create or replace function public.vastgelopen_goedkeuringen()
returns table (
  completion_id     uuid,
  goal_id           uuid,
  owner_id          uuid,
  cycle_start_date  date,
  reden             text,
  beurt_bij_eigenaar boolean
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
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
        where l.goal_id = g.id and gr.status = 'active'
      ) then 'geen_actieve_groep'
      -- ⚠️ **De vierde waarde, en die corrigeert een onwaarheid.** Vroeg een
      --    buddy om toelichting, of trok hij zijn goedkeuring in, dan telt hij
      --    hieronder als "heeft gestemd" en viel deze rij door naar
      --    `geen_beoordelaar` — terwijl er een actieve beoordelaar in een
      --    actieve groep zit die net iets terúg heeft gevraagd. Dat is geen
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
      --    **actief** lid is van een actieve groep waar dit doel aan hangt.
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
          and gr.status = 'active'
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
    and not exists (
      select 1
      from goal_group_links l
      join groups        gr on gr.id = l.group_id
      join group_members m  on m.group_id = l.group_id
      where l.goal_id  = g.id
        and gr.status  = 'active'
        and m.status   = 'active'
        and m.user_id <> g.owner_id
        and not exists (
          select 1 from completion_approvals a
          where a.completion_id = c.id and a.approver_id = m.user_id
        )
    )
    ;
$$;

revoke all on function public.vastgelopen_goedkeuringen() from public, anon, authenticated;
grant execute on function public.vastgelopen_goedkeuringen() to service_role;


comment on function public.vastgelopen_goedkeuringen() is
  'Voltooiingen waar niemand meer op kan reageren. `beurt_bij_eigenaar` is waar als '
  'de eigenaar zélf de beoordelaars weghaalde (0147), gerekend vanaf de eerste '
  'indiening van die week in dat doel, over alle weekdoelen van die week (0393, 0394), '
  'of als een actieve buddy op zijn antwoord wacht; '
  'keur_vastgelopen_goedkeuringen_goed() slaat die rijen over. Vertrekt de buddy uit '
  'zichzelf, dan blijft de auto-goedkeuring van 0135 gewoon werken.';

-- ---------------------------------------------------------------------------
-- B. Was er vóór de handeling nog een buddy?
-- ---------------------------------------------------------------------------
--
-- ⚠️ `heeft_nog_beoordelaar()` (0147) vraagt naar ná de handeling, en dat blijft:
--    viel er niets weg, dan hoort er geen stempel. Deze helper vraagt naar ervóór,
--    voor de ene groep die de handeling raakt. Samen: stempelen alleen wanneer de
--    eigenaar zelf de laatste buddy wegnam.

create or replace function public.groep_had_beoordelaar(p_group_id uuid, p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select exists (
    select 1
    from group_members m
    where m.group_id = p_group_id
      and m.status   = 'active'
      and m.user_id <> p_owner
  );
$$;

comment on function public.groep_had_beoordelaar(uuid, uuid) is
  'Had deze groep vóór de handeling een actieve buddy voor deze eigenaar? Leest de '
  'leden, niet de groepsstatus: die toetst elke trigger zelf (0394, QS8-1021 B).';

revoke all on function public.groep_had_beoordelaar(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- C. De handelingen van één eigenaar lopen na elkaar
-- ---------------------------------------------------------------------------
--
-- ⚠️ **Waarom een slot en geen andere vraag.** Elke trigger draait in zijn eigen
--    transactie en ziet onder READ COMMITTED de koppeling die een gelijktijdig
--    verzoek net verwijderde nog staan, dus `heeft_nog_beoordelaar()` is in allebei
--    waar. Geen formulering van de vraag lost dat op; alleen wachten op de ander.
--
-- ⚠️ **Het slot staat in een eigen statement, vóór de vraag.** In een plpgsql-functie
--    neemt elk statement onder READ COMMITTED een nieuwe snapshot. Het tweede
--    verzoek wacht hier tot het eerste gecommit is, en de vraag erna ziet dan dat
--    er niemand meer over is.
--
-- ⚠️ **Op de eigenaar en niet op het doel.** Archiveren raakt meer doelen tegelijk;
--    één slot per eigenaar kent onderling geen volgorde. ⚠️ Een deadlock is daarmee
--    niet uitgesloten: het slot komt ná rijsloten die de handeling al houdt, en twee
--    organisatiepaden (`ruim_teamlidmaatschappen_op()`, `archiveer_organisatie()`)
--    vergrendelen daarna nog groepen. Twee gelijktijdige verzoeken van dezelfde
--    beheerder kunnen dan op elkaar wachten; Postgres breekt er één af (40P01) en rolt
--    hem terug. Dat kost een foutmelding en geen gegevens (security-review 23-12,
--    gelezen, niet gemeten; rij in `docs/ENGINEER-REVIEW.md`). Gestempeld wordt
--    alleen als `auth.uid()` de eigenaar is, dus dat is ook de sleutel. Wat er na
--    elkaar loopt, zijn de ontkoppel-, archiveer- en verwijderhandelingen van één
--    persoon: dat merkt niemand.

create or replace function public.wacht_op_eigen_beoordelaarshandelingen()
returns void
language sql
volatile
security definer
set search_path to 'public', 'pg_temp'
as $$
  select pg_advisory_xact_lock(hashtextextended('beoordelaar_weg:' || auth.uid()::text, 0));
$$;

comment on function public.wacht_op_eigen_beoordelaarshandelingen() is
  'Transactieslot per ingelogde gebruiker voor de drie stempeltriggers van 0147, zodat '
  'twee gelijktijdige handelingen elkaars resultaat zien (0394, QS8-1021 C).';

revoke all on function public.wacht_op_eigen_beoordelaarshandelingen() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- De drie stempeltriggers van 0147, met B en C erin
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
         -- ⚠️ Alleen als de eigenaar het zelf doet, er vóór het ontkoppelen in déze
         --    groep nog een actieve buddy was (0394, B), en er daarna niemand meer
         --    over is (0147, sectie 2a). Vertrok de buddy al uit zichzelf, dan nam
         --    de eigenaar niemand weg en loopt de termijn zoals pad 3 bedoelt.
         beoordelaar_weggehaald_op =
           case
             when auth.uid() = owner_id
              and exists (select 1 from groups gr where gr.id = old.group_id and gr.status = 'active')
              and groep_had_beoordelaar(old.group_id, owner_id)
              and not heeft_nog_beoordelaar(id, owner_id)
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
     -- ⚠️ 0394, B: een groep zonder actieve buddy archiveren neemt niemand weg.
     and groep_had_beoordelaar(new.id, g.owner_id)
     -- ⚠️ Zie sectie 2a: een tweede groep met actieve leden houdt het doel
     --    beoordeelbaar, en dan viel er niets weg.
     and not heeft_nog_beoordelaar(g.id, g.owner_id);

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
     and not heeft_nog_beoordelaar(g.id, g.owner_id);

  return coalesce(new, old);
end;
$$;

revoke all on function public.noteer_beoordelaar_weg_lid() from public, anon, authenticated;
