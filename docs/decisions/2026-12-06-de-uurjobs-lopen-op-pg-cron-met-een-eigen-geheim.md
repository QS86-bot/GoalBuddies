# De uurjobs lopen op `pg_cron`, met een eigen geheim, en GitHub is het reservenet — QS8-835

**Datum:** 06-12-2026 · **Issue:** QS8-835 · **Migratie:** 0345 · **Status:** gebouwd, nog niet uitgerold
**Besluit:** Quinten, 06-12-2026 18:25 UTC, via Orchestrator B (optie B2 + D)
**Vervangt:** de planner uit `docs/decisions/2026-10-05-schedule-is-best-effort-en-de-hartslag-is-de-runlijst.md` §3. De hartslag van die keuze blijft, en krijgt er een frequentiegrens bij.

## 1. Wat er gemeten is

📏 Met de runlijst van GitHub (`gh api …/actions/workflows/<wf>/runs?event=schedule`), 06-12-2026, venster 29-11 19:00 tot 06-12 19:00 UTC. Verwacht zijn ~168 runs per workflow.

| workflow | cron | runs | mediaan gat | grootste gat |
| --- | --- | --- | --- | --- |
| `rollover.yml` | `0 * * * *` | 14 | 9,3 u | 26,5 u |
| `notificaties.yml` | `30 * * * *` | 14 | 9,5 u | 26,6 u |
| `advisories.yml` | `31 * * * *` | 15 | 9,0 u | 26,1 u |
| `uurjobs.yml` | `47 * * * *` | 14 | 8,6 u | 23,7 u |

- **De minuut maakt niet uit.** Vier minuten, hetzelfde ritme.
- **Het wordt erger.** De rollover kreeg 101 runs in week 34, 42 in week 36, 31 in week 40, 20 in week 48 en 13 in week 49 (die week was nog niet om).
- **Elke run die start, slaagt.** Runs vallen weg; er mislukt niets.
- **De oude hartslag bleef groen.** Hij keek alleen naar de leeftijd van de laatste run (≤ 12 u). Gaten van 26,5 uur zag hij niet, tenzij de meting toevallig in zo'n gat viel.

## 2. Wat er besloten is

| optie | uitkomst |
| --- | --- |
| A. een andere minuut | afgewezen: gemeten, helpt niet |
| B1. `pg_cron` + `pg_net` met de service-role-key in Vault | afgewezen: de volledige sleutel komt in de database |
| **B2. `pg_cron` + `pg_net` met een eigen, smal cron-geheim** | **gekozen** |
| C. een externe pinger | afgewezen: een geheim bij een derde partij |
| **D. GitHub blijft als reservenet, elke zes uur** | **gekozen**, samen met B2. ⚠️ Pas na de uitrol: tot stap 11 van `docs/DEPLOY.md` §2.10 blijven de workflows elk uur draaien (zie §8) |

Dit draait het besluit van 19-08-2026 om (de functie vanuit GitHub aanroepen), maar niet de reden ervan. Die reden was CLAUDE.md beveiligingsregel 4: de service-role-key hoort niet in de database. Die blijft eruit.

## 3. Hoe het werkt

1. **`pg_cron`** draait `select public.roep_uurjob_aan('rollover')` op :00 en `…('notificaties')` op :30.
2. **`roep_uurjob_aan()`** (definer, alleen voor de eigenaar `postgres`) leest drie geheimen uit Vault: de project-URL, de anon-key en het cron-geheim. Hij roept `net.http_post` aan met:
   - `Authorization: Bearer <anon-key>`. Die is openbaar, maar wel een geldig JWT, zodat `verify_jwt` aan kan blijven.
   - `x-cron-geheim: <geheim>`.
   - `timeout_milliseconds := 240000`.

   Elke aanroep komt als rij in `uurjob_aanroepen`.
