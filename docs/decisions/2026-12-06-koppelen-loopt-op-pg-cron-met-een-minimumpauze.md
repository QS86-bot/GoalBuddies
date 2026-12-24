# De koppelpas loopt op `pg_cron`, met hetzelfde geheim en een minimumpauze van 50 minuten — QS8-839

**Datum:** 06-12-2026 · **Issue:** QS8-839 · **Migratie:** 0351 · **Status:** gebouwd, nog niet uitgerold
**Besluit:** Orchestrator B, 06-12-2026, op een keuzelijst van de bouwsessie. Het is een conservatieve keuze en gaat niet over wat een gebruiker beloofd of in rekening gebracht wordt (*Beslisbevoegdheid*).
**Bouwt voort op:** `docs/decisions/2026-12-06-de-uurjobs-lopen-op-pg-cron-met-een-eigen-geheim.md` (QS8-835, 0345). §6 daarvan noemde precies deze stap. Bouwt ook voort op PR #841 (QS8-790, `koppelen.yml` elk uur), en sinds de herschrijving op 06-12-2026 op #868 (QS8-846, het uurvenster, 0349) en #869 (QS8-847, de herkansing, 0350). Landt ná alle drie.

## 1. Wat er gemeten is

- 📏 **Het ritme.** QS8-835 mat dat de GitHub-cron van deze repo ~1 op de 8 geplande runs start: ~14 per week van de ~168, met gaten tot 26,5 uur. Op :00, :30, :31 en :47 was dat gelijk. `koppelen.yml` op :45 (PR #841) zou hetzelfde ritme halen. Dat is niet apart gemeten, want hij heeft nooit gepland gelopen.
- 📏 **De groepsgrootte hangt aan de frequentie.** `vorm_buddygroepen()` (`supabase/migrations/0302_de_review_vond_twee_lekken_en_drie_naden_in_de_wachtrij.sql`, regel 426) vormt een groep zodra er **drie** verschillende gebruikers in een bak zitten: `having count(distinct q.user_id) >= 3`. Hij wacht niet op vijf. Hoe vaak de pas draait, bepaalt dus hoe groot de groepen van onbekenden worden.

  Bij rollover en notificaties verandert vaker draaien niets aan de uitkomst. Bij de koppelpas wel, en dat is het enige nieuwe punt ten opzichte van 0345.

## 2. Wat er besloten is

| keuze | uitkomst | waarom |
| --- | --- | --- |
| **1. Mag het cron-geheim koppelen starten?** | **ja**, met hetzelfde `CRON_SECRET` en **een minimumpauze van 50 minuten** | Wat het geheim opent, blijft smal: één idempotente pas starten met de eigen sleutel van de functie. De pauze vangt het ene nieuwe risico op: dat een gelekt geheim de groepen naar drie duwt. |
| ↳ een eigen `KOPPEL_SECRET` | afgewezen | Meer beheer (Vault, Edge-secret, rotatie) en het lost de frequentie niet op. |
| ↳ geen pauze, net als 0345 | afgewezen | Dat aanvaardt stil een productgevolg voor groepen van onbekenden. |
| **2. De minuut** | **:45** (`uurjob-koppelen`) | Sluit aan op #841. Rollover staat op :00 en notificaties op :30, op dezelfde `max_connections` (60). Bij `pg_cron` maakt de minuut wél uit. |
| **4. Een herkansing om :15 of :00?** | **nee** (`ZONDER_HERKANSING` in `scripts/uurjobs-controle.mjs`) | Zie §3a. Conservatiefst: geen extra schema, geen tweede deur, en geen job naast de hoofdrun van rollover. |
| **5. Het uurvenster van 0349** | **ja, plus de pauze** | Het venster laat één volledige run per UTC-uur toe. De pauze houdt twee starts ook over een uurgrens heen 50 minuten uit elkaar; zonder pauze kon een run om :59 en één om :00 allebei. |
| **3. `koppelen.yml`** | reservenet, `'45 */6 * * *'`, **maar pas na de uitrol** | Dezelfde vorm als `rollover.yml` en `notificaties.yml` in 0345 (besluit D). Net als daar blijft de workflow elk uur draaien tot de hartslag van `pg_cron/koppelen` groen is (`docs/DEPLOY.md` §2.11, stap 6). Op main is voor 0345 na een nameting zo besloten (#860): zolang `pg_cron` nog niet draait, is GitHub de enige planner. |

📏 Uitgevoerd op 23-12-2026: de hartslag van `pg_cron/koppelen` was groen (meting op QS8-839) en `koppelen.yml` staat op `45 */6`.

Dit draait de punt-4-keuze van de security-review van QS8-835 om. Die liet koppelen bewust alleen via `service_role` lopen, **omdat hij niet gepland stond**. De reden vervalt, en de vorm die die review voorschreef is gevolgd: het geheim komt erbij in dezelfde wijziging als de planning. De beloftetest (§4) houdt die twee aan elkaar.

## 3. Hoe het werkt

1. **`pg_cron`** draait `select public.roep_uurjob_aan('koppelen')` op :45. Het is het lichaam van 0345, met 'koppelen' in de lijst: dezelfde drie Vault-geheimen, dezelfde vaste projecthost en dezelfde timeout van 240 s.
2. **De Edge Function** (`supabase/functions/koppelen/index.ts`) leest sinds deze wijziging `CRON_SECRET`. `toegangVan()` vergelijkt het geheim in constante tijd, net als bij de andere twee.
3. **Het slot is de pauze, bovenop het uurvenster.** `neem_uurjob_slot('koppelen')` is het lichaam van 0349 (het uurvenster), met een huurtermijn van **50 minuten** in plaats van 300 s. Een start binnen 50 minuten na de vorige, of in een UTC-uur dat al volledig gedraaid heeft, krijgt `false`, en de functie antwoordt `200 {"ok":true,"overgeslagen":"te_vroeg"}`.

   Dat geldt voor elke aanroeper: `pg_cron`, het reservenet, een handmatige run, en iemand met een gelekt geheim. Er komt geen kolom en geen tweede functie bij.
3b. **Na een geslaagde pas sluit de functie het uur** (`sluit_uurjob_venster('koppelen')`, via `sluitVenster()` uit `src/shared/uurvenster`). Een pas waarvan beide stappen zonder fout terugkwamen, telt als volledig, ook als de matcher binnen zijn eigen grenzen eerder stopte (`GROEPEN_PER_RONDE` en het tijdbudget van QS8-854/862). Wat dan bleef liggen, staat nog `wachtend` en komt het volgende uur aan bod. Een stap die faalde, laat het uur open. ⚠️ Dat budget moet onder de `statement_timeout` liggen die een service_role-RPC via PostgREST krijgt: 📏 8 s, de waarde van `authenticator` (QS8-862). Daarboven komt een `57014`, en dat is een fout (`vormen_mislukt`), dus een open uur en een mislukte run in de hartslag.
4. **Het slot komt vóór het werk.** De volgorde van rpc's is `neem_uurjob_slot` → `verloop_buddyzoekopdrachten` → `vorm_buddygroepen`. Is het slot bezet, dan volgt er niets.
5. **Een slot dat niet te nemen is, sluit de cron-weg** (`pauzebesluit()` in `src/shared/aanroeper`, bovenop `slotUit()` van QS8-842). Een `fout` is sinds QS8-842 voor iedereen dicht (503). Voor koppelen is ook `zonder_slot` (`PGRST202`, de RPC bestaat niet) dicht voor de cron-weg: zonder slot is er geen rem op de frequentie. Alleen een service-role-aanroep draait dan door, zoals bij de andere jobs. Wie de service-role-key heeft, kan toch al alles.
6. **De hartslag** (`uurjob_hartslag()`, het lichaam van 0350 met `herkansingen`) geeft een derde rij, `koppelen`, met `herkansingen = 0`. `uurjobs:controle` legt dezelfde grens op als bij de andere twee: ≥ 20 geslaagde runs per 24 uur, en de laatste ≤ 3 uur oud. Een `te_vroeg` telt als geslaagd: de pas die al liep, deed het werk.

### 3a. Waarom koppelen geen herkansing krijgt

QS8-847 (0350) plant per job een herkansing een kwartier na de hoofdrun, en de naadtoets eiste dat voor elke job in `PG_CRON_JOBS`. Voor koppelen is dat bewust niet gedaan:

- **Hij zou bijna altijd niets doen.** `herkans_uurjob()` roept niet aan zolang de huur loopt. De huur van koppelen is 50 minuten, dus een herkansing om :00 valt altijd binnen de huur van een hoofdrun die het slot nam. Alleen als de hoofdrun het slot nooit nam (`pg_net` faalde, de functie was onbereikbaar), zou hij iets doen.
- **De wachtrij haalt een gemist uur zelf in.** `vorm_buddygroepen()` leest wat er wacht, niet wat er in dit uur bijkwam. Een uitgevallen uur betekent een uur langer wachten, niet een gemiste groep. Dat is anders dan bij de notificaties, waar een melding alleen in het exacte lokale uur gaat (de reden voor §9b van QS8-835).
- **Minder deuren en minder gelijktijdigheid.** Geen tweede schema, en geen job om :00 naast de hoofdrun van rollover (security-review QS8-847, L4 ging al over twee jobs om :45).

Het is vastgelegd als register `ZONDER_HERKANSING` met een reden. De naadtoets laat koppelen daarom uit de herkansingen. Een tweede toets eist dat koppelen ook niet in de lijst van `herkans_uurjob()` staat, zodat het register niets belooft wat de database niet afdwingt.

### Wat de pauze kost

- Valt het reservenet (elke zes uur op :45, met de vertraging die GitHub geeft) binnen 50 minuten na een `pg_cron`-run, dan doet een van beide niets. Dat is groen en terecht.
- Een handmatige run binnen 50 minuten na de vorige doet niets. Inhalen wacht dan tot de pauze om is. Dat staat in `docs/DEPLOY.md` §2.11.
- Een afgekapte of mislukte run houdt het slot 50 minuten vast en laat het uur open. De volgende geplande run komt pas na 60 minuten, dus er valt niets weg.

## 4. Wat getoetst is en hoe

- `tests/rls/uurjob-hartslag.test.ts` (📏 **gedraaid** tegen een lokale Postgres 16 met het schema uit de map; 10 van 10 groen):
  - `roep_uurjob_aan('koppelen')` stuurt het geheim met 240 s naar `/functions/v1/koppelen`;
  - de hartslag telt koppelen;
  - het slot van koppelen staat 3000 s, dat van de andere twee 300 s;
  - het venster van 0349 werkt ook voor koppelen: na `sluit_uurjob_venster('koppelen')` geen tweede run in dat uur, ook na de huur;
  - `herkans_uurjob('koppelen')` wordt geweigerd;
  - een onbekende job wordt geweigerd.
- `tests/beloftes/koppelen-op-pg-cron.test.ts` draait de **échte** handler. Hij toetst:
  - dat het slot vóór het werk komt, en het uur na het werk gesloten wordt;
  - dat een bezet slot `te_vroeg` geeft, voor cron én GitHub;
  - dat een slotfout of een ontbrekende RPC bij cron 503 geeft zonder werk; dat service_role alleen bij een ontbrekende RPC doorloopt;
  - dat een verkeerd geheim 403 geeft zonder database;
  - dat `CRON_SECRET` gelezen wordt door **precies** de functies in `PG_CRON_JOBS`.
- `src/shared/aanroeper/aanroeper.test.ts`: `pauzebesluit()` in alle combinaties.
- `tests/scripts/uurjobs-controle.test.ts`:
  - koppelen blijft tot stap 6 van §2.11 een uurjob op GitHub (12 u), daarna reservejob;
  - `ZONDER_HERKANSING`: koppelen heeft geen herkansing en staat niet in `herkans_uurjob()`;
  - de cron `45 */6`;
  - de hartslagregel;
  - de CHECK-naadtest leest nu de **laatste** definitie. Tot deze wijziging las hij met `exec` de eerste, dus die van 0345. Dan wordt hij rood zodra `PG_CRON_JOBS` groeit, ook als de verruiming in 0351 klopt. (Een eerdere versie van deze zin zei dat hij groen bleef als 0351 'koppelen' vergat. 📏 Bij de ijking bleek dat niet waar.)
- De ijkingen staan in de PR-tekst, per grendel apart.

## 5. Aannames (niet gemeten)

1. **Alle aannames van 0345 gelden hier ook**: de client die afhaakt, de rechten van `pg_net`, `SUPABASE_SERVICE_ROLE_KEY` in de omgeving, en de legacy anon-JWT.
2. **Dat de koppelpas binnen 240 s klaar is.** Dat is niet gemeten, want hij heeft op productie nooit gelopen. De echte grens per RPC ligt lager: 📏 een service_role-RPC via PostgREST breekt af na 8 s (`statement_timeout` van `authenticator`, QS8-862). Het budget van de matcher hoort daaronder te liggen; dat bouwt #880 (QS8-854). Ligt het erboven, dan faalt de run luid (`vormen_mislukt`) en blijft het uur open.
3. **Dat 50 minuten de juiste ondergrens is.** Dat is een keuze en geen meting. Hij ligt onder het uur van de planning en ruim boven de wandklok (192 s).
4. **Wat vaker draaien met de groepsgrootte doet, is niet gemeten.** Ook van elk uur tegen ~14 per week niet. Dat elk uur meer groepen van drie geeft dan het GitHub-ritme, volgt uit regel 426. Het is een productgevolg van QS8-790 (elk uur), niet van deze wijziging.

## 6. Wanneer dit opnieuw gewogen wordt

- Als de koppelpas langer dan 240 s gaat duren (de hartslag geeft dan `mislukt`).
📏 Nagelezen op 06-12-2026: QS8-832 (0347 op main, `having count(distinct q.user_id) >= 3` op regel 133) houdt de drempel van drie. Wel tellen sindsdien alleen mensen die onder de grens van tien groepen zitten (`< 10`). Dat maakt de selectie strenger en niet ruimer, en verandert niets aan de reden voor de pauze.

- Als `vorm_buddygroepen()` gaat wachten op meer dan drie mensen. Dan heeft de pauze geen reden meer, en mag de termijn terug naar 300 s.
- Als het cron-geheim ooit een job opent die gegevens teruggeeft. Dan is "smal" niet meer waar.

## 7. `tijd_op` blijft zichtbaar — QS8-865 (08-12-2026)

**Wat er mis was.** Sinds #880 (QS8-854/862) stopt `vorm_buddygroepen()` op een tijdsbudget en zegt dan `tijd_op: true`. `koppelen` gooide die sleutel weg. Staan er vooraan meer onvormbare bakken dan in het budget passen, dan zei elke run `ok: true, gevormd: 0`, en verhongerden de bakken erachter zonder dat iemand het zag (security-review van #880).

**Wat er nu gebeurt.** Bij `tijd_op` antwoordt `koppelen` met `tijd_op: true` en `volledig: false`. Er gaat een melding `koppelen_tijd_op` uit met alleen tellingen, en het uur blijft open, zoals na een afgekapte rollover. `koppelen.yml` wordt rood op `volledig:false`, net als `rollover.yml`.

**Geen migratie, en waarom dat genoeg is.** `oogst_uurjob_antwoorden()` (0345) telt een antwoord met `"volledig":false` al als mislukt. De hartslag ziet `tijd_op` dus zonder eigen kolom. `uurjobs:controle` noemt het als verdachte (`TIJD_OP_HINT`) zodra koppelen rood is met mislukte runs.

**De drempel is die van elke `pg_cron`-job:**
- rood bij minder dan 20 geslaagde runs per 24 uur, dus bij meer dan vier keer `tijd_op` op een dag;
- rood als de laatste geslaagde run meer dan 3 uur oud is, dus bij drie keer op rij.

Een enkele trage run is geen verhongering: wat bleef liggen, komt het volgende uur aan bod. Verhongering is juist het beeld waarin élke run stopt, en dat is binnen drie uur rood. Een lagere drempel maakt een toevallige piek rood. Een eigen teller vraagt een migratie voor een signaal dat de hartslag al draagt.

**De naad staat onder test.** `tests/beloftes/koppelen-tijd-op-blijft-zichtbaar.test.ts` draait de échte handler en legt het antwoord naast het patroon uit de **laatste** definitie van de oogst in de migraties. Zeven grendels zijn met de hand gebroken, en elke keer werd de bedoelde toets rood.

**De bakquery, los gemeten** (het tweede punt van de reviewer). 📏 De bakquery uit `vorm_buddygroepen()` van #880 is lokaal gedraaid: Postgres 16.15, 4 cores, het schema van de tak van #880, en elke gebruiker in 0 tot 4 groepen.

| wachtend | lidmaatschappen | tijd |
| --- | --- | --- |
| 5.000 | ~10.000 | 44–48 ms |
| 20.000 | ~40.000 | 180–210 ms |
| 45.000 | ~50.000 | ~720 ms (een vuile meting, met rijen van een eerdere ronde erbij) |

De query loopt vóór de eerste budgettoets, maar haalt de 8 s van PostgREST (QS8-862) bij deze groottes bij lange na niet.

**Aanname:** de gratis tier is trager dan deze machine. Hoeveel trager is niet gemeten. Zelfs een factor tien laat 20.000 wachtenden onder de 2 s. **Wordt zwaarder als:** de wachtrij boven ~50.000 rijen komt, of `group_members` per gebruiker veel groter wordt.

**Volgorde.** Deze versie van `koppelen` bewaakt alleen iets als #880 er ook staat (security-review QS8-865, L1). Zonder #880 ontbreekt de sleutel en telt elke run als volledig. Dat geeft geen vals rood, maar ook geen bewaking.

