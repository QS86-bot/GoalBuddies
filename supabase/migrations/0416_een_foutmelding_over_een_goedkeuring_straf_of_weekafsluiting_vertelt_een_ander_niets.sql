-- 0416_een_foutmelding_over_een_goedkeuring_straf_of_weekafsluiting_vertelt_een_ander_niets.sql — een ander krijgt op `completion_approvals`, `commitments` en `week_reviews` één antwoord (QS8-994)
--
-- ROLLBACK-PAD:
--   Zet `fill_approval_subject()` terug naar 0275 §1, `bewaak_begunstigde()` naar 0343 §5 en
--   `bewaak_week_review_periode()` naar 0205 en `bewaak_teamstraf()` naar 0325, en daarna:
--   drop function if exists public.weiger_zoals_de_policy(text);
--   Er gaan geen gegevens verloren: deze migratie wijzigt geen enkele rij.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Een before-trigger antwoordt vóór de policy. 📏 Gemeten op 22-12-2026 met echte JWT's op
-- de lokale stack, als buitenstaander die alleen een id kent:
--
--   completion_approvals  vijf antwoorden: de voltooiing bestaat niet, is van deze persoon,
--                         deze persoon is wel of geen lid, en er is opnieuw ingediend;
--   commitments           andere fout als de aangewezen getuige de eigenaar van het doel is;
--                         En wie een team verliet maar zijn aandeel hield, zag of een
--                         gekozen getuige nog in dat team zit (`bewaak_teamstraf()`);
--   week_reviews          andere fout op de huddledag dan op de zes andere dagen. Ook via een
--                         UPDATE: wie een eigen weekafsluiting naar die groep verhuist, zag
--                         hetzelfde verschil.
--
-- Uitleg in `docs/decisions/2026-12-22-vijf-antwoorden-voor-wie-niets-mag-weten.md`.
--
-- ---------------------------------------------------------------------------
-- De regel
-- ---------------------------------------------------------------------------
--
-- Wie de rij niet mag schrijven, krijgt wat de policy zou zeggen: 42501, met dezelfde tekst.
-- Wie de reden mag weten, houdt zijn eigen melding: de eigenaar van de voltooiing, een lid
-- van de gekoppelde groep, de eigenaar van het doel, een lid van de groep.
--
-- ⚠️ **Twee werpen en één zwijgt, en dat is geen slordigheid.** `fill_approval_subject()` en
--    `bewaak_begunstigde()` zijn de grendels van domeinregel 3 en 5. Zwijgen zou ze openzetten
--    voor een definer-functie onder iemands sessie, want daar staat geen policy achter
--    (dezelfde keuze als in 0319 en 0325). `bewaak_week_review_periode()` moet juist zwijgen:
--    bij een UPDATE antwoordt `pin_week_review()` erna met zijn eigen fout, en een 42501 op de
--    zes andere dagen zou zelf het verschil zijn.
--
-- ⚠️ Er wordt niets toegelaten wat tot nu toe geweigerd werd, en wat een begunstigde mag zien
--    verandert niet. Zonder sessie (`service_role`) blijft elke melding zoals hij was.
--
-- ⚠️ De vier lichamen zijn woordelijk de gedéployde (`pg_get_functiondef()` op de lokale stack
--    van `main`), plus de regels die `0416`, `v_client` of `v_ander` noemen,
--    en blok 1c in `bewaak_teamstraf()`.
--
-- Idempotent: alleen `create or replace`.

begin;

create or replace function public.weiger_zoals_de_policy(p_tabel text)
  returns void
  language plpgsql
  set search_path = public, pg_temp
as $$
begin
  raise exception 'new row violates row-level security policy for table "%"', p_tabel
    using errcode = '42501';
end;
$$;

comment on function public.weiger_zoals_de_policy(text) is
  'Weigert met precies de code en de tekst van de RLS-policy. Voor before-triggers: die antwoorden '
  'vóór de policy, en elk eigen antwoord is dan een leespad (0416). Niet uitvoerbaar voor clients.';

revoke all on function public.weiger_zoals_de_policy(text) from public, anon, authenticated;

