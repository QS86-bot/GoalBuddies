# De groep ziet een adempauze en een weekpas (QS8-958)

**Datum:** 22-12-2026. **Issue:** QS8-958. **Migratie:** 0375. **Bouwt op:** QS8-925 (0370) en QS8-927 (0374), en rolt samen met
die twee uit.

## Besloten door Quinten op 22-12-2026

* **V1.** "Weekpas" komt bij de naam te staan, in elke groep waar het lid ja zei op "meer laten zien". Nooit in een teamgroep. Dat
  de groep daaraan ziet dat er een week gemist is, is voorgelegd en bevestigd: **een benoemde verruiming van domeinregel 7.**
* **V2.** "Adempauze" staat er zodra één doel pauzeert.
* **V3.** Dan staat er alleen "Adempauze", ook als er al iets gedaan is.
* **V4.** Het woord is "Adempauze".
* **V5.** De tekst is akkoord, maar gaat na de aanpassing aan V2, V3 en de weekpas opnieuw langs Quinten.
* Uitgesloten, voor allebei: teamgroepen, automatisch gevormde groepen en groepen die vindbaar zijn of ooit waren.

## Wat er gebouwd is

`groep_pauzes(groep)` geeft `user_id` en `soort`: `adempauze` of `weekpas`, hoogstens één rij per lid. De ledenrij zet het woord
naast de naam.

## De naad: twee functies die los dicht zijn en samen lekken

`groep_deze_week()` (0368) liet iemand met een adempauze op zijn doel weg, ook als die pauze pas ná afloop was ingesteld. Los
klopte dat: geen rij betekent "dat weten we niet". Naast een functie die zegt wie er pauzeert, klopt het niet meer. Geen rij
**en** geen "Adempauze" is dan iemand met een pauze achteraf, dus iemand met een gemiste week.

Daarom telt in `groep_deze_week()` nu alleen een pauze die uiterlijk op haar laatste dag is ingesteld, op de kalender van het
lid. Wie achteraf een pauze zet, verandert voor de groep niets: beide functies geven ervoor en erna hetzelfde. De test zet die
pauze met de echte `plan_adempauze()` en vergelijkt de twee antwoorden samen.

⚠️ **Draai je 0375 terug, draai dan beide helften terug.** `groep_pauzes()` zonder die regel is het lek.

## De keuzes

1. **De klok is die van het lid, niet de groepsweek.** Een pauze over de vorige persoonlijke week kan de lopende groepsweek
   overlappen: weekstart maandag, huddledag woensdag. Op overlap toetsen zou een pauze achteraf tonen. "Is het voor dit lid
   vandaag binnen de pauze" kan dat niet.
2. **Een weekpas staat er in de week na de week die hij beschermde.** Dat is de week waarin hij wordt ingezet, door de rollover
   of binnen 48 uur door het lid zelf. Eerdere weken tonen is niet gekozen.
3. **Een weekpas werkt niet terug.** De beschermde wéék moet begonnen zijn na het ja en na de koppeling. Naar het moment van
   inzetten kijken is niet genoeg: de rollover zet de pas pas na afloop in, dus een ja op maandagochtend gaf de week ervoor
   prijs. Een lopende adempauze gaat over nu en heeft die eis niet.
4. **Een teruggegeven pas blijft die week staan.** Teruggeven gebeurt alleen door een adempauze achteraf. Een woord dat
   halverwege de week verdwijnt, zou die pauze verraden.
5. **Mislukt het laden van de pauzes, dan staat er bij niemand "Nog niets gedaan".** Anders krijgt iemand die pauzeert dat
   verwijt door een storing. Kent de database de functie nog niet, dan blijft het scherm zoals het was.
6. **Een geplande pauze doet nog niets.** Ze telt in `groep_deze_week()` pas vanaf haar eerste dag; anders verdween "Nog niets
   gedaan" zodra iemand een pauze inplant.
7. **De RPC geeft niet meer dan het scherm.** Wie nu een adempauze heeft, staat niet in `groep_deze_week()` (V3). Eerst verborg
   alleen het scherm die stand.

De punten 3, 4, 6 en 7 komen uit de security-review van 22-12-2026, alle vier gemeten en nu onder test.

## Open punt voor Quinten: de reeks

De reeks van een groepsgenoot is al zichtbaar (A15), ook in groepen zonder ja. Zet iemand achteraf een adempauze, dan springt die
reeks terug, bijvoorbeeld van 0 naar 3. Bij een ingezette weekpas ziet de groep "Weekpas"; staat dat er niet, dan is een pauze
achteraf de waarschijnlijkste verklaring. **"Een pauze achteraf blijft onzichtbaar" geldt dus voor deze twee functies en niet
voor de reeks.** Dat was al zo vóór 0369; 0369 haalt één onschuldige verklaring weg. Aannemen en opschrijven, of de getoonde
reeks pas bij de volgende week laten herstellen, is zijn keuze. Tot dan is er niets aan de reeks veranderd, en zegt de tekst
bij de adempauze dat de groep het herstel kan zien.

## Wat hiermee zichtbaar wordt, en niet weg te bouwen is

* Een weekpas zegt dat er een week gemist is. Dat ís het besluit.
* Wie elke dag kijkt, ziet wanneer een pauze begint en eindigt, en ziet iemand op de laatste avond van "Nog niets gedaan" naar
  "Adempauze" gaan. Het woord zegt niet hoeveel doelen er stilstaan. Heeft iemand maar één doel in
  de groep, dan is wel duidelijk welk doel het is.

## Aannames, voorgelegd met de afdrukken

* Een weekpas staat **naast** "Al iets gedaan" of "Nog niets gedaan". V3 ging alleen over de adempauze, en de pas gaat over een
  andere week.
* Heeft iemand allebei, dan staat er "Adempauze".
* De toestemmingstekst van QS8-925 noemt nu ook de weekpas en wat de groep eraan ziet. Die tekst mag niet live zonder dat
  punt, want het ja geldt ook daarvoor.
