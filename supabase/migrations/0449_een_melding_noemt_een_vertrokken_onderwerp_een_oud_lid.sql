-- 0449_een_melding_noemt_een_vertrokken_onderwerp_een_oud_lid.sql — `openstaande_meldingen()` noemt het onderwerp alleen bij naam zolang het lid is (QS8-1089)
--
-- ⚠️ Voorlopig nummer; de batch die hem meeneemt, hernummert als dat nodig is (QS8-318). QS8-1082 (#1126) draagt
--    ook een 0449; wie als tweede merget, hernummert.
--
-- DUMP VOORAF: niet nodig voor data, want deze migratie schrijft geen rij. Wel de functie bewaren:
--   psql "$PROD_URL" -Atc "select pg_get_functiondef('public.openstaande_meldingen'::regproc)" > meldingen-voor-0449.sql
--
-- ROLLBACK-PAD:
--   drop function if exists public.openstaande_meldingen(integer, timestamptz, uuid);
--   en stap 7 van 0398 opnieuw draaien (lichaam, revoke, grant en comment). Een `drop`, want het teruggegeven type
--   verandert: er komt een kolom bij.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Security-review QS8-1082 (30-12-2026), bevinding M1: `openstaande_meldingen()` haalde `display_name` uit
--    `profiles` zonder te toetsen of het onderwerp nog lid is. Een beheerder die de afspraak van een vertrokken starter
--    zelf meldt (dat mag, besluit Quinten 30-12), las in de meldingenlijst diens naam van nu, ook nadat die onvindbaar
--    werd en zijn naam veranderde, en zolang hij de melding openliet. 0449 van QS8-1082 sloot die deur alleen voor
--    gewone leden.
--
-- **Besluit Quinten (30-12-2026, QS8-1089):** dezelfde toets als QS8-1082. Wie geen niet-inactief lid van deze groep
-- is, heet "Een oud-lid". Er wordt geen naam vastgelegd op het moment van melden.
--
-- ⚠️ **Voor elke route, ook de platformbeheerder (b en c).** De toets hangt aan het onderwerp en de groep, niet aan de
--    lezer. De beoordelaar houdt `subject_id`, dus afhandelen kan nog: de uuid is geen naam.
--
-- ⚠️ **Gekeken en niet veranderd (zie het beslisdocument):**
--    - `getuigenissen()` toont de eigenaar alleen zolang `deelt_groep_met_eigenaar()`: vertrekt hij uit elke gedeelde
--      groep, dan valt de hele rij weg, naam en al.
--    - `aanvragers_van_groep()` gaat per definitie over iemand die geen lid is, en de naam hoort bij zijn eigen open
--      verzoek (0425). Dezelfde toets zou elke aanvrager naamloos maken.
--
-- Het lichaam is een kopie van 0398 stap 7 (het nieuwste op main), met alleen de toets op de naam en de kolom
-- `onderwerp_vertrokken` aan het eind erbij.
--
-- De drie regels hieronder veranderen alleen van vorm: de naam krijgt de lidtoets, en `soort` krijgt een komma omdat
-- er een kolom achter komt (registerdrift, QS8-766).
-- laat bewust vallen: soort text
-- laat bewust vallen: p.display_name,
-- laat bewust vallen: r.soort
--
-- ---------------------------------------------------------------------------

drop function if exists public.openstaande_meldingen(integer, timestamptz, uuid);

create or replace function public.openstaande_meldingen(
  p_limit  integer     default 20,
  p_na_at  timestamptz default null,
  p_na_id  uuid        default null
)
returns table (
  id                        uuid,
  group_id                  uuid,
  groepsnaam                text,
  subject_id                uuid,
  onderwerp_naam            text,
  reden                     text,
  toelichting               text,
  bericht_kopie             text,
  status                    text,
  created_at                timestamptz,
  meldingen_over_onderwerp  integer,
  via_escalatie             boolean,
  soort                     text,
  onderwerp_vertrokken      boolean
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  -- ⚠️ **M3 — de voorpoort, en die staat er om onwrikbare regel 12.** Het filter
  --    eronder is een functieaanroep per rij en dus niet te indexeren; voor de
  --    gebruiker die geen beheerder is en nergens escaleert, raakte de scan élke
  --    open melding op het platform aan. 📏 Gemeten bij 5000 open meldingen:
  --    `Rows Removed by Filter: 5000`, 58 ms, nul rijen — bij élk profielbezoek,
  --    want de ingangskaart vraagt er één op. Deze conjunct is een scalaire
  --    subquery, dus Postgres rekent hem één keer uit en slaat de scan over.
  select r.id,
         r.group_id,
         g.name,
         r.subject_id,
         -- QS8-1089 (0449): de naam alleen zolang het onderwerp nog lid is van de groep van de melding. Daarna
         --    `null` en `onderwerp_vertrokken`, en de app toont "Een oud-lid". De beoordelaar houdt `subject_id`.
         case when exists (select 1 from public.group_members m
                            where m.group_id = r.group_id
                              and m.user_id = r.subject_id
                              and m.status <> 'inactive')
              then p.display_name end,
         r.reden,
         r.toelichting,
         r.bericht_kopie,
         r.status,
         r.created_at,
         -- ⚠️ **M2 — `distinct` op de melder.** De kop van 0296 legt dit getal
         --    uit als *"vijf mensen melden dezelfde persoon"*, en dat is precies
         --    wat `count(*)` niet meet: 📏 één melder haalde er met het
         --    dagquotum van `meldingen_over()` twintig, en het scherm toonde
         --    "20 meldingen over deze persoon" zonder dat er een manier was om
         --    te zien dat het één iemand was — `reporter_id` is er immers met
         --    opzet uit.
         (select count(distinct a.reporter_id)::integer
            from public.reports a
           where a.group_id = r.group_id
             and a.subject_id = r.subject_id
             and a.status = 'open'
             -- ⚠️ Alleen wat deze lezer zelf mag zien: anders verraadt het getal via route (c) hoeveel andere
             --    klachten er lopen die de groep zelf afhandelt (security-review QS8-948).
             and (public.mag_melding_als_beheerder(a.group_id)
                  or public.mag_melding_als_escalatie(a.group_id, a.subject_id)
                  or public.mag_melding_als_afspraak(a.group_id, a.soort, a.subject_id, a.reporter_id))),
         not public.mag_melding_als_beheerder(r.group_id),
         r.soort,
         not exists (select 1 from public.group_members m
                      where m.group_id = r.group_id
                        and m.user_id = r.subject_id
                        and m.status <> 'inactive')
  from public.reports r
       join public.groups   g on g.id = r.group_id
       join public.profiles p on p.id = r.subject_id
  where r.status = 'open'
    and (select public.moderatiepoort())
    -- ⚠️ **K1 — één conjunct over béide routes.** Hij stond alleen in route (a),
    --    en route (b) vuurt juist wanneer het onderwerp beheerder is. Wie het
    --    onderwerp is, beoordeelt niet.
    and r.subject_id <> (select auth.uid())
    and (public.mag_melding_als_beheerder(r.group_id)
         or public.mag_melding_als_escalatie(r.group_id, r.subject_id)
         or public.mag_melding_als_afspraak(r.group_id, r.soort, r.subject_id, r.reporter_id))
    -- ⚠️ De cursor, en beide helften of geen van beide — zelfde vorm als
    --    `openstaande_beoordelingen()` (0125).
    and (p_na_at is null or p_na_id is null
         or (r.created_at, r.id) < (p_na_at, p_na_id))
  order by r.created_at desc, r.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
$function$;

revoke all on function public.openstaande_meldingen(integer, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.openstaande_meldingen(integer, timestamptz, uuid) to authenticated;

comment on function public.openstaande_meldingen(integer, timestamptz, uuid) is
  'Openstaande meldingen voor de groepsbeheerder, plus de gevallen die de groep zelf niet kán afhandelen voor de '
  'platformbeheerder — QS8-586, versmald in 0297, met de soort sinds 0398. Zonder reporter_id, en nooit over jezelf. Sinds 0449 (QS8-1089) geen naam van een onderwerp dat geen lid meer is.';
