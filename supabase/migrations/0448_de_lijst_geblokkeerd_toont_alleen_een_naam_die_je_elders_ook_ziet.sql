-- 0448_de_lijst_geblokkeerd_toont_alleen_een_naam_die_je_elders_ook_ziet.sql — `mijn_blokkades()` geeft een naam alleen nog als je die persoon ook elders zou zien (QS8-1079)
--
-- ⚠️ Voorlopig nummer. Was 0439; na de batch R4b op 25-12-2026 hernummerd naar 0448 (QS8-318). De batch die
--    hem meeneemt, hernummert opnieuw als dat nodig is. Deze migratie raakt alleen `mijn_blokkades()`.
--
-- DUMP VOORAF: niet nodig voor data, want deze migratie schrijft geen rij. Wel de functie bewaren:
--   psql "$PROD_URL" -Atc "select pg_get_functiondef('public.mijn_blokkades'::regproc)" > mijn_blokkades-voor-0448.sql
--
-- laat bewust vallen: select b.blocked_id, p.display_name, b.created_at
--   (de naam komt nu alleen mee als je die persoon elders ook ziet; zie hieronder)
--
-- ROLLBACK-PAD:
--   De definitie uit 0145 terugzetten. Die is ongewijzigd en staat in `0145_melden_en_blokkeren.sql`. De
--   handtekening verandert hier niet, dus `create or replace` met dat lichaam is genoeg; de grants blijven staan.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten in de security-review van QS8-1075 (24-12-2026), en nagelopen met `pg_get_functiondef()`:
--    `mijn_blokkades()` voegde `profiles` aan zonder enige zichtbaarheidstoets. Met een profiel
--    `vindbaar = false` gaf `zoek_mensen()` nul rijen, `blokkeer(<id>)` gaf `{ok:true}` (net als een
--    willekeurige uuid), en daarna gaf `mijn_blokkades()` de huidige naam. Wie andermans id had, bijvoorbeeld
--    een oud-groepsgenoot uit de chat, kon zo blokkeren, de lijst lezen en weer deblokkeren. Zo leerde hij de
--    huidige naam en of het account nog bestaat, ook nadat de ander onvindbaar werd of de groep verliet.
--
-- **Besluit van Quinten (24-12-2026, optie a, op QS8-1079):** een naam staat er alleen als je die persoon ook
-- elders zou zien. Dat is zo als hij vindbaar is of een groep met je deelt. Anders staat er "Iemand die je
-- blokkeerde", met de datum.
--
-- ⚠️⚠️ **"Vindbaar" is hier `profiles.vindbaar`, en níet `vindbaar_voor_mij()`.** Die tweede laat een blokkade in
--    beide richtingen weg, en deze lijst bestaat juist uit blokkades. Met `vindbaar_voor_mij()` zou er nooit
--    een naam staan, ook niet van wie gewoon vindbaar is. De vraag is "zou je deze naam ook via zoeken kunnen
--    vinden als je niet blokkeerde", en dat is de kolom.
--
-- ⚠️⚠️ **Maar wél de blokkade in de andere richting (security-review QS8-1079, Hoog).** Met alleen de kolom
--    las je af dát iemand jou blokkeerde: je vindt hem niet via zoeken, je blokkeert hem, en zijn naam staat
--    er toch, dus is hij vindbaar en verbergt hij zich voor jou. Wie jou blokkeerde, vind je niet via zoeken
--    (`vindbaar_voor_mij()` kijkt beide kanten op), dus volgens het besluit zie je hem ook hier niet. Nu geeft
--    "heeft mij geblokkeerd" dezelfde `null` als "onvindbaar". Alleen jouw eigen blokkade telt hier niet mee.
--
-- ⚠️ **"Een groep delen" is `shares_group_with_user()`**, dezelfde toets als `profiles_select` en
--    `profiel_van_lid()` (0308). Blokkeren zet niemand uit een gedeelde groep, dus een groepsgenoot die je
--    blokkeerde, staat er met naam. Die naam zie je toch al in de ledenlijst.
--
-- ⚠️ **De handtekening blijft gelijk, en `display_name` is `null` als de naam niet zichtbaar is.** Een rij
--    verdwijnt nooit: anders kun je een blokkade niet meer opheffen, en dan is blokkeren een straf en geen
--    instelling (QS8-232). De id blijft erin staan, want die heb je nodig om op te heffen en die had je al.
--    De client toont bij `null` "Iemand die je blokkeerde" met de datum.
--
-- ⚠️ **Wat dit níet dicht:** dat het account bestaat. `blokkeer()` laat een onbestaand id geen rij achter
--    (0145), dus wie blokkeert en een rij in de lijst ziet verschijnen, weet nog steeds dat het id een account
--    is. Het besluit gaat over de naam. Een rij die niet bestaat tonen, is een eigen keuze.
--
-- ---------------------------------------------------------------------------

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
         case when (p.vindbaar
                    and not exists (select 1 from user_blocks r
                                    where r.blocker_id = b.blocked_id
                                      and r.blocked_id = (select auth.uid())))
                or public.shares_group_with_user(b.blocked_id)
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
  'of een groep met je deelt; anders is display_name null (QS8-1079, 0448). '
  '⚠️ Uitsluitend je eigen lijst: er is geen argument.';

revoke all on function public.mijn_blokkades() from public, anon, authenticated;
grant execute on function public.mijn_blokkades() to authenticated;
