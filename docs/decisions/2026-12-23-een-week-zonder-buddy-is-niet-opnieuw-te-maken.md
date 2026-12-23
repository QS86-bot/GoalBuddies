# Een week zonder buddy is niet opnieuw te maken, en vertrekken is geen wegsturen

**Datum:** 23-12-2026
**Issue:** QS8-1021 (vervolg op QS8-1015; gevonden door de security-review van 0367)
**Besluit:** Quinten, 23-12-2026. A en B: reactie op QS8-1015. De uitwerking van A en B en de keuze voor C: MC via
Orchestrator B: 1a, 2a en 3a (reactie op QS8-1021).
**Migratie:** `0368_een_week_die_je_opnieuw_aanmaakt_of_loslaat_zonder_buddy_telt_niet_als_vrij.sql`

## Wat er mis was

0367 sloot opnieuw indienen af. Drie gaten bleven open, en ze stonden in de lijst "Gezien en niet gerepareerd" van
`docs/decisions/2026-12-23-opnieuw-indienen-zet-de-klok-niet-terug.md`.

| | Weg | Op 0367 |
|---|---|---|
| A | ontkoppelen, acht dagen wachten, in hetzelfde doel een nieuw weekdoel voor dezelfde week maken en indienen | `approved`, +2, nul stemmen |
| B | de buddy verlaat zelf de groep, daarna ontkoppelt de eigenaar of archiveert hij de lege groep | stempel, de week blijft open |
| C | het doel hangt aan twee groepen, de eigenaar laat ze in twee gelijktijdige verzoeken los | geen stempel, `approved` zonder buddy |

Op productie (0366, alleen gelezen): 0 gestempelde doelen, 0 dubbele weken, 0 doelen in meer dan één groep. Er valt niets te
herstellen.

## Wat er besloten is

- **A: de week telt als al ingediend.** De eerste indiening van de **week** bepaalt het venster, over alle weekdoelen van
  hetzelfde doel waarvan de cyclus minder dan zeven dagen afligt. Dat "minder dan zeven dagen" dekt ook de omweg via de
  startdag: `zet_week_startdag()` laat een pending week op haar oude datum staan, en dan valt een kopie een paar dagen
  verschoven. Zo'n week blijft open, zoals 2a van QS8-1015: geen punten, geen minpunt.
- **B: alleen een stempel als er vóór de handeling nog een actieve buddy was.** Dat geldt op alle drie de stempelroutes:
  ontkoppelen, de eigen groep archiveren en een lid eruit zetten. Vertrok de buddy al uit zichzelf, dan nam de eigenaar
  niemand weg en keurt de termijn de week na zeven dagen goed. Dat is pad 3 van domeinregel 11, zoals het bedoeld is.
- **C: de handelingen van één eigenaar lopen na elkaar.** Een transactieslot per ingelogde gebruiker in de drie triggers,
  vóór de toets.

## Hoe het in elkaar zit

- **A** is één voorwaarde in `vastgelopen_goedkeuringen()`: de subquery voor de eerste indiening loopt via `weekly_goals` op
  `goal_id` en het cyclusvenster, en niet meer op `weekly_goal_id`. Een andere week van hetzelfde doel telt niet mee; dat
  bewaakt de must-allow van 0367 ("een eerdere week van hetzelfde doel telt niet mee").
- **B** is de helper `groep_had_beoordelaar(groep, eigenaar)`: was er in die groep een actief lid anders dan de eigenaar?
  Ontkoppelen en archiveren vragen ook of de groep zelf actief was. De lidroute vraagt of het verwijderde lid actief wás; een
  al inactief lid verwijderen neemt niemand weg. `heeft_nog_beoordelaar()` (0147) blijft de vraag naar ná de handeling.
- **C** is `wacht_op_eigen_beoordelaarshandelingen()`: `pg_advisory_xact_lock` op `auth.uid()`. Onder READ COMMITTED ziet elke
  trigger de koppeling die het andere verzoek net verwijderde nog staan; geen formulering van de vraag lost dat op. Het slot
  staat in een eigen statement, en in plpgsql neemt het volgende statement een nieuwe snapshot: het tweede verzoek wacht tot
  het eerste gecommit is en ziet dan dat er niemand meer over is. Eén slot per eigenaar en niet per doel, want archiveren raakt
  meer doelen tegelijk en één sleutel kent onderling geen volgorde. Wat er na elkaar loopt, zijn de ontkoppel-, archiveer- en
  verwijderhandelingen van één persoon. ⚠️ Een deadlock met de organisatiepaden is niet uitgesloten (security-review, gelezen):
  dan rolt één verzoek terug met een foutmelding, zonder gegevens te raken.
- `keur_vastgelopen_goedkeuringen_goed()` verandert niet, dus QS8-981 botst hier niet mee.

## Tests en ijking

`tests/rls/vastgelopen.test.ts`, blok "drie vervolggaten (QS8-1021)": 14 tests, waarvan vijf rondes van de race. Het hele
bestand: 56 tests, groen. Met de hand gebroken op 23-12-2026, telkens één mutatie:

| Mutatie | Rood |
|---|---|
| de eerste indiening per weekdoel (0367) | A dezelfde week, A verschoven startdag |
| precies dezelfde `cycle_start_date` in plaats van het venster | A verschoven startdag |
| `groep_had_beoordelaar` uit `noteer_ontkoppeling()` | B ontkoppelen |
| `groep_had_beoordelaar` uit `noteer_beoordelaar_weg_groep()` | B archiveren |
| het slot uit `noteer_ontkoppeling()` | C, alle vijf de rondes |
| het slot uit `noteer_beoordelaar_weg_groep()` | C archiveren |
| het slot uit `noteer_beoordelaar_weg_lid()` | C eruit zetten, drie van de drie keer |

Telkens werd alleen de genoemde test rood.

⚠️ **Twee regels zijn niet te breken, en dat staat hier in plaats van dat het verzwegen wordt.** In de lidroute zijn
`old.status <> 'active'` en `gr.status = 'active'` verdedigend: er is geen pad om een al inactief lid te verwijderen of
iemand te verwijderen uit een gearchiveerde groep. **Wordt toetsbaar zodra** er zo'n pad komt.

## Wat blijft

- Pad 3 van domeinregel 11: een buddy die zelf vertrekt, een groep die in slaap valt, een doel zonder groep.
- De afkoeling van 0147: wie ontkoppelt en zeven dagen wacht, krijgt **nieuwe** weken vanzelf goedgekeurd. Een nieuwe week
  is iets anders dan een kopie van een oude.
- Een nieuw doel maken in plaats van een nieuw weekdoel valt hier buiten: dat doel heeft geen stempel en is solo.
- Uit de security-review van 23-12-2026, als rij in `docs/ENGINEER-REVIEW.md`: een deadlock met de organisatiepaden, een oude
  stempel die nooit gewist wordt, en het quorumgeval.
- **Het quorumgeval (besluit Quinten 23-12: 4a, een eigen issue, QS8-1027).** In een groep met quorum 2 zet de eigenaar na
  één stem de buddy die nog niet stemde eruit. Er komt geen stempel, want de buddy die al stemde telt nog als beoordelaar,
  ook in `groep_had_beoordelaar()`. Na de termijn is de week `approved`. Gemeten door de reviewer; bestond sinds 0147. Op
  productie zijn er geen quorumgroepen. De reparatie kijkt per open voltooiing wie nog niet gestemd heeft.
- De twee Laag-rijen van QS8-1015 (een deel van een quorum, een tweede groep met een inactieve buddy) staan nog in
  `docs/ENGINEER-REVIEW.md`.
