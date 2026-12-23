-- 0419_een_stem_die_nog_kan_komen_houdt_de_stempel_tegen_per_open_week.sql — de stempel kijkt per open
-- voltooiing of de eigenaar de laatste stem wegnam die nog kon komen (QS8-1027).
--
-- ⚠️ VOORLOPIG NUMMER. Deze migratie is gebouwd op batch #1055 (E2, 0367–0418) en wordt in ronde 2 hernummerd.
--
-- ROLLBACK-PAD (geen gegevens; alleen functielichamen en één helper):
--   `noteer_ontkoppeling()`, `noteer_beoordelaar_weg_groep()` en `noteer_beoordelaar_weg_lid()` met de lichamen
--   uit 0394, en `groep_had_beoordelaar(uuid, uuid)` opnieuw zoals in 0394 (met zijn comment en revoke); daarna
--   drop function if exists public.beoordelaar_valt_weg(uuid, uuid, uuid, uuid);
--   Signaturen, triggers en grants blijven gelijk. Stempels die deze migratie al zette, blijven staan
--   (`goals.beoordelaar_weggehaald_op` wordt nooit gewist, zie de Laag-rij van 23-12 in docs/ENGINEER-REVIEW.md).
--   ⚠️ Dat zet het quorumgat terug: de week keurt na zeven dagen goed met te weinig stemmen, +2.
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
-- ⚠️ **Besluit van Quinten, 23-12-2026 (4a, MC via Orchestrator B):** een eigen issue, met de vorm *per open
--    voltooiing*. 0394 blijft zoals hij is; het slot van 0394 (C) blijft.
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
--   2. een open voltooiing (`superseded_by is null`, week `pending`): er was een actief lid dat voor déze
--      voltooiing nog iets kon doen, en dat is er niet meer.
--
-- "Nog iets kunnen doen" is één van twee dingen, en allebei komen ze letterlijk uit
-- `vastgelopen_goedkeuringen()` (0394), zodat de stempel en de definitie van "vastgelopen" dezelfde taal spreken:
--
--   a. nog niet gestemd hebben: de `not exists` onderaan die functie;
--   b. om toelichting gevraagd hebben of een goedkeuring ingetrokken: de tweede helft van `beurt_bij_eigenaar`.
--
-- ⚠️ **(b) staat er om twee redenen, en geen van beide is de letterlijke tekst van het issue** (aanname,
--    gemeld in de PR en in het beslisdocument):
--    - **zonder (b) erna** stempelt een `any`-groep: B2 vraagt `more_info`, de eigenaar zet B1 eruit, en dan heeft
--      "iedereen gestemd". 0394 stempelde dat niet, en het hoeft niet: de beurt ligt bij de eigenaar zolang B2
--      actief is. Werd het toch gestempeld en vertrok B2 later zelf, dan bleef een eerlijke week voorgoed open.
--      Met (b) raakt deze migratie geen enkele `any`-groep, en op productie bestaan alleen die.
--    - **zonder (b) ervoor** blijft er een aangrenzend gat: quorum 2, B2 keurt goed, B1 vraagt `more_info`, de
--      eigenaar zet B1 eruit. B1 had al "gestemd", dus (a) ziet niets, en na zeven dagen is de week `approved`.
--
-- ⚠️ `groep_demping` telt niet mee, net als in `vastgelopen_goedkeuringen()`: dempen is een voorkeur voor
--    meldingen, het neemt niemand de keuring af. `te_beoordelen_voor()` filtert er wel op; dat is de meldingenjob.
--
-- ⚠️ **Deze vorm voegt alleen stempels toe en neemt er geen weg.** Tak 1 is 0394 (de vraag ervóór breidt van
--    "deze groep" naar "deze groep of wat er overblijft", en als er erna niemand meer is, is dat hetzelfde).
--    Tak 2 komt erbij. Pad 3 van domeinregel 11 blijft dus zoals het was: een buddy die zelf vertrekt, een groep
--    die in slaap valt, een doel zonder groep.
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
--
-- Uitleg en ijking:
-- docs/decisions/2026-12-23-de-stempel-kijkt-per-open-week.md
-- ---------------------------------------------------------------------------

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
  -- Wat er overblijft: dezelfde verzameling als in `vastgelopen_goedkeuringen()`.
  blijft as (
    select distinct m.user_id
    from goal_group_links l
    join groups        gr on gr.id = l.group_id
    join group_members m  on m.group_id = l.group_id
    where l.goal_id  = p_goal_id
      and gr.status  = 'active'
      and m.status   = 'active'
      and m.user_id <> p_owner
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
    -- 2. Per open voltooiing: ervóór kon een van de weggehaalden nog iets, erna kan niemand het meer.
    or exists (
      select 1
      from open_weken c
      where exists (
          select 1 from weg e
          where not exists (
                  select 1 from completion_approvals a
                  where a.completion_id = c.id and a.approver_id = e.user_id
                )
             or exists (
                  select 1 from completion_approvals a
                  where a.completion_id = c.id and a.approver_id = e.user_id
                    and (a.status = 'more_info'
                         or exists (select 1 from approval_withdrawals x where x.approval_id = a.id))
                )
        )
        and not exists (
          select 1 from blijft b
          where not exists (
                  select 1 from completion_approvals a
                  where a.completion_id = c.id and a.approver_id = b.user_id
                )
             or exists (
                  select 1 from completion_approvals a
                  where a.completion_id = c.id and a.approver_id = b.user_id
                    and (a.status = 'more_info'
                         or exists (select 1 from approval_withdrawals x where x.approval_id = a.id))
                )
        )
    );
$$;

comment on function public.beoordelaar_valt_weg(uuid, uuid, uuid, uuid) is
  'Nam deze handeling de laatste weg die dit doel, of een open voltooiing ervan, nog kon beoordelen? Ervoor = '
  'erna plus p_lid (of de actieve leden van p_groep). Per voltooiing telt wie nog niet stemde of om toelichting '
  'vroeg, de taal van vastgelopen_goedkeuringen() (0419, QS8-1027).';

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
         --    doel of een open week ervan nog kon beoordelen (0419). Vertrok de buddy al uit zichzelf, of had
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
     -- ⚠️ 0419: de leden van deze groep vallen weg; stempel als dat de laatste waren die dit doel of een open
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
     -- ⚠️ 0419: per open week. Een lid dat al stemde eruit zetten terwijl er nog een stem kan komen, neemt
     --    niemand weg; het lid dat nog kon stemmen wel, ook als er een ander lid blijft dat al stemde.
     and beoordelaar_valt_weg(g.id, g.owner_id, v_groep, v_lid);

  return coalesce(new, old);
end;
$$;

revoke all on function public.noteer_beoordelaar_weg_lid() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- De vraag van 0394 heeft geen aanroeper meer
-- ---------------------------------------------------------------------------
--
-- `groep_had_beoordelaar()` vroeg "had deze groep een actieve buddy", en dat is tak 1 van de helper hierboven.
-- Een helper zonder aanroeper is een tweede waarheid die niemand toetst. `heeft_nog_beoordelaar()` blijft: tak 1
-- leunt erop, en `src/modules/goals/weekly.ts` en tests/rls/wachtende-weken.test.ts spiegelen hem.

drop function if exists public.groep_had_beoordelaar(uuid, uuid);