3. **De Edge Function** (`toegangVan()` in `src/shared/aanroeper`, gekopieerd naar `_shared/aanroeper`) laat twee aanroepers toe:
   - een service-role-JWT: GitHub, het reservenet;
   - het cron-geheim, **in constante tijd vergeleken** en minstens 32 bytes lang.

   De functie praat met de database met **haar eigen** `SUPABASE_SERVICE_ROLE_KEY` uit de omgeving. Een cron-aanroep valt nooit terug op zijn Bearer, want dat is de anon-key. Zonder sleutel in de omgeving antwoordt hij `500 geen_systeemsleutel`.
4. **Eén run tegelijk.** De functie neemt eerst `neem_uurjob_slot()`, een huurtermijn van 300 s. Loopt er al een run, dan antwoordt ze `{"ok":true,"overgeslagen":"loopt_al"}`.

   ⚠️ **Het slot faalt dicht (QS8-842).** Bestaat `neem_uurjob_slot()` niet (PostgREST `PGRST202`, Postgres `42883`), dan draait de functie zonder slot en meldt `…_slot_onbekend`: dat is vóór de uitrol van 0345, of na een rollback. Elke andere fout betekent dat de RPC er is en hapert. Dan draait de functie níet: een 503 `slot_fout` en een melding `…_slot_fout` in Sentry. De overgang hangt zo aan de toestand van de database, niet aan een datum of een instelling. De beoordeling staat één keer in `slotUit()` (`src/shared/aanroeper`), met een termijn van 10 s op de RPC (`metTermijn()`).

   ⚠️⚠️ **Wat het slot níet doet** (security-review QS8-842, K1). Het is een huur van 300 s die niet wordt vrijgegeven, en geen uurvenster. Het houdt twee runs uit elkaar die *tegelijk* lopen, niet een tweede run *ná* de eerste. Valt het reservenet een paar minuten na `pg_cron`, of start iemand met het geheim elke 301 s een run, dan draait de job meer dan eens in hetzelfde uur. **Of systeemberichten, weekplanstappen en seizoensrecaps dat verdragen, is niet nagelopen**, en dat blijft een open vraag tot een vervolgissue het slot per uurvenster maakt of de stappen naloopt. ✅ **Dat vervolg is QS8-846 (0349): het slot is nu ook een uurvenster. Zie §9.**

   ⚠️ **De ruil van dicht falen.** Faalt het slot bij `notificaties`, dan mist dat uur: de herinnering gaat alleen in het exacte lokale uur (`src/modules/notifications/regels.ts`), dus wie in dat uur zijn herinnering had, krijgt hem die dag niet. Dat is gekozen boven twee runs die tegelijk berichten sturen (security-review QS8-842, L3).
5. **`oogst_uurjob_antwoorden()`** neemt de antwoorden over uit `net._http_response`. Die tabel bewaart ze 6 uur en is unlogged. Geslaagd betekent hetzelfde als een groene GitHub-run: 200, `"ok":true` en geen `"volledig":false`.
6. **`uurjob_hartslag(24)`** (alleen `service_role`) telt per job: aangevraagd, geslaagd, mislukt en open, plus de laatste geslaagde run.
7. **`npm run uurjobs:controle`** wordt rood bij minder dan **20 geslaagde runs per 24 uur** of een laatste geslaagde run van meer dan **3 uur** oud. De GitHub-workflows worden bewaakt als reservejob (72 u) en `advisories.yml` als uurjob (12 u), zoals voorheen.

   ⚠️ **Een onleesbare hartslag is in `uurjobs.yml` rood zodra 0345 uitgerold is (QS8-841).** In de poort is ongemeten een eigen uitslag. In een workflow is exitcode 0 groen, en groen mailt niemand. Een verlopen sleutel of een verdwenen RPC bleef zo stil, tot de reservedrempel van 72 uur. `hartslagVerplicht()` vraagt twee dingen: `HARTSLAG_VERPLICHT=1` (dat zet alleen `uurjobs.yml`) en `hoogste` in `supabase/uitgerold.json` ≥ 0345. De overgang gaat dus mee met de PR die de uitrol vastlegt (`docs/DEPLOY.md` §2.2b), zonder instelling die iemand moet onthouden. Is de uitrolstand met de vlag aan niet te lezen, dan is het rood.