create or replace function public.fill_approval_subject()
  returns trigger
  language plpgsql
  security definer
  set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  -- Een verzoek van een client. Alleen INSERT: op UPDATE heeft geen client recht, en de
  -- anonimisering van een vertrokken account is een UPDATE mét een sessie.
  v_client boolean := tg_op = 'INSERT' and v_uid is not null;
  owner uuid;
  toets_clausule2 boolean;
begin
  select c.user_id into owner
  from completions c
  where c.id = new.completion_id;

  if owner is null then
    if v_client then perform weiger_zoals_de_policy('completion_approvals'); end if;
    raise exception 'Voltooiing % bestaat niet', new.completion_id;
  end if;

  new.subject_id := owner;

  if new.approver_id = owner then
    if v_client and owner <> v_uid then perform weiger_zoals_de_policy('completion_approvals'); end if;
    raise exception 'Je kunt je eigen voltooiing niet goedkeuren';
  end if;

  if tg_op = 'INSERT' then
    toets_clausule2 := true;
  elsif new.approver_id is null
        and old.approver_id   is not null
        and new.group_id      is not distinct from old.group_id
        and new.completion_id is not distinct from old.completion_id then
    toets_clausule2 := false;
  else
    toets_clausule2 := new.group_id      is distinct from old.group_id
                    or new.approver_id   is distinct from old.approver_id
                    or new.completion_id is distinct from old.completion_id;
  end if;

  if toets_clausule2 then
    if not exists (
      select 1
      from group_members m
      where m.group_id = new.group_id
        and m.user_id  = new.approver_id
        and m.status  <> 'inactive'
    ) then
      if v_client then perform weiger_zoals_de_policy('completion_approvals'); end if;
      raise exception 'Alleen een lid van dezelfde buddy-groep mag deze voltooiing goedkeuren'
        using errcode = 'check_violation';
    end if;

    if not exists (
      select 1
      from completions c
      join weekly_goals w      on w.id = c.weekly_goal_id
      join goal_group_links l  on l.goal_id = w.goal_id
      where c.id       = new.completion_id
        and l.group_id = new.group_id
    ) then
      if v_client then perform weiger_zoals_de_policy('completion_approvals'); end if;
      raise exception 'Alleen een lid van dezelfde buddy-groep mag deze voltooiing goedkeuren'
        using errcode = 'check_violation';
    end if;

    -- ⚠️ De vierde clausule, en hij staat binnen dezelfde poort als de twee
    --    hierboven: op INSERT en op een verlegging wél, bij het intrekken van
    --    een goedkeuring niet. Zie de kop voor waarom die middelste er is.
    --
    -- ⚠️ Een eigen melding en niet die van clausule 2. Ze zeggen iets anders:
    --    dit gaat niet over wíe mag goedkeuren maar over wélke voltooiing nog
    --    de actieve is, en een lezer die de verkeerde zin krijgt, zoekt in de
    --    verkeerde tabel.
    if exists (
      select 1
      from completions c
      where c.id = new.completion_id
        and c.superseded_by is not null
    ) then
      -- Alleen wie zelf in deze groep zit, mag weten dat er opnieuw is ingediend (0416).
      if v_client and not is_group_member(new.group_id) then
        perform weiger_zoals_de_policy('completion_approvals');
      end if;
      raise exception 'Deze voltooiing is vervangen door een nieuwere en is niet meer goed te keuren'
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.fill_approval_subject() from public, anon, authenticated;

create or replace function public.bewaak_begunstigde()
  returns trigger
  language plpgsql
  security definer
  set search_path to 'public', 'pg_temp'
as $$
declare
  v_verdwenen boolean := false;
  v_uid uuid := (select auth.uid());
  -- 0416: een sessie van iemand die niet de eigenaar van dit doel is.
  v_ander boolean := v_uid is not null
    and not exists (select 1 from goals g where g.id = new.goal_id and g.owner_id = v_uid);
