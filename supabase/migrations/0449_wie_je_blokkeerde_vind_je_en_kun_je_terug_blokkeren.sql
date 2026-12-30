-- 0449_wie_je_blokkeerde_vind_je_en_kun_je_terug_blokkeren.sql — een blokkade verbergt alleen nog wie jíj blokkeerde, zodat de geblokkeerde terug kan blokkeren zonder te zien dát hij geblokkeerd is (QS8-1084)
--
-- DUMP VOORAF: niet nodig voor data, want deze migratie schrijft geen rij. Wel de twee functies bewaren:
--   psql "$PROD_URL" -Atc "select pg_get_functiondef('public.vindbaar_voor_mij'::regproc)" > vindbaar_voor_mij-voor-0449.sql
--   psql "$PROD_URL" -Atc "select pg_get_functiondef('public.mijn_blokkades'::regproc)" > mijn_blokkades-voor-0449.sql
--
-- In `vindbaar_voor_mij()`: een blokkade van de ánder verbergt hem niet meer voor jou (zie hieronder). De regel met de
-- eigen blokkade staat er nog, maar in een andere vorm:
-- laat bewust vallen: where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.id)
-- laat bewust vallen: or (b.blocker_id = p.id and b.blocked_id = (select auth.uid()))
--
-- In `mijn_blokkades()`: dezelfde regel, anders verraadt de lijst wat de zoeklijst niet meer verraadt. De toets op
-- `vindbaar` en de gedeelde groep blijven, in een kortere vorm:
-- laat bewust vallen: case when (p.vindbaar
-- laat bewust vallen: and not exists (select 1 from user_blocks r
-- laat bewust vallen: where r.blocker_id = b.blocked_id
-- laat bewust vallen: and r.blocked_id = (select auth.uid())))
-- laat bewust vallen: or shares_group_with_user(b.blocked_id)
--
-- ROLLBACK-PAD:
--   `vindbaar_voor_mij()` terug naar 0272 en `mijn_blokkades()` terug naar 0448: beide lichamen staan ongewijzigd
--   in die bestanden. De handtekeningen veranderen hier niet, dus `create or replace` met dat lichaam is genoeg;
--   de grants blijven staan. Let op: met alleen één van de twee terug lekt de ander de blokkade (zie hieronder).
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten door Orchestrator U in ronde 14 (25-12-2026): A blokkeert B. B zoekt A en krijgt "Niemand…";
--    `/mensen/<A>` geeft "niet te zien". B kan A dus niet terug blokkeren. `blokkeer()` (0276) zelf werkt voor elk
--    id en geeft altijd `{ok:true}`; wat ontbrak was een plek om op te drukken. `zoek_mensen()` filterde via
--    `vindbaar_voor_mij()` een blokkade in beide richtingen weg, en `/mensen/<id>` toont alleen iets bij een
--    gedeelde groep (`profiel_van_lid()`, 0308). Delen ze een groep, dan kon B al blokkeren; het geval is dus twee
--    vreemden die elkaar via zoeken vonden.
--
-- **Besluit van Quinten (30-12-2026, optie 1, via Orchestrator B op QS8-1084):** `zoek_mensen()` verbergt alleen
-- nog de mensen die jij zelf geblokkeerd hebt. De avatar-policy volgt dezelfde regel. De kaart van iemand die jou
-- blokkeerde ziet er precies zo uit als die van elke andere vreemde, en de Blokkeer-knop staat erop.
--
-- ⚠️⚠️ **Waarom de wijziging in `vindbaar_voor_mij()` zit en niet in `zoek_mensen()` alleen.** Die functie is de
--    ene vraag "zie ik deze vreemde?", en vier plekken stellen hem: `zoek_mensen()`, de avatar-policy
--    (`avatars_select`, 0272), `uitnodigbare_groepen_voor()` en `nodig_uit_voor_groep()` (0442). Zou alleen de
--    zoeklijst de blokkeerder tonen, dan verraadt elk van de andere drie de blokkade: een foto die bij hem niet
--    laadt, een uitnodigknop zonder groepen, of `not_available` waar elke andere vreemde `ok` geeft. Eén regel
--    op één plek, zodat ze niet uit elkaar lopen.
--
-- ⚠️⚠️ **Wat de blokkeerder blijft beschermen, en waar dat staat.** Deze migratie raakt alleen wat B over A te zien
--    krijgt. Wat B met A kan doen, wordt elders tegengehouden, en dat verandert niet:
--      - een uitnodiging van B aan A komt wel in de tabel, maar `groepsuitnodiging_geldig()` (0442) laat haar voor
--        A nooit zien: `blokkade_met_groep()` vindt B als actief lid. B ziet zijn verzonden uitnodigingen niet
--        (`groepsuitnodigingen_select` is `false`), dus voor hem is dat een vraag die onbeantwoord blijft, precies
--        zoals bij een vreemde die niet reageert. Dat de groep daarna "met onbekenden" vastligt, geldt voor elke
--        verzonden uitnodiging en is dus geen verschil;
--      - B komt niet in een groep met A (`blokkade_met_groep()`, 0145), en de koppeling zet ze nooit samen (0447);
--      - het profiel van A ziet B alleen bij een gedeelde groep (`profiel_van_lid()`, 0308), zoals bij elke vreemde.
--    Wat A opgeeft, en dat is het besluit: wie blokkeert om te verdwijnen, blijft voor de geblokkeerde vindbaar op
--    naam en foto tot hij vindbaar uitzet. 📏 Dat was in feite al zo: vindbaar betekent vindbaar voor elk account,
--    dus met een tweede account vond B A toch. Het verdwijnen uit de zoeklijst was juist het signaal dat de
--    blokkade verried.
--
-- ⚠️⚠️ **`mijn_blokkades()` gaat mee, anders lekt de lijst wat de zoeklijst niet meer lekt.** 0448 liet de naam weg
--    bij wie jou blokkeerde, met als reden "die vind je niet via zoeken". Dat is vanaf nu niet meer waar. Bleef de
--    regel staan, dan blokkeert B A terug en ziet hij in zijn lijst "Iemand die je blokkeerde" waar een vindbare
--    vreemde met naam staat: precies het verschil dat 0448 wilde dichten, nu de andere kant op. De vraag van 0448
--    blijft dezelfde ("zou je deze naam ook via zoeken vinden?"), het antwoord is nu de kolom `vindbaar`.
--
-- ⚠️ **Wat dit niet verandert:** je eigen blokkade verbergt nog steeds. Wie jij blokkeerde, staat niet in je
--    zoeklijst en zijn foto laadt niet buiten een gedeelde groep. Dat is je eigen handeling en verraadt niemand
--    iets.
--
-- ---------------------------------------------------------------------------