### Wat het cron-geheim wel en niet opent

- **Wel:** een run starten van `rollover` of `notificaties`. Het slot maakt een tweede run gelijktijdig een no-op. ⚠️ Hier stond *"beide zijn idempotent"*, en in beide workflows *"dubbel draaien is veilig"*. Dat is niet nagelopen voor systeemberichten, weekplanstappen en seizoensrecaps (kop van 0345, §5b). Het slot draagt die vraag maar half: het is een huur van 300 s, geen uurvenster, dus een run elke 301 s gaat erdoor (QS8-842, security-review K1). Sinds 0349 (QS8-846) houdt het slot ook een tweede run tegen in een uur dat al volledig gedraaid heeft; zie §9.
- **Niet:** lezen of schrijven buiten wat die job zelf doet, of een andere functie. `koppelen` accepteert het geheim bewust niet; zie §6.
- **Lekt het:** dan kan iemand de jobs vaak laten draaien. Dat kost functietijd op de gratis tier, maar geen gegevens. Roteren gaat via Vault en de Edge-secret, zonder migratie.

### Waarom de hartslag niet langs `anon` gaat

`tests/rls/anonleesrecht.test.ts` en `functiegrants.test.ts` houden `anon` dicht, en terecht. Daarom haalt `uurjobs.yml` de hartslag op in een **eigen curl-stap** met de service-role-key. De stap die repocode draait (`node scripts/uurjobs-controle.mjs`) krijgt alleen het bestand (`HARTSLAG_BESTAND`). Code uit de repo ziet de sleutel dus nooit. `tests/scripts/uurjobs-controle.test.ts` (*de bewaker zelf*) toetst dat per stap.

## 4. Wat getoetst is en hoe

- `src/shared/aanroeper/aanroeper.test.ts`: de vergelijking, de lengtebodem, geen terugval op de anon-key, en 403 zonder een van de twee.
- `tests/rls/uurjob-hartslag.test.ts`. `pg_net` en Vault worden daar nagespeeld, omdat CI op een kale Postgres 16 bouwt. De test toetst:
  - dat het verzoek de header draagt die de functie leest (de naad, via `CRON_HEADER`);
  - de timeout;
  - luid falen zonder geheim, bij een vreemde host of een ander project, en bij een onbekende job;
  - de telling per venster;
  - de grants;
  - het slot.
- `tests/scripts/uurjobs-controle.test.ts`:
  - de frequentie- en leeftijdsgrens;
  - ongemeten in plaats van groen;
  - de naad tussen `PG_CRON_JOBS`, `cron.schedule('uurjob-…')`, de CHECK en de reserveworkflows;
  - de stap met het geheim.
- **Elke grendel is met de hand gebroken** en werd rood (16 mutaties). Eén voorbeeld: de timeout op 2000 gezet → 2 rood.

## 5. Aannames (niet gemeten)

1. **Of een Edge Function doorloopt als de client afhaakt.** Dat is niet gedocumenteerd: Supabase noemt alleen `EdgeRuntime.waitUntil`. We leunen er niet op, want de timeout (240 s) ligt boven de wandklok van het platform (📏 afgekapt na 162 en 192 s). **Eerste meting na de uitrol:** `net._http_response` (status en body) naast `function_edge_logs` (geen `shutdown` vóór het antwoord), voor de eerste cron-run van elke job.
2. **`pg_net` deelt bij het aanzetten mogelijk rechten uit aan `anon` en `authenticated`**, via de event-trigger `extensions.grant_pg_net_access` (security-review, punt 1 en 2). 0345 trekt ze in, maar of ze er waren is niet gemeten. Of een latere `alter extension pg_net update` ze opnieuw uitdeelt, ook niet. De meting staat in de stappenlijst (`docs/DEPLOY.md` §2.10).

   ⚠️⚠️ **Gemeten op 10-12-2026, en de aanname klopte niet (QS8-893).** De trigger deelt de rechten wél uit, met `supabase_admin` als grantor, en de revoke van 0345 trekt er niets van in: hij draait als `postgres`. `anon`, `authenticated` en PUBLIC houden `usage` op `net`, `execute` op alle functies erin en lees- en schrijfrecht op de wachtrij. De kop van 0345 ("alleen `postgres` houdt het") is daarmee onwaar; de migratie blijft zoals ze is, de correctie staat in `docs/decisions/2026-12-10-de-grants-op-net-blijven-en-worden-bewaakt.md`.
