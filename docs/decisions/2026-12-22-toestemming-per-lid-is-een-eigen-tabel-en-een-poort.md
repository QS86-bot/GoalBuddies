# Toestemming per lid is een eigen tabel met één poort

| | |
|---|---|
| **Status** | Gebouwd 22-12-2026 (QS8-925), migratie 0369. Landt na prompt E en QS8-947 |
| **Besluit** | Quinten, 22-12-2026: q1 (a), q2 (a), q3 (a). Zie de reactie op QS8-925 |
| **Raakt** | `002-domeinregel7-oppervlakken.md` rij 69 en §7a · `2026-12-21-habit-huddle-niveau.md` |

## Wat besloten is

* **q1 (a):** Habit Huddle-niveau is de standaard voor een nieuwe groep zonder organisatie en zonder onbekenden, met
  uitleg bij het aanmaken en bij lid worden.
* **q2 (a):** in een bestaande groep krijgt elk lid één vraag, en één ja geldt voor alles tegelijk.
* **q3 (a):** ook leden van een groep die al open staat, krijgen de vraag één keer.
* Nooit in een teamgroep, nooit standaard bij onbekenden.

## Wat hier gekozen is

1. **Twee eigen tabellen, geen kolom op `group_members`.** Die rij leest elke groepsgenoot; dan ziet de groep wie nee
   zei. De toestemming staat ook los van `groups.zichtbaarheid`: die is van de beheerder, dit is van het lid.
2. **Eén bron: een ja-rij.** De standaard van een nieuwe groep is geen aparte tak in de poort. De app legt bij aanmaken
   en bij de knop "Deelnemen" onder de uitleg een gewone ja vast (herkomst `standaard`). Vanzelf toetreden, de
   instapwacht, een ingetypte code en een oudere app leggen niets vast: daar staat de uitleg niet voor je neus, en dan
   vraagt de groepskaart het. De standaard schrijft nooit over een eigen nee heen.
3. **De poort (`groep_deelleden()`, `lid_deelt_met_groep()`) heeft geen grant aan een client.** Met een grant vraagt
   een lid per persoon op wie geen ja gaf.
4. **Een blokkade in een van beide richtingen sluit de poort** voor dat paar.
5. **Vervallen:** bij verlaten of uitzetten, bij archiveren (in het archief kon niemand intrekken), en als de groep
   vindbaar, automatisch of van een organisatie wordt. `ruim_standaard` komt daarna niet terug.
7. **Een groep die ooit vindbaar of automatisch gevormd was, krijgt de vraag nooit meer** (`groups.ooit_vindbaar`,
   security-review M1). Zet een beheerder vindbaar weer uit, dan zitten de onbekenden er nog in of worden ze daarna
   goedgekeurd. Strengste vorm, als aanname: Quinten kan dit versoepelen.
8. **De beschermd-uitleg is anders in een groep met de standaard** (security-review M2): "een gemiste week ziet
   niemand" is daar te veel beloofd.
6. **Intrekken werkt vanaf de volgende lezing.** Wat iemand al gezien heeft, is niet terug te halen. Latere
   oppervlakken maken daarom geen kopie (geen bericht of melding met de gegevens erin).

## Besluit Quinten 22-12 ronde 2

Doorgegeven door Orchestrator B; alles volgt het advies.

* **h1 (a):** één ja dekt alles, ook de Dagzet, het klassement en porren. Het klassement houdt daarnaast zijn eigen
  schakelaar (A57, `klassement_aan`): het ja is een extra voorwaarde.
* **h2 (a):** Habit Huddle-niveau geldt alleen als de uitleg echt getoond is. Het juridische risico hieronder blijft staan.
* **h13 (a):** wie ooit vindbaar of automatisch was, krijgt nooit de vraag.
* **h14 (a):** archiveren laat het ja vervallen.
* **h15 (a):** de afdrukken zijn akkoord. Daarna is alleen de zin over afleiden toegevoegd; Quinten is later op 22-12
  akkoord met die zin en met de nieuwe afdrukken.
* **QS8-927 h3 (a):** tekstversie 1 zegt letterlijk dat de week vanaf het ja telt en niet daarvoor.

De tekst zegt ook eerlijk dat anderen na een tijd kunnen vermoeden wie niets deelt (review van QS8-927).

## Aannames

* Een vindbare groep krijgt geen vraag en geeft niets. Het issue noemt alleen team en automatisch; dit is strenger.
* Eén ja geldt per groep, niet voor al je groepen, en is niet wederkerig: wie nee zegt, ziet wel wie ja zei.
* Dit ja is **geen** uitdrukkelijke toestemming voor gezondheids- of verslavingsdoelen (open vraag 12).
* De teksten bij koppelen in een bestaande groep zeggen nog "niet een gemiste week". Dat klopt tot QS8-927/929 de
  oppervlakken openen; die issues passen ze aan voor wie ja zei.
* "Rang" is nog niet gedefinieerd (open vraag 7); de tekst belooft niets concreters.

## Risico's

* **Voor de jurist:** uitleg lezen en op "Deelnemen" drukken is geen aparte, niet vooraf aangevinkte handeling, en dus
  mogelijk geen uitdrukkelijke toestemming onder de AVG. Quinten koos deze vorm (q1); de strengste vorm die daarbij
  past is gebouwd (punt 2).
* **De vraag staat live vóór de oppervlakken bestaan** (QS8-927 t/m 929). De tekst zegt daarom dat het stap voor stap
  komt. Komt er een oppervlak bij dat tekstversie 1 niet noemt, dan is dat een nieuwe versie en een nieuwe vraag.
* Latere oppervlakken mogen een lid zonder ja niet anders tonen dan vandaag, anders verraadt de leegte het nee.

## Omvang

Meer dan vijftien bestanden in één PR, met akkoord van Orchestrator B: de migratie, de vraag, de instelling en de
uitleg zijn los niet bruikbaar, en een ja dat niemand kan intrekken mag niet landen.
