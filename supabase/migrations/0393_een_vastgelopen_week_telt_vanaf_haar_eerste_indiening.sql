-- 0393_een_vastgelopen_week_telt_vanaf_haar_eerste_indiening.sql — opnieuw indienen
-- maakt een week waarvan je zelf de buddy weghaalde niet meer automatisch
-- goedgekeurd (QS8-1015).
--
-- ROLLBACK-PAD (geen gegevens; alleen een functielichaam en zijn commentaar):
--   de `create or replace` hieronder met het lichaam uit 0147, dus
--   `beoordelaar_weggehaald_op > c.submitted_at - interval '7 days'`.
--   Signatuur en grants blijven gelijk.
--   ⚠️ Dat zet het lek terug. Punten die de termijn daarna boekt, gaan er alleen
--      met een `correction` weer uit (domeinregel 6).
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten op 23-12-2026 op de lokale stack, met echte JWT's: dien een week in,
--    haal zelf je buddy weg, wacht acht dagen en dien opnieuw in. Zeven dagen later
--    is de week `approved` met 2 punten en nul stemmen. Zonder opnieuw indienen
--    blijft ze `pending` met 0. Het werkt via ontkoppelen, de groep archiveren en
--    de buddy eruit zetten, en ook na een vraag om toelichting of een ingetrokken
--    goedkeuring. Op productie (0366, alleen gelezen) is het nul keer gebeurd.
--
-- 0147 vergelijkt de handeling van de eigenaar met `submitted_at` van de actieve
-- voltooiing. `dien_opnieuw_in()` maakt een nieuwe voltooiing met een nieuwe
-- `submitted_at`, en is een handeling van diezelfde eigenaar.
--
-- ⚠️ **Besluit van Quinten, 23-12-2026 (reactie op QS8-1015): 1a en 2a.** Alleen dit
--    lek gaat dicht, en zo'n week blijft open. Een buddy kan haar na opnieuw
--    koppelen alsnog goedkeuren. Wat dus blijft (domeinregel 11, pad 3): een buddy
--    die zelf vertrekt, een groep die in slaap valt, een doel zonder groep, en een
--    week die pas zeven dagen na het ontkoppelen voor het eerst is ingediend.
--
-- ⚠️ `keur_vastgelopen_goedkeuringen_goed()` verandert niet. De zeven dagen termijn
--    lopen nog steeds vanaf de actieve voltooiing: opnieuw indienen kan het
--    goedkeuren alleen uitstellen.
--
-- laat bewust vallen: and g.beoordelaar_weggehaald_op > c.submitted_at - interval '7 days'
--
-- Uitleg en ijking:
-- docs/decisions/2026-12-23-opnieuw-indienen-zet-de-klok-niet-terug.md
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
        and g.beoordelaar_weggehaald_op > (
          select min(e.submitted_at)
          from completions e
          where e.weekly_goal_id = c.weekly_goal_id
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
  'indiening van die week (0393), of als een actieve buddy op zijn antwoord wacht; '
  'keur_vastgelopen_goedkeuringen_goed() slaat die rijen over. Vertrekt de buddy uit '
  'zichzelf, dan blijft de auto-goedkeuring van 0135 gewoon werken.';
