# Een groep kiest of een voltooiing goedkeuring vraagt — QS8-926 (B66), migratie 0367

**Datum:** 22-12-2026 · **Issue:** QS8-926 · **Status:** gebouwd op de lokale stack, wacht op de uitrol van 0367.

## Wat het is

`groups.goedkeuring_verplicht` (standaard `true`). Staat hij uit, dan telt een voltooiing in die groep meteen
(`approved`, punten, reeks, weekpassen, risico), zonder dat een buddy ernaar kijkt, mits niets anders een buddy eist.
Alleen `zet_groepsgoedkeuring()` zet hem: beheerder, bevestiging, een `group_events`-rij en een systeembericht.

## ⚠️ Besloten door Quinten 22-12-2026 (reactie op QS8-926): 1a en 2a

Dit raakt wat een gebruiker beloofd wordt (domeinregel 5 en 11; grens 1), en daarom een besluit van Quinten (V1 (a), V2 (a)):

- **1a.** Alleen de nieuwe toestand "zelf bevestigd" kan nooit een straf of belofte laten vervallen. De drie bestaande
  gaten (een `pending` week houdt een belofte, de termijnroute `keur_vastgelopen_goedkeuringen_goed`, `rond_doel_af`
  zonder buddy) zijn QS8-941 en zijn niet aangeraakt.
- **2a.** Staat er op het doel een commitment `penalty` op `set` (doelstraf of weekbelofte), dan gaat de voltooiing altijd
  naar `pending`, ook in een groep met goedkeuren uit. Een weekbelofte aangaan voor een week waarin al een zelf bevestigde
  voltooiing staat, wordt geweigerd. Een andere lezing verandert alleen `goedkeuring_nodig()` en `bevries_belofteperiode()`.

## ⚠️ Security-review van 22-12-2026: vier fixes in dezelfde migratie

K1, H3 en H5 zijn besloten door Quinten op 22-12-2026 (reactie op QS8-926); H1 en H2 zijn gewone gaten, door Quinten in de strengste vorm bevestigd.

- **K1 (kritiek, besloten door Quinten 22-12-2026).** Een zelf bevestigde week verdient **geen weekpas**; reeks en punten tellen wel.
  `verdien_weekpassen()` (laatste definitie 0353) telt een week met een actieve zelf bevestigde voltooiing niet mee, noch voor
  het recht noch voor de mijlpaaldatum. Het zit in het tellen en niet in de aanroeper, want ook een latere buddy-week roept
  de functie aan. 📏 Gemeten: een week met `approved` telt ook in `verbruik_weekpas()`, `weekpas_achteraf_belet()`,
  `plan_adempauze()`, `weekpas_standen()` en het venster in `sluit_verstreken_weken_af()`, maar daar is het een **andere**
  week dan de gemiste (zelfde goal, zelfde cyclus), en een zelf bevestigde week in dezelfde cyclus als een gemiste legt
  terecht geen venster (de cyclus is gehaald). Alleen de bron van een pas is gedicht. Zonder K1 maakte een pas een gemiste week
  ongedaan en daarmee een weekbelofte (`r3.sql`); nu wordt de belofte `due`.
- **H1 (hoog).** Zelf bevestigen kan alleen voor de lopende cyclus van de eigenaar (`eigenaarsdatum()`): een voorbije week
  (tot 52 cycli terug) of een week vooruit gaat altijd naar `pending`.
- **H2 (hoog).** De monotone grendel geldt per **doel én cyclus**. Een nieuwe week in een begonnen cyclus erft `true` van elke
  andere week van dat doel in die cyclus (ook gesloten of `cancelled`), en van een ontkoppeling van een groep met goedkeuren
  aan waarvan de datum in die cyclus valt. Die ontkoppelingen staan in `goedkeuring_ontkoppelingen` (RLS aan, vier policies op
  `false`, geen grant; alleen definers schrijven en lezen). Dekt `sluit_weekdoel_af`, `schuif_weekdoel_door` en een week
  vooruit (die volgt de nieuwe stand, `ververs_goedkeuring_vereist()` zet hem terug bij koppelen).