begin
  if tg_op = 'UPDATE' then
    -- ⚠️ QS8-820 (5b): een intrekking laat de begunstigde staan. Zonder dit blok
    --    kon een eigenaar die de groep verliet, bij het intrekken een andere
    --    groep of persoon op de straf zetten. De policy laat `cancelled` door
    --    zonder lidmaatschap, en ziet de oude rij niet.
    if new.status = 'cancelled' and old.status is distinct from 'cancelled'
       and (new.beneficiary_group_id is distinct from old.beneficiary_group_id
            or new.beneficiary_user_id is distinct from old.beneficiary_user_id) then
      raise exception 'Een intrekking verandert de begunstigde niet'
        using errcode = 'check_violation';
    end if;

    -- ⚠️ **Precies één geval waarin de getuige leeg mág worden: hij bestaat
    --    niet meer.** Dan heeft de foreign key de kolom gewist, niet een
    --    gebruiker. Staat er nog een profiel of een groep met dat id, dan was
    --    het iemand die de getuige wegpoetst, en dat is wat domeinregel 5
    --    verbiedt: een commitment device gaat niet stilzwijgend uit.
    if old.beneficiary_user_id is not null and new.beneficiary_user_id is null then
      if exists (select 1 from profiles p where p.id = old.beneficiary_user_id) then
        raise exception 'De begunstigde van een commitment is niet weg te halen zolang hij bestaat'
          using errcode = 'check_violation';
      end if;
      v_verdwenen := true;
    end if;

    if old.beneficiary_group_id is not null and new.beneficiary_group_id is null then
      -- ⚠️ QS8-820 (5a): de tweede uitzondering. De groep bestaat nog, maar de
      --    eigenaar is er geen lid meer van, en er komt een persoon voor in de
      --    plaats. Alleen op een verschuldigde straf, en dus alleen via
      --    `herstel_stuurloze_straf()`. De straf gaat niet uit: hij krijgt een
      --    andere getuige.
      if old.status = 'due' and new.status = 'due'
         and old.beneficiary_user_id is null
         and new.beneficiary_user_id is not null
         and not public.straf_groepsband_klopt(old.goal_id, old.beneficiary_group_id) then
        null;
      -- ⚠️ QS8-820 (5a, besluit K2 van Quinten, 23-11): wie de straf afwikkelt
      --    terwijl hij geen lid van de groep is, haalt de groep eraf. Anders leest
      --    de groep na een terugkeer "voldaan" op het woord van de eigenaar. Net
      --    als bij een verdwenen getuige (0244) staat er dan niemand meer op.
      elsif old.status = 'due' and new.status = 'resolved'
         and old.beneficiary_user_id is null
         and new.beneficiary_user_id is null
         and not public.straf_groepsband_klopt(old.goal_id, old.beneficiary_group_id) then
        v_verdwenen := true;
      elsif exists (select 1 from groups g where g.id = old.beneficiary_group_id) then
        raise exception 'De begunstigde van een commitment is niet weg te halen zolang hij bestaat'
          using errcode = 'check_violation';
      else
        v_verdwenen := true;
      end if;
    end if;
  end if;

  -- ⚠️⚠️ **Deze toets stond eerst alleen op INSERT, en dat maakte de trigger
  --    strikt zwákker dan de CHECK die hij verving** — terwijl de kop hierboven
  --    het tegendeel beweerde. Gemeten in de security-ronde van 06-09-2026:
  --    `insert` een beloning zonder getuige, dan `update … set type = 'penalty'`,
  --    en er stond een straf die niemand ooit ziet. Precies de toestand die deze
  --    migratie bestaat om te verbieden, en de test die hem zou vangen bleef
  --    groen omdat hij alleen de INSERT-kant voerde.
  --
  --    Een opgeschreven grendel die niet bestaat is duurder dan geen grendel:
  --    de volgende lezer bouwt erop.
  if new.type = 'penalty'
     and new.beneficiary_group_id is null
     and new.beneficiary_user_id is null
     and not v_verdwenen then
    if v_ander then perform weiger_zoals_de_policy('commitments'); end if;
    raise exception 'Een straf heeft een begunstigde nodig'
      using errcode = 'check_violation';
  end if;

  -- ⚠️ **Jezelf aanwijzen is geen getuige hebben.** `shares_group_with_user()`
  --    is waar voor je eigen id zodra je in één groep zit — die functie joint
  --    `group_members` op zichzelf, en je eigen rij voldoet aan beide kanten.
  --    Gemeten in dezelfde ronde: één gewoon API-verzoek en je hebt een straf
  --    die aan elke grendel voldoet en die letterlijk niemand ziet. Dat is de
  --    lege kring waar de kop van deze migratie over gaat.
  --
  --    Staat hier én in `commitments_insert`: de policy houdt de client tegen,
  --    de trigger ook `service_role`.
  --    Het anker is `goals.owner_id` en niet `auth.uid()`: een straf hoort bij
  --    een doel, en de eigenaar daarvan is degene die de consequentie draagt.
  --    `auth.uid()` is leeg in de rollover en zou de toets daar stilzwijgend
  --    uitzetten.
  if new.beneficiary_user_id is not null
     and exists (
       select 1 from goals g
       where g.id = new.goal_id and g.owner_id = new.beneficiary_user_id
     ) then
    if v_ander then perform weiger_zoals_de_policy('commitments'); end if;
    raise exception 'Je kunt niet je eigen getuige zijn'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke all on function public.bewaak_begunstigde() from public, anon, authenticated;

