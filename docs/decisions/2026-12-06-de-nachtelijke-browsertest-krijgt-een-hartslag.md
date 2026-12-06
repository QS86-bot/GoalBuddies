# De nachtelijke browsertest krijgt een hartslag — QS8-810

**Besluit van de orchestrator (V5 op QS8-808), klaar-definitie in de inventaris van
06-12-2026 op QS8-785.** Gebouwd op `quintenstrijdonk/qs8-810-hartslag-voor-de-nachtelijke`.

## Waarom

`browsertest.yml` draait alleen 's nachts (`17 3 * * *`) en op verzoek. Dat is het
besluit van QS8-808. `schedule:` is best-effort, en een run die niet vuurt is niet
rood en wordt niet gemaild. Zo kan de belofte van QS8-804 (spatiebalk op radio,
schakelaar en vinkje) dagen ongemeten blijven zonder dat iemand het merkt. Dat is
dezelfde klasse als bij de uurjobs
(`docs/decisions/2026-10-05-schedule-is-best-effort-en-de-hartslag-is-de-runlijst.md`).

## Wat er gekozen is

1. **De browsertest komt in `uurjobs:controle`, en de cron gaat niet vaker vuren.**
   Vaker vragen maakt de planning niet betrouwbaarder: hij blijft best-effort, en
   zodra de repo privé is (QS8-126) kost elke run minuten. De bewaker
   (`uurjobs.yml`) draait al elk uur en leest de runlijst toch al. De browsertest
   kost hem drie API-aanvragen per run en geen enkele Actions-minuut extra.
2. **Afgeleid, niet opgesomd.** `nachtjobsUit()` vindt elke workflow met een
   dagelijkse cron (`<minuut> <uur> * * *`). Vandaag is dat alleen
   `browsertest.yml`. Een wekelijkse of maandelijkse cron valt er met opzet buiten,
   want voor die is drie dagen een vals rood.
3. **De grens is drie dagen (`GETOLEREERDE_VERTRAGING_NACHTJOB_UUR = 72`).**
   📏 Gemeten op 06-12-2026: elf geplande runs sinds 24-11, alle `success`, het
   grootste gat 31,5 uur. De runs vuren tussen 02:30 en 21:19 UTC, terwijl de cron
   om 03:17 vraagt. Drie dagen laat ruim twee gemiste nachten toe.
4. **Voor de browsertest telt alleen een run op `main`.** Een uurjob roept
   productie aan, dus een geslaagde run op welke tak ook bewijst dat de job
   gelopen heeft. De browsertest toetst code. Een `workflow_dispatch` op een
   featuretak zegt niets over `main`.
5. **Drie uitkomsten, en rood weegt zwaarder dan ongemeten.**
   - *Groen*: elke job is binnen zijn grens geslaagd.
   - *Rood* (exitcode 1): minstens één gemeten job is te oud of nooit geslaagd.
   - *Ongemeten* (`OVERGESLAGEN`, exitcode 0, de poort telt dat niet als groen):
     geen rood, en van minstens één job was geen enkele runlijst op te halen.

   ⚠️ Vóór dit issue gaf de eerste onbereikbare job meteen `OVERGESLAGEN` terug.
   Een rode job die al gemeten was, viel dan weg. Nu wordt elke job gemeten.
6. **Zonder token is het ongemeten.** Anoniem werkt het vandaag nog, maar alleen
   omdat de repo publiek is en zolang het gedeelde IP onder de anonieme limiet
   blijft. Een uitslag die op die twee toevalligheden leunt, is geen meting. CI
   heeft altijd een `GITHUB_TOKEN`. Lokaal is `GH_TOKEN` ook genoeg.

## Wat er niet veranderd is

De commentaren in `.github/workflows/browsertest.yml` en `uurjobs.yml` noemen de
nieuwe bewaking nog niet. Een wijziging aan `.github/` vraagt Quinten
(PROMPT-SESSIE §12c), en de werking hangt er niet van af: de bewaker roept het
script aan, en dat vindt de browsertest zelf.

## IJking

Elke grendel is met de hand gebroken. Telkens werd de bedoelde test rood:

| # | mutatie | rood |
|---|---|---|
| 1 | een wekelijkse cron telt als nachtjob | *laat een uurjob, een wekelijkse job …* |
| 2 | de nachtjobs worden niet bewaakt | *wordt rood als de browsertest langer dan drie dagen …* (en zes andere) |
| 3 | de nachtgrens is 12 u | *blijft groen bij een browsertest van twee dagen oud* |
| 4 | een run op elke tak telt | *telt een geslaagde browsertest op een featuretak niet …* |
| 5 | geen tokencheck | *werpt GEEN_TOKEN …*, *zegt OVERGESLAGEN met de reden als er geen token is* |
| 6 | ongemeten wint van rood | *rood weegt zwaarder dan ongemeten* |
| 7 | ongemeten zonder melding | *is ongemeten en niet groen …* (en drie andere) |
| 8 | groene samenvatting ook bij ongemeten | *is ongemeten en niet groen …* (en twee andere) |
| 9 | de bewaker telt als nachtjob | *bewaakt de bewaker niet, ook niet als hij dagelijks zou draaien* |

## Pad terug

Haal `nachtjobsUit()` uit `bewaakteJobsUit()`. Dan bewaakt de controle weer alleen
de uurjobs. De tokeneis en de volgorde rood boven ongemeten staan daar los van.