3. **Dat `SUPABASE_SERVICE_ROLE_KEY` in de functie-omgeving staat.** De kop van `rollover/index.ts` zei in 2026 dat de vergelijking met die variabele "altijd 401" gaf. Dat ging over vergelijken, niet over gebruiken. Ontbreekt hij, dan geeft de cron-aanroep `500 geen_systeemsleutel` en wordt de hartslag rood. Dat is zichtbaar, niet stil.
4. **Dat `pg_cron` het project niet uit de pauze houdt.** Een gratis project pauzeert na inactiviteit, en dan stopt alles. Dat was al zo.
5. **Dat de legacy anon-JWT blijft werken.** Schakelt het project de legacy-keys uit, dan weigert `verify_jwt` de Bearer en valt `pg_cron` stil. De hartslag wordt dan rood.

## 6. Wat bewust niet in deze migratie zit

- **`koppelen`** staat niet in de planning (besluit QS8-641). Hem inplannen vraagt een eigen migratie: de CHECK's op `uurjob_aanroepen` en `uurjob_slot`, de lijst in `roep_uurjob_aan()` en `neem_uurjob_slot()`, `PG_CRON_JOBS`, en pas dan `CRON_SECRET` in `koppelen/index.ts`. PR #841 zet `koppelen.yml` elk uur aan op GitHub. Dat krijgt hetzelfde ritme als in §1, dus ~14 per week.
- **`advisories.yml`** blijft op GitHub: hij draait `npm audit` op de repo, en dat kan de database niet. Hij haalt hetzelfde ritme als in §1. Zijn bewaker (12 u) is daar af en toe rood op, en dat is terecht.

## 7. Wanneer dit opnieuw gewogen wordt

- De hartslag van `pg_cron` wordt rood terwijl het geheim en de sleutel er staan. Dan klopt aanname 1, 3 of 5 niet.
- De repo wordt privé (QS8-126). Het reservenet kost dan 4 × 30 × 2 = 240 runs per maand per workflow, tegen 1.440 bij elk uur.
- `koppelen` gaat op de planning (§6).

## 8. Correctie: het reservenet gaat pas na de uitrol naar zes uur

📏 **B19 mat op 06-12-2026, na de merge van #858**, dat de workflows op `*/6` stonden terwijl 0345 nog niet op productie stond. `pg_cron` draaide dus niet. De herinnering gaat alleen in het exacte lokale uur van de gebruiker (`regels.ts`), dus in dat venster kreeg bijna niemand er een, en de rollover liep hooguit vier keer per dag.

Orchestrator B besloot conservatief: de workflows gaan terug op elk uur, op de minuten van vóór #858, en `*/6` wordt een eigen stap na de uitrol (stap 11 van §2.10, in een eigen PR). `uurjobs:controle` accepteert beide standen: elk uur als uurjob (12 u), `*/6` als reservejob (72 u).

**De les:** een wijziging die twee helften heeft, waarvan de ene pas bij een uitrol werkt (de migratie) en de andere direct bij de merge (een workflow), mag de tweede helft niet laten landen vóór de eerste. Hier had dat in de PR moeten staan.

## 9. Het slot is ook een uurvenster — QS8-846, migratie 0349

