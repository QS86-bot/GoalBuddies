# Een venster is pas afgehandeld als de reeks herrekend is — 09-12-2026 (QS8-867)

Geen grens 1 of 2: er verandert niets aan punten, straffen of zichtbaarheid, en migratie 0349 is twee keer `create or replace` met dezelfde handtekening, met het rollback-pad in de kop. Het raakt de reeks die de groep ziet (A15), dus de `security-reviewer` draait direct.

## Het probleem

Gevonden in de wekelijkse audit van 08-12-2026. `sluit_verstreken_weken_af()` (0346) zette bij een verlopen achteraf-venster eerst `weekpas_vensters.herberekend_op` en gaf het doel terug. De rollover riep daarna `herbereken_reeks()` aan en las de fout niet. Eén hapering (time-out, verbroken verbinding, een gekilde run tussen de twee aanroepen) en het venster was afgehandeld zonder dat de reeks herrekend was. De reeks bleef bevroren op de stand van vóór de gemiste week, zichtbaar voor de groep, tot iets anders hem herrekende.

## De opties

| Optie | Wat | Oordeel |
|---|---|---|
| 1 | De rollover leest de fout en meldt hem. | **Gekozen, samen met 2.** Alleen melden maakt de hapering zichtbaar, maar herstelt hem niet: het venster blijft afgehandeld. |
| 2 | De stempel pas zetten als de herberekening gelukt is. | **Gekozen.** De volgende run probeert het opnieuw. |
| 2b | Een aparte RPC die de rollover ná een geslaagde herberekening aanroept. | Afgewezen: dat is weer een naad tussen twee aanroepen, en een derde aanroep is een derde plek om te vergeten. |

## De vorm

- `herbereken_reeks()` stempelt aan het eind de verlopen, ongestempelde vensters van dit doel, **in dezelfde transactie als de reeks**. Faalt hij, dan draait de stempel mee terug.
- `sluit_verstreken_weken_af()` **leest** de verlopen vensters alleen nog en stempelt niets.
- `now()` is de transactietijd, dus de stempel gebruikt dezelfde grens als de lus erboven. Een venster dat de lus nog als open zag, wordt niet gestempeld.

## Wat dat meebrengt

- **Ook een andere aanroeper stempelt**, bijvoorbeeld de trigger op een goedkeuring of `zet_weekpas_achteraf_in()`. Dat is juist: de reeks is dan met het venster dicht herrekend, en meer belooft de stempel niet.
- **Een herberekening die blijvend faalt, komt elk uur terug** en wordt elk uur gemeld (`rollover.reeks`, code `rollover_reeks_fout`). Dat is de bedoeling: een stille stilstand werd een zichtbare.
- **Geen terugwerkende reparatie.** Een venster dat onder 0346 al gestempeld is zonder geslaagde herberekening, is niet te onderscheiden van een geslaagd venster. Productie staat op 0343 (opgave Orchestrator B, niet zelf gemeten), dus 0346 en 0349 gaan samen uit en zo'n venster bestaat daar niet.
- **De edge function `rollover` moet opnieuw gedeployd worden** voor de melding. De herkansing zit in de database en werkt ook zonder die deploy.

## Getoetst

- `tests/rls/weekpas-venster-herkansing.test.ts`: twee week-starts en twee tijdzones. Na een gemiste of falende herberekening vindt de volgende run het venster opnieuw en herstelt hij de reeks; na een geslaagde is het venster afgehandeld; een herberekening tijdens het open venster stempelt niets. Met de hand gebroken op drie grendels, elk apart.
- `tests/beloftes/rollover-reeksfout-wordt-gemeld.test.ts`: de echte handler met een `herbereken_reeks` die een fout teruggeeft. Er komt één melding per profiel met het aantal, zonder doel-id, en het risico rekent door. Met de hand gebroken.
