# Een groep kiest of een voltooiing goedkeuring vraagt — QS8-926 (B66), migratie 0367

**Datum:** 22-12-2026 · **Issue:** QS8-926 · **Status:** gebouwd op de lokale stack, wacht op de uitrol van 0367.

## Wat het is

`groups.goedkeuring_verplicht` (standaard `true`). Staat hij uit, dan telt een voltooiing in die groep meteen
(`approved`, punten, reeks, weekpassen, risico), zonder dat een buddy ernaar kijkt, mits niets anders een buddy eist.
Alleen `zet_groepsgoedkeuring()` zet hem: beheerder, bevestiging, een `group_events`-rij en een systeembericht.

## ⚠️ Aanname die op het besluit van Quinten wacht (1a en 2a)

Dit raakt wat een gebruiker beloofd wordt (domeinregel 5 en 11; grens 1), dus het is een aanname en geen besluit:

- **1a.** Alleen de nieuwe toestand "zelf bevestigd" kan nooit een straf of belofte laten vervallen. De drie bestaande
  gaten (een `pending` week houdt een belofte, de termijnroute `keur_vastgelopen_goedkeuringen_goed`, `rond_doel_af`
  zonder buddy) zijn QS8-941 en zijn niet aangeraakt.
- **2a.** Staat er op het doel een commitment `penalty` op `set` (doelstraf of weekbelofte), dan gaat de voltooiing altijd
  naar `pending`, ook in een groep met goedkeuren uit. Een weekbelofte aangaan voor een week waarin al een zelf bevestigde
  voltooiing staat, wordt geweigerd. Een andere lezing verandert alleen `goedkeuring_nodig()` en `bevries_belofteperiode()`.

## ⚠️ Security-review van 22-12-2026: vier fixes in dezelfde migratie

K1 en H3 zijn een aanname die op Quinten wacht; H1 en H2 zijn gewone gaten en dus geen besluit.

- **K1 (kritiek, aanname).** Een zelf bevestigde week verdient **geen weekpas**; reeks en punten tellen wel.
  `verdien_weekpassen()` (laatste definitie 0042) telt een week met een actieve zelf bevestigde voltooiing niet mee, noch voor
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
- **H3 (domeinregel 11, keuze a, aanname).** De toestand "een straf of belofte op `set` op een doel dat aan een groep zonder
  goedkeuring hangt" kan niet bestaan: een straf aangaan (`commitments_straf_zonder_goedkeuring`), een doel met straf aan zo'n
  groep koppelen (`goal_group_links_straf_zonder_goedkeuring`) en goedkeuren uitzetten zolang een gekoppeld doel van een actief
  lid een straf op `set` draagt (reden `straf_loopt`, zonder persoon of doel) worden alle drie geweigerd. 2a blijft staan als
  tweede slot, en wordt getoetst door de toestand met een kortstondig omgezette groep te bouwen (geen `disable trigger`).
  ⚠️ **Wat `straf_loopt` een beheerder vertelt:** dat een lid van de groep een straf heeft lopen, niet wie of welke. Dat is
  de kleinste vorm waarin de weigering uit te leggen is, en een verruiming in de zin van domeinregel 11 (de groep weet dát);
  Quinten herbevestigt dit met 1a/2a.
- **L1 (open, met reden).** `weekly_goals.goedkeuring_vereist` en `completions.zelf_bevestigd` zijn leesbaar voor wie de rij
  mag lezen. Een kolom-`revoke` doet niets naast de tabelbrede SELECT-grant (gemeten: `relacl` van beide tabellen is
  `authenticated=r`); weghalen vraagt een tabelbrede revoke met een kolomlijst en breekt elke `select *` en elk
  `.select('*')`. Beide zijn positieve signalen (een week die telt) en niet af te leiden naar een gemiste week.

## Overige afspraken (akkoord orchestrator)

- De punten van een zelf bevestigde week krijgen `group_id` van de enige gekoppelde groep, en `null` bij meer groepen.
- Een lopende `pending` week blijft `pending` bij uitzetten. Een zelf bevestigde week blijft `approved` bij aanzetten.
- Een vindbare groep, een teamgroep en een automatisch gevormde groep houden goedkeuring verplicht (CHECK's). Vindbaar maken
  van een groep met goedkeuren uit geeft de reden `goedkeuring_uit` in `zet_groepsontdekbaarheid()`.
- De bewijseis (`enforce_evidence_policy()`) blijft gelden.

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
