# De stempel kijkt per open week: wie haalde de stem weg die nog kon komen

**Datum:** 23-12-2026
**Issue:** QS8-1027 (vervolg op QS8-1021; gevonden door de security-review van 0394)
**Besluit:** Quinten, 23-12-2026, via MC bij Orchestrator B: **4a**, een eigen issue met de vorm *per open voltooiing*.
0394 blijft zoals hij is.
**Migratie:** `0419_een_stem_die_nog_kan_komen_houdt_de_stempel_tegen_per_open_week.sql`. ⚠️ Het nummer is voorlopig: de
tak staat op batch #1055 (0367–0418) en wordt in ronde 2 hernummerd.

## Wat er mis was

📏 Gemeten in `tests/rls/quorumgat.test.ts` op 0418, met echte JWT's: vier van de zes eerste tests rood. Het geval
uit het issue:

- de groep heeft `approval_rule = 'quorum'` en `approval_quorum = 2`, met leden O (eigenaar), B1 en B2;
- B2 keurt de week goed (1 van 2) en O zet B1 eruit;
- `heeft_nog_beoordelaar()` ziet B2 nog als beoordelaar, dus O krijgt geen stempel;
- na zeven dagen keurt de termijn de week goed met één stem: `approved`, +2.

Hetzelfde kan via ontkoppelen of archiveren, zodra de groep die overblijft alleen nog een buddy heeft die al stemde.

Op productie (alleen gelezen, 23-12-2026) staan 3 groepen, alle drie op `any`. Er valt niets te herstellen.

## Wat er gebouwd is

Eén helper, `beoordelaar_valt_weg(doel, eigenaar, groep, lid)`, in alle drie de stempeltriggers. De triggers zijn
AFTER-triggers, dus de helper leest de toestand **erna**. De toestand **ervoor** is die van erna, plus wat de
handeling weghaalde. Dat is één lid bij eruit zetten, of de actieve leden van één groep bij ontkoppelen en archiveren.

Er komt een stempel als de handeling iets omzet van "kan nog" naar "kan niet meer". Dat kan op twee niveaus:

1. **Het doel.** Er was een actieve buddy en nu is er geen meer. Dit is wat 0394 al deed, en het dekt ook de week
   die pas ná de handeling wordt ingediend.
2. **Een open voltooiing.** Er was een actief lid dat voor déze voltooiing nog iets kon doen, en dat lid is er niet
   meer.

"Nog iets kunnen doen" komt letterlijk uit `vastgelopen_goedkeuringen()`. Zo spreken de stempel en de definitie van
"vastgelopen" dezelfde taal. Een lid kan nog iets doen als het:

- (a) nog niet gestemd heeft;
- (b) om toelichting vroeg of zijn goedkeuring introk. Dit is de tweede helft van `beurt_bij_eigenaar`.

`groep_had_beoordelaar()` uit 0394 is gedropt. Tak 1 doet nu wat die helper deed, en een helper zonder aanroeper is
een tweede waarheid die niemand toetst. `heeft_nog_beoordelaar()` blijft bestaan, want tak 1 gebruikt hem en
`src/modules/goals/weekly.ts` spiegelt hem. Het slot van 0394 (C) blijft ook.

## ⚠️ De aanname: (b) staat niet in de tekst van het issue

Het issue vraagt *"een actief lid dat voor déze voltooiing nog niet gestemd heeft"*. Dat is (a). De spec-planner
vond twee gevallen waarin alleen (a) verkeerd uitpakt, en die gevallen staan nu allebei onder test:

| Geval | Met alleen (a) | Met (a) en (b) |
|---|---|---|
| `any`, B2 vraagt om toelichting, O zet B1 eruit | stempel. Vertrekt B2 later zelf, dan blijft een eerlijke week voorgoed open. 0394 stempelde hier niet. | geen stempel, de beurt blijft bij de eigenaar |
| quorum 2, B2 keurt goed, B1 vraagt om toelichting, O zet B1 eruit | geen stempel, en na zeven dagen `approved` met 1 van 2 | stempel |

Met (b) raakt deze migratie geen enkele `any`-groep, en op productie bestaan alleen die. Het is de conservatiefste
vorm die het werk af maakt. Toch gaat het over wat een week zonder buddy oplevert (punten). Wijkt Quinten hiervan
af, dan is dat één `or exists` in de helper en één test.

## Wat er niet verandert

