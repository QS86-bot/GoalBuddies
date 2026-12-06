# De koppelpas loopt op `pg_cron`, met hetzelfde geheim en een minimumpauze van 50 minuten — QS8-839

**Datum:** 06-12-2026 · **Issue:** QS8-839 · **Migratie:** 0347 · **Status:** gebouwd, nog niet uitgerold
**Besluit:** Orchestrator B, 06-12-2026, op een keuzelijst van de bouwsessie. Het is een conservatieve keuze en gaat niet over wat een gebruiker beloofd of in rekening gebracht wordt (*Beslisbevoegdheid*).
**Bouwt voort op:** `docs/decisions/2026-12-06-de-uurjobs-lopen-op-pg-cron-met-een-eigen-geheim.md` (QS8-835, 0345). §6 daarvan noemde precies deze stap. Bouwt ook voort op PR #841 (QS8-790, `koppelen.yml` elk uur) en landt pas ná die PR.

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
| **3. `koppelen.yml`** | reservenet, `'45 */6 * * *'`, **maar pas na de uitrol** | Dezelfde vorm als `rollover.yml` en `notificaties.yml` in 0345 (besluit D). Net als daar blijft de workflow elk uur draaien tot de hartslag van `pg_cron/koppelen` groen is (`docs/DEPLOY.md` §2.11, stap 6). Op main is voor 0345 na een nameting zo besloten (#860): zolang `pg_cron` nog niet draait, is GitHub de enige planner. |

Dit draait de punt-4-keuze van de security-review van QS8-835 om. Die liet koppelen bewust alleen via `service_role` lopen, **omdat hij niet gepland stond**. De reden vervalt, en de vorm die die review voorschreef is gevolgd: het geheim komt erbij in dezelfde wijziging als de planning. De beloftetest (§4) houdt die twee aan elkaar.

## 3. Hoe het werkt

1. **`pg_cron`** draait `select public.roep_uurjob_aan('koppelen')` op :45. Het is hetzelfde lichaam als 0345, met 'koppelen' in de lijst: dezelfde drie Vault-geheimen, dezelfde vaste projecthost en dezelfde timeout van 240 s.
2. **De Edge Function** (`supabase/functions/koppelen/index.ts`) leest sinds deze wijziging `CRON_SECRET`. `toegangVan()` vergelijkt het geheim in constante tijd, net als bij de andere twee.
3. **Het slot is de pauze.** `neem_uurjob_slot('koppelen')` zet een huurtermijn van **50 minuten**. Voor rollover en notificaties blijft dat 300 s. Een tweede start binnen 50 minuten na de vorige krijgt `false`, en de functie antwoordt `200 {"ok":true,"overgeslagen":"te_vroeg"}`.

   Dat geldt voor elke aanroeper: `pg_cron`, het reservenet, een handmatige run, en iemand met een gelekt geheim. Er komt geen kolom en geen tweede functie bij. Eén getal draagt zowel de gelijktijdigheid van 0345 als de frequentie.
4. **Het slot komt vóór het werk.** De volgorde van rpc's is `neem_uurjob_slot` → `verloop_buddyzoekopdrachten` → `vorm_buddygroepen`. Is het slot bezet, dan volgt er niets.
5. **Een slot dat niet te nemen is, sluit de cron-weg** (`naSlot()` in `src/shared/aanroeper`). Dat gebeurt bijvoorbeeld tussen de deploy en 0347, of bij een hapering. De cron-aanroep krijgt dan `503 slot_onbekend` en de pas vormt niets.

   Een service-role-aanroep draait wel door en meldt het (`koppelen_slot_onbekend`). Wie de service-role-key heeft, kan toch al alles. Dit wijkt bewust af van rollover en notificaties, die bij een slotfout openvallen (ER-rij van 06-12 over 0345): daar beschermt het slot alleen tegen gelijktijdigheid, hier ook tegen het risico waarvoor de pauze bestaat.
6. **De hartslag** (`uurjob_hartslag()`) geeft een derde rij, `koppelen`. `uurjobs:controle` legt dezelfde grens op als bij de andere twee: ≥ 20 geslaagde runs per 24 uur, en de laatste ≤ 3 uur oud. Een `te_vroeg` telt als geslaagd: de pas die al liep, deed het werk.

### Wat de pauze kost

- Valt het reservenet (elke zes uur op :45, met de vertraging die GitHub geeft) binnen 50 minuten na een `pg_cron`-run, dan doet een van beide niets. Dat is groen en terecht.
- Een handmatige run binnen 50 minuten na de vorige doet niets. Inhalen wacht dan tot de pauze om is. Dat staat in `docs/DEPLOY.md` §2.11.
- Een afgekapte run houdt het slot 50 minuten vast. De volgende geplande run komt pas na 60 minuten, dus er valt niets weg.

## 4. Wat getoetst is en hoe

- `tests/rls/uurjob-hartslag.test.ts` (📏 **gedraaid** tegen een lokale Postgres 16 met het schema uit de map; 10 van 10 groen):
  - `roep_uurjob_aan('koppelen')` stuurt het geheim met 240 s naar `/functions/v1/koppelen`;
  - de hartslag telt koppelen;
  - het slot van koppelen staat 3000 s, dat van de andere twee 300 s;
  - een onbekende job wordt geweigerd.
- `tests/beloftes/koppelen-op-pg-cron.test.ts` draait de **échte** handler. Hij toetst:
  - dat het slot vóór het werk komt;
  - dat een bezet slot `te_vroeg` geeft, voor cron én GitHub;
  - dat een slotfout bij cron 503 geeft zonder werk, en bij service_role doorloopt;
  - dat een verkeerd geheim 403 geeft zonder database;
  - dat `CRON_SECRET` gelezen wordt door **precies** de functies in `PG_CRON_JOBS`.
- `src/shared/aanroeper/aanroeper.test.ts`: `naSlot()` in alle zes de combinaties.
- `tests/scripts/uurjobs-controle.test.ts`:
  - koppelen is reservejob en geen uurjob meer;
  - de cron `45 */6`;
  - de hartslagregel;
  - de CHECK-naadtest leest nu de **laatste** definitie. Tot deze wijziging las hij met `exec` de eerste, dus die van 0345. Dan wordt hij rood zodra `PG_CRON_JOBS` groeit, ook als de verruiming in 0347 klopt. (Een eerdere versie van deze zin zei dat hij groen bleef als 0347 'koppelen' vergat. 📏 Bij de ijking bleek dat niet waar.)
- De ijkingen staan in de PR-tekst, per grendel apart.

## 5. Aannames (niet gemeten)

1. **Alle aannames van 0345 gelden hier ook**: de client die afhaakt, de rechten van `pg_net`, `SUPABASE_SERVICE_ROLE_KEY` in de omgeving, en de legacy anon-JWT.
2. **Dat de koppelpas binnen 240 s klaar is.** Dat is niet gemeten, want hij heeft op productie nooit gelopen. `BAKKEN_PER_RONDE = 20` begrenst hem.
3. **Dat 50 minuten de juiste ondergrens is.** Dat is een keuze en geen meting. Hij ligt onder het uur van de planning en ruim boven de wandklok (192 s).
4. **Wat vaker draaien met de groepsgrootte doet, is niet gemeten.** Ook van elk uur tegen ~14 per week niet. Dat elk uur meer groepen van drie geeft dan het GitHub-ritme, volgt uit regel 426. Het is een productgevolg van QS8-790 (elk uur), niet van deze wijziging.

## 6. Wanneer dit opnieuw gewogen wordt

- Als de koppelpas langer dan 240 s gaat duren (de hartslag geeft dan `mislukt`).
📏 Nagelezen op 06-12-2026: QS8-832 (0347 op main, `having count(distinct q.user_id) >= 3` op regel 133) houdt de drempel van drie. Wel tellen sindsdien alleen mensen die onder de grens van tien groepen zitten (`< 10`). Dat maakt de selectie strenger en niet ruimer, en verandert niets aan de reden voor de pauze.

- Als `vorm_buddygroepen()` gaat wachten op meer dan drie mensen. Dan heeft de pauze geen reden meer, en mag de termijn terug naar 300 s.
- Als het cron-geheim ooit een job opent die gegevens teruggeeft. Dan is "smal" niet meer waar.