**De vraag.** Het slot van §3.4 was een huur van 300 s die nooit werd vrijgegeven (security-review QS8-842, K1). ⚠️ **De kop van 0345 (§5b) zegt *"Dit slot maakt de vraag overbodig"*, en dat is achterhaald.** Het slot van 0345 hield alleen gelijktijdige runs tegen. Het gat dat die zin wegredeneert, dicht 0349. 0345 blijft ongewijzigd: hij is af en gaat zo uit. Het hield runs uit elkaar die tegelijk liepen, niet een tweede run kort daarna in hetzelfde uur: het reservenet na `pg_cron`, of wie het geheim heeft, elke 301 s. Of de stappen dat verdragen, was niet nagelopen.

**Twee opties, en de keuze.**

| | Optie 1: een slot per uurvenster | Optie 2: elke stap idempotent |
|---|---|---|
| Waar de grendel zit | één plek: `neem_uurjob_slot()` | in elke stap van twee jobs |
| Een stap die later bijkomt | valt er vanzelf onder | moet er zelf aan denken; niets dwingt het af |
| Wat het kost | een migratie, twee kolommen, één RPC en een aanroep aan het eind van elke job | een audit van ~15 stappen, unieke sleutels waar ze ontbreken, en per stap een test die hem twee keer draait |
| Wat het niet dekt | de herkansing na een afgekapte run (hieronder) | niets, als de audit compleet is, en dat is niet te toetsen |

**Gekozen: optie 1.** Het is de conservatiefste vorm die het gat echt dichtzet: één grendel die een eigenschap van het geheel bewaakt, in plaats van een belofte die elke stap afzonderlijk moet houden. Dat is precies de klasse waar regel 18 over gaat: elk onderdeel kan kloppen terwijl het geheel lekt.

**Hoe het werkt.**

1. `neem_uurjob_slot()` neemt het slot alleen als de huur om is **én** het venster van dit UTC-uur nog open is. Hij zet `venster_lopend` op `date_trunc('hour', now(), 'UTC')`. Signatuur en returntype zijn gelijk aan 0345, dus `slotUit()` van QS8-842 leest het ongewijzigd.
2. Aan het eind van een **volledige** run (`volledig: true`, geen fout) roept de functie `sluit_uurjob_venster()` aan. Die zet `venster_af = venster_lopend`. De beoordeling staat één keer in `sluitVenster()` (`src/shared/uurvenster`), met een termijn van 10 s.
3. Een **afgekapte** run sluit het venster niet. Na de huur mag een volgende aanroep in hetzelfde uur het werk alsnog doen. Zou het venster al bij het nemen sluiten, dan miste dat uur zijn werk (de eis uit QS8-846). ⚠️ **Het slot laat de herkansing toe; niemand plant hem.** `pg_cron` roept elke job één keer per uur aan, dus de herkansing komt alleen van het reservenet, en alleen als dat meer dan 300 s later valt (security-review L2, ER-rij van 06-12-2026). Een tweede cron-aanroep per uur zou dat oplossen; dat is een eigen besluit, want het verandert de planning en de hartslag. ✅ **Gebouwd in QS8-847 (0350); zie §9b.**
4. Een **fout bij het sluiten** breekt de run niet: het werk is gedaan. Het gevolg is de toestand van vóór 0349, en een melding `…_venster_fout` of `…_venster_onbekend`.

**Het reservenet blijft werken.** Heeft `pg_cron` het uur volledig gedraaid, dan is de run van GitHub een no-op (`overgeslagen: 'loopt_al'`, 200, de workflow groen). Is de cron-run uitgevallen of afgekapt, dan doet het reservenet het werk. Dat is precies zijn taak.

**Wat het niet dichtzet, en waarom dat aanvaardbaar is.**

