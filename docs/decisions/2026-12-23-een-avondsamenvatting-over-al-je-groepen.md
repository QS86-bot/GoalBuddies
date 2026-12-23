# Eén avondsamenvatting over al je groepen — QS8-938

Besluiten van Quinten op 23-12-2026 (zes keuzes, doorgegeven door Orchestrator B), uitgewerkt door de
bouwsessie. Migratie 0381 bouwt op 0379 (QS8-933) en 0380 (QS8-976) en wacht op de volgende uitrol en op Quintens backup.

## Wat Quinten koos

1. **De tekst.** "Goed nieuws uit je groepen", met daaronder "Er is iets te vieren in Hardlopers, Leesclub,
   Thuis en nog 2 groepen." Hoogstens drie namen, het nieuwste nieuws eerst.
2. **Hetzelfde nieuws als bij *Direct*** (`completion_approved` en `goal_completed`). Porren en applaus later.
3. **20:00 bij jou.** De job draait op het halve uur, dus hij komt rond 20:30.
4. **Nieuws van na 20:00 hoort bij de volgende avond.**
5. **Tikken** opent bij één groep de chat en bij meer groepen het tabblad Groep.
6. **In Instellingen verandert niets.** De zin dat de samenvatting er nog niet is, blijft zolang de vlag uit staat.

## Hoe het werkt

- `dagberichtEtmaal()` in `shared/time` zegt of het bericht nu gaat en over welk etmaal. Vallen de stille uren over
  20:00, dan gaat het direct erna. Het etmaal eindigt op het geplande uur, dus een run die opnieuw probeert vertelt
  hetzelfde. De tekst zegt daarom nooit "vandaag" of "vanavond".
- `groepssamenvatting_voor()` kiest de groepen, met de bron en de grenzen van 0310.
- **Het een of het ander.** Wie `samenvatting` koos krijgt geen losse melding, en binnen tien uur na de ene soort
  komt de andere niet. De keuze alleen was te weinig: wie om 19:45 wisselde, kreeg op één avond allebei (gevonden
  door de security-reviewer, nagemeten, gerepareerd). Beide triggers nemen hetzelfde slot.
- **Hoogstens één per avond** staat in de database: een unieke index per lokale datum, plus tien uur ertussen
  voor wie van tijdzone wisselt.
- Geen nieuws is geen bericht. Dat dragen de RPC en de job, niet de trigger.

⚠️ **Er gaat niets naar echte mensen.** Alles staat achter `groepsdigest_aan()` (0310), en die blijft `false`. De
vlag zet beide soorten tegelijk aan; omzetten is een besluit van Quinten over allebei.

## IJking, 23-12-2026, met de hand

Elke grendel is apart gebroken en de suite werd rood op de bedoelde test: 39 mutaties in de database (RPC's,
triggers, CHECK, index, grant) en 17 in de job, de tekst en de tijd. Eén overleefde eerst: de tien uur in de RPC,
omdat de vensterregel hetzelfde geval afving. Daar is het geval "twee tijdzones naar het westen" voor bijgekomen.

## Aannames en grenzen

- **De teamgroepregel is op de functiebron getoetst**, niet op een echte teamgroep.
- **Gelijktijdige runs** zijn niet met twee echte sessies gemeten; de test ziet alleen dat er één slot is.
- **Een echte push is niet verstuurd.** De afdruk in `docs/afdrukken/qs8-938/` is nagetekend, met tekst uit de echte functie.
- Een groepsnaam mag 80 tekens zijn. Drie lange namen kapt het besturingssysteem af.
- Faalt de job de hele avond, dan vervalt de samenvatting van die dag. Nieuws wordt niet doorgeschoven.
- Op de dag dat iemand tijdzone, stille uren of keuze wijzigt, kan een groep dubbel genoemd worden of wegvallen: zie
  de rij van 2026-12-23 in `docs/ENGINEER-REVIEW.md`.
- `database.types.ts` is met de hand aangevuld in de vorm van de generator; na de uitrol `npm run types:db`.
