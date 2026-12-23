# De groep ziet je XP en je niveau (QS8-957)

**Datum:** 23-12-2026. **Issue:** QS8-957. **Migratie:** 0370. **Bouwt op:** QS8-925 (0367), en rolt samen met QS8-927 (0368) en
QS8-958 (0369) uit.

## Besloten door Quinten

Op 21-12-2026 (QS8-923): XP en rang zijn zichtbaar voor de groep, het puntentotaal met −1 blijft privé. Op 22-12-2026 (QS8-929,
q7): "rang" is het niveau bij een XP-drempel. **Dat is een benoemde verruiming van "XP nooit voor een groepslid" (19-11-2026).**

Op 23-12-2026, met afdrukken:

* **V1.** In de ledenrij, onder de reeks.
* **V2.** "Niveau 4 · 210 XP".
* **V3.** De toestemmingstekst zegt dat al je doelen meetellen, ook doelen die de groep niet ziet.
* **V4.** Onder de eerste drempel staat er niets.
* **V5.** XP van vóór het ja telt mee.
* **V6.** Het Prestatiescherm zegt niet meer dat alleen jij je niveau en je XP ziet.
* **V7.** De uitleg bij het koppelen noemt niveau en XP.
* **V8.** XP uit teamdoelen van het werk telt niet mee in wat de groep ziet.
* **V9.** De toestemmingstekst zegt dat erbij: "Teamdoelen van je werk tellen daar niet mee."

## Wat er gebouwd is

`groep_xp(groep, limit, offset)` geeft per lid `user_id`, `totaal` en `niveau`. Een functie en geen policy: een groepstak op
`xp_grootboek` geeft bron, weekdoel, bedrag en datum mee, en RLS kan geen kolommen beperken.

## De keuzes

1. **Wie geen niveau heeft, staat er niet in.** De eerste versie gaf een nul, en het scherm verborg die. Via de API was dan te
   lezen wie ja zei, en dus van wie ontbrak dat hij dat niet deed. De database laat hem nu weg, vóór het bladeren.
2. **Werk telt niet mee.** `xp_na_weekpunten()` maakt geen verschil tussen een persoonlijk doel en een aandeel, en
   `xp_na_teambonus()` boekt 20. Een collega in dezelfde vriendengroep zag dan een sprong op het moment dat een aandeel
   goedgekeurd werd. **Gevolg:** wie teamdoelen heeft, ziet in de groep een lager getal dan op zijn eigen scherm. Een badge telt
   wel mee; die zegt niet waar hij vandaan komt.
3. **Volgorde op `user_id`.** Op het totaal sorteren maakt er een klassement van, en dat heeft zijn eigen schakelaar.
4. **Een storing toont niets.** Niveau is hier bijzaak; de fout wordt gemeld en niemand krijgt een verkeerd getal.

## Wat hiermee zichtbaar wordt, en niet weg te bouwen is

Wie het totaal vaker bekijkt, ziet aan de stap wat erbij kwam: 10 voor een vloer of een gewone badge, 20 voor een plafond, meer
voor een zeldzamer badge. Dat gaat over alle persoonlijke doelen, ook die niet met deze groep gedeeld zijn. Staat het een week
stil, dan kwam er geen goedgekeurde week bij. Alleen het niveau tonen lekte veel minder; dat is voorgelegd en niet gekozen.

## Aannames

* De tekstversie van de toestemming blijft 1. 0367 stond op 23-12-2026 nog niet op `main`, dus heeft nog niemand op de oude tekst
  geantwoord. **Verandert de tekst na de uitrol, dan hoort er een nieuwe versie bij.**
* Geen functie verwijdert een groep of een teamdoel, dus een aandeel met goedgekeurde weken blijft herkenbaar. Komt zo'n functie
  er, dan cascadeert `team_goal_shares` mee en telt die XP ineens wel. Zie de rij in `docs/ENGINEER-REVIEW.md`.
