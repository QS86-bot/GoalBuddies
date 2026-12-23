# Een herberekening van de reeks neemt eerst het profiel en het doel

**Datum:** 23-12-2026
**Issue:** QS8-981 (gevonden in de securityreview van QS8-867, bevinding L1)
**Migratie:** `supabase/migrations/0368_een_herberekening_van_de_reeks_neemt_eerst_het_doel.sql` (nummer voorlopig, altijd na 0367 van QS8-963)

## Wat er mis was

De rollover roept `herbereken_reeks()` rechtstreeks aan. Zet iemand op dat moment een weekpas in, of keurt een buddy een
week goed, dan las de rollover de oude stand, wachtte ze op de rij in `user_streaks`, en schreef ze daarna haar oude
uitkomst over de nieuwe heen. De reeks bleef fout tot iets anders hem opnieuw berekende. De groep ziet die reeks (A15).

## De meting

Lokale stack (Postgres 16), twee gelijktijdige sessies. Het lichaam van 0354 is daar md5-gelijk aan dat op productie.

| Geval | 0354 | alleen het doel | profiel en doel | plus het profiel vooraf in de verwijdering (0368) |
|---|---|---|---|---|
| Weekpas in de laatste seconde van het venster, met de rollover ernaast | reeks 0, hoort 2 | 2 | 2 | 2 |
| Een gewone goedkeuring, met de rollover ernaast | reeks 2, hoort 3 | 3 | 3 | 3 |
| Eerste herberekening tegen een accountverwijdering | goed | **40P01** | goed | goed |
| Herberekening tegen een verwijdering met een sologroep | goed | niet gemeten | **40P01** | goed |
| Herberekening die een nieuwe badge geeft, tegen een verwijdering | goed | **40P01** | **40P01** | goed |

De onderste twee vond de security-review op de eerste versie van deze wijziging. "Goed" onder 0354 is daar door de
reviewer gemeten, de rest hier.

De herreview vond er nog een: de andere twee stappen van de rollover, `sluit_verstreken_weken_af()` en
`keur_vastgelopen_goedkeuringen_goed()`, namen het doel vóór het profiel. Tegen de verwijdering van iemand zonder
sologroep gaf dat al `40P01`; met het profiel vooraf in de verwijdering ook met een sologroep. Nu geven ze het in geen van
beide gevallen meer.

Het issue noemde alleen het eerste geval. Het tweede heeft geen venster nodig en is dus waarschijnlijker.

## Besluit

**De volgorde is: profiel → doel → reeks → venster.** `herbereken_reeks()` neemt eerst `profiles … for key share` en
dan `goals … for no key update`, en leest pas daarna. In READ COMMITTED krijgt de lus na het wachten een verse
momentopname.

- **Het profiel hoort erbij**, anders dan het voorstel in het issue. Een accountverwijdering neemt het profiel vóór het
  doel. Een nieuwe rij in `user_streaks` vraagt via haar foreign key ook het profiel, en dan had de herberekening het
  doel al.
- **De accountverwijdering neemt het profiel nu zelf ook vooraf**, na haar groepen. Bij een sologroep schreef ze eerst op
  het doel en vroeg ze pas daarna het profiel. ⚠️ Zonder slot op `auth.users`: daarmee komt het badgegeval terug.
- **De drie stappen van de rollover nemen allemaal eerst het profiel.** Dat is meer dan het issue vroeg. Zonder de andere
  twee had deze wijziging een botsing toegevoegd, en het dicht er een die al op productie zit.
- **Overal eerst het doel is afgewezen.** Een goedkeuring neemt via haar foreign key eerst het profiel (beredeneerd).
- **Voor de vijf SQL-aanroepers verandert er niets.** 📏 Met een lege `herbereken_reeks()` gemeten: ze houden profiel en
  doel dan al vast. Het slot is alleen nieuw voor de rollover, en die begint met niets in handen en rekent één doel per
  transactie.
- **Het bouwt op QS8-963.** Voor de verwijdering en de rollover is de keten nu organisatie → verzoek → groep → profiel →
  doel → reeks → venster. Deze wijziging kan daarom niet eerder landen dan 0367.

📏 Ook onder belasting: twaalf clients die herberekenen, goedkeuren, intrekken, weken afsluiten en weekpassen inzetten
op negen doelen, vier runs van 13 seconden met 6.300 tot 7.300 transacties. Nul deadlocks, met de herberekening van 0354 en
met die van 0368. Een
adempauze en een accountverwijdering zaten niet in die belasting; de verwijdering heeft een eigen test.

Voor een nieuwe functie die `herbereken_reeks()` aanroept: neem eerst het profiel, dan het doel, en zet haar in `AANROEPERS` in
`tests/rls/reeks-herberekening-race.test.ts`. Die test is rood tot dat gebeurd is.

## Wat dit niet oplost

- **Reeksen die al fout staan.** De volgende herberekening van dat doel herstelt ze. Of er op productie zulke reeksen
  staan, is niet gemeten.
- **Kleine botsingen met een accountverwijdering**, zie de rij van 23-12-2026 in `docs/ENGINEER-REVIEW.md`: wie een
  sologroep vasthoudt en daarna het profiel vraagt, en vier functies die het doel vóór het profiel nemen
  (`trek_goedkeuring_in()`, `plan_adempauze()`, `zet_weekpas_achteraf_in()` en `bevries_belofteperiode()`).
- **De melding van de rollover bij een net verwijderd account.** Wint de verwijdering, dan vindt de herberekening geen
  account meer en meldt de rollover één keer `reeks niet herberekend`. Onschuldig, en onder 0354 was het niet anders.