- **De herkansing doet de stappen ná de profiellus opnieuw.** Stille groepen, seizoensrecaps, vastgelopen goedkeuringen en bijlagen lopen in de rollover ook in een afgekapte run. Een herkansing in hetzelfde uur draait ze dus een tweede keer. Vóór 0349 gebeurde dat na elke run van 300 s; nu alleen na een afgekapte run. De seizoensrecap is er zelf tegen bestand (`on conflict do nothing` op `season_recaps`, 0158, nagelezen). De andere drie zijn **niet nagelopen**. Dat zou een eigen issue zijn als afgekapte runs vaak blijven voorkomen.
- **Een run die langer duurt dan de huur** kan het venster van een latere run sluiten (security-review L1, ER-rij van 06-12-2026). Dat blokkeert hooguit een herkansing in dat uur, en laat nooit een run dubbel lopen. 📏 De langste gemeten wandklok is 192 s, de huur 300 s.
- **Een afgewezen run in een afgerond uur antwoordt `overgeslagen: 'loopt_al'`** (security-review L3). Dat is onjuist in de tekst, maar onschadelijk: 200, `ok:true`, het reservenet blijft groen. Een eigen antwoord vraagt een ander returntype van `neem_uurjob_slot()`, en dat raakt `slotUit()` van QS8-842.
- **Met het cron-geheim** kan iemand nog elk uur één run starten, en na een afgekapte run elke 300 s een herkansing. Zie de ER-rij over het cron-geheim.

**Getoetst.**

- `tests/rls/uurjob-hartslag.test.ts`: een volledig gedraaid uur laat geen tweede run toe, ook niet na de huur; een afgekapte run krijgt een herkansing; het volgende uur is weer vrij; sluiten zonder slot doet niets; de grants.
- `src/shared/uurvenster/uurvenster.test.ts`: geen RPC bij een onvolledige run, de foutcodes, de termijn.
- `tests/beloftes/rollover-werk-na-de-lus.test.ts` en `notificaties-binnen-de-wandklok.test.ts`: de naad. De échte handler sluit het venster na een volledige run, en niet na een afgekapte.
- **Met de hand gebroken, per grendel** (06-12-2026):
  1. `neem_uurjob_slot()` met alleen de huur (de venstertoets weg) → alleen *laat in een uur dat volledig gedraaid heeft geen tweede run toe* rood, op `na_sluiten=false`.
  2. Het lichaam van 0345 teruggezet → dezelfde plus de twee andere venstertoetsen (3 rood): het oude lichaam zet geen `venster_lopend`, dus `sluit` geeft `false`.
  3. Het venster al bij het nemen sluiten → *herkansing* rood, en de drie andere slottoetsen (4 rood).
  4. De aanroep in de rollover weg → *sluit het venster na het werk na de lus* rood.
  5. De aanroep in de notificaties weg → beide venstertoetsen van de notificaties rood.
  6. De `volledig`-toets in `sluitVenster()` weg → *laat het venster open na een afgekapte run* (rollover) rood.
  7. De rollover geeft altijd `true` mee → idem.
  8. De notificaties geven altijd `true` mee → *laat het venster open na een afgekapte run* (notificaties) rood.

**Uitrol.** 0349 gaat **vóór** de deploy van de Edge Functions met `sluitVenster()`. Andersom werkt het ook (`PGRST202` geeft `zonder_venster`, de run gaat door), maar dan meldt elke volledige run `…_venster_onbekend` tot 0349 er staat. Zie `docs/DEPLOY.md` §2.10.

### 9b. De herkansing wordt gepland — QS8-847, migratie 0350

**Besluit Orchestrator B (06-12-2026): bouwen.** Na 0349 liet het slot een herkansing toe, maar niets plantte hem: `pg_cron` riep elke job één keer per uur aan, en het reservenet loopt na stap 11 van `docs/DEPLOY.md` §2.10 elke zes uur (security-review QS8-846, L2).

| | Wel een tweede schema | Geen tweede schema |
|---|---|---|
| Een afgekapte run | krijgt een kwartier later een herkansing in hetzelfde uur | wacht op het volgende uur; voor de notificaties is dat uur van een melding in het exacte lokale uur dan voorbij |
| Wat het kost | 48 extra `cron`-runs per etmaal, die zonder aanroep eindigen als het uur dicht is | niets |
| De hartslag | moet herkansingen apart tellen, anders verbergt een geslaagde herkansing een kapotte hoofdrun | ongewijzigd |
| Dubbel werk | alleen na een afgekapte run, en elke stap is nagelopen (hieronder) | geen |

