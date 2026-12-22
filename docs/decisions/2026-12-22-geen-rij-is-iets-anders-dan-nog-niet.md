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
2. **Een ja werkt niet terug.** Alleen wat na het ja is ingediend of afgevinkt telt. "Nog niet" bestaat pas in een groepsweek die
   helemaal na het ja ligt; anders staat wie maandag iets deed en dinsdag ja zei onterecht op "nog niet".
3. **Alleen de lopende week.** De client rekent de week uit (correctheidsregel 7), de database toetst die datum. Met een
   vrije datum kon een lid elke gemiste week van een ander teruglezen.
4. **Het moment van indienen of afvinken telt, niet de persoonlijke week.** Iemand met een week vanaf zondag in een groep met
   huddledag woensdag heeft twee klokken; de groepsrij volgt die van de groep.
5. **De status van een beoordeling telt niet mee.** Anders springt iemand terug naar "nog niet" als een goedkeuring
   wordt ingetrokken, en dan is dat aan de rij af te lezen.
6. **Een eigen slot naast `groep_deelleden()`.** Team, automatisch en vindbaar staan er twee keer. Een latere
   herdefinitie van die helper opent dit oppervlak dan niet stil. De test zet de helper open in een transactie die
   terugrolt, zodat het tweede slot apart rood wordt.
7. **Een lid zonder actief doel in deze groep krijgt geen "nog niet".** Er valt daar niets te doen.

8. **"Nog niet" vraagt een hele week met dezelfde klok en hetzelfde doel** (security-review, 22-12-2026). Drie gevallen
   geven geen rij in plaats van "nog niet": de huddledag is deze week verzet, het doel is deze week pas gekoppeld, of er
   loopt een adempauze op het doel. Het eerste was een echt lek: met de huddledag een dag verzet las een beheerder zes
   dagen van de afgesloten week terug. Daarom telt na het verzetten ook "iets gedaan" pas vanaf dat moment: anders
   zegt een ontbrekende rij alsnog wie de vorige week niets deed. Een bestede weekpas hoort er niet bij: die gaat over een week die al dicht is.
   ⚠️ **Aangescherpt in 0369 (QS8-958):** alleen een pauze die uiterlijk op haar laatste dag is ingesteld telt hier. Een pauze
   achteraf liet iemand verdwijnen, en naast `groep_pauzes()` zegt dat "gemist".

## Teksten

De koppel- en deelteksten van een beschermde groep beloofden "niet een gemiste of doorgeschoven week", en de uitleg van
"beschermd" zei dat niemand die ziet. Voor wie ja zei, is dat op de laatste dag van de week niet meer waar. De teksten
zeggen nu wat de app niet toont, en wat de groep ziet als ze meer van je mag zien. Het is één voorwaardelijke zin die naar
de instelling wijst en niet naar een vraag: in een nieuwe groep is het ja bij het aansluiten vastgelegd, zonder vraag.

De onboarding zei dat een beschermde groep "de week niet" ziet. Dat is in elke nieuwe groep onwaar geworden en is
aangepast. `uitnodiging.uitleg_missen_beschermd` staat alleen bij een groep zonder de ruimere standaard. Die zin klopt tot
je zelf ja zegt, en zegt dat nu ook: "tenzij je later zelf kiest om meer met je groep te delen" (besluit Quinten 22-12-2026).

## Besloten door Quinten op 22-12-2026 (ronde 2)

* **h3 (a):** "iets gedaan" is een ingediende week of een dagvinkje. De groep ziet per week alleen ja of nee. Dat staat op
  één plek in de SQL. `day_checkins` blijft voor de groep onleesbaar: geen dag, geen aantal.
* **h4 (c):** dit rolt pas uit samen met de pauze uit QS8-958. Tot dan geeft een adempauze geen regel (punt 8).
* **h5 (b):** de woorden zijn "Al iets gedaan" en "Nog niets gedaan".

## Open vraag voor Quinten

* **q4. De vraag zelf.** Die zegt dat je antwoord niet aan de groep gemeld wordt. Dat klopt, maar groepsgenoten kunnen
  na een week vermoeden dat je dit niet deelt. Voorstel: dat in de vraag zetten, in QS8-925.

## Aannames

* Wie kijkt, hoeft zelf geen ja gezegd te hebben (het ja is niet wederkerig, QS8-925).
* Je eigen rij toont wat de groep van je ziet.
* `lid_deelt_met_groep()` is hier niet nodig: de RPC leest `groep_deelleden()`. De rij in `dode-keten-controle` wijst
  daarom nu alleen naar QS8-928 en QS8-929.