create or replace function public.bewaak_week_review_periode()
  returns trigger
  language plpgsql
  security definer
  set search_path to 'public', 'pg_temp'
as $$
declare
  v_huddledag smallint;
  -- 0416: een sessie van iemand die geen actief lid van deze groep is.
  v_ander boolean := (select auth.uid()) is not null and not is_group_member(new.group_id);
begin
  -- ⚠️⚠️ **Een opruimactie is geen nieuwe weekafsluiting.** `on delete set null`
  --    op `week_reviews.user_id` is een UPDATE, dus deze trigger vuurt opnieuw
  --    op een rij die jaren oud kan zijn. Zie de kop voor de meting.
  --
  -- ⚠️⚠️ **De uitgang eist dat er níets anders veranderd is dan `user_id`, en
  --    dat is een gerepareerde versie.** Er stond eerst alleen dat de periode en
  --    de groep gelijk moesten blijven — en dat haalde ongemerkt een slot weg:
  --    📏 gemeten dat de eigenaar daarmee de tekst van een weekafsluiting van 69
  --    dagen oud kon herschrijven, waar het venster dat eerder weigerde. In een
  --    accountability-app is dat de rij waar je buddies onder gereageerd hebben.
  --
  --    `to_jsonb(new) - 'user_id'` vergelijkt de hele rij op één kolom na. Dat is
  --    exact wat er bedoeld wordt — *er is niets gebeurd behalve dat de eigenaar
  --    losgekoppeld is* — en het blijft kloppen als er een kolom bij komt, waar
  --    een lijstje van kolomvergelijkingen die stil zou doorlaten.
  if tg_op = 'UPDATE'
     and to_jsonb(new) - 'user_id' = to_jsonb(old) - 'user_id' then
    return new;
  end if;

  if new.group_period_start > current_date + 1
     or new.group_period_start < current_date - 35 then
    if v_ander then return new; end if;
    raise exception 'group_period_start % ligt buiten het toegestane venster',
      new.group_period_start
      using errcode = '22007';
  end if;

  -- ⚠️ Zie de kop: een periode begint op de huddledag van de groep. Zonder deze
  --    toets is elke dag in het venster een geldige "periodestart" en telt De
  --    Ketting zesendertig weken waar er zes waren.
  select g.huddle_day into v_huddledag from groups g where g.id = new.group_id;

  -- Geen groep gevonden betekent dat de foreign key zo meteen afgaat; die
  -- foutmelding is duidelijker dan een zelfbedachte.
  if v_huddledag is not null
     and extract(dow from new.group_period_start)::smallint <> v_huddledag then
    if v_ander then return new; end if;
    raise exception 'group_period_start % is geen periodestart van deze groep',
      new.group_period_start
      using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.bewaak_week_review_periode() from public, anon, authenticated;

create or replace function public.bewaak_teamstraf()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, pg_temp
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_eigenaar uuid;
  v_team     uuid;
  v_fout     boolean := false;