- **H3 (domeinregel 11, keuze a, besloten door Quinten 22-12-2026).** De toestand "een straf of belofte op `set` op een doel dat aan een groep zonder
  goedkeuring hangt" kan niet bestaan: een straf aangaan (`commitments_straf_zonder_goedkeuring`), een doel met straf aan zo'n
  groep koppelen (`goal_group_links_straf_zonder_goedkeuring`) en goedkeuren uitzetten zolang een gekoppeld doel van een actief
  lid een straf op `set` draagt (reden `straf_loopt`, zonder persoon of doel) worden alle drie geweigerd. 2a blijft staan als
  tweede slot, en wordt getoetst door de toestand met een kortstondig omgezette groep te bouwen (geen `disable trigger`).
  ⚠️ **`straf_loopt` is een benoemde verruiming van domeinregel 11 (H5, besloten door Quinten 22-12-2026, keuze a, zonder
  later (c)).** Wat hij vrijgeeft: een beheerder kan door op uitzetten te drukken stil peilen dát er in de groep een straf of
  belofte loopt, want een weigering laat geen spoor na (geen `group_events`, geen bericht). In een groep van twee weet hij dan
  van wie. ⚠️ **En hij kan er meer uit afleiden dan dát:** een groepslid ziet de streefdatum van een ander. Peilt een
  beheerder na een verstreken streefdatum en krijgt hij nog `straf_loopt`, dan weet hij in de praktijk dat het lid zijn
  deadline miste en dat de straf verschuldigd is (`due`); in een groep van twee ook van wie. Telde `straf_loopt` alleen `set`,
  dan gaf de omslag rond de deadline hetzelfde prijs, dus dit hoort bij het mechanisme en is er niet uit te halen zonder de
  weigering zelf te verliezen. Wat hij niet ziet: de tekst van de straf, de begunstigde en, in het algemeen, welk doel het is (in een groep van twee, of als maar één doel van het lid over zijn streefdatum is, leidt hij ook dat af, want de streefdatum is zichtbaar); de reden noemt
  geen persoon en geen doel. **Herbevestigd: besluit Quinten 22-12 ronde 2** (s1, keuze a1; reactie op QS8-926), ook met het gevolg "wélk doel". In dezelfde ronde zijn de afdrukken van PR #959 akkoord (s2, keuze a). Er komt geen weergave van de geweigerde poging voor het lid of de groep: dat kanaal is met opzet niet gebouwd.
  Hij is hard nodig, want zonder deze weigering kon goedkeuren uit gaan terwijl een straf op goedkeuring rekent.
- **H4 (herreview).** De bewaaktrigger geldt alleen voor het aangaan; `beslis_deadline_verzoek()` zet een doelstraf van `due`
  terug naar `set` en mag niet omvallen. `straf_loopt` telt daarom ook een doelstraf op `due` (`periode_start is null`).
- **M1, L2 (herreview).** De bewaaktriggers nemen eerst het doel (`for no key update`) en dan de groepen `for share` (botst
  met de `for update` van de schakelaar, volgorde doel dan groep, geen kring);
  `goedkeuring_ontkoppelingen` heeft hoogstens een rij per doel, groep en dag (`eigenaarsdatum()`).
- **N1 en N2 (slotreview).** De koppeltrigger gebruikt dezelfde straftoets als `straf_loopt` (`set`, of een doelstraf op
  `due`): anders kon een doel met een `due`-doelstraf aan een groep zonder goedkeuring gekoppeld worden, en zette een uitstel
  haar terug naar `set`. En een gearchiveerde groep telt **mee**: `heropen_groep()` zet hem zonder toets terug naar actief,
  dus L1 van de herreview (archief uitzonderen) is teruggedraaid. `heropen_groep()` zelf opent geen weg: hij zet alleen
  `status`, en de toestand kan nu nergens ontstaan. Per weg een test (aangaan, koppelen, archiveren plus heropenen, uitzetten) en
  een invariant.
- **L1 (open, met reden).** `weekly_goals.goedkeuring_vereist` en `completions.zelf_bevestigd` zijn leesbaar voor wie de rij
  mag lezen. Een kolom-`revoke` doet niets naast de tabelbrede SELECT-grant (gemeten: `relacl` van beide tabellen is
  `authenticated=r`); weghalen vraagt een tabelbrede revoke met een kolomlijst en breekt elke `select *` en elk
  `.select('*')`. Beide zijn positieve signalen (een week die telt) en niet af te leiden naar een gemiste week.

## ⚠️ De weigering van H3 verraadt een ander niets (QS8-994, 22-12-2026)

Een before-trigger antwoordt vóór de RLS-policy. `bewaak_straf_zonder_goedkeuring()` en
`bewaak_koppeling_straf_zonder_goedkeuring()` gaven een niet-eigenaar daardoor 23514 waar de policy 42501 geeft. Aan dat
verschil was te lezen of andermans doel aan een groep zonder goedkeuring hangt, en via koppelen dát er een straf op
andermans doel staat (domeinregel 11). Een eigenaar kon zo ook van een vreemde groep aflezen hoe die bevestigt.

Wie de rij niet mag schrijven, krijgt nu woordelijk het antwoord van de policy. Voor de eigenaar en zonder sessie verandert
er niets: de uitleg "zonder goedkeuring" waar de app op leunt, blijft. Er wordt niets extra toegelaten.

📏 IJking, met de hand (tests `H3-e` en `H3-f` in `tests/rls/zelf-bevestigen.test.ts`):

| Gebroken | Rood |
|---|---|
| eigenaarstoets uit de straftrigger | H3-e |
| eigenaarstoets uit de koppeltrigger | H3-f |
| lidtoets uit de koppeltrigger | H3-f |
| straftrigger antwoordt ook de eigenaar met 42501 | H3-a, N2 |
| koppeltrigger antwoordt ook de eigenaar met 42501 | H3-b, NAAD 24 |

