-- 0367_een_accountverwijdering_vergrendelt_eerst_de_organisaties_en_dan_de_groepen.sql — een
-- accountverwijdering neemt haar organisaties, verzoeken en groepen vooraf, zodat
-- ze niet meer met 40P01 botst met wie het lid uitzet of het team archiveert (QS8-963).
--
-- ⚠️ **Het nummer is voorlopig**: wie als tweede merget, hernummert (QS8-318).
--
-- ROLLBACK-PAD:
--   -- `verwijder_mijn_account()` woordelijk terug uit
--   -- 0322_de_laatste_beheerder_sluit_de_deur.sql (sectie 2). Eén `create or
--   -- replace` met dezelfde handtekening; geen tabel, kolom, grant of rij verandert.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Securityreview van QS8-892 (M1). 📏 Nagespeeld op de lokale stack met twee
-- sessies en een rem (22-12-2026), op het lichaam van 0322. `40P01` met:
--   - `archiveer_organisatie()`, `zet_organisatielid_uit()` en `verwijder_lid()`
--     als het lid een open afrondaanvraag van een teamdoel heeft;
--   - `verwijder_lid()` in een gewone groep als het lid die groep maakte;
--   - `beslis_lidmaatschapsverzoek()` als het lid die groep maakte en er een open
--     verzoek heeft staan.
-- `archiveer_groep()` botst vandaag niet; dat komt met de trigger van QS8-892.
-- Postgres draait er één terug, dus er bleef niets half staan, maar iemand kreeg
-- een onbegrijpelijke fout.
--
-- **De cyclus.** De tegenspeler neemt de organisatie of de groep (`for update`) en
-- daarna een rij van het lid. De verwijdering had die rijen al, en vroeg daarna pas:
--   - de groep, via `groups.created_by … on delete set null`;
--   - de groep én de organisatie, via `team_goals`. De set null raakt die rij en
--     `afronding_vervalt_bij_vertrek()` (0361) raakt hem in dezelfde transactie nog
--     een keer; dan controleert Postgres elke foreign key van de rij opnieuw.
--
-- **De volgorde is nu overal: organisatie → verzoek → groep → rijen van het lid.**
--
-- ⚠️⚠️ **Alleen de groepen vooraf is niet genoeg.** Dat was het voorstel in het
--    issue. 📏 Gemeten: dan blijven `archiveer_organisatie()` en
--    `zet_organisatielid_uit()` omvallen, want die houden de organisatie al vast
--    en wachten op de groep, terwijl de verwijdering de groep heeft en onderweg de
--    organisatie vraagt.
--
-- ⚠️ **Het verzoekenblok hoort bij het groepenblok.** `beslis_lidmaatschapsverzoek()`
--    neemt het verzoek vóór de groep. Neemt de verwijdering alleen de groep vooraf,
--    dan ontstaat daar een nieuwe cyclus. 📏 Gemeten: zonder dat blok `40P01`.
--
-- ⚠️ **`for key share` en niets zwaarders.** Dat is de lock die de foreign keys
--    onderweg toch al nemen. `slaap_stille_groepen()` wijzigt meerdere groepen in
--    één transactie zonder vaste volgorde; een zwaardere lock op alle groepen van
--    het lid zou daarmee een nieuwe cyclus geven (beredeneerd, niet gemeten).
--
-- ⚠️ **Een uitgezet lid (`inactive`) telt niet mee in de ledentak**, en dat is een
--    keuze (securityreview, L1). Alleen een rij die als actor én als onderwerp naar
--    hem wijst geeft daar nog een cyclus, en geen enkel apppad schrijft die. Zonder
--    het filter nemen twee mensen die elkaar uit een sologroep zetten elkaars groep
--    `for key share`, en botsen ze als ze tegelijk hun account verwijderen
--    (beredeneerd): een cyclus erbij die wél langs de app te maken is.
--
-- ⚠️ **Wat er gewist wordt, verandert niet.** Het lichaam is woordelijk dat van
--    0322 (de laatste definitie), plus de drie blokken en `order by g.id` in de
--    lus over sologroepen: die verzwaart de groepslock (`archiveer_groep()`), en
--    zonder vaste volgorde kan dat botsen met de verwijdering van wie twee van
--    die groepen maakte (beredeneerd, niet gemeten). De twee uitzonderingen op
--    het systeembericht (QS8-335 en QS8-736) staan er ongewijzigd in.
--
-- ⚠️ **Een `union all` en geen `or`-keten** voor de groepen: een `or` over
--    subselects leest heel `groups` (de les van 0362, M1).
--
-- De naad staat onder test in `tests/rls/accountverwijdering-lockvolgorde.test.ts`.
--
-- Idempotent: één `create or replace` met dezelfde handtekening; de grants blijven staan.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.verwijder_mijn_account()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  mij  uuid := auth.uid();
  solo record;
  v_berichten integer := 0;
  v_prestaties integer := 0;
