# Een herberekening van de reeks neemt eerst het profiel en het doel

**Datum:** 23-12-2026
**Issue:** QS8-981 (gevonden in de securityreview van QS8-867, bevinding L1)
**Migratie:** `supabase/migrations/0368_een_herberekening_van_de_reeks_neemt_eerst_het_doel.sql` (nummer voorlopig)

## Wat er mis was

De rollover roept `herbereken_reeks()` rechtstreeks aan. Zet iemand op dat moment een weekpas in, of keurt een buddy een
week goed, dan las de rollover de oude stand, wachtte ze op de rij in `user_streaks`, en schreef ze daarna haar oude
uitkomst over de nieuwe heen. De reeks bleef fout tot iets anders hem opnieuw berekende. De groep ziet die reeks (A15).

## De meting

Lokale stack (Postgres 16), twee gelijktijdige sessies. Het lichaam van 0354 is daar md5-gelijk aan dat op productie.

| Geval | 0354 | alleen het doel | profiel en doel (0368) |
|---|---|---|---|
| Weekpas in de laatste seconde van het venster, met de rollover ernaast | reeks 0, hoort 2 | 2 | 2 |
| Een gewone goedkeuring, met de rollover ernaast | reeks 2, hoort 3 | 3 | 3 |
| Eerste herberekening van een doel tegen een accountverwijdering | geen deadlock | **40P01** | geen deadlock |

Het issue noemde alleen het eerste geval. Het tweede heeft geen venster nodig en is dus waarschijnlijker.

## Besluit

**De volgorde is: profiel → doel → reeks → venster.** `herbereken_reeks()` neemt eerst `profiles … for key share` en
dan `goals … for no key update`, en leest pas daarna. In READ COMMITTED krijgt de lus na het wachten een verse
momentopname.

- **Het profiel hoort erbij**, anders dan het voorstel in het issue. Een accountverwijdering neemt het profiel vóór het
  doel. Een nieuwe rij in `user_streaks` vraagt via haar foreign key ook het profiel, en dan had de herberekening het
  doel al.
- **Voor de vijf SQL-aanroepers verandert er niets.** 📏 Met een lege `herbereken_reeks()` gemeten: ze houden profiel en
  doel dan al vast. Het slot is alleen nieuw voor de rollover, en die begint met niets in handen en rekent één doel per
  transactie.
- **Het sluit aan op QS8-963.** Daar is de volgorde organisatie → verzoek → groep → profiel; deze begint bij het profiel.

📏 Ook onder belasting: twaalf clients die herberekenen, goedkeuren, intrekken, weken afsluiten en weekpassen inzetten
op negen doelen, vier runs van 13 seconden met 6.300 tot 7.300 transacties. Nul deadlocks, met 0354 en met 0368. Een
adempauze en een accountverwijdering zaten niet in die belasting; de verwijdering heeft een eigen test.

Voor een nieuwe functie die `herbereken_reeks()` aanroept: neem eerst het doel, en zet haar in `AANROEPERS` in
`tests/rls/reeks-herberekening-race.test.ts`. Die test is rood tot dat gebeurd is.

## Wat dit niet oplost

- **Reeksen die al fout staan.** De volgende herberekening van dat doel herstelt ze. Of er op productie zulke reeksen
  staan, is niet gemeten.
- **Een nieuwe badge tijdens een accountverwijdering.** `badges` wijst naar `auth.users`, en die rij heeft de verwijdering
  als eerste. Afgeleid en niet gemeten; dit bestond al en verandert hier niet.