De security-reviewer las deze wijziging op 22-12-2026: geen lek meer gevonden, geen definer-pad gebroken. Gelezen, niet
door hem gemeten.

## Overige afspraken (akkoord orchestrator)

- De punten van een zelf bevestigde week krijgen `group_id` van de enige gekoppelde groep, en `null` bij meer groepen.
- Een lopende `pending` week blijft `pending` bij uitzetten. Een zelf bevestigde week blijft `approved` bij aanzetten.
- Een vindbare groep, een teamgroep en een automatisch gevormde groep houden goedkeuring verplicht (CHECK's). Vindbaar maken
  van een groep met goedkeuren uit geeft de reden `goedkeuring_uit` in `zet_groepsontdekbaarheid()`.
- De bewijseis (`enforce_evidence_policy()`) blijft gelden.

## ⚠️ De definer-ratel van de adviseur gaat na de uitrol van 109 naar 110

Er komt precies één bevinding `authenticated_security_definer_function_executable` bij: **`zet_groepsgoedkeuring(p_group_id
uuid, p_aan boolean, p_bevestigd boolean)`**. 📏 Gemeten in de lokale opbouw met `has_function_privilege('authenticated', …)`
over alle definers die 0367 aanmaakt of herdefinieert. Van die functies zijn er maar twee uitvoerbaar voor `authenticated`.
`zet_groepsontdekbaarheid(uuid, boolean, boolean)` is de tweede, en die stond al in de 109: zijn grant komt uit 0144 en zijn
handtekening verandert niet. Alle andere nieuwe definers zijn triggerfuncties of interne helpers. Hun `revoke` noemt
`authenticated`, en `tests/rls/functiegrants.test.ts` legt dat vast.

**Waarom hij niet te voorkomen is.** De functie is de enige schrijver van `groups.goedkeuring_verplicht`, en die kolom is
met opzet voor geen enkele client schrijfbaar. In dezelfde transactie schrijft hij ook een `group_events`-rij en een
systeembericht. Een client mag geen van die drie schrijven: de kolom heeft geen grant, en voor een systeembericht geldt de
allowlist-CHECK, die een client-insert weigert. Als `security invoker` zou de functie precies die grants nodig hebben, en
dan kan een client de schakelaar zonder bevestiging en zonder spoor omzetten. Dat verbiedt domeinregel 3. Het is dezelfde
vorm en dezelfde reden als `zet_groepsklassement()` (0336) en `zet_groepszichtbaarheid()`. De functie heeft `set search_path
= public, pg_temp`. Ze is niet uitvoerbaar voor `anon`. De eerste toets is `auth.uid()`. Een reden als `teamgroep` of `automatisch` krijgt
alleen wie de groep al mag lezen, en de beheerderstoets (`is_group_admin()`) komt vóór elke schrijfactie. 📏 Nagelopen
met `pg_get_functiondef()` in de lokale opbouw.

**Wordt zwaarder als:** de functie ooit iets anders teruggeeft dan een reden en een stand. Of als ze uitvoerbaar wordt voor
`anon`. Of als de beheerderstoets niet meer vóór elke schrijfactie staat, of een weigerreden bereikbaar wordt voor wie de groep niet mag lezen. Dan is het geen bekende vorm meer maar een nieuwe opening. Het
plafond gaat pas omhoog na een meting op productie (`get_advisors`, alleen lezen) die per naam laat zien dat er precies deze
ene bij is gekomen en geen andere.

## Metingen en keuzes

- 📏 Weekdoelen bestaan vooruit: `weekdoel_cyclus_klopt()` laat een cyclus toe tot `vandaag + 7`. De monotone grendel
  (`weekly_goals.goedkeuring_vereist`) laat een begonnen week bij ontkoppelen staan en laat een week vooruit de nieuwe stand
  volgen (`cycle_start_date > eigenaarsdatum(owner)`). Dat sluit de uitweg: ontkoppel van groep A (aan), rond af via B (uit),
  koppel terug.
- 📏 `verwachte_weekdoelstatus()` (0096) kende geen week die `approved` is zonder goedkeuring; `herstel_weekdoelstatus()` zou
  hem terugzetten naar `pending` zonder de punten terug te draaien. Daarom herdefinieerd, en getoetst met
  `weekdoelstatus_afwijkingen()` in `tests/rls/zelf-bevestigen.test.ts`.
- Effecten van `award_points_on_approval()` bij zelf bevestigen: mee zijn status, ronde, ledgerrij (`zelf_bevestigd = true`),
  weekpassen, reeks (en daarmee de badges) en risico; XP volgt uit de ledgerrij. Niet mee zijn `review_given`, het bericht
  `completion_approved` en `completion_pending`: er is geen goedkeurder, en zo'n bericht zou onwaar zijn.
- Types: `database.types.ts` is niet hergenereerd; een regeneratie vanaf de lokale stack neemt elke nog niet uitgerolde
  migratie mee. De brug staat in `src/modules/buddies/goedkeuring.tijdelijk.ts`.