**Gekozen: wel.** Doorslaggevend is de notificatiejob: een herinnering gaat alleen in het exacte lokale uur (`src/modules/notifications/regels.ts`), dus wat een afgekapte run niet haalde, haalt het volgende uur nooit meer in. De rollover haalt een gemist uur wel in (`closableUserCycle`), maar voor hem kost de herkansing ook niets.

**Hoe het werkt.**

1. `pg_cron` roept om :15 `herkans_uurjob('rollover')` en om :45 `herkans_uurjob('notificaties')` aan, een kwartier na de hoofdrun.
2. **`herkans_uurjob()` beslist in SQL.** Is het venster van dit UTC-uur dicht, of loopt er nog een huur, dan geeft hij `null` en gaat er niets uit. Anders roept hij `roep_uurjob_aan()` aan en zet hij `herkansing = true` op de logboekrij.
3. De Edge Function ziet een gewone aanroep, neemt het slot (het uur is open) en doet het werk. Een volledige herkansing sluit het venster.

⚠️ **Waarom de beslissing niet bij de Edge Function ligt.** Daar zou een herkansing in een dicht uur `ok:true, overgeslagen:'loopt_al'` antwoorden, en de oogst telt dat als geslaagd. Dan halen tien echte uren plus tien lege herkansingen de grens van 20. Nu schrijft een lege herkansing geen rij.

⚠️ **Waarom `uurjobs:controle` een tweede grens kreeg.** Raakt elke hoofdrun afgekapt en haalt elke herkansing het wel, dan telt de hartslag 24 geslaagd. Vóór 0350 was die dag rood. `uurjob_hartslag()` geeft nu `herkansingen` per job, en de controle is rood boven **3 per 24 uur** (`MAX_HERKANSINGEN_PER_24U`). Vóór 0350 kent de hartslag die kolom niet, en dan zegt de controle "onbekend" en niet "nul".

**Nagelopen op een tweede run in hetzelfde uur** (op de definities in de database, `pg_get_functiondef`, niet op een migratiebestand). De herkansing begint de profiellus op een willekeurige plek, dus ook bij profielen die de afgekapte run al deed:

| Stap | Waarom een tweede run niets dubbel doet |
|---|---|
| `sluit_verstreken_weken_af` | alleen weken op `todo`/`cancelled`; punten en weekpasvensters met `on conflict do nothing` |
| `maak_straffen_verschuldigd` | alleen commitments op `set` |
| `activeer_weekplanstap` | `weekplanstap_naar_weekdoel` weigert met `al_geactiveerd` als het doel deze cyclus al een stap heeft |
| `herbereken_reeks`, `herbereken_risico` | herberekenen uit de bron |
| `slaap_stille_groepen` | alleen groepen op `active`, die naar `sleeping` gaan |
| `keur_vastgelopen_goedkeuringen_goed` | alleen weken op `pending`; de punten met `on conflict do nothing` |
| `maak_seizoensrecaps` | `on conflict do nothing` op `season_recaps` (0158) |
| bijlagen (`verlopen_*`) | alleen wat nog in `storage.objects` staat; een tweede pas ruimt hooguit meer op |
| meldingen | de rem op dubbel versturen (`tests/beloftes/notificaties-binnen-de-wandklok.test.ts`) |

Gelijktijdig draaien kan niet: de huur van 0345 sluit dat uit, en `herkans_uurjob()` roept niet aan zolang hij loopt. Er is dus geen stap die idempotent gemaakt hoefde te worden.

**Getoetst.**

- `tests/rls/uurjob-hartslag.test.ts`:
  - een afgekapte run, gevolgd door een herkansing: één aanroep, gelogd als herkansing, de functie krijgt het slot en de hartslag telt hem;
  - geen herkansing in een dicht uur of tijdens de huur, en dan ook geen rij;
  - wel een herkansing als de hoofdrun het slot nooit nam;
  - de grants.
- `tests/scripts/uurjobs-controle.test.ts`:
  - de grens van 3;
  - "onbekend" vóór 0350;
  - de naad: elke job heeft een herkansing, een kwartier na zijn hoofdrun, via `herkans_uurjob`.
