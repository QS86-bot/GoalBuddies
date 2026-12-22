# Wie is deze week bezig: geen rij is iets anders dan "nog niet" (QS8-927)

**Datum:** 22-12-2026. **Issue:** QS8-927. **Migratie:** 0368. **Bouwt op:** QS8-925 (0367).

## Wat er besloten was

* 21-12-2026 (QS8-923): de groep ziet per lid wie deze week al iets gedaan heeft en wie nog niet.
* 22-12-2026 (Quinten): "deze week" is de week van de groep, dus `currentGroupPeriod` en de huddledag. Ingetrokken
  goedkeuringen en de mijlpaalaankondiging blijven dicht.

## Wat er gebouwd is

`groep_deze_week(groep, begin van de week)` geeft `user_id` en `bezig`. Meer niet. De ledenlijst zet er een regel tekst
bij, zonder kleur, teller of sortering.

## De keuzes

1. **Drie standen, waarvan één afwezig is.** `true` is bezig, `false` is nog niet, en geen rij is "dat weten we niet".
   Wie geen ja gaf als `false` teruggeven, maakt van een weigering een publieke lege week. Het scherm leest een
   ontbrekend lid daarom met `?? null`, en `tests/render/groep-deze-week.test.ts` wordt rood als dat een standaard wordt.
2. **Een ja werkt niet terug.** Alleen wat na het ja is ingediend telt. "Nog niet" bestaat pas in een groepsweek die
   helemaal na het ja ligt; anders staat wie maandag iets deed en dinsdag ja zei onterecht op "nog niet".
3. **Alleen de lopende week.** De client rekent de week uit (correctheidsregel 7), de database toetst die datum. Met een
   vrije datum kon een lid elke gemiste week van een ander teruglezen.
4. **Het moment van indienen telt, niet de persoonlijke week.** Iemand met een week vanaf zondag in een groep met
   huddledag woensdag heeft twee klokken; de groepsrij volgt die van de groep.
5. **De status van een beoordeling telt niet mee.** Anders springt iemand terug naar "nog niet" als een goedkeuring
   wordt ingetrokken, en dan is dat aan de rij af te lezen.
6. **Een eigen slot naast `groep_deelleden()`.** Team, automatisch en vindbaar staan er twee keer. Een latere
   herdefinitie van die helper opent dit oppervlak dan niet stil. De test zet de helper open in een transactie die
   terugrolt, zodat het tweede slot apart rood wordt.
7. **Een lid zonder actief doel in deze groep krijgt geen "nog niet".** Er valt daar niets te doen.

## Teksten

De koppel- en deelteksten van een beschermde groep beloofden "niet een gemiste of doorgeschoven week", en de uitleg van
"beschermd" zei dat niemand die ziet. Voor wie ja zei, is dat op de laatste dag van de week niet meer waar. De teksten
zeggen nu wat de app niet toont, en wat de groep na een ja wel ziet. Het is één voorwaardelijke zin en geen aparte tekst
per lid: die is voor iedereen waar, en geen koppelknop hoeft het antwoord op te halen.

## Open vragen voor Quinten

* **q1. Wat telt als "iets gedaan"?** Nu gebouwd: een ingediende week. Dat is de strengste lezing. De ruimere (advies):
  ook een dagafvinking, want wie dagelijks afvinkt staat nu tot zijn indiening op "nog niet". Dat is één plek in de SQL.
* **q2. Een lid met een pauze.** Tot QS8-929 "pauze" toont, staat iemand met een weekpas of adempauze op "nog niet". Het
  advies is om dit samen met QS8-929 uit te rollen.
* **q3. De woorden.** Gebouwd: "Deze week al bezig" en "Deze week nog niet".

## Aannames

* Wie kijkt, hoeft zelf geen ja gezegd te hebben (het ja is niet wederkerig, QS8-925).
* Je eigen rij toont wat de groep van je ziet.
* `lid_deelt_met_groep()` is hier niet nodig: de RPC leest `groep_deelleden()`. De rij in `dode-keten-controle` wijst
  daarom nu alleen naar QS8-928 en QS8-929.