create or replace function public.vindbaar_voor_mij(other uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from profiles p
     where p.id = other
       and p.vindbaar
       and (select auth.uid()) is not null
       -- ⚠️ Alleen je eigen blokkade (QS8-1084). Een blokkade van de ander verbergt hem niet: dat verschil is
       --    precies wat de blokkade verried.
       and not exists (
         select 1
           from user_blocks b
          where b.blocker_id = (select auth.uid())
            and b.blocked_id = p.id
       )
  );
$$;

comment on function public.vindbaar_voor_mij(uuid) is
  'Of de aanroeper dit profiel buiten een gedeelde groep mag zien: het profiel staat op vindbaar en de aanroeper '
  'heeft het niet zelf geblokkeerd. Een blokkade van de ander telt niet mee: die mag aan niets te zien zijn '
  '(QS8-1084, 0449). Security definer omdat `authenticated` op profiles een kolomgrant heeft die `vindbaar` niet '
  'noemt. QS8-476.';

revoke all on function public.vindbaar_voor_mij(uuid) from public, anon, authenticated;
grant execute on function public.vindbaar_voor_mij(uuid) to authenticated;

create or replace function public.mijn_blokkades()
  returns table (
    user_id      uuid,
    display_name text,
    created_at   timestamptz
  )
  language sql
  stable
  security definer
  set search_path = public, pg_temp
as $$
  select b.blocked_id,
         -- ⚠️ Een naam als je die persoon elders ook zou zien (0448): vindbaar, of een gedeelde groep. Of hij jou
         --    blokkeerde, telt sinds 0449 niet meer mee, want de zoeklijst toont hem dan ook.
         case when p.vindbaar or public.shares_group_with_user(b.blocked_id)
              then p.display_name
         end,
         b.created_at
  from user_blocks b
  join profiles p on p.id = b.blocked_id
  where b.blocker_id = (select auth.uid())
  order by b.created_at desc
  limit 200;
$$;

comment on function public.mijn_blokkades() is
  'De blokkades van de ingelogde gebruiker (QS8-232). De naam staat er alleen bij als die persoon vindbaar is '
  'of een groep met je deelt; anders is display_name null (QS8-1079, 0448). Of hij jou blokkeerde, telt niet '
  'mee (QS8-1084, 0449). ⚠️ Uitsluitend je eigen lijst: er is geen argument.';

revoke all on function public.mijn_blokkades() from public, anon, authenticated;
grant execute on function public.mijn_blokkades() to authenticated;