begin
  select g.owner_id into v_eigenaar from goals g where g.id = new.goal_id;

  -- De teamgroep van dit doel als het een aandeel is, anders leeg.
  select t.group_id into v_team
    from team_goal_shares s
    join team_goals t on t.id = s.team_goal_id
   where s.goal_id = new.goal_id;

  if v_team is not null then
    -- 1. Een aandeel: alleen het eigen team.
    if new.beneficiary_group_id is not null and new.beneficiary_group_id <> v_team then
      v_fout := true;
    end if;
    if new.beneficiary_user_id is not null and not exists (
         select 1 from group_members m
          where m.group_id = v_team
            and m.user_id  = new.beneficiary_user_id
            and m.status  <> 'inactive') then
      v_fout := true;
    end if;
    -- 1b. ⚠️ **Besluit van Quinten, 20-11-2026 (~12:20 UTC, vraag V8): een
    --     weekbelofte op een aandeel heeft alleen een teamgenoot als persoonlijke
    --     getuige, nooit de teamgroep.** De weekbelofte (0312–0314) kwam op `main`
    --     na de basis van dit issue. Met de teamgroep als begunstigde zag het team,
    --     en daarmee mogelijk een leidinggevende, elke gebroken week dat iemand zijn
    --     week niet haalde, mét de straftekst. Besluit 29 nam dat schaamtemoment
    --     aan voor één straf op een streefdatum, niet voor een wekelijkse. De
    --     gebruiker kiest zelf wie het wél ziet: één teamgenoot.
    if new.periode_start is not null and new.beneficiary_group_id is not null then
      v_fout := true;
    end if;
    -- 1c. 0416: een eigenaar die zelf niet meer in het team zit, houdt zijn aandeel. Hij kreeg
    --     42501 voor een getuige in het team en deze uitleg voor ieder ander, en kon zo zien
    --     wie er nog in zit. De policy weigert die getuige toch al; nu is het antwoord gelijk.
    if v_uid = v_eigenaar and new.beneficiary_user_id is not null
       and not public.shares_group_with_user(new.beneficiary_user_id) then
      v_fout := true;
    end if;
  else
    -- 2. Een teamgroep is alleen begunstigde van een aandeel.
    if new.beneficiary_group_id is not null and exists (
         select 1 from groups gr
          where gr.id = new.beneficiary_group_id and gr.organization_id is not null) then
      v_fout := true;
    end if;
    -- 3. Besluit M2 (18-11-2026): een collega met wie je alleen het team deelt,
    --    is geen getuige van je privédoel. Dus: deelt de getuige een teamgroep met
    --    de eigenaar, dan moet hij ook een groep zónder organisatie met hem delen.
    --    ⚠️ Niet "moet een groep delen": die eis is van de policy en geldt voor
    --    clients; hier erbij zou hij ongemerkt ook `service_role` binden.
    if new.beneficiary_user_id is not null
       and exists (
         select 1
           from group_members e
           join group_members b  on b.group_id = e.group_id
           join groups gr        on gr.id = e.group_id
          where e.user_id = v_eigenaar and e.status <> 'inactive'
            and b.user_id = new.beneficiary_user_id and b.status <> 'inactive'
            and gr.organization_id is not null)
       and not exists (
         select 1
           from group_members e
           join group_members b  on b.group_id = e.group_id
           join groups gr        on gr.id = e.group_id
          where e.user_id = v_eigenaar and e.status <> 'inactive'
            and b.user_id = new.beneficiary_user_id and b.status <> 'inactive'
            and gr.organization_id is null) then
      v_fout := true;
    end if;
  end if;

  if not v_fout then
    return new;
  end if;

  -- ⚠️ Ook de eigenaar krijgt de melding van de policy als hij geen lid is van de
  --    gekozen groep (securityreview L1). Anders is de eigen hint een orakel op
  --    de vraag of een vreemde groeps-uuid een teamgroep is.
  if v_uid is not null
     and (v_eigenaar is distinct from v_uid
          or (new.beneficiary_group_id is not null
              and not public.is_group_member(new.beneficiary_group_id))) then
    raise exception 'new row violates row-level security policy for table "commitments"'
      using errcode = '42501';
  end if;

  raise exception 'Een afspraak op een teamaandeel blijft in het team, en een team is alleen getuige van een teamaandeel'
    using errcode = 'check_violation',
          hint    = 'teamstraf';
end;
$$;

revoke all on function public.bewaak_teamstraf() from public, anon, authenticated;

commit;
