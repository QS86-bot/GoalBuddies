# `hoofdrun:stand` noemt elke geplande workflow (QS8-966)

## Aanleiding

`hoofdrun:stand` keek naar `ci.yml` en `advisories.yml`. 📏 Gemeten op 23-12-2026:
`uurjobs.yml` was rood sinds 14-12 en `koppelen.yml` was dagenlang rood geweest, en
het commando noemde geen van beide.

## Wat er nu gebeurt

- De lijst wordt afgeleid uit `.github/workflows/` (elke `cron:`), niet opgesomd.
- Eén API-aanroep per workflow, naast die voor `ci.yml`.
- Standen: groen, rood (korter dan het interval), ROOD (langer), niet gedraaid en
  ongemeten. Het interval komt uit de cron (1, N of 24 uur).
- "Niet gedraaid" kijkt naar de laatste **geplande** run, met de grenzen van
  `uurjobs-controle.mjs` (12 uur voor een uurjob, 72 uur voor de rest). Een
  handmatige run verbergt zo niet dat de planning niet meer vuurt.
- De exitcode is alleen nul bij groen of bekend rood.

## Bekend rood

`BEKEND_ROOD` in `scripts/hoofdrun-workflows.mjs`: per regel een workflow, een reden
en een einddatum (UTC, die dag telt mee). Daarna telt het rood weer, met de melding
dat de regel verlopen is. Een regel dekt nooit een workflow die niet draait.

**Aanname:** het register begint leeg. Bij het landen was `uurjobs.yml` niet alleen
rood door `koppelen`, maar ook door te veel herkansingen van `rollover` en
`notificaties`. Niemand heeft dat als terecht beoordeeld, dus het wordt niet gedekt.

## Wat dit vervangt

`advisoriesStand()` en `advisoriesRegels()` uit QS8-707
(`2026-11-19-de-advisory-database-is-geen-eigenschap-van-main.md`) zijn opgegaan in
dezelfde route als de andere workflows. De grens van 12 uur is gebleven. De runlijst
wordt nu met `branch=main` en dertig runs opgehaald in plaats van vijf.

## Grenzen

- Een workflow waarvan een rode reeks ouder is dan de dertig opgehaalde runs, toont
  een te kort "rood sinds". Hij blijft wel rood.
- Een nieuwe geplande workflow heet "niet gedraaid" tot zijn eerste geplande run.
- Een cron-vorm buiten uurlijks, elke N uur en dagelijks heet ongemeten.
- Het scriptblok onderaan `hoofdrun-stand.mjs` draait bij import en staat niet onder
  een toets; `meetGeplandeWorkflows()` en alles daaronder wel.