begin
  if mij is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  -- ⚠️⚠️ QS8-659 (security-ronde, K1): **eerst de organisaties, dan pas de
  --    rest.** De cascade hieronder lockt een teamgroep (`groups.created_by`
  --    set null) vóór de statementtrigger van 0322 de organisatierij vraagt;
  --    `verlaat_organisatie()` en `zet_organisatielid_uit()` doen het andersom
  --    (organisatie, dan via de vertrek-trigger van 0317 de teamgroep). 📏 Met
  --    drie sessies gemeten: 40P01, en de accountverwijdering viel om. Door de
  --    organisaties hier als eerste te nemen, op volgorde van id, is de volgorde
  --    overal organisatie → groep. Ook de organisaties die hij aanmaakte
  --    (`organizations.created_by` set null, 0316): daar zat dezelfde inversie.
  perform 1
    from organizations o
   where o.created_by = mij
      or o.id in (select m.organization_id from organization_members m
                   where m.user_id = mij and m.role = 'admin' and m.status = 'active')
   order by o.id
     for no key update;

  -- ⚠️⚠️ QS8-963 (0367): **en dan de rest van de keten: organisatie, verzoek,
  --    groep.** Wie een lid uit een groep haalt of een organisatie archiveert,
  --    neemt eerst de organisatie of de groep (`for update`) en daarna een rij
  --    van dat lid. De cascade hieronder deed het andersom en brak met 40P01.
  --    De uitleg en de meting staan in de kop van 0367.
  --
  --    `for key share` is wat de foreign keys onderweg toch al nemen. ⚠️ Niet
  --    zwaarder: `slaap_stille_groepen()` houdt meerdere groepen ongeordend vast.
  perform 1
    from organizations o
   where o.id in (select m.organization_id from organization_members m where m.user_id = mij)
   order by o.id
     for key share;

  -- `beslis_lidmaatschapsverzoek()` neemt het verzoek vóór de groep.
  perform 1
    from group_join_requests r
   where r.user_id = mij
     and r.status  = 'pending'
   order by r.id
     for update;

  perform 1
    from groups g
   where g.id in (
           select e.id from groups e where e.created_by = mij
           union all
           select m.group_id from group_members m where m.user_id = mij and m.status <> 'inactive'
           union all
           select t.group_id from team_goals t where t.created_by = mij
           union all
           select t.group_id from team_goals t where t.afronding_gevraagd_door = mij
           union all
           select t.group_id from team_goals t where t.afronding_goedgekeurd_door = mij)
   order by g.id
     for key share;

  -- ⚠️ Laatste beheerder van een groep met andere leden? Dan eerst het
  --    beheerderschap overdragen. Zonder deze regel blijft er een groep achter
  --    die niemand meer kan beheren: de code niet roteren, geen lid uitzetten,
  --    de groep niet opheffen. Dat is geen verwijdering maar een wrak.
  if exists (
    select 1
    from group_members mijn
    where mijn.user_id = mij
      and mijn.role    = 'admin'
      and mijn.status <> 'inactive'
      and exists (
        select 1 from group_members ander
        where ander.group_id = mijn.group_id
          and ander.user_id <> mij
          and ander.status <> 'inactive'
      )
      and not exists (
        select 1 from group_members mede
        where mede.group_id = mijn.group_id
          and mede.user_id <> mij
          and mede.role     = 'admin'
          and mede.status  <> 'inactive'
      )
  ) then
    return jsonb_build_object('ok', false, 'reason', 'last_admin');
  end if;

  -- ⚠️ Sinds 0102: de groepen waarvan ik het énige actieve lid ben, gaan mee het
  --    archief in. Anders blijft er een `active` groep staan met nul leden en een
  --    werkende uitnodigingscode, en loopt een wildvreemde er als enig,
  --    niet-beherend lid binnen.
  --
  -- ⚠️ **Via `archiveer_groep()` en niet met een eigen schrijfopdracht op de
  --    groepstabel**, om dezelfde reden als in `verlaat_groep()` §6b:
  --    `groups.status` is een gepinde kolom, en `npm run pin:controle` maakte de
  --    eerste versie hiervan terecht rood.
  --
  -- ⚠️ Dit werkt alleen vóór de delete: `archiveer_groep()` eist een actieve
  --    beheerder, en dat ben ik in mijn eigen solo-groep nog.
  for solo in
    select g.id
    from groups g
    where g.status <> 'archived'
      -- ⚠️ QS8-659 (A1): een teamgroep is van de organisatie en niet van
      --    degene die er toevallig als laatste in zit. Een buitenstaander kan er
      --    niet in (de teamlid-trigger van 0317), dus de reden van 0102 om een
      --    lege groep dicht te zetten geldt hier niet — en gearchiveerd kan
      --    niemand een team heropenen (QS8-653, L1).
      and g.organization_id is null
      and exists (
        select 1 from group_members m
        where m.group_id = g.id and m.user_id = mij and m.status <> 'inactive'
      )
      and not exists (
        select 1 from group_members m
        where m.group_id = g.id and m.user_id <> mij and m.status <> 'inactive'
      )
    -- QS8-963: op id, want `archiveer_groep()` verzwaart hier de lock van hierboven.
    order by g.id
  loop
    perform archiveer_groep(solo.id, true);
  end loop;

  -- ⚠️⚠️ **QS8-335, en zie de kop.** Dit blok is de enige plek in de codebase waar
  --    een systeembericht gewist wordt. Het staat vóór de delete omdat
  --    `chat_messages.subject_id` daarna `null` is — de foreign key staat op
  --    `set null` — en het bericht dan niet meer aan mij te koppelen valt. Ná de
  --    delete is dit blok een no-op, en dat is precies het gat dat het dicht.
  --
  --    De twee gebeurtenissen zijn de enige die `meld_commitment()` plaatst, en
  --    allebei zetten ze mij als `subject_id`. De grens is bewust smal: dit gaat
  --    over consequenties die ik zelf ben aangegaan, niet over alles wat er ooit
  --    over mij gezegd is.
  delete from chat_messages
   where subject_id = mij
     and type = 'system'
     and system_event in ('commitment_due', 'commitment_unlocked');
  get diagnostics v_berichten = row_count;

  -- ⚠️ Overgenomen uit 0309 bij het hernummeren (20-11-2026): deze tak is
  --    gebouwd op het lichaam van 0247, van vóór 0309, en zonder dit blok zette
  --    0322 de tweede uitzondering stil terug (registerdrift, QS8-358).
  -- ⚠️⚠️ **QS8-736, de tweede benoemde uitzondering — zie de kop van 0309.** Het
  --    prestatiebericht noemt de persoon en de prestatie en wordt alleen op een
  --    uitdrukkelijke handeling geplaatst; wie zijn account opzegt, neemt het mee.
  --    **Alleen dit ene type**, en een eigen statement met een eigen filter: de
  --    lijst hierboven is de grens van QS8-335 en wordt niet verruimd. Zelfde
  --    reden voor de volgorde: ná de delete is `subject_id` `null` en vindt dit
  --    blok niets meer.
  delete from chat_messages
   where subject_id = mij
     and system_event = 'prestatie_gedeeld';
  get diagnostics v_prestaties = row_count;

  delete from auth.users where id = mij;

  return jsonb_build_object(
    'ok', true,
    'systeemberichten_gewist', v_berichten,
    'prestatieberichten_gewist', v_prestaties
  );
end;
$function$;