- **Deze vorm voegt alleen stempels toe.** Tak 1 is 0394. De vraag ervóór wordt breder, van "deze groep" naar "deze
  groep en wat er overblijft", maar als er erna niemand meer is, komt dat op hetzelfde neer. Tak 2 komt erbij.
- **Pad 3 van domeinregel 11 blijft intact.** Vertrekt de buddy die nog niet stemde zelf, dan keurt de termijn goed.
  Vertrok een buddy zelf en zet de eigenaar daarna iemand eruit die al stemde, dan keurt de termijn ook goed. Beide
  staan als must-allow in de test.
- **`groep_demping` telt niet mee**, net als in `vastgelopen_goedkeuringen()`. Dempen gaat over meldingen en neemt
  niemand de keuring af.

## Ijking

Elke grendel is apart gebroken op de lokale stack. Daarbij is gekeken **welke** test rood werd, over
`quorumgat.test.ts` en `vastgelopen.test.ts` samen:

| Mutatie | Rood |
|---|---|
| tak 2 weg | quorum, meerderheid, ontkoppelen, archiveren, toelichting-quorum (5) |
| (b) bij wie blijft weg | must-allow `any` met toelichting (1) |
| (b) bij wie wegvalt weg | toelichting-quorum (1) |
| (a) bij wie wegvalt weg | quorum, meerderheid, ontkoppelen, archiveren (4) |
| (a) bij wie blijft weg | meerderheid, en twee must-allows van 0394 (3) |
| wie wegvalt hoeft niets meer te kunnen | must-allow "B3 vertrok zelf, daarna een buddy eruit die al stemde" (1) |
| ontkoppeltrigger terug naar per doel | ontkoppelen, en B van 0394 (2) |
| archieftrigger terug naar per doel | archiveren, en B van 0394 (2) |
| lidtrigger terug naar per doel | quorum, meerderheid, toelichting-quorum (3) |
| tak 1 weg | route 1 van 0147 (1) |

Eén test die eerst geschreven was, raakte geen grendel. Dat was "zet een buddy eruit die al stemde terwijl er nog een
stem kan komen": daar beslist wie overblijft, en niet wie wegvalt. Hij is blijven staan als gedragstest. De must-allow
"B3 vertrok zelf" is erbij gekomen voor de grendel die hij moest dekken.

## ⚠️ Wat de security-review vond, en wat er open blijft

De review van 23-12 noemde dit **blokkerend**, en de eerste bevinding is nagemeten met echte JWT's.

1. **Eerst eruit zetten, dan stemmen.** Quorum 2: O zet B1 eruit vóór iemand gestemd heeft. B2 kan op dat moment
   nog stemmen, dus komt er geen stempel. Daarna keurt B2 goed, 1 van 2. Na zeven dagen is de week `approved` en
   krijgt O +2. Nagemeten: stempel `null`, daarna `pending`, daarna `approved` en `2`. 0419 kijkt alleen naar het
   moment van de handeling, en de week raakt pas vast bij een latere stem. Op dat moment draait er geen trigger.
2. **Een eigenaar die beheerder is, verlaagt het quorum al sinds 0111.** Hij zet een buddy eruit en dient opnieuw
   in. De drempel bevriest dan op wat er nog over is, en de week wordt goedgekeurd via de gewone route.
3. **Een eerlijke eigenaar kan voorgoed open blijven staan.** Zet hij een buddy eruit die nooit stemt (stempel), en
   vertrekt de buddy die wél stemde daarna uit zichzelf, dan keurt de termijn de week niet meer goed.

Voor 1 en 3 moet gekozen worden wat een eerlijke gebruiker overkomt die iemand eruit zet die nooit stemt: krijgt hij
een stempel of niet? Er zijn twee manieren om 1 dicht te maken:

- de stempel zetten zodra de handeling de bevroren drempel onbereikbaar maakt;
- een toets per voltooiing in de termijn.

Beide raken die eerlijke gebruiker. Daarom is dit niet als bijvangst gebouwd maar aan Quinten voorgelegd, omdat het
bepaalt wat een week oplevert (grens 1). De drie rijen staan in `docs/ENGINEER-REVIEW.md`. Op productie zijn er
vandaag alleen `any`-groepen, dus niemand is geraakt.

## Gezien en niet gerepareerd

- `m.status = 'active'` bij wie wegvalt is net zo verdedigend als in 0394 en vandaag niet apart te breken.
- Een stempel wordt nooit gewist. Dat is de bestaande Laag-rij van 23-12. Elke stempel die erbij komt, verlengt dat
  effect.
