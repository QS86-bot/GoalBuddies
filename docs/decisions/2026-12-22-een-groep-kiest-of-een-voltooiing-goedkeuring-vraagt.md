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
