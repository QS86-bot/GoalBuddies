# De webdeploy weigert zolang de migratiemap vóórloopt

**Datum:** 06-12-2026 · **Issue:** QS8-853 · **Status:** besloten (Beslisbevoegdheid, geen grens)

## Aanleiding

Productie stond op `0343` (`supabase/uitgerold.json`) terwijl `main` al UI had die
op `0346` leunt. Vandaag roept bij elke laadbeurt `open_weekpasvensters` aan; vóór
0346 antwoordt PostgREST `PGRST202`. `fetchWeekpasVensters()` viel netjes terug op
een lege Map, maar meldde de fout aan Sentry. Wie het web vanaf `main` uitrolde,
zette zo één Sentry-event per Vandaag-load neer, op de gratis tier.

`scripts/deploy-web.mjs` las `uitgerold.json` niet. De regel *"migratie eerst,
deploy daarna"* stond alleen als zin in `docs/DEPLOY.md` §2.

## Besluit

1. **Een echte deploy weigert** zodra `beoordeel()` uit `uitrolstand-controle.mjs`
   een gat meldt (map vóór op productie) of een fout in de stand zelf. Dat gebeurt
   vóór het bouwen, zodat een weigering niets kost.
2. **De droge run weigert nooit** en meldt het gat op stderr. Hij draait in CI op
   elke PR (`ci.yml`, de Windows-job) en in de droge modus van `deploy-web.yml`;
   tussen twee uitrollen is een gat de normale toestand, en rood in de normale
   toestand leer je negeren.
3. **Eén uitweg, uitgeschreven:** `npm run deploy -- --migraties-lopen-achter`.
   Dezelfde vorm als `--vervolg` bij `npm run claim`. De workflow geeft hem niet
   door; vanuit GitHub rol je pas uit als de bijgewerkte stand op `main` staat.
4. **`fetchWeekpasVensters()` meldt `PGRST202` niet meer**, maar alleen als de
   melding `open_weekpasvensters` noemt. Dezelfde smalle vorm als `slotUit()`
   (QS8-842, M2). Elke andere fout blijft gemeld.

## Afgewogen en niet gekozen

- **Alleen waarschuwen.** Een waarschuwing in de uitvoer van een deploy die daarna
  slaagt, leest niemand. Die zin stond er al, in DEPLOY.md, en hield niets tegen.
- **Alleen weigeren als de bundel een RPC uit het gat aanroept.** Preciezer, maar
  dan is er een tweede register nodig (RPC-naam → migratie) dat zelf kan
  verouderen, en een bundelscan op RPC-namen mist een naam die in een variabele
  staat. Het hele gat is het conservatieve antwoord, met een uitweg ernaast.
- **De vlag als invoer van de workflow.** Dat vergroot het oppervlak van een
  workflow die `tests/scripts/deploy-workflow.test.ts` juist smal houdt, en wie
  vanaf een telefoon uitrolt kan de bundel niet naast de migraties leggen.

## Aannames

- **`uitgerold.json` is een opgeschreven meting, geen live-meting.** Geen gat
  betekent "productie was minstens zo ver". Dat is de veilige kant: een migratie
  rolt niet vanzelf terug. Een gat kan verouderd zijn (productie is al verder);
  dan is de reparatie het bestand verversen, niet de vlag.
- **Niet elke migratie in het gat raakt de bundel.** Een deploy die alleen een
  scherm repareert, kan daardoor weigeren terwijl het veilig was. Daarvoor is de
  vlag.

## Gevolg voor de eerstvolgende webdeploy

Zolang productie op `0343` staat en de map verder is, weigert `npm run deploy`
van `main`. Wie toch uitrolt vóór 0344–0348, gebruikt de vlag lokaal; de workflow
kan het dan niet.

## Grendel

`tests/scripts/deploy-uitrolstand.test.ts` voert de echte `beoordeel()` door
`uitrolpoort()`, en `tests/render/weekpas-achteraf.test.ts` (QS8-853-blok) toetst
de Sentry-melding. Beide per grendel geijkt; de mutaties staan in de testkop.