- **Met de hand gebroken** (06-12-2026). Elke mutatie werd rood op zijn eigen test:
  1. de venstertoets weg → *herkanst niet als het uur al volledig gedraaid heeft*;
  2. de huurtoets weg → *herkanst niet zolang de hoofdrun nog loopt*;
  3. de vlag `herkansing` niet gezet → *herkanst een afgekapte run …*;
  4. altijd aanroepen → *herkanst niet als het uur al volledig gedraaid heeft*;
  5. de herkansingsgrens in de controle weg → beide grenstoetsen;
  6. de herkansing van de rollover op :20 → de naadtoets.

**De security-review (06-12-2026): geen kritiek.**

- **M1:** #864 zette `neem_uurjob_slot()` stil terug naar 0345, en `registerdrift:controle` zag dat niet (gemeten). Dat is nu een grendel in `tests/scripts/uurjobs-controle.test.ts`, die met de migratie van #864 erachter rood wordt. Zie hieronder.
- **L1:** een ontbrekende kolom `herkansingen` is rood zodra `supabase/uitgerold.json` 0350 of hoger zegt (`herkansingenVerplicht()`). Daarvoor is hij "onbekend". Geijkt op de grens en op de aanroep in `hoofd()`.
- **L3:** de uitrol gaat in één transactie (DEPLOY §2.10).
- **L5:** de kop van 0350 noemt nu ook de notificaties.
- **L2 en L4:** staan als Laag-rij in de ER-agenda.

**Koppelen (#864, QS8-839).** Dat is hier bewust niet meegenomen. #864 voegt `koppelen` toe aan de CHECK's, `neem_uurjob_slot()` en `uurjob_hartslag()`, met het lichaam van 0345. Als #864 na #868 en deze PR landt, moet hij drie dingen meenemen:

- het venster van 0349 in `neem_uurjob_slot()`. `registerdrift:controle` wordt rood als hij regels laat vallen.
- de kolom `herkansingen` in `uurjob_hartslag()`. Een `create or replace` met het oude returntype faalt daar luid.
- `koppelen` in de lijst van `herkans_uurjob()` en `sluit_uurjob_venster()`, en een eigen `uurjob-koppelen-herkansing`, als koppelen een herkansing wil. De naadtoets in `tests/scripts/uurjobs-controle.test.ts` eist dat elke job in `PG_CRON_JOBS` er een heeft.

## Aanvulling QS8-855 (06-12-2026): de anon-JWT in Vault rouleert mee

`uurjobs_anon_key` is een kopie van de legacy anon-key en verloopt mee met een
rotatie van het JWT-geheim. De rotatie-instructie in `docs/DEPLOY.md` §2.10 noemt
hem nu, met de `vault.update_secret()`-regel en de meting erna.

- **Hoe snel een vergeten kopie opvalt.** Het issue schatte "na een dag". Gemeten in
  de code is het korter: `beoordeelHartslag()` wordt rood zodra de laatste geslaagde
  run ouder is dan `MAX_LEEFTIJD_PG_CRON_UUR` (3 uur). Wat de vertraging bepaalt, is
  wanneer `uurjobs.yml` zelf vuurt (best-effort). Daar is niets sneller aan te maken
  zonder een tweede planner. Gekozen is alleen een **verdachte in de rode regel**
  (`ROTATIEHINT`) bij mislukte aanroepen zonder recente geslaagde. De hartslag kent
  geen statuscode, dus een 500 ziet er hetzelfde uit. Daarom noemt de regel de meting
  en niet de conclusie. Een statuscode in `uurjob_hartslag()` vraagt een migratie,
  en die is voor een hint te zwaar.
- **`sb_publishable_…` is geen JWT.** Na de overstap is er geen geldige waarde voor
  `uurjobs_anon_key`. Dat vraagt een eigen besluit (uit `verify_jwt` halen of een
  andere JWT meesturen). Hier is niets omgezet; DEPLOY.md waarschuwt ervoor.
