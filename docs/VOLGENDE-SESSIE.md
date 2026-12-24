# Startprompt voor een nieuwe sessie

> Kopieer alles onder de streep in een nieuwe chat. Werk dit bestand bij aan het
> eind van elke sessie — het is de overdracht, niet een archief.
>
> **Laatst bijgewerkt:** 05-11-2026 om 13:34 UTC, **t/m PR #657** (#655, #656
> en #657 zijn gemerged; #656 om 13:15 UTC als `769b37d5`). Wat er die dag open
> bleef staat in STAND VAN ZAKEN onder
> *05-11-2026*, in twee rondes; de bijwerking daarvóór was 17-09-2026 (t/m PR
> #527), met de lessen van die ronde als punt AL, AM en AN.
>
> ⚠️ **Sinds 05-11-2026 werkt dit project met een orchestrator, bouwsessies en een
> batchsessie** (`docs/PROMPT-SESSIE.md` §12). Een bouwsessie raakt dit bestand
> dan niet; de batchsessie vouwt de stand in. Deze bijwerking is op Quintens
> eigen verzoek door de bouwsessie van baan A gedaan en landt op haar sessietak.
> De tweede bijwerking van die dag (12:50 UTC) is door dezelfde sessie gedaan, op
> een eigen documenttak vanaf `main`, zodat de twee afgeleverde issuetakken hun
> afleversha houden.
>
> ⚠️ **Aanvulling van dezelfde dag door de sessie van het zakelijke spoor** (op de
> sessietak `claude/keen-mendel-ejxo4e`, 05-11-2026 om 07:59 UTC, geteld t/m PR #650): de index
> van PR #531 t/m #650 en het zakelijke spoor staan aan het eind van "STAND VAN ZAKEN",
> "Waar te beginnen" heeft een nieuw punt 00, en bij uitspraken die aantoonbaar niet meer
> klopten staat een **"Achterhaald"** (`grep -n Achterhaald docs/VOLGENDE-SESSIE.md`). Het
> meeste onder "Waar te beginnen" is van september.
>
> ⚠️ **Aanvulling van 16-11-2026 (batchsessie):** PR #668 (QS8-646) is gemerged als
> `a326c93a`; de stand staat in `docs/WERKVOORRAAD.md`. Het vervolg is QS8-681.
>
> ⚠️ **Aanvulling van 17-11-2026 (batchsessie):** PR #670 (QS8-683 en QS8-681) is gemerged als
> `8d61a8e6`; de stand staat in `docs/WERKVOORRAAD.md`. Daarna landden #672 tot en met #682 (zelfde bestand), met `main` eenmaal rood door een nieuwe advisory (`picomatch`, #682). Het vervolg is de deploy en eerste run van `rollover` en `notificaties` door Quinten, en QS8-690 (twee keer teruggestuurd naar de bouwsessie; PR #683 blijft draft).
>
> ⚠️ **Aanvulling van 18-11-2026 (batchsessie):** daarna landden #684 tot en met #691 (zelfde bestand, `docs/WERKVOORRAAD.md`); #683 en #685 zijn gesloten en #689 (het wisrecht) is draft en wacht op QS8-233 en QS8-643. Het vervolg is #689 hernummeren zodra die twee op `main` staan, en de deploys van Quinten (`notificaties` is gepauzeerd).
>
> ⚠️ **Aanvulling van 19-11-2026 (batchsessie):** #697 (QS8-708 en 712) en #696 (QS8-702, 703, 709 en 704) zijn gemerged; de stand staat in `docs/WERKVOORRAAD.md`. Twee valkuilen uit die ronde: (1) **een groene CI is pas bewijs op de exacte kop én de huidige base** — `main` verschoof tweemaal terwijl #696 op CI wachtte, en elke keer was de uitslag een base te oud; meet `git rev-list --count tak..origin/main` vlak vóór je "klaar" meldt. (2) **Een mutatie die twee grendels tegelijk breekt bewijst niets**: de eerste meting van de psql-grendel haalde regel 137 én 324 weg en zag één toets omvallen; alleen regel 137 weghalen liet alles groen. Het vervolg is QS8-720.
>
> ⚠️ **Aanvulling van 19-11-2026 (batchsessie, #701):** QS8-718 (de deploy-workflow) is gemerged; de stand staat in `docs/WERKVOORRAAD.md`. Valkuil uit die ronde: **een nieuwe grendel van `main` kan een bouwtak rood maken die er afzonderlijk groen uitzag** — `knip:controle` eiste een rij in `MET_REDEN` voor een YAML-knip, en dat bleek pas op de merge-commit. Draai na het samenvoegen de hele CI-repobaan lokaal (`node scripts/ci-controles.mjs --baan repo`), niet alleen wat bij de inhoud hoort. Het vervolg is aan Quinten: de omgeving `productie`, de secrets en de eerste droge run.
>
> ⚠️ **Aanvulling van 20-11-2026 (ketensessie, §12):** de zakelijke keten is gemerged, van #746 tot en met #762 (veertien PR's, QS8-652 t/m 699 en 719, zonder QS8-658); de stand staat in `docs/WERKVOORRAAD.md`. Punt 00 hieronder is daarmee achterhaald: de poort QS8-649 staat nog open, maar de keten is gebouwd en de migraties 0316 t/m 0327 wachten alleen op de uitrol. Twee valkuilen uit die ronde: (1) **een ER-rij die een migratie in de titel noemt, maakt `dossierdrift:controle` rood zodra een latere migratie dezelfde functie herdefinieert.** Hermeet de bewering met `pg_get_functiondef()` en zet een 📏-zin achter de rij; zo is rij 664 tegen 0322 hermeten. (2) **Bouw een tak die op een nog niet gemergede tak leunt los op, door de eigen commits te cherry-picken op `main`**, en los registerconflicten op door het lichaam van `main` te kopiëren, niet dat van de stapel.
>
> ⚠️ **Aanvulling van 07-12-2026 (QS8-860, nachtronde van Orchestrator B):** de stand na `main` = `f773e222` staat in `docs/WERKVOORRAAD.md`, in de aanvulling *nachtronde 06/07-12*: wat er landde, de uitrol van 0344 t/m 0348 en de volgorde daarna. De vier valkuilen van die nacht staan in STAND VAN ZAKEN onder *06/07-12-2026*.
>
> ⚠️ **Aanvulling van 24-12-2026 (batchsessie, E2 rondes 2 en 3):** de stand staat in `docs/WERKVOORRAAD.md`. Vier valkuilen uit die rondes:
> 1. **Twee migraties in één batch die dezelfde functie herdefiniëren, botsen zonder git-conflict.** QS8-1050 was geschreven op de lichamen van `main`. Als 0437 achter 0432 van QS8-1027 had hij het gedrag van 1027 gewist, en er een tweede overload van `drempel_haalbaar()` bij gezet. Vergelijk bij elke herdefinitie het lichaam met de hoogste eerdere migratie in de bátch, niet die op `main`.
> 2. **Pas een toets nooit aan zodat hij groen wordt op een bekende fout.** Bij de naad 0435×0436 maakte een herantwoord in twee toetsen precies de fout groen die ze lieten zien. De code-critic ving het. De vorm die wél klopt: een naadtoets die vandaag rood is en na de reparatie groen.
> 3. **`dossierdrift:controle` is ongemeten in een afgekapte kloon**, en dus niet groen. CI meet hem wel. Draai `git fetch --unshallow` vóór de poort als een batch functies herschrijft die een dossierrij meet.
> 4. **De lokale Postgres stopt bij een herstart van de container.** "Connection refused" op 5432 is dan geen fout in het schema. `pg_ctlcluster 16 main start`, daarna `bash scripts/lokale-stack.sh`.
>
> ⚠️ **Die afkapping is met opzet een nummer en geen "alles".** Terwijl deze
> bijwerking geschreven werd landden er drie PR's bij — de teller ging van
> achttien naar negentien naar tweeëntwintig. Een tabel die zegt *alles van
> vandaag* is onwaar zodra iemand anders merget; een tabel met een genoemde
> bovengrens blijft kloppen. **Begin de volgende bijwerking dus bij het nummer
> dat hier staat**, niet bij een datum.
>
> 📏 **Bij dit bijwerken stond dit bestand negentien PR-merges achter**, allemaal
> van 17-09 en geen ervan hier genoemd. Dat is de op één na grootste achterstand
> die dit bestand geregistreerd heeft — QS8-410 stond op 23, QS8-418 op 10, de
> ronde van 13-09 op 9 en die van 16-09 op 14. **De reeks wordt niet korter.**
> Er is met reden geen controle die dit afdwingt (zie de lijn verderop), maar het
> patroon is inmiddels vijf metingen lang en het loopt niet de goede kant op.
>
> ⚠️ **Het waren er achttien toen deze bijwerking begon, negentien toen hij landde
> en tweeëntwintig een halfuur later** — #526, en daarna #529 en #527. Dat is geen
> anekdote maar de reden dat dit bestand achterloopt: het is de enige plek in de
> repo waar één sessie een uitspraak doet over wat álle sessies gedaan hebben, en
> dat getal verandert terwijl je het opschrijft. Zelfde venster als QS8-318, andere
> grootheid. **Tel vlak vóór het pushen opnieuw, en schrijf op tot welk PR-nummer
> je geteld hebt** — dat laatste is de enige vorm die niet veroudert.
>
> ✅ **Die twee zijn beslist en gebouwd** — Quinten koos bevriezen op
> `commitments.tz`, apart geland: QS8-531 in migratie `0288` en QS8-533 in
> `0290`. ⚠️ Er staat wél een **derde** clausule van dezelfde klasse open, in
> dezelfde functie en één regel hoger: `g.target_date < p_vandaag` in
> `maak_straffen_verschuldigd()`. Dat is **QS8-548**, gemeten, en opnieuw grens 1.
> Zie punt AM.
>
> ⚠️ **Linear was van ongeveer 11:30 tot 17:10 UTC niet bereikbaar** vanuit de
> bouwsessie — de MCP-verbinding verloor zijn autorisatie. QS8-524 en QS8-530 zijn
> daardoor gemerged terwijl ze in Linear nog op In Progress stonden. ✅ Dat is bij
> het terugkeren rechtgezet: allebei staan op Done met hun PR eraan, QS8-538 draagt
> achteraf PR #528, en QS8-539 corrigeert punt AN. **Er staat hier dus niets meer
> open** — dit blok blijft staan omdat de storing zelf de aanleiding was voor punt
> AN, en omdat het laat zien wat een sessie doet als de administratie wegvalt:
> doorbouwen, de afwijking zichtbaar opschrijven, en bijwerken zodra het kan.
>
> **Wat er op 17-09-2026 geland is**, in volgorde van merge:
>
> | PR | wat |
> |---|---|
> | #507 | QS8-451 — `U+200C` blijft aan de rand van een naam weg |
> | #511 | de cyclusgrens overleeft een zonesprong over de week-startdag |
> | #508 | QS8-507 — de rest van de groepszichtbare vrije tekst (`0284`) en de regelovergang (`0285`) |
> | #513 | QS8-518 — het plafond van de RLS-job op 25 minuten |
> | #509 | QS8-433 — twee dossierrijen die zeiden dat productie achterliep |
> | #510 | QS8-516 — drie dossierrijen die de uitrol achterhaald heeft |
> | #512 | QS8-508 — de randstap van `schone_naam()` staat in een CHECK (`0286`) |
> | #514 | QS8-517 — de uitrolstand als gegeven, sleutelloos nagelezen |
> | #515 | QS8-520 — de telling in de Hoog-rij over RLS-hulpfuncties is hermeten |
> | #517 | QS8-521 — drie dossierrijen over de gedeployde rollover, met de meting erbij |
> | #516 | QS8-519 — de twee codepuntvegen van de naadtest delen één COPY |
> | #520 | QS8-529 — een aanname die rekenkundig niet kón kloppen |
> | #518 | QS8-523 — drie dossierrijen over onzichtbare tekens, hermeten op beide databases |
> | #522 | QS8-515 — `create_group()` stelt dezelfde vraag als de CHECK (`0287`) |
> | #523 | QS8-527 — twee dossierrijen over de idempotentie-grendels |
> | #524 | QS8-530 — "geen gat in 0280" is niet "geen gat" |
> | #525 | QS8-524 — de standtabel van het heldenepic zegt wat Linear zegt |
> | #519 | QS8-522 — `rem:controle` bewaakt de klasse en niet de instanties |
> | #526 | QS8-534 — drie dossierrijen die een migratie heeft ingehaald |
> | #528 | QS8-538 — deze bijwerking zelf, zonder issuenummer omdat Linear wegviel |
> | #529 | QS8-535 — drie dossierrijen over de code-sleutel |
> | #527 | QS8-537 — agentsturing naar risico in de grondwet |
>
> **Daarvóór:** 16-09-2026, na QS8-505: productie stond 58 migraties
> achter en staat nu gelijk aan de map (`0282`). ⚠️ Tijdens die uitrol landde
> QS8-499 met `0280` t/m `0282` op `main` — het venster van QS8-318 — en die drie
> zijn in dezelfde ronde meegenomen. De les staat als punt AJ hieronder.
>
> **16-09 daarna: QS8-500 en QS8-451 afgerond.** Het tweede leverde QS8-508 op —
> de randstap van `schone_naam()` staat in geen enkele CHECK. Les AK hieronder.
>
> **Daarvóór:** 16-09-2026, na PR #501 — QS8-499, migratie **0282**.
> Diezelfde middag landden ook #498 (QS8-493), #499 (QS8-504), #500 en #502.
>
> 📏 **Bij dit bijwerken stond dit bestand veertien merges achter**, met dertien
> gelande issue-nummers die er niet in voorkwamen. Dezelfde klasse als QS8-410
> (23 merges), QS8-418 (10) en de ronde van 13-09 (9) — en opnieuw zonder dat er
> iets rood van werd. De lijn eronder blijft staan: er is met reden geen controle
> die dit afdwingt.
>
> **Wat er sinds 14-09 12:00 UTC geland is**, in volgorde van merge:
>
> | PR | wat |
> |---|---|
> | #484 | QS8-450 — een weergavenaam draagt geen bidi-stuurteken (0269) |
> | #485 | QS8-494 — een groepsnaam keert de tekens eromheen niet meer om (0270) |
> | #486 | QS8-497 — `rls:dekking` meet de database die hij muteert |
> | #487 | QS8-495 — een onzichtbaar teken midden in een naam telt niet meer (0271) |
> | #488 | QS8-476 — vindbaar buiten je groep: naam en profielfoto, verder niets (0272) |
> | #489 | QS8-498 — een doeltitel en een toetredingsbericht dragen geen bidi (0273) |
> | #490 | QS8-501 — tekst voor een autorisatiebesluit draagt geen bidi (0274) |
> | #492 | QS8-503 — de goedkeuringstrigger toetst of de voltooiing nog de actieve is (0275) |
> | #491 | QS8-496 — een dagplafond op blokkades dat niemand raakt die misbruik ontvlucht (0276) |
> | #493 | reviewrij 07-09 — `logboek:controle` kijkt naar drie klassen in plaats van één |
> | #494 | reviewrij 15-09 — de bewaking van domeinregel 3 wordt geijkt in plaats van op stilte getoetst |
> | #495 | QS8-502 — wie eruit gezet of geblokkeerd is, ziet de uitnodigingskaart niet meer (0277) |
> | #496 | reviewrij 15-09 — een `--data-only` terugzet van goedkeuringen: gemeten en vastgelegd |
> | #497 | reviewrij 14-09 — de bewaking op standaardrechten ziet ook een regel zonder `in schema` (0278) |
> | #498 | QS8-493 — de heldenlijst van een open groep krijgt een eigen kaart (0279) |
> | #499 | QS8-504 — de deploy-routes van Hostinger, en `sw.js` komt binnen als JavaScript |
> | #500 | reviewrij 08-09 — de klok onder een straf ligt vast vanaf het aangaan (0280) |
> | #502 | reviewrij 08-09 — een DELETE-grant zonder aanroeper is dood hout (0281) |
> | #501 | QS8-499 — een onzichtbaar teken tussen twee letters, en een tag zonder vlag (0282) |
>
> De lessen van deze ronde staan als punt AF, AG, AH en AI hieronder.
>
> **Daarvóór:** 14-09-2026, na QS8-477 (PR #483) — het laatste deelissue
> van het heldenepic QS8-468. Diezelfde dag uit die sessie QS8-471 (PR #470),
> QS8-474 (PR #473) en QS8-475 (PR #478); QS8-493 droeg het vervolg — de vraag
> of `groep_helden()` een scherm krijgt — en is op 16-09 met PR #498
> beantwoord. De lessen van die ronde staan als punt AC, AD en AE hieronder.
>
> **Daarvóór:** 13-09-2026, na QS8-446 (PR #439, `0846646`). Diezelfde
> dag uit deze sessie QS8-445, QS8-443, QS8-441 (PR #436), QS8-444 (PR #437) en
> QS8-442 (PR #438), en uit de parallelle QS8-439, QS8-440 en de
> storage-eigendomcontrole. 📏 Bij het
> bijwerken stond dit bestand **9 merges** achter met **acht** gelande
> issue-nummers die er niet in voorkwamen (QS8-439 t/m QS8-446) — dezelfde klasse
> als QS8-410 (23 merges) en QS8-418 (10), en opnieuw zonder dat er iets rood van
> werd.
>
> ⚠️ **Twee issues zijn op 13-09 dichtgezet zonder dat er iets aan gebouwd is:**
> QS8-322 en QS8-333 waren af én gemerged terwijl Linear ze nog op In Progress en
> In Review had staan. Zie punt Y.
>
> Daarvóór, op 12-09, QS8-437 (PR #431, `f2645fc`), QS8-435 (PR #428), QS8-434
> (PR #429), QS8-416, QS8-431 (PR #427), QS8-438 (PR #430). Daarvóór QS8-424 (PR #417) en
> diezelfde dag QS8-425 (PR #414, `1830785`), QS8-262 ronde 9 (`c8fa5e6`),
> QS8-423 (PR #411, `c9e99a6`), QS8-421 (PR #412), QS8-422 (PR #410), QS8-419 en
> QS8-420, en op 10-09 QS8-414 (`72741e9`) — QS8-418.
> Er landt veel uit twee sessies tegelijk; `git log origin/main` is de betrouwbare
> lijst en niet deze zin. **Er is geen controle die het bijwerken afdwingt, en met
> reden — zie de kop van `scripts/docs-controle.mjs`: een controle die proza eist,
> schrijft het document.**
>
> ⚠️ 📏 **Dat bijwerken is twee keer op één dag een eigen issue geworden, en het
> tweede kwam zes uur na het eerste.** QS8-410 mat **23 merges** achterstand en
> vijftien gelande issue-nummers die nergens in dit bestand voorkwamen; QS8-418
> mat er zes uur later **tien**. Dat is de verwachte prijs van het besluit
> hierboven en geen teken dat het besluit fout was — maar het zegt wél dat *"het
> eind van je sessie"* bij twee parallelle sessies te laat is. **Werk dit bij aan
> het eind van elke reeks landingen.**
>
> **10-09, punt A: een merge zonder conflict kan je migratie stukmaken, en git
> zegt daar niets over.** `main` dropte `tel_opslag_upload()` en gaf hem terug
> als `tel_dagteller()` (QS8-401, 0234); mijn nieuwe migratie riep de oude naam
> aan. Twee verschillende bestanden, dus een schone merge — en de fout zit in
> een functielichaam, precies de klasse die CLAUDE.md bij `sleutelzetters()`
> beschrijft. ⚠️ **Bouw na élke merge van `main` de lokale stack opnieuw op
> (`npm run rls:stack`) en kijk naar de regel "N migraties afgespeeld", niet
> alleen naar de tests.** Een suite die tegen een oude database draait, is groen
> over een schema dat niet meer bestaat.
>
> **10-09, punt B: controleer met een grep dát je mutatie in het bestand staat,
> vóór je de uitslag gelooft.** 📏 Eén ijking van vandaag draaide met een
> `re.sub`-aanroep die op een `bad escape` afbrak; het script printte de
> traceback, dráaide de test alsnog, en die was groen. Zonder de grep erna had
> "groen" gelezen als "de grendel is niet nodig" in plaats van "er is niets
> gemuteerd". Dit staat al in de werkafspraken en het is vandaag opnieuw
> gebeurd.
>
> **10-09, punt C: een pure functie naast een react-native-import is niet te
> toetsen.** `naarVerzending()` stond in `useChatbijlage.ts`, naast
> `kiesDocument()`; elke suite die hem importeerde viel om op `Flow is not
> supported` in `node_modules/react-native/index.js`, en `vi.mock` op de kiezers
> helpt niet omdat de keten verderloopt. Los bestand ernaast
> (`verzendbijlage.ts`), en de belofte staat weer onder test. Zelfde familie als
> de `__DEV__`-val bij QS8-71.
>
> **10-09, punt D: twee migraties op hetzelfde nummer maken van `migratie:hernummer`
> een leeshulp in plaats van een gereedschap.** `main` gaf `0248` aan QS8-381 en
> `0249` aan QS8-181 terwijl mijn branch al `0248` droeg, dus hernummeren naar
> `0250` — de afspraak van QS8-318, wie als tweede merget hernummert. ⚠️ Wat de
> tool dan met opzet **niet** doet is kale nummers herschrijven: met twee
> bestanden op `0248` in de map is niet te bewijzen welke er bedoeld wordt. 📏 Er
> bleven **44** kale verwijzingen over, en die vielen in twee groepen: 21 gingen
> over de ándere `0248` en 23 over de mijne. **Lees ze stuk voor stuk.** Eén
> `sed -i 's/0248/0250/g'` had hier de dossierrij van De Lijst in
> `docs/decisions/002-domeinregel7-oppervlakken.md` overschreven — en dat is geen
> hypothese, dat is precies wat er bij een eerdere hernummering gebeurd is.
>
> ⚠️ Bijvangst die je ook krijgt: de merge met `main` botst in dit project altijd
> op dezelfde drie bestanden — `ENGINEER-REVIEW.md`, `WERKVOORRAAD.md` en
> beslisdocument 002. Dat zijn geen echte conflicten maar **twee branches die
> allebei een rij toevoegen**; de resolutie is bijna altijd "allebei behouden",
> behalve waar de één een rij bíjwerkt die de ander alleen kopieert. Kijk dus per
> conflict welke kant de rij *veranderde* en welke hem alleen meedroeg.
>
> **10-09, punt E: de lokale stack overleeft de container niet, en een
> overgeslagen suite ziet eruit als een groene.** Na een pauze stond Postgres uit
> én was het wachtwoord van de rol `postgres` weg. 📏 `npm run rls:stack` faalde
> met *"goalbuddies_rls kon niet weg"*, wat naar een schemafout wijst; de échte
> oorzaak was `password authentication failed`. Het recept:
>
> ```bash
> service postgresql start
> su postgres -c "psql -c \"alter role postgres with password 'postgres'\""
> export PGHOST=127.0.0.1 PGPORT=5432 PGPASSWORD=postgres PGUSER=postgres RLS_DOEL=lokaal
> npm run rls:stack     # kijk naar de regel "N migraties afgespeeld"
> ```
>
> ⚠️ **`PGPORT=5432` is niet optioneel**: de scripts staan standaard op **5433**
> (`STANDAARD_POORT` in `scripts/psql.mjs`), en zonder die variabele meldt de
> halve poort "OVERGESLAGEN" met exitcode 0. Sinds QS8-268 is een *geweigerde
> gebruiker* rood en geen overslaan — maar een server die niet luistert is nog
> steeds stil. Bij een groene poort horen er vandaag **zeven** ongemeten te staan
> (productiesleutel, npm-register, Postgres 17); zijn het er meer, dan meet je
> minder dan je denkt.
>
> **10-09, punt F: het buildbare werk is op, en dat is een uitkomst en geen
> vergissing.** Elk issue in Todo draagt `wacht-op-Quinten`; wat er in Backlog
> staat is `review:november` (⚠️ **niet meer geparkeerd — zie punt M**),
> `phase:v2`, `phase:v3` of een epic. ⚠️ **Verzin dan geen werk.** Wat wél mag en helpt:
> een geparkeerde `review:november`-rij nalopen op de vraag of zijn
> *"Wordt zwaarder als"* intussen is ingetreden — QS8-188 was daar op 10-09 een
> geval van, drie dagen te laat gezien — en dit bestand bijwerken. Wat níet mag
> is een tweede branch op een issue dat de andere sessie al heeft.
>
> ⚠️ **En er is een derde ding dat mag, en dat leverde later diezelfde dag vier
> issues op: de controlepas van onwrikbare regel 19.** Niet "rondkijken of er
> nog iets is", maar één klasse kiezen en hem méten over de hele boom. 📏 Zo is
> QS8-412 ontstaan: 1772 backtick-geciteerde padverwijzingen geteld, zeventien
> kapot, negen daarvan een testbestand dat in de bron als grendel wordt opgevoerd
> en niet bestaat. Een leeg bord is dus niet hetzelfde als een gezonde codebase;
> het verschil is of je gemeten hebt.
>
> **10-09, punt G: een ijking kan rood worden op de vérkeerde grendel, en dan
> bewaakt hij niets van wat hij belooft.** 📏 De mutatie voor *"`Foto.tsx` bouwt
> zelf geen URL"* maakte de suite rood — maar op *"heeft de drie standen"*,
> terwijl de bedoelde toets groen bleef. Oorzaak: de knip die commentaar uit de
> bron haalt, `\/\/[^\n]*`, eet alles op ná de `//` van een URL. Dezelfde knip
> stond in twee testbestanden; met `const x = 'https://opslag/x';
> Linking.openURL(x);` in `Document.tsx` bleef een suite **groen op
> eenenzestig tests** terwijl het component precies deed wat het belooft nooit te
> doen. ⚠️ **Kijk dus wélke test omvalt, niet dát er een omvalt** — en behandel
> de knip die een controle scherp houdt als een grendel op zichzelf.
>
> **10-09, punt H: `git checkout -- <bestand>` draait ook je eigen reparatie
> terug.** Een ijkingsmutatie ongedaan maken in een bestand dat je in dezelfde
> ronde gerepareerd hebt, herstelt naar `HEAD` en niet naar "zoals het net was".
> 📏 Kostte twee testrondes bij QS8-414, met een controle die rood stond op een
> bestand dat al gerepareerd héétte te zijn. Bewaar een kopie (`cp` naar de
> scratchmap) en herstel daaruit.
>
> **10-09, punt I: meet opnieuw, ook — juist — als het issue een getal noemt.**
> Drie keer op rij op één dag. QS8-413 noemde vijf bestanden voor de
> uitzonderingsklasse van de idempotentie; het zijn er **14**. QS8-414 noemde één
> handgebouwde psql-aanroep in de testboom; het zijn er **vijf**, waarvan drie
> woordelijk dezelfde. QS8-415 noemde regelnummers die na twee merges verschoven
> waren. Een dossierrij is een momentopname van de dag dat iemand hem schreef.
>
> ⚠️ Bij QS8-414 zat het verschil in de zoekvorm en niet in de zorgvuldigheid:
> `grep "execFileSync('psql'"` vond er één, want vier van de vijf schrijven de
> aanroep over meerdere regels. **Een regel die je met de hand handhaaft,
> handhaaf je op de vorm die je toevallig intypt.**
>
> ⚠️⚠️ **11-09, punt J: zet je een lintregel voor het eerst op een map aan, dan
> meldt hij ook wat er per ongeluk in staat — en dat kan de meerderheid zijn.**
> 📏 Bij QS8-422 gaf `max-depth` er **22** in `supabase/functions/`, en
> **achttien** daarvan kwam niet uit de logica. Het waren twee lussen boven
> elkaar — `for await (const pagina of paginas(…))` met `for (const rij of
> pagina)` erin — waarvan het lichaam bij het invoeren van de paginering nooit
> herschreven is, dus de binnenste lus stond op dezelfde inspringing als de
> buitenste. **Kijk dus eerst of er een vórm achter de meldingen zit voordat je
> ze één voor één gaat repareren**; hier was één helper (`rijen()`) genoeg voor
> vier vijfde.
>
> ⚠️ **En tel in dezelfde eenheid als de regel die je aanzet.** Datzelfde issue
> noemde tien functies boven de vijftig met een langste van 710; dat is geteld
> mét lege regels en commentaar. Met `skipBlankLines` en `skipComments` — waarmee
> dit project overal telt — zijn het er **zes** met een langste van 282. Een
> plafond in een andere eenheid dan de lintregel is een plafond dat de volgende
> meting niet terugvindt.
>
> ⚠️ **11-09, punt K: punt H is opnieuw gebeurd, in dezelfde sessie die hem
> opschreef.** `git checkout -- scripts/regel15-controle.mjs` om een
> ijkingsmutatie terug te draaien wiste óók de hele wijziging van dat issue —
> want die stond nog niet in een commit. **Commit je werk vóór je gaat ijken, of
> herstel uit een kopie in de scratchpad.** Een teruggedraaide ijking hoort je
> niets te kosten.
>
> ⚠️ **11-09, punt L: `try` telt mee voor `max-depth`, en dat verandert wat er
> haalbaar is.** In `notificaties/index.ts` zit het hele profiellichaam in een
> `try`, dus onder `for` + `try` blijft er precies één laag over. Wie inschat
> dat een `max-depth`-doel haalbaar is zonder functies te splitsen, moet de
> `try`-blokken meetellen. 📏 Met een probe nagegaan en niet aangenomen.
>
> ⚠️ **11-09, punt M: een map linten haalt méér binnen dan de regel die je
> wilde.** `supabase/functions/` erbij zetten activeerde de hele Expo-config:
> `import/first` (twee echte bevindingen, gerepareerd) en `import/no-unresolved`
> op de `jsr:`-specifier (uitgezet, met reden — `deno check` toetst hem al). En
> de security-review vond er nog een: de nieuwe import `rijen` werd door twee
> lokale `const rijen` geschaduwd, en **niets ving dat** omdat `no-shadow`
> nergens aan stond. Hij staat er nu bij, met nul treffers. **De eerste grendel
> op een pas-gelinte map levert de tweede op.**
>
> ⚠️⚠️ **11-09, punt N: achterhaald gaat twee kanten op, en de tweede kant zoekt
> niemand.** Een weggelegde bevinding kan achterlopen doordat de **code zichzelf
> gerepareerd heeft**. 📏 Bij QS8-421 zei een rij *"er is géén grendel die dat
> opvangt"* terwijl `verlopenRegels()` de registerrijen allang had opgeruimd;
> dezelfde dag droeg `WERKVOORRAAD.md` de zin dat `supabase/functions/` buiten
> typecheck en CI valt, twee weken na de reparatie. **Vraag bij elke rij niet
> alleen "is de aanname vervallen" maar ook "heeft iets dit inmiddels
> afgevangen".** Een rij die te zwaar staat kost geen incident, alleen aandacht
> die ergens anders hoorde — en dáárom valt hij niet op.
>
> ⚠️⚠️ **11-09, punt O: meet je de map of meet je productie?** 📏 Productie stond
> die dag op `0221` en de migratiemap op **255** — 31 achter. (⚠️ Dat is de stand
> van 11-09 en niet die van vandaag; hier stond tot 16-09 óók die van 14-09, en
> die was toen al verlopen. De lijn hoort in `docs/WERKVOORRAAD.md` §0 en nergens
> anders — lees hem daar, want dit is een les en geen stand.) Drie agenda-rijen gingen
> over vier opslagemmers; op productie bestaat er **één**. Dat maakte ze niet
> onjuist maar wel iets anders, en de échte voorwaarde bleek *"een deploy die
> deels landt"* — iets wat geen van de drie noemde. Een bevinding beschrijft
> risico, en risico is een eigenschap van wat er **draait**. `mcp__Supabase__list_migrations`
> geeft die stand in één aanroep; gebruik hem vóór je over gedeployd gedrag
> schrijft.
>
> ⚠️ **En daarbij: het slot kan een policy zijn en niet een grant.** 📏 Op
> `storage.objects` heeft `authenticated` gewoon UPDATE, en wat dicht houdt is
> dat er **nul** UPDATE-policies zijn. Policies worden over buckets heen ge-OR'd,
> dus één nieuwe `*_update` heropent de klasse voor álle emmers tegelijk. Een
> grant tellen zou hier het verkeerde antwoord geven.
> **11-09, punt P: een meting die op "er werd iets rood" leunt, moet weten wát er
> rood werd — en of dat er vóór de meting al was.** `rls:dekking` las *"er werd
> een test rood"* als *"déze policy is bewaakt"*. 📏 Op één commit, zonder één
> policy aan te raken, sloeg `rls:dekking -- profiles` om van `1 van de 3` naar
> `3 van de 3` toen ik in `dagtellers` de rij `avatars/uploader/tmp` van 6 op 10
> zette — en het instrument eiste toen dat ik twee terechte registerrijen zou
> weghalen. **Dat had ik eerder die ronde ook echt gedaan**, op precies zo'n
> uitslag; de `security-reviewer` mat het tegenovergestelde en had gelijk.
>
> Dit is de **derde** fout van deze soort op dat ene script, en alle drie gaan ze
> de geruststellende kant op: een gat komt eruit als bewaakt. Eerst telde elke
> niet-nul exitcode als bewaakt, daarna een groene uitslag waarin 58 bestanden
> omvielen, nu elke gefaalde test. **Reken er dus op dat er een vierde is, en
> stel bij elk meetinstrument de vraag: waaraan zou dit "bewijs" nóg kunnen
> liggen?** Uitleg in
> `docs/decisions/2026-09-10-een-rood-is-niet-vanzelf-jouw-rood.md`; de regel
> staat sinds vandaag in `CLAUDE.md` bij regel 18.
>
> **11-09, punt Q: een test die state over rúns heen opbouwt, is een landmijn
> onder élke poortrun.** De oorzaak van punt P was één letterlijke sleutel:
> `avatarbucket.test.ts` zette zijn niet-uuid-map altijd onder de naam `tmp`
> neer, `bewaak_avatar_aantal()` telt per map in `dagtellers`, en een `delete`
> haalt die telling er niet af — precies wat migratie 0233 wilde. Elke run telde
> er één bij op dezelfde rij; bij de elfde viel de test om met `23514` op een
> stack waar niets mis mee was. **Een fixture-uuid is per run nieuw en een
> letterlijke naam niet** — nagelopen, `tmp` was de enige in de suite, maar de
> volgende komt er zo weer in. ⚠️ En zo'n test leert je bovendien om rood weg te
> wuiven, wat erger is dan de test zelf.
>
> **11-09, punt R: spreekt jouw meting een reviewbevinding tegen, verdenk dan
> eerst je eigen opstelling.** 📏 Ik draaide het meetscript van de reviewer na en
> kreeg op élke stand `0 rijen, geen fout` — het tegenovergestelde van wat hij
> rapporteerde. Ik had een **superseded** iteratie te pakken: die bouwde geen
> groep, dus `goals_select` filterde de rij al weg vóór de UPDATE-policy hem zag,
> en dan geeft elke stand hetzelfde antwoord. Met de juiste opstelling klopte zijn
> tabel precies. **Een opstelling waarin álle standen hetzelfde antwoord geven,
> meet niets** — dat is het signaal, en het is hetzelfde signaal als een controle
> die nog nooit rood is geweest.
>
> ⚠️ Het mechanisme erachter is de moeite waard: **een UPDATE die kolommen leest
> krijgt in Postgres óók de SELECT-policy over zich heen.** Toets je de
> `using`-helft van een UPDATE-policy, zet de leespolicy dan tijdelijk wagenwijd
> open — anders toetst je test de leespolicy en denkt hij iets anders te doen.
> Staat al in de kop van `todo-lijst.test.ts` en het beet vandaag opnieuw.
>
> **11-09, punt S: het parkeerbesluit van `review:november` is opgeheven — punt F
> hierboven klopt op dát punt niet meer.** Quinten heeft gevraagd al het werk dat
> voor november gepland stond nú uit te voeren, en dat is gebeurd: **alle tien
> `review:november`-issues staan op Done** (QS8-179, 180, 181, 182, 183, 184,
> 187, 189, 194, 204).
>
> ⚠️ Het waren er negen tot 11-09: **QS8-180 droeg het label niet**, terwijl het
> een `🗣 REVIEW`-issue uit dezelfde dossierrij van 15-08 is en gewoon in deze
> ronde gebouwd. Het label is alsnog toegevoegd. **Een issue dat het label mist
> waar het bij hoort, telt niet mee in de lijst waarmee je controleert of je
> klaar bent** — en dat is precies de vorm waarin dit project al vaker iets is
> kwijtgeraakt. Wat punt F verder zegt blijft staan: verzin geen werk, en de
> controlepas van onwrikbare regel 19 is de manier om te kijken of er iets is.
>
> ⚠️ **En een geparkeerde bevinding kan ondertussen onjuist zijn geworden.** Bij
> QS8-181 bleek mijn eigen weggelegde Laag-rij een voorwaarde te dragen
> (*"wordt zwaarder als de uitkomst van een persoon gaat afhangen"*) die op de dag
> van schrijven al vervuld was. `review:controle` ziet dat niet — die toetst
> alleen dát er een voorwaarde staat.
>
> **12-09, punt T: een mutatie die de grendel niet raakt, meet de grendel niet —
> en dat is iets anders dan een grendel die niet werkt.** 📏 Bij QS8-437 zette de
> eerste ijking alleen een `import` van `useSafeAreaInsets` erbij en er werd
> niets rood. Even leek de grendel kapot; hij zoekt op `useSafeAreaInsets(` mét
> haakje, en een import ís geen tweede teller. Met een echte aanroep viel hij
> meteen om. **Vraag je bij een groene ijking dus eerst af of je mutatie de
> belofte werkelijk breekt**, vóór je concludeert dat de grendel niets doet.
> Dit is punt B van 10-09 een slag dieper: die zegt *controleer dát je mutatie in
> het bestand staat*, deze zegt *controleer dat hij het júiste kapot maakt*.
>
> ⚠️⚠️ **12-09, punt U: een grendel kan een tautologie zijn, en dan is hij altijd
> groen.** Ook QS8-437, en dit was mijn eigen test. Hij filterde de routes op
> `!toontTaakbalk(pad)` en toetste daarna of elk van die routes in het register
> `ZONDER_TAAKBALK` stond — maar `toontTaakbalk()` **léést** dat register, dus die
> twee kunnen het per constructie niet oneens zijn. Regel 18 vraag 3 in zuivere
> vorm: hij kon groen blijven terwijl de belofte brak, want hij kon de belofte
> niet raken.
>
> **De vorm om op te letten:** een test die zijn verwachting *afleidt* uit
> dezelfde functie die hij toetst. Vraag bij elke nieuwe grendel: *waar komt de
> verwachte waarde vandaan, en is dat een andere bron dan het ding dat ik meet?*
> Gevonden doordat een mutatie op een **andere** test landde dan bedoeld — en dat
> is precies waarom punt G ("kijk wélke test omvalt") loont.
>
> **12-09, punt V: een bronbewaking vind je op zijn verbod, niet op zijn
> onderwerp.** QS8-434 stelde dat een grendel niet bestond, op grond van
> `grep -rln "TaakRegel\|taakTekst" tests/` — nul treffers. De grendel bestond
> wél (`tests/beloftes/tekstinvoer.test.ts`) en was zelfs ouder dan het document
> dat hem verkeerd noemde. Hij noemt die namen nergens: hij grept op wat hij
> **verbiedt** (`TextInput`) en op de weg die hij voorschrijft (`Field`).
> ⚠️ Dat volgt uit regel 18 vraag 2 en is dus structureel: **hoe zuiverder een
> test de belofte toetst in plaats van het onderdeel, hoe slechter hij te vinden
> is op zijn onderwerp.** Zoek op het verbod, en kijk eerst in de bron die de
> belofte doet — `app/(tabs)/lijst.tsx` had het antwoord twee keer, bij de juiste
> naam.
>
> **13-09, punt W: een lege uitslag bij een ijking is geen uitslag.** Bij QS8-446
> gaf mijn ijkhulpje op mutatie D géén enkele regel terug. Dat leest als *"de
> grendel vuurt niet"*, en ik had hem bijna zo opgeschreven. Met de hand
> overgedaan — mutatie erin, `grep` erop, script apart gedraaid — bleek hij
> gewoon te werken: exitcode 1 en de verweesde rij bij naam. Het hulpje had de
> uitvoer opgegeten.
> ⚠️ Dit is de tegenhanger van punt T. Punt T zegt: een mutatie die de grendel
> niet raakt, meet de grendel niet. Punt W zegt: **een mutatie waarvan je de
> uitslag niet ziet, meet hem ook niet** — en die twee zien er in je notities
> identiek uit, want in allebei de gevallen staat er "groen" of niets.
> **Draai bij een stille of groene ijking het geval één keer kaal na**, buiten je
> hulpje om, met de exitcode in beeld.
>
> ⚠️ Hetzelfde issue leverde de derde vorm: bij QS8-442 bleef mutatie C gróén
> omdat `const GROEP = 'g'` het defect niet nabootste — `GROEP` zat óók in het
> opruimfilter, dus de rij werd keurig weggehaald. De historische vorm was `g` in
> de **paden** en niet in het filter. Drie manieren om een ijking te laten liegen,
> alle drie op één dag.
>
> **13-09, punt X: een telling die uit een script over regexvórmen komt, is geen
> meting.** 📏 Bij QS8-446 telde ik "hoeveel knippen zijn blind voor `://`" drie
> keer en kreeg drie antwoorden: **14**, toen **2**, toen **1**. Alleen met de
> hand lezen gaf het goede getal. Wat mijn zeef misleest:
>
>     tests/beloftes/uitkomsttypen.ts          /(^|[^:])\/\/.*$/   ← de [^:] is de wacht
>     scripts/gedeelde-identiteit-controle.mjs /^\s*\/\/.*$/gm     ← verankerd aan regelbegin
>
> ⚠️ Het gaat hier niet om een slordige regex maar om de klasse: **een zeef over
> code zoekt een vórm, en een vorm die veilig ís kan er onveilig uitzien.** Bij
> een telling die een besluit draagt, lees je de treffers. Dat is punt I met een
> scherpere rand: meet opnieuw, en meet de laatste stap met je ogen.
>
> ⚠️ Het issue dat hieruit kwam, corrigeerde bovendien zijn eigen aanleiding: de
> wekelijkse audit noemde er **vijf**, en dat getal was nooit nagemeten.
>
> **13-09, punt Y: Linear kan achterlopen op gemergede code, en dan ziet de
> volgende sessie af werk als vrij werk.** 📏 Twee keer op één dag: QS8-322 stond
> op In Progress en QS8-333 op In Review, terwijl allebei af en gemerged waren
> (migratie 0238 en 0244).
> ⚠️⚠️ **Bij QS8-333 was dat gevaarlijk en niet alleen rommelig.** Dat issue is
> grens 1, en het besluit dat het vrijgaf staat **in de kop van de migratie**:
> *"besluit van Quinten 08-09-2026"*. De enige Linear-reactie is een voorstel dat
> eindigt op *"dit is exact het punt waarop het besluit van jou is en niet van
> mij"*. Wie alleen Linear leest, concludeert dat er nog niets besloten is — en
> bouwt een grens-1-besluit na dat al genomen is.
> ⚠️ **Kijk bij een issue zonder branch dus eerst of het werk er al staat**, vóór
> je gaat bouwen: `grep -rln "QS8-xxx" supabase/migrations/ tests/ docs/decisions/`
> kost tien seconden en zegt meer dan de status. Dezelfde klasse als QS8-125,
> één laag hoger: daar liepen twee documenten uiteen, hier de code en Linear.
>
> **13-09, punt Z: dezelfde commit groen op de push-run en rood op de PR-run is
> geen flake — het is het venster van QS8-390.** De PR-run toetst je branch
> **gemerged met `main`**, de push-run je branch alleen. Landt er tussendoor iets
> op `main` dat met jouw wijziging botst, dan zie je precies dat verschil.
> 📏 Op 13-09 ging `knip:controle` (net gebouwd, QS8-446) rood op
> `scripts/storage-eigendom-controle.mjs`, dat in dat venster geland was.
> ⚠️ **Dat was geen valse melding maar de eerste vangst**, binnen een uur, op code
> uit de parallelle sessie. De afhandeling is `main` mergen en het geval
> beoordelen — hier: een SQL-knip, dus een registerrij en géén herschrijving.
> **Lees bij zo'n verschil dus eerst welke van de twee runs wat toetste**, vóór je
> aan een flake denkt.
>
> **14-09, punt AA: de frasering waarmee een agendarij naar zijn vervolgissue
> wijst, is geen afspraak — selecteer er dus niet blind op.** QS8-479 pakte de
> open Hoog/Middel-rijen die *"Staat als QS8-NNN"* schrijven, en die keuze was
> goed: een brede sweep op "noemt een Done-issue" gaat één op twee onterecht af,
> want geland is niet uitgerold (QS8-460). 📏 Maar gemeten over de 65 open rijen
> schrijven er **drie** *"Staat als"*, **één** *"nu QS8-NNN"*, en noemen er 54
> alleen het issue waarin ze gevónden zijn — dat laatste zegt terecht niets over
> de stand. Die ene was de AVG-rij over `chat_messages.body`, al drie dagen dicht
> én uitgerold én getoetst, en hij bleef open staan (QS8-484).
>
> ⚠️ **De kost was precies één rij, en dat is juist het punt.** De smalle filter
> was bijna volledig, dus hij voelde als een mechanisme terwijl hij aan een
> zinswending hing die niemand ergens heeft vastgelegd. **Grep bij zo'n ronde op
> de vórm die je zoekt én op een paar varianten ernaast**, en schrijf op hoeveel
> er in elke vorm staan — dan weet je of je filter smal of toevallig is.
>
> **14-09, punt AB: een tabel die níet in een meting voorkomt, is een uitslag en
> geen afwezigheid — en dat verschil zie je alleen door hem er met een mutatie in
> te duwen.** QS8-471 zette twee tabellen neer waarvan de ene te laten groeien is
> door de client en de andere alleen door de server. `plafonddekking.test.ts`
> meldde de eerste en zweeg over de tweede, en dat zwijgen ís de append-only-
> belofte — maar precies zoals een groene test ook zwijgt als de query stuk is.
> De ijking was dus niet "de regel weghalen" maar `grant insert (hero_key) …
> to authenticated` op de lokale stack: 📏 de tabel verschijnt mét naam in de
> melding en de zelftoets gaat 32 → 33, en `has_any_column_privilege` is vóór en
> na gemeten (`false` → `true` → `false`). **Ijk een belofte die uit een leegte
> bestaat door de leegte te vullen**, niet door ernaar te kijken.
>
> ⚠️ **En in dezelfde ronde: een reden in een register kan twee grendels nodig
> hebben terwijl er één in de zin staat.** De eerste formulering was
> *"PRIMARY KEY (user_id) — hoogstens één rij per gebruiker"*, en dat is onwaar:
> een sleutel bindt het aantal rijen **per** `user_id`, niet het aantal rijen.
> Wat de tabel op één rij houdt is de sleutel **plus** de insert-policy die
> `user_id` aan `auth.uid()` vastzet. Zo'n zin leest als af — hij noemt een echte
> constraint, hij klopt half — en dat is precies de vorm waar CLAUDE.md voor
> waarschuwt: **een afwijking die je onderbouwt is duurder dan een die je
> vergeet.** Lees bij elke registerrij na of de grens die er staat écht de grens
> is die je bedoelt, of alleen de eerste die je opviel.
>
> **16-09, punt AI: een ijking zegt of een grendel bíjt, niet of hij op de goede
> plek zit — en dat verschil kostte QS8-499 twee blokkerende bevindingen.** Vijf
> ijkingen, alle vijf geldig, alle vijf op de grendel die ze noemden, en de
> security-review vond er daarna tóch twee gaten in. Allebei ernstig.
>
> 📏 Het eerste: de contextregel eiste aan **beide** kanten een ASCII-alfanumeriek.
> Een spatie is ASCII maar niet alfanumeriek, dus van de 267 codepunten die de
> regel tussen twee letters weghaalt, haalde hij er naast een spatie **nul** weg.
> `Jan<ZWNJ> Jansen` landde ongehinderd naast `Jan Jansen` — de vorm van vrijwel
> elke echte naam, en precies het scenario waarvoor het issue bestond. Veertien
> naadtoetsen bleven er groen onder.
>
> ⚠️⚠️ **De oorzaak zit in hoe ik de omgevingen indeelde.** `CONTEXTEN` had er
> vier: *één waar de regel moet vuren, plus drie must-allows*. Die indeling is
> netjes en ze kan per constructie precies één soort fout niet zien — **een regel
> die te smal is**. Er ontbrak de omgeving waar hij zou moeten vuren en het niet
> deed.
>
> Dat is een andere vraag dan de zes van regel 18. Die gaan over of de tóets de
> belofte bewaakt; deze gaat over of de belófte klopt. Een ijking kan de tweede
> niet beantwoorden, want ze begint bij wat je gebouwd hebt.
>
> ⚠️ **Wat het wél vindt is de vraag die geen script stelt:** *lees de regel als
> aanvaller en zoek de invoer waar hij niet vuurt.* Zet bij elke nieuwe regel dus
> niet alleen de gevallen neer waar hij moet vuren en waar hij moet zwijgen, maar
> ook het geval dat er **net** buiten valt — en vraag je af of dat geval het
> gewone geval is. Bij QS8-499 was het dat.
>
> 📏 Het tweede gat had dezelfde vorm: `zonder_losse_tags()` toetste of er een
> vlagbasis vóór een tag stond, maar niet of de reeks een vlag ís. Achter één 🏴
> paste ~75 tekens onzichtbare ASCII-tekst. Ook daar dekte elke toets wat de
> functie belóófde en niet wat er omheen kon.
>
> **16-09, punt AF: een ijking die zijn eigen instrument overtypt, meet zichzelf —
> en hij wordt wél rood.** Bij QS8-499 zijn twee ijkingen weggegooid. Ze braken
> `schone_naam()` door de functie opnieuw in te typen in plaats van hem uit
> `pg_get_functiondef()` af te leiden, en daarbij is per ongeluk de **randenlijst**
> een oudere versie geworden — elf ontbrekende bereiken. Allebei werden ze netjes
> rood, en dat rood bewees niets: de ongeldige ijking maakte de **randveeg** rood,
> terwijl de herhaalde vorm die veeg groen laat. Het rood kwam dus van de
> verkeerde mutatie.
>
> ⚠️ **De vorm die wél werkt: leid de mutatie af van de gedeployde definitie en
> druk het aantal gewijzigde regels af.** E2 raakt er vier, H2 raakt er één. Dat
> getal is het bewijs dat je de grendel brak die je noemde. Zelfde gedachte als
> `docs/decisions/2026-09-10-een-rood-is-niet-vanzelf-jouw-rood.md`, een laag
> concreter: dáár ging het erom "ervoor" te meten, hier om te weten wát je
> muteerde.
>
> **16-09, punt AG: een naadtest die te traag wordt, is een naadtest die iemand
> uitzet.** 📏 Eén veeg over het hele codepuntbereik langs `schone_naam()` kost
> 74 s. `naamnormalisatie.test.ts` riep zijn vegen aan *ín* de toetsen, dus elke
> toets betaalde hem opnieuw; met de vier contexten van QS8-499 erbij liep het
> bestand zijn timeout van 300 s in.
>
> De reparatie verandert niets aan wat er gemeten wordt: één meting in een
> `beforeAll`, en de vijf vragen **tegelijk** via `psqlParallel()` in
> `tests/rls/psql-stack.ts`. 📏 Vier tegelijk kost óók 74 s — het is
> processorwerk in aparte backends en deze bak heeft vier kernen. Het hele
> bestand draait in 108 s.
>
> ⚠️ **Zet er geen vegen serieel bij.** Dat is precies hoe het misging, en het
> valt niet op tot de timeout er is.
>
> **16-09, punt AH: de duurste fouten van deze ronde zaten niet in de code maar in
> de onderbouwing eronder — voor de tweede keer.** Op QS8-494 vond de
> security-review drie 📏-beweringen in mijn eigen documenten die niet klopten. Op
> QS8-499 waren het er weer drie, en alle drie vond ik ze zelf pas tijdens het
> ijken:
>
> - De kop van de migratie verdedigde de volgorde van twee stappen met een
>   argument dat aantoonbaar onjuist is: stap 4 zou een tag anders per ongeluk
>   raken, terwijl zijn tekenklasse geen enkel tagcodepunt bevat. De volgorde ís
>   dragend, om de omgekeerde reden — stap 3 zet twee ASCII-letters naast elkaar.
> - Een acceptatiecriterium stond getoetst op een plek waar de belofte niet
>   langskomt. De end-to-end-toets bleef groen onder de ijking, want er is geen
>   CHECK die *gelijkheid* met `schone_naam()` eist en een rechtstreekse `PATCH`
>   wordt dus niet genormaliseerd.
> - Een notitie zei "geen CHECK raakt deze functie" waar hij "geen CHECK eist
>   gelijkheid" bedoelde. Wie dat natrekt vindt er wél een
>   (`profiles_display_name_zichtbaar`) en concludeert dat de notitie niet klopt.
>
> ⚠️ **CLAUDE.md zegt het al: een afwijking die je onderbouwt is duurder dan een
> die je vergeet.** Wat deze ronde eraan toevoegt is hoe je ze vindt — niet door
> ze over te lezen, maar door elke grendel die je noemt met de hand te breken en
> te kijken wélke toets omvalt. Twee van de drie kwamen zo boven.
>
> **14-09, punt AC: een grens die je invoert om schade te beperken, kan zélf het
> kanaal zijn — en dat zie je alleen als je hem als aanvaller leest.** QS8-477
> geeft een open groep de laatste heldverschijning per lid, met opzet zónder
> `shown_at`: dát iemand iets miste mag, wannéér niet. Daar kwam een venster van
> zeven dagen bij, zodat een misser geen merkteken wordt dat nooit vervalt. Maar
> een rij verdwijnt dan precies zeven dagen ná `shown_at`, dus wie de RPC elke
> minuut opvraagt leest dat tijdstip terug — de kolom die de hele reden was dat
> het een RPC werd en geen policytak. **De reparatie is de rand grover maken en
> niet het venster weghalen** (`date_trunc('day', now(), 'UTC')`: een hele UTC-dag
> valt tegelijk weg, dus een verdwijning draagt hoogstens een datum).
>
> ⚠️ **En de eerlijke helft: wie dagelijks opvraagt bouwt de chronologie alsnog,
> want hij ziet elke níeuwe rij binnenkomen.** Dat is geen eigenschap van dít
> venster maar van elk levend groepsoppervlak — `groep_klassement()` geeft zijn
> deltas op dezelfde manier prijs, en dat is bij A54 aanvaard. De belofte die
> overblijft is dus smaller dan wat er eerst stond: *één antwoord draagt geen
> tijd, en de rand hoogstens een datum*. Niet: een groepsgenoot kan geen tijdlijn
> bijhouden. **Schrijf de smallere belofte op in plaats van de mooiere** — anders
> leest de volgende bouwer er een garantie in die er niet is.
>
> **14-09, punt AD: een grens die alleen in de migratiekop staat, hield twee keer
> niets tegen — en de suite was 13 van de 13 groen.** In dezelfde ronde schreef de
> kop van 0268 met zoveel woorden op dat de lijst op naam sorteert en niet op tijd
> ("een sortering op `shown_at` geeft de waarde niet prijs maar wél de volgorde"),
> en dat er nooit meer dan vijftig rijen uit komen. De `security-reviewer` brak
> allebei met de hand in de draaiende functie: **geen enkele toets viel om.** Dat
> is de klasse van QS8-412 — een grendel die alleen in een comment staat — maar
> dan andersom: hier stond de uitleg érbij, inclusief wat hij kost.
>
> ⚠️ **En de klem-toets beet pas nadat hij zijn eigen geval ging máken.** De
> eerste versie eiste "hoogstens vijftig" op een groep van acht, en dat is groen
> mét en zonder de klem. 📏 Pas met vijfenvijftig extra leden erin (via `psql()`,
> in `finally` weer weg) werd hij rood op de mutatie. **Een toets die zijn eigen
> grens nooit raakt, toetst niets** — dezelfde gedachte als "een controle die je
> niet kunt voeden, kun je niet ijken", een laag concreter.
>
> **14-09, punt AE: herstel een ijking door het schema óp te bouwen, niet door een
> migratie terug te spelen.** Twee keer op rij was het rood van het instrument en
> niet van de wijziging. Eerst: een ijking die de handtekening verandert vraagt
> `drop function`, en een `create` daarna krijgt via `alter default privileges`
> `anon` er weer bij — het herstel speelde alleen het functielichaam terug, niet
> het `revoke`-blok, en twee ándere testbestanden werden daar rood van. Daarna:
> een mutatie in een geërfde poort (`lid_van_open_groep()`) herstellen met
> `psql -f` op **migratie 0102** draaide terug wat latere migraties aan diezelfde
> objecten veranderd hadden — 📏 **52** rode testbestanden. `npm run rls:stack`
> loste allebei op.
>
> ⚠️ **Wat dit zegt over de poort: draai hem volledig ná een ijkingsronde.** Had
> ik alleen het testbestand van dat issue teruggedraaid, dan was de eerste ronde
> met `anon`-uitvoerrecht gemerged. Dat is de praktische kant van *"een rood is
> niet vanzelf jouw rood"* (QS8-411): het antwoord is niet het rood negeren maar
> uitzoeken wáár het vandaan komt, vóórdat je het wegredeneert.
>
> **16-09, punt AJ: een gemeten grens die een algemene regel wordt, overleeft zijn
> eigen meting.** Productie liep 52 migraties achter, en de reden dat niemand het
> dichtte stond in `docs/WERKVOORRAAD.md` §0: *"dit gat is niet vanuit een
> bouwsessie te dichten"*, met een meting eronder — `0222` viel op 09-09 om op
> `42501: must be owner of table objects`. Die meting klopte. De regel die eruit
> groeide (*elke migratie met DDL op `storage.objects` kan hier niet*) was breder,
> en hij bleef staan toen Supabase de rechten op 12-09 verruimde. 📏 Dat stond
> zelfs opgeschreven — in `docs/DEPLOY.md` §2.2, het ándere document. Alle 55 zijn
> op 16-09 in één ronde vanuit een sessie toegepast (QS8-505), en de drie die er
> tijdens die ronde bij kwamen erachteraan.
>
> ⚠️ **Twee dingen om mee te nemen.** Ten eerste: een afgeleide zin veroudert
> zonder dat iemand hem aanraakt, dus zet een gemeten grens op één plek en verwijs
> ernaar. Ten tweede, en dat is de echte: **de controle die deze drift had moeten
> vinden kan niet draaien waar gebouwd wordt.** `register:controle` en
> `functies:controle` vragen allebei een productiesleutel, die in een cloudsessie
> niet bestaat; ze printen `OVERGESLAGEN` en de poort telt ze als *ongemeten*. Dat
> onderscheid werkt — maar ongemeten blijft ongemeten, elke ronde opnieuw, en de
> kloof kwam boven doordat een deploy er gebruikers mee raakte. 📏 Wat wél bleek:
> de Supabase-MCP heeft die sleutel niet nodig, en de hele vergelijking (register,
> functies, kolommen, constraints, policies, triggers, indexen) is er langs die weg
> mee gedaan. Dat staat als rij in `docs/ENGINEER-REVIEW.md`.
>
> **16-09, punt AK: twee implementaties die het eens zijn, bewijzen niet dat de
> belofte er nog staat.** QS8-451 vroeg of `schone_naam()` `U+200C` aan de rand
> van een naam mag strijken — in het Perzisch is dat een betekenisdragend teken.
> Het antwoord is ja (aan de rand heeft hij niets te scheiden, en hij ís daar een
> collisievector), maar de opbrengst zit in hoe dat gemeten is.
>
> `tests/rls/naamnormalisatie.test.ts` legt de SQL- en de TypeScript-kant over het
> héle codepuntbereik naast elkaar, in zes omgevingen, en is een van de zorgvuldig
> geijkte bestanden in deze repo. 📏 Toch: `U+200C` uit **beide** randenlijsten
> halen — precies de ruil die het issue voorlegde — liet alle **twintig** toetsen
> groen. De twee talen bleven het immers eens; wat verdween was de belofte.
>
> ⚠️ **Een naadtoets meet overeenstemming, niet juistheid**, en die twee lijken op
> elkaar zolang je maar één kant muteert. Dat staat ook als ijking **J** in
> `docs/decisions/2026-09-16-de-plek-is-het-probleem-en-niet-het-teken.md`: met de
> functies intact en de CHECKs weg blijft elke veeg groen. **Muteer dus beide
> kanten als de vraag over de belofte gaat, en één kant als hij over de naad gaat
> — en weet vooraf welke van de twee je stelt.**
>
> ⚠️⚠️ **En de bijvangst was groter dan het issue.** Bij het narekenen bleek dat
> géén van de vijf CHECKs op `profiles.display_name` gelijkheid met
> `schone_naam()` eist: de randstap staat in geen enkele constraint en woont
> alleen in de aanmeldtrigger en in het clientschema — dat laatste zegt in zijn
> eigen kop dat het geen grens is. 📏 Gemeten op productie: tien nul-pixeltekens
> komen aan de rand van een naam langs alle vijf heen. Dat gat stond al sinds
> ijking H2 van QS8-499 in een beslisdocument; wat er niet was, is een plek waar
> het als wérk stond. **Een bevinding die alleen in een beslisdocument staat, is
> opgeschreven en niet ingepland** — nu QS8-508.
>
> **17-09, punt AL: een meting op één moment is geen invariant.** De poort liep om
> 10:34 UTC rood op `tests/rls/strafklok-ligt-vast.test.ts`, een test die niets met
> het lopende werk te maken had. Hij legde vast dat de spreiding over álle zones in
> `pg_timezone_names` *"op elk moment precies twee datums"* is — mét 📏 ervoor en
> mét de woorden *"nagemeten en niet aangenomen"*.
>
> De meting wás gedaan. Ze is alleen op één moment gedaan. 📏 De uiterste offsets
> lopen van `Etc/GMT+12` tot `Pacific/Kiritimati`, dus **26 uur**, en 26 past niet
> in 24: van **10:00 t/m 11:59 UTC** bestaan er drie datums tegelijk, de overige
> tweeëntwintig uur twee. Elke dag. `main` stond daar dus twee uur per etmaal rood,
> en de bovengrens die een zonesprong oplevert was **twee** dagen en niet één.
>
> ⚠️ **De les zit in wát er gemeten wordt, niet in beter meten.** Het aantal datums
> is een eigenschap van de **klok**; de spanwijdte is er een van de **tz-database**.
> De redenering leunde op de tweede en de toets vroeg de eerste. De toets vraagt nu
> de spanwijdte. Vraag dus bij elke grendel die een getal vastlegt: **hangt dit
> getal aan iets dat vanzelf verandert?**
>
> ⚠️⚠️ **En de tegenmeting stond al in de repo.** `0134` draagt in zijn kop een
> tabel die UTC−8 nul dagen respijt geeft en UTC+10 twee — dat ís een spreiding van
> twee dagen. `0280` schreef er anderhalve week later één van, met een verse meting
> erbij. **Een getal met 📏 ervoor leest als bewijs en overtuigt harder dan
> bestaande documentatie, ook als die documentatie gelijk heeft.**
>
> **17-09, punt AM: "geen gat in X" is niet "geen gat".** Twee sessies sloten hun
> analyse van punt AL af op dezelfde geruststelling: *"er is geen live gat — `0280`
> bevriest de klok bij het aangaan en neemt de bovengrens weg."* 📏 Dat klopt, en
> het is nagemeten: `authenticated` heeft geen UPDATE op `commitments.tz` en
> `bevries_commitmentzone()` werpt op elke wijziging.
>
> Maar het is een uitspraak over **0280**, niet over de codebase. `eigenaarsdatum()`
> heeft meer aanroepers dan `wikkel_commitments_af()`, en twee ervan lezen de
> **levende** `profiles.tz` — een kolom die wél in de UPDATE-kolomgrant staat.
> Gemeten tegen de gedeployde functies, met echte rijen en teruggerold: de
> verlooppoort van `beslis_deadline_verzoek()` zet met zone `Etc/GMT+12` een al
> verschuldigde straf terug van `due` op `set` (**QS8-531**), en het zevendaagse
> schild in `maak_straffen_verschuldigd()` rekt op dezelfde manier mee
> (**QS8-533**). Allebei grens 1, allebei met hun meting als rij van 17-09 in
> `docs/ENGINEER-REVIEW.md`, en allebei inmiddels gerepareerd — `0288` en `0290`.
>
> ⚠️⚠️ **En de tel klopte nóg niet: het waren er drie.** Bij het bouwen van
> QS8-533 kwam de derde boven, in dezelfde functie en één regel hoger:
> `g.target_date < p_vandaag` stelt het verschuldigd worden zélf een dag uit,
> **zonder dat er een uitstelverzoek aan te pas komt**. 📏 Gemeten,
> `UTC → UTC` geeft `verschuldigd=1` en `Kiritimati → Midway` geeft `0`. Dat is
> **QS8-548**, en hij staat bewust open: hij verandert wanneer élke bestaande
> straf afgaat en is daarmee grens 1.
>
> ⚠️ **De vraag van hierboven één slag scherper.** "Hoeveel aanroepers heeft het
> ding waar ik dit over zeg" vond twee van de drie. De derde zat niet in een
> ándere functie maar in dezelfde `where`-clausule, drie regels van de bevinding
> vandaan — en die vind je niet met een `grep` op de functienaam maar door de
> hele expressie te lezen waarin het verdachte getal voorkomt.
>
> ⚠️ **Vraag bij elke afsluitende zin in een beslisdocument: hoeveel aanroepers
> heeft het ding waar ik dit over zeg?** Dat was hier met één `grep` te zien.
>
> ⚠️⚠️ **En meet een geval dat je gevonden hebt ook één maat kleiner.** De
> tweedaagse variant van QS8-531 werkt maar twee uur per dag; de **eendaagse** werkt
> altijd. Wie na de eerste meting stopt, schrijft een permanent open poort op als
> een randgeval. Uitleg in
> `docs/decisions/2026-09-17-geen-gat-in-0280-is-niet-geen-gat.md`.
>
> **17-09, punt AN: de claim ziet één issuenummer, niet één bevinding.** 📏 **Drie**
> sessies openden binnen 72 minuten een eigen issue voor dezelfde bevinding, nadat
> hun poort rood liep op de test van punt AL:
>
> | issue | aangemaakt / geclaimd (UTC) | uitkomst |
> |---|---|---|
> | QS8-529 | geclaimd 10:18 | gebouwd, PR #520 |
> | QS8-530 | aangemaakt 10:43, geclaimd 11:02 | gebouwd, PR #524 |
> | QS8-532 | aangemaakt 11:30:58 | **Canceled om 11:41:04** |
>
> `npm run claim` heeft precies gedaan wat hij belooft: hij leest branchnamen en
> gelande PR's per **issuenummer**, en er was geen branch en geen PR voor QS8-530.
> Drie nummers voor één bevinding kan geen enkele controle op nummers vinden.
>
> ⚠️ **De vorm is voorspelbaar, en dat is het bruikbare deel:** hij ontstaat als een
> **rode poort** meerdere sessies tegelijk naar dezelfde regel stuurt. Dat is geen
> zeldzaam samenlopen maar het normale gevolg van parallel werken aan één `main` —
> en het is een ándere oorzaak dan QS8-287/QS8-286/QS8-214, waar het hetzelfde
> nummer was.
>
> ⚠️⚠️ **QS8-532 is de goedkoopste van de drie en de enige die het goed deed.** Die
> sessie schreef het issue en keek dáárna of het al bestond — vóór de eerste regel
> code. Elf minuten later stond het op Canceled. De andere twee zijn allebei
> helemaal afgebouwd.
>
> **Aanmaken en claimen zijn twee momenten, en tussen die twee zit de enige plek
> waar dit nog gratis te vinden is.** De claim dekt het tweede moment en kan het
> eerste per constructie niet zien, dus: zoek vóór het claimen in Linear op wat je
> nét beschreven hebt, niet op je eigen nummer.
>
> ⚠️ **Wat wél werkte is de afhandeling** — wie als tweede merget neemt de éérste
> over. De toets, de migratiekop en het beslisdocument van QS8-529 zijn ongewijzigd
> van `main` overgenomen (hun tweede grendel, het venster op vier vaste UTC-tijden,
> was sterker), en wat overbleef was alleen het deel dat zij niet hadden: de
> security-ronde van punt AM. **Zoek bij een botsing wat er van jouw kant
> overblijft in plaats van te kiezen tussen twee takken.**
>
> 📏 **Dit punt zei tot 17-09 17:15 UTC "twee sessies"** (QS8-539). Bij het
> schrijven ervan waren er twee zichtbaar; QS8-532 stond er al en was onzichtbaar,
> omdat Linear op dat moment onbereikbaar was. Dat is punt AL in het klein: een
> bewering opgeschreven op het moment dat hij waar leek, over een grootheid die
> ondertussen doorliep.
>
> ⚠️ Dat is een andere oorzaak dan QS8-287/QS8-286/QS8-214, waar het hetzelfde
> nummer was. **Hier waren het twee nummers voor één bevinding**, en dat kan geen
> enkele controle op nummers vinden. De vorm is bovendien voorspelbaar: hij ontstaat
> als een rode poort twee sessies tegelijk naar dezelfde regel stuurt.
>
> ⚠️ **Wat wél werkte is de afhandeling**, en die is de moeite waard om te herhalen:
> wie als tweede merget neemt de éérste over. De toets, de migratiekop en het
> beslisdocument van QS8-529 zijn ongewijzigd van `main` overgenomen — hun tweede
> grendel (het venster op vier vaste UTC-tijden) was sterker dan de mijne — en wat
> overbleef was alleen het deel dat zij niet hadden: de security-ronde van punt AM.
> **Zoek bij een botsing wat er van jouw kant overblijft in plaats van te kiezen
> tussen twee takken.**
>
> **21-09, punt AO: een regel die alleen in een comment staat, kost je veertien
> regels bij de eerste keer dat iemand meet.** QS8-569 hergenereerde
> `src/lib/database.types.ts` tegen productie. Wat er uit de naamvergelijking kwam
> was bekend (57), wat er uit de **veld**vergelijking kwam niet: 📏 **veertien
> handgeschreven correcties**, over acht functies en één view, in een bestand dat
> `npm run types:db` in zijn geheel overschrijft — terwijl `src/modules/ai/jobs.ts`
> sinds `0136` woordelijk opschrijft dat dat niet de manier is. Ze verdwenen bij de
> hergeneratie zonder een woord.
>
> ⚠️ **Het handwerk had inhoudelijk gelijk**, en dat is wat het lastig maakt: de
> generator kan drie dingen niet weten (een NOT NULL-kolom zonder `DEFAULT` die een
> trigger vult, een argument dat NULL aanneemt, een `RETURNS TABLE`-kolom die NULL
> kan zijn). Niet elke afwijking van een gegenereerd bestand is dus rommel — maar de
> plek was fout. Ze staan nu in `src/lib/database.types.correcties.ts`, met per rij
> de meting, en onder een tweezijdige toets die óók rood wordt als iemand de
> correctie terugzet in het gegenereerde bestand.
>
> ⚠️⚠️ **De stilste van de drie klassen is de enige die niet compileerfout geeft.**
> `zichtbare_reeksen_van_groep()` maskeert `best_streak` en `last_cycle_start` met
> een `case … end` zónder `else` — domeinregel 7 in de functie zelf. De generator
> typeert die twee als niet-nullable, en dan vertelt het type de schermlaag dat er
> altijd een reeks is. Klasse 1 en 2 breken de build; deze breekt niets.
>
> ⚠️ **En bij het ijken ging de mutatie de eerste keer naar de verkeerde plek.**
> 📏 `avatar_url: string` staat drie keer in dat bestand; de eerste poging raakte
> `weekafsluiting_reacties` in plaats van `zoek_mensen` en gaf **nul** fouten — een
> geslaagd ogende mutatie die niets bewees. *Breek de grendel die de ijking nóemt*,
> en kijk wélke toets omvalt.
>
> **21-09, punt AP: verbreed een vormdetector op precisie en niet op
> volledigheid.** QS8-572 bood `leestBronMetNaampatroon()` zes vormen aan, elk
> los gemeten. De twee regexvormen zijn overgenomen omdat ze goedkoop waren
> (📏 0 en 1 nieuwe treffer). De vier stringmethode-vormen zijn **afgewezen met
> een meting**: van de vijf treffers op `.includes`, `.split` en `.startsWith`
> met een template is er **één** een échte bronscan — de rest zijn pad- en
> sleutelvergelijkingen, waaronder twee in de controle zelf.
>
> ⚠️ **Eén op de vijf is precies de precisie waarmee je een controle leert
> negeren**, en dat staat al in de kop van `scripts/paden.mjs`. De verleiding is
> groot om een detector "even breder" te maken omdat de vorm verwant lijkt; het
> verschil zit hier in de **ontvanger** (bron of pad), en dat ziet een
> tekstpatroon niet.
>
> ⚠️ **Een handgeschreven register heeft een ratel die maar één kant op slaat, en
> dat hoort opgeschreven.** `BEOORDEELD` meldt een rij die weg mág — het bestand
> is er niet meer, het knipt inmiddels, of het wórdt inmiddels gedetecteerd. 📏
> Geijkt door het leeg te maken: `knip:controle` bleef groen. Hij kan dus niet
> zien dat er een rij **mist**, en dat is de prijs van zo'n register.

> ⚠️⚠️ **11-09, punt P: een lintregel kan code laten buigen, en dan verplaats je
> het probleem naar de lezer.** QS8-422 moest in de rollover een `if` in een `if`
> vervangen door een ternair met twee guards, puur omdat dat blok toen ín twee
> lussen zat en `max-depth` daar geen ruimte liet. De security-review wees die
> vorm meteen aan als fragiel: de invariant *"`vrijstelFout` niet-null impliceert
> `pauze`"* stond alleen in een comment, twintig regels boven de puntenboeking.
> QS8-424 tilde het blok in een eigen functie, en toen kon de gewone vorm terug —
> **de invariant verdween in plaats van beter opgeschreven te worden.** Kort is
> bijvangst; niet hoeven buigen is het punt.
>
> ⚠️⚠️ **11-09, punt Q: `continue` betekent iets anders per lus, en dat is de
> gevaarlijkste regel om te verplaatsen.** In de rollover zaten er twee soorten:
> die binnen de weekdoellus sloegen één weekdoel over, die op de profiellus óók
> het inschuiven en het herberekenen. De eerste werden `return`, de tweede een
> **`null`-teruggave en geen lege telling** — een nul ziet er voor de aanroeper
> uit als "er viel niets af te sluiten", en dan draait de rest alsnog. Loop bij
> elke verplaatsing élke `continue` apart na en schrijf op wélke lus hij raakte.
>
> ⚠️ **11-09, punt R: zonder testruntime is de AST-vergelijking de bewijsvorm, en
> draai hem ná élke verplaatsing.** Twintig regels: beide versies door de
> TypeScript-parser, en de multiset van álle string- en template-literals naast
> elkaar. Een verplaatsing verandert de boom per definitie, maar mag geen letter
> berichttekst raken. 📏 Laat numerieke literals eruit — elke nieuwe teller voegt
> een `0` toe en die ruis verbergt het signaal.
>
> ⚠️ **11-09, punt S: een belofte-test die een variabelenaam opzoekt, verhuist
> niet mee.** `recap-mislukking-verlaat-de-job.test.ts` greep met een regex de
> interne naam en legde die naast het runrapport; na de verplaatsing wees hij
> naar niets terwijl de belofte overeind stond. Hij toetst nu de **uitvoersleutel**
> — en de ijkingslijst in zijn eigen kop schreef dat al voor. **Als een toets
> rood wordt bij een verplaatsing, vraag eerst of de belofte brak of de greep.**
>
> ⚠️⚠️ **11-09, punt T: repareer je een test die naar de verkeerde plek greep,
> vraag dan welke mutaties de oude vorm ving die de nieuwe doorlaat.** Bij
> QS8-424 greep een belofte-test een variabelenaam; ik verving hem door een
> toets op de uitvoersleutel, en dat was terecht — maar de nieuwe vorm liet
> `recapsOvergeslagen: 0` en `recapsOvergeslagen: <het verkeerde getal>`
> allebei door, precies de twee gevallen die zijn eigen foutbericht belooft te
> vangen. De security-review vond het door ze ná te spelen. **De verleiding bij
> zo'n reparatie is de greep te verslappen tot hij niet meer kán breken.**
>
> ⚠️ **11-09, punt U: `padverwijzing:controle` leest geen commit-boodschappen.**
> Bij QS8-424 stond het beslisdocument untracked terwijl de commit ernaar
> verwees; niets werd daar rood van. `git status` vóór het pushen, en zeker bij
> een commit die een document noemt dat je in dezelfde ronde schreef.
>
> Op 09-09 en 10-09 landden er samen **zevenenvijftig** PR's (#323 t/m #387) — de
> drukste twee dagen van dit project, uit twee sessies naast elkaar. Een lijst
> daarvan hoort hier niet; `git log origin/main --merges` is hem. Wat je wél moet
> weten voor je begint:
>
> - **Productie loopt ver achter op de map**, en hoevéél staat hier met opzet
>   niet: dat feit is van `docs/WERKVOORRAAD.md` §0. Lees het daar, en
>   vertrouw geen getal dat je in dit bestand aantreft.
> - **Vier opslagemmers**, en ze delen hun policies: `avatars`, `chatfotos`,
>   `bewijsfotos` en `chatdocs`. Sinds QS8-407 heeft géén ervan nog een
>   UPDATE-pad, want policies worden over emmers heen ge-OR'd en een verhuizing
>   omzeilde daarmee `allowed_mime_types` van de doelemmer. Bouw je een vijfde,
>   lees dan `tests/rls/emmerverhuizing.test.ts` eerst: die toetst de **familie**
>   en niet drie namen, en dat is waarom hij hield toen `chatdocs` erbij kwam.
> - **De Lijst is af** (QS8-378) — uitgeschreven in de alinea hieronder, mét de
>   twee beslispunten die Quinten op 09-09 heeft beslist. Wat er ná die alinea
>   bij is gekomen: QS8-386 (een taak hernoemen) is op 10-09 gemerged (#385).
> - **Open en niet door een agent af te maken:** alles met `wacht-op-Quinten`. Dat
>   is op dit moment de héle Todo-kolom. De reactieve voorraad is leeg.
>
> Daarvóór, op 08-09, landden er **dertien** PR's (#293 t/m #306), uit deze sessie
> **QS8-352, QS8-351** en **QS8-356**; uit de parallelle sessie
> **QS8-341, QS8-342, QS8-343, QS8-327, QS8-340, QS8-339, QS8-348, QS8-349,
> QS8-353** en **QS8-354**. Daarvóór op 07-09: **QS8-304, QS8-191, QS8-315**
> en uit de parallelle sessie **QS8-301, QS8-306, QS8-311, QS8-313, QS8-262**.
> Open en niet door een agent af te maken, gemeten op 08-09: **QS8-197** (wacht
> op Quinten) en **QS8-177** (vraagt een Postgres 17 op de werkplek). De stand
> van nu staat hierboven.
> Lees eerst de zes punten van 10-09 en de vijf van 08-09 — die laatste twee zijn
> de duurste van de week — dan de vier van 07-09, dan de vijf van 06-09, dan de drie van
> 05-09, dan de twee van 04-09, dan de vier van 03-09, en daarna die van 02-09.
>
> **09-08 en 09-09 draaide er een nieuwe epic doorheen: De Lijst** (QS8-378) —
> losse to-do's, getypt of ingesproken, privé of gedeeld. **Alle drie de delen
> zijn af**: QS8-379 (`0246`, de tabel `todo_items`, eigenaar-only, met een
> dagplafond en een `visibility` die voor geen enkele client schrijfbaar is),
> QS8-380 (het vijfde tabblad en het scherm) en QS8-381 (`0248`, delen per taak
> met één gekozen groep). Quinten heeft op 09-09 beide beslispunten beslist: een
> vijfde tabblad, en aanvinken **per taak** — bewust niet per lijst.
>
> **09-09, punt 0: een grendel hangt aan het feit en niet aan de functies die dat
> feit vandaag veroorzaken.** Een gedeelde taak leunt op het lidmaatschap van
> zijn eigenaar, en die bleef staan als het lidmaatschap eindigde: 📏
> `verwijder_lid()` gaf `{"ok": true}`, het lidmaatschap werd `inactive`, en de
> beheerder las de taak van het ex-lid gewoon terug. `verwijder_lid()` en
> `verlaat_groep()` trekken de ándere groepszichtbare oppervlakken van een
> vertrekker wél in — De Lijst stond niet in die opruiming, want die functies zijn
> ouder dan zij. ⚠️ De reparatie is een trigger op `group_members` en niet een
> regel in die twee, om drie redenen die je bij elke volgende opruiming opnieuw
> hebt: een kaal PATCH-verzoek slaat een RPC over, de twee routes eindigen
> **verschillend** (`inactive` tegenover een verwijderde rij), en het lichaam van
> `verlaat_groep()` telt 263 regels — zulke lichamen kopiëren is de val van
> QS8-358. **Vraag bij elk nieuw groepszichtbaar oppervlak: staat het in de
> opruiming van een vertrek?** Het zijn er drie: een openstaand
> `deadline_requests` gaat naar `withdrawn`, de `goal_group_links` van de
> vertrekker gaan weg, en sinds `0248` sluiten zijn gedeelde taken.
>
> **09-09, punt A: een `with check` bevriest de rij, een pin houdt de kolom
> vast — en dat verschil is een val en geen smaak.** De tweede grendel op
> `todo_items.visibility` stond eerst als conjunct in de UPDATE-policy:
> `with check (user_id = … and visibility = 'private')`. 📏 Gemeten: staat een
> taak eenmaal op `'group'`, dan geeft `update … set done_at = now()` van de
> **eigenaar zelf** `42501`, terwijl `delete` gewoon slaagt. Zijn eigen gedeelde
> taak was alleen nog weg te gooien.
>
> ⚠️ Waarom dat erger is dan een bug: de melding wijst naar precies die regel,
> dus de goedkoopste reparatie onder tijdsdruk is hem schrappen — en dan is de
> grendel weg die de kolom moest beschermen. **Een `with check` kent `old` niet.
> Wil je een kolom vasthouden, gebruik dan de pin die dit schema al heeft**
> (`pin_week_review`, `guard_group_update`), en laat hem luid weigeren in plaats
> van stil terugzetten (QS8-314).
>
> **09-09, punt B: twee sloten in één assertie zijn niet te ijken, en bij UPDATE
> en DELETE is dat de regel en niet de uitzondering.** Postgres past de
> SELECT-policy óók toe op een UPDATE of DELETE die kolommen leest, en élk
> PostgREST-verzoek draagt een filter. 📏 De tests "een groepsgenoot wijzigt /
> verwijdert andermans taak niet" bleven daardoor groen bij **allebei** de
> mutaties — `todo_items_update using (true)` én `todo_items_select using
> (true)`. De `using`-helft van de UPDATE- en DELETE-policy is met een gewoon
> API-verzoek dus niet te meten. Ze staan nu onder een psql-proef die de
> SELECT-policy in een terugrollende transactie tijdelijk openzet — dezelfde
> vorm als `groepspin.test.ts` voor kolomgrants.
>
> **09-09, punt C: `sleutelzetters()` viel voor de derde keer in acht dagen
> bijna om, en deze keer door een hernummering.** Deze branch heette 0214 tot
> `main` er zelf een 0214 kreeg. Het register was gekopieerd uit **0208** — de
> laatste definitie die de branch kende — en main's 0214 had er
> `app.rem_pushtokens` bij gezet. Twee `create or replace` in verschillende
> bestanden botsen nergens, dus git meldde niets. ⚠️ **Kopieer dat lichaam uit
> de nieuwste definitie op `main`, en doe dat opnieuw na élke merge en élke
> hernummering** — niet één keer aan het begin.
>
> **08-09, punt A: een `revoke` verandert wélke grendel als eerste weigert — en
> dat is drie keer op één dag misgegaan.** Bij QS8-352 werd de CHECK uit 0007
> onbereikbaar: 📏 die gedropt, en de test die hem bewaakte bleef groen, want de
> ontbrekende kolomgrant weigert eerder. Bij QS8-351 gebeurde hetzelfde met
> `user_blocks_insert` en met de `with check` op `profiles` — en dáár wisselde
> een must-deny in `schrijfgrenzen.test.ts` **ongemerkt** van slot, omdat
> `permission denied for table` en `new row violates row-level security policy`
> allebei `42501` geven en allebei in `WEIGERCODES` staan.
>
> ⚠️ **De regel die eruit volgt: loop bij elke intrekking élke bestaande
> must-deny op die tabel na, óók als hij groen blijft.** Groen blijven is hier
> het symptoom en niet het bewijs. En schrijf op wát de intrekking kost: twee
> policies zijn nu dode grendels achter een dichte deur, en dat staat in de
> beslisdocumenten in plaats van weggelaten.
>
> **08-09, punt B: een mutatie die niets rood maakt is een bevinding, geen
> opluchting.** Bij QS8-356 bleef de vroege `return new` voor de eigen rij van
> de beheerder groen onder mutatie. 📏 Niet omdat die regel overbodig was, maar
> omdat níets toetste wat hij doorlaat: een beheerder die zijn eigen
> beheerderschap opgeeft terwijl er een tweede is — wat `last_admin` juist
> toestaat. Er staat nu een must-allow op, en de mutatie geeft 1 rood.
>
> ⚠️ **En één ijking was zelf een valse groene.** De eerste ronde bij QS8-351 gaf
> zes keer "0 rood". Het script draaide vanuit een map waar het testpad niet
> bestond; de grep op `N failed` vond niets en de shell-default drukte
> `0 failed` af. **Een lege grep leest identiek aan een groene run.** Druk de
> hele `Tests …`-regel af en meld `GEEN RUN` als die ontbreekt.
>
> **08-09, punt C: "geen aanroeper in `src/` en `app/`" is niet hetzelfde als
> "geen doel".** Bij QS8-351 stond `group_members` UPDATE op de intreklijst —
> elke schrijver definer, de client roept het niet aan, tekstboekgeval. 📏 Die
> revoke maakte **21 bestaande tests in zeven bestanden rood**, en alleen die
> ene grant teruggeven maakte alle 100 weer groen. 0102 en 0187 zijn juist vóór
> dat pad gebouwd, en de audittrigger schrijft een spoor "ook bij een uitzetting
> buiten de RPC om". **De meting keek naar de clienthelft van een systeem waarvan
> de andere helft in de database zit.** Vraag per rij: is er een trigger, guard
> of policy die dit pad politieert? Een grep met `pg_get_functiondef()` op de
> tabelnaam is de goedkoopste tegenvraag.
>
> **08-09, punt D: het migratienummer botste twee keer op één dag, en de tweede
> keer ving CI het.** Bij QS8-351 nam QS8-353 `0196`, bij QS8-356 nam QS8-354
> `0198`. Beide keren hernummerd, en de tweede keer liet `migratie:hernummer`
> **38 kale verwijzingen** staan — met twee migraties op hetzelfde nummer kán hij
> niet zien welke bij welke hoort. ⚠️ **Die lees je stuk voor stuk.** Het script
> print ze mét context; alles over `cycle_start_date` was van hen, alles over de
> beheerderstak van mij. Een blinde `sed` had daar de dossierrij van een ánder
> issue overschreven.
>
> **08-09, punt E: mijn eigen meting was een keer het artefact.**
> `npx vitest run <bestand> -t "spoor"` slaat de tests over die de fixture
> opbouwen. Ik las nul rijen waar er in een volle run één stond, en was daar
> bijna een conclusie op gaan bouwen. **Een filter dat de opzet overslaat, meet
> iets anders dan de suite.** Draai het hele bestand voordat je een getal
> gelooft.
>
> **07-09, punt C (QS8-315): "het blijft binnen systeem X" is een bewering over
> een route, en een route lees je na.** Ik repareerde drie plekken die de rúwe
> Postgres-melding naar Sentry stuurden, en schreef in het beslisdocument dat de
> `Response`-body de melding wél mocht dragen *"want die verlaat Supabase niet"*.
> De security-review noemde dat blokkerend, en terecht: `rollover.yml:67` doet
> `cat` op die body **vóór** de statuscontrole, en `curl` geeft exitcode 0 op een
> 500. Elke mislukte uurrun drukt hem dus af in het GitHub Actions-runlog — en
> 📏 de GitHub-API geeft voor deze repo `visibility: public`, dus dat log is
> wereldleesbaar. ⚠️ **Er lekte niets** (het zijn `select`-fouten op `profiles`,
> en een SELECT vuurt geen triggers) — **het gevaar zat in de premisse**: een
> beslisdocument dat vastlegt dat een pad veilig is, is wat de volgende auteur
> leest voordat hij er wél iets gevaarlijks bij zet. Eén `grep` op de aanroeper
> was genoeg geweest. **Schrijf nooit "dit blijft binnen X" zonder de aanroeper
> te hebben opengeslagen.**
>
> **07-09, punt D (QS8-315): een mutatie die niets rood maakt, is een bevinding —
> en de val zit in wélk pad je geval neemt.** Zes grendels, zes mutaties, vijf
> rood. De zesde — de lookbehind van `AANROEPEN` — bleef groen, want mijn
> ijkgeval was `log.meld(fout)`, en `meld(fout)` geeft een object door en wordt
> sowieso niet gemeld. Het geval werd dus door een éérdere grendel afgevangen en
> bewaakte niets van wat het beloofde. ⚠️ Dat staat als regel al in CLAUDE.md;
> dit is hoe het er in het echt uitziet. **Vraag bij elk ijkgeval: kan dit langs
> een andere grendel groen blijven?** Idem de tegenkant: bij een controle die
> uitgezet kan worden is *te veel melden* net zo goed een defect, dus mutéér ook
> de smalheid (`FOUTOBJECT` matcht élke identifier → moet rood worden).
>
> ⚠️ **En een dossierrij is een momentopname, geen inventaris.** De rij van 04-09
> telde twee plekken in één functie en noemde er één verkeerd; nagemeten waren
> het er drie, in twee functies. Zelfde vorm als QS8-206 (twee geteld, elf
> gevonden). **Wie een rij afwerkt, telt opnieuw — met een instrument, niet met
> zijn ogen.** Mijn éérste instrument telde er trouwens ook maar twee: de regex
> `\$\{[^}]*\.message[^}]*\}` struikelt over `${(x as { message: string }).message}`.
>
> **07-09, punt A: twee nummers voor één defect, en de claim ving dat niet.**
> `npm run claim` matcht op **issuenummer**, en dat werkt tegen twee sessies die
> hetzelfde issue pakken. QS8-303 en QS8-304 waren twee verschillende nummers
> voor dezelfde bug — `order by created_at` over twee rijen uit één transactie —
> dus beide claims slaagden en er is twee keer aan gebouwd. ⚠️ **De rem tegen
> dít geval is niet technisch**: lees vóór je begint de recent gesloten issues
> en de open PR's op wat ze *beschrijven*, niet op welk nummer ze dragen.
> Hun reparatie was bovendien beter dan de mijne (0176, een `seq`-kolom in
> plaats van een eerlijker assertie), en ze vonden wat ik gemist had: de app
> sorteerde net zo. **Bij een botsing verlies je niet automatisch — maar lees
> hun werk vóór je het jouwe verdedigt.**
>
> **07-09, punt B: een poortrun op de achtergrond meet de wérkboom.** Ik liet
> tien ijkingsruns draaien en wisselde ondertussen van branch; vanaf run 4 mat
> de poort een branch zónder de reparatie die hij zou bevestigen, en niets in de
> uitvoer zei dat. ⚠️ **Draai je een poort op de achtergrond, print dan de
> branchnaam in elke regel** — en wissel niet van branch zolang hij loopt. Een
> meting die niet zegt wát hij gemeten heeft, is niet na te rekenen.
>
> **07-09, punt E: een migratienummer kan botsen tússen de laatste groene CI en
> de merge, en geen enkele grendel kan dat zien.** Mijn 0182 was met
> `migratie:hernummer` op een vrij nummer gezet en CI was groen; daarna landde
> een ándere PR een eigen 0182, en mijn merge maakte er twee. Git ziet geen
> conflict — het zijn twee verschillende bestandsnamen in dezelfde map.
> ⚠️ **Alle drie de bestaande grendels draaien op de bránch en de botsing
> ontstaat pas bij de tweede merge.** Kijk dus vlak vóór het mergen nog een keer
> of jouw nummer nog vrij is. Wie als tweede merget, hernummert. Staat als
> QS8-318, met vier richtingen waarvan er één een repository-instelling is.
>
> **07-09, punt F: een mutatie die groen blijft omdat je bewerking het bestand
> nooit raakte, leest als een geslaagde ijking.** Ik draaide een ijking waarvan
> de `sed` niets veranderde; de test bleef groen en ik schreef bijna op dat die
> grendel niets bewaakte. ⚠️ **Grep na élke mutatie of hij er stáát vóór je de
> uitslag gelooft.** Dit is punt III van 06-09 in een andere vermomming — daar
> faalde de ópzet stil, hier de bewerking zelf.
>
> ⚠️ **De tegenhanger kwam dezelfde dag langs en is leerzamer:** een nieuwe test
> was rood *om de verkeerde reden*, en dat heeft hem gered. Ik zette
> `chat_messages.created_at` terug met `adminDb()` om een oud bericht te maken,
> en `stamp_chat_message()` draaide dat terug — óók voor `service_role`, want
> een trigger is geen policy. Was hij groen geweest, dan had hij een
> bewerkvenster "bewaakt" dat nooit gesloten was. **Vraag bij een test die
> onverwacht rood is eerst wát er rood is, en pas daarna hoe je hem groen krijgt.**
>
> **07-09, punt G: ik heb geforcedpusht over een commit van de andere sessie.**
> Bij het herstarten van een branch na een merge gebruikte ik
> `--force-with-lease`, en die accepteerde het omdat mijn remote-tracking-ref
> hun commit al gezien had. 📏 Nagemeten viel het mee — de bomen waren identiek
> en hun werk zat al in `main` — maar CLAUDE.md verbiedt dit en de meting was
> geluk, geen zorgvuldigheid. ⚠️ **Herstart een branch na een merge met een
> nieuwe naam, of fetch en kijk wíé er op staat vóór je forceert.**
>
> **06-09, punt 0 — doe dit vóór alles: `npm run claim -- <branchnaam van
> Linear>`.** Dat fetcht, kijkt of het issuenummer al ergens op de remote staat,
> en zet anders een lege claim-commit neer. Vindt hij een botsing, bouw dat issue
> dan niet. Sinds QS8-294, en de aanleiding staat in punt I hieronder.
>
> ⚠️ **Het issue op In Progress zetten is géén claim gebleken** — dat is
> geprobeerd en het hielp niet. Doe het wel, maar vertrouw er niet op.
>
> ⚠️⚠️ **13-09 (QS8-449): de claim leest nu twéé bronnen, en een lege
> branchlijst is géén bewijs dat een issue nog niet gebouwd is.** De branchlijst
> antwoordt op *"zit hier iemand"*; ze werd gelezen als antwoord op *"is dit al
> gebouwd"*. 📏 Van QS8-437 en QS8-438 was de branch na de merge opgeruimd, en
> toen gaf de claim allebei vrij — twee issues die de dag ervoor af en gemerged
> waren. **Hoe netter er opgeruimd wordt, hoe vaker dat gebeurde.**
>
> Er komt nu een tweede melding uit, en die is een ándere dan "bezet":
>
> ```
> ✗ claim: er is al werk voor QS8-nnn op main geland.
>     Merge pull request #nnn — <titel> (QS8-nnn)
> ```
>
> **Er is dan nog niets gepusht** — dat is het hele punt, want een claim-commit
> krijg je vanuit een cloudsessie niet meer weg (QS8-240). Lees het issue én zijn
> reacties: staat daar "af en gemerged", dan is het klaar en zet je het op Done.
> Is er een echt vervolg — dat bestaat, zie QS8-216, QS8-243 en QS8-433 — dan
> claim je met `--vervolg`, en dat belandt in de claim-commit.
>
> ⚠️ De rem tegen "bezet" (een branch die er staat) weigert nog steeds hard. Het
> verschil in gewicht is het besluit; het staat in
> `docs/decisions/2026-09-13-een-opgeruimde-branch-is-geen-vrij-issue.md`.
>
> ⚠️ **24-09 (QS8-611): de titel van een PR noemt het issue niet altijd.** Toen
> zag de claim de landing niet en gaf hij QS8-606 opnieuw vrij. Hij herkent de
> landing nu ook aan de claim-commit die de merge meenam; de melding toont dan
> die regel (`claim: QS8-nnn — bezet sinds …`) in plaats van de merge. De meting
> staat in `CLAUDE.md` bij *Versiebeheer*. **Zet het issuenummer toch in je
> PR-titel** — bij een squash is de titel het enige wat overblijft.
>
> **06-09, punt I: ik heb drie keer een issue gebouwd dat de andere sessie al
> gebouwd hád** (QS8-287, QS8-286, QS8-214), **en bij de laatste wezen alle
> signalen die ik had het aan voordat ik begon.** QS8-287 stond op *In
> Progress*, er lag een branch mét migratie 0165, en er lag een PR. Ik zag PR
> #224 pas toen mijn eigen werk al af was — en las hem toen als *mijn* PR,
> omdat het issuenummer klopte. Het was een ándere branch met een ándere 0165.
> ⚠️ **De rem die werkt is niet "kijk of het issue op Backlog staat" en ook niet
> "zet hem op In Progress" — het is de claim uit punt 0.** Punt I van 05-09 zei
> dit al voor de status; dit is dezelfde les twee stappen verder. Twee dingen die
> daarbij horen: **een PR met jouw issuenummer erin is niet automatisch jouw PR**
> (kijk naar de branchnaam — bij QS8-287 stonden er twee slugs voor één issue),
> en **een botsing is geen reden om je werk weg te gooien**: kijk wat er in de
> ander zijn versie ontbreekt en maak daar een vervolgissue van. Zo zijn QS8-290
> en de opmerking bij QS8-214 ontstaan.
>
> ⚠️ Wat daar wél uit kwam en de moeite waard was: een tweede review op hún
> werk. #224 loste het gat correct op en liet op drie plekken de oude
> rechtvaardiging staan, waaronder het beslisdocument dat de ingetrokken grant
> nog verdedigde. Dat is QS8-290 geworden. **Dubbel werk is niet altijd nul
> waarde — maar reken er niet op.**
>
> **06-09, punt II: een oppervlak is niet alleen een tabel, maar ook wat een
> functie teruggeeft (QS8-287).** `verdien_badges(p_user_id)` was definer,
> uitvoerbaar door `authenticated` voor een wíllekeurig id, en gaf terug hoevéél
> badges hij toekende. De tábel bleef dicht — `badges_select` is eigenaar-only —
> en het getal vertelde het toch. In `badges.test.ts` stond een test die dat gat
> vastlegde als bedóeld gedrag, met een kop die uitlegde waarom het veilig was.
> ⚠️ **Vraag bij elke definer-functie: wat leert de aanroeper uit de
> retourwaarde, los van wat hij mag lézen?** Er staan er nog zeven van die vorm;
> dat is QS8-289, en `uitnodigingscode_bewaking()` daaruit vertelt iedereen die
> is ingelogd hoe je uitnodigingscodes zijn opgebouwd.
>
> **06-09, punt III: een mutatie waarvan de ópzet stil faalt, leest als een
> geslaagde ijking van het tegendeel.** Bij QS8-290 plantte ik een badge om te
> toetsen of een nieuwe assertie bijt; de insert gebruikte `badge_key` in plaats
> van `badge`, gaf een fout die ik niet las, en de test bleef groen. Dat zag er
> exact uit als "die assertie bewaakt niets" — het omgekeerde van wat er aan de
> hand was. ⚠️ **Laat een mutatie hard falen als zijn eigen opzet mislukt**
> (`if (error) throw`), anders ijk je de mutatie en niet de grendel. Dit is de
> tegenhanger van de regel die al in CLAUDE.md staat over ijken per grendel.
>
> **06-09, punt IV: een *"wordt zwaarder als"* zonder meter meet niets, en dat
> is nu aantoonbaar.** De dossierrij over de tabelblinde schrijverstoets telde op
> 27-08 **veertien** gedeelde CHECK-waarden en sloot af met *"wordt zwaarder als
> er een vijftiende bijkomt"*. 📏 Op 06-09 waren het er **zesentwintig** — niet
> één erbij maar twaalf, vrijwel allemaal in één keer met migratie 0142, en
> niemand had het gemerkt. ⚠️ **Zo'n zin is een aantekening en geen grendel.**
> Zet er een meter op zodra de voorwaarde te tellen valt; kan dat niet, schrijf
> dan op waaróm niet. QS8-175 heeft er voor dit geval een register met een
> drievoudige ratel van gemaakt.
>
> **06-09, punt V: twee grendels waarvan er één ongetoetst is, is er één te
> veel.** Bij QS8-302 bestond de reparatie uit een regelanker én "neem de laatste
> treffer". Elk van de twee alleen dekte al alle gevallen die ik geschreven had,
> dus geen van beide werd rood onder zijn eigen mutatie — twee mechanismen, nul
> bewijs. ⚠️ **Merk je dat een mutatie niets rood maakt, dan is dat geen
> geruststelling maar een bevinding:** je hebt code zonder geval, en dan is hij
> óf overbodig óf onbewaakt. Beide antwoorden zijn goed; hem laten staan zonder
> te kiezen is dat niet.
>
> **05-09, punt I: er werkt een tweede sessie in deze repo, en dat is twee keer
> dubbel werk geweest.** Bij QS8-270 lag er al een PR (#198 tegen mijn #199); bij
> QS8-269 stond ik op het punt hetzelfde te bouwen. **Beide keren stond het issue
> op Backlog terwijl er al een branch mét migratie lag** — de andere sessie
> verzet de status niet. ⚠️ **`git branch -r` is dus niet genoeg als je hem één
> keer aan het begin draait:** bij QS8-269 kende `git branch -r` de branch twintig
> minuten eerder nog niet, en alleen `npm run migratie:nieuw` zag hem, omdat die
> sinds QS8-247 zelf fetcht. **Zet een issue op In Progress vóórdat je begint** —
> dat is de enige rem die vooraf werkt — en fetch opnieuw vlak voordat je een
> migratienummer trekt.
>
> **05-09, punt II: `main` is één dag per week rood geweest, en niemand die het
> zag (QS8-276, #206).** De venstertest van De Ketting telde schakels in
> `chain_links` zonder filter op `user_id`, en `huddle_day` staat op zondag — dus
> op zaterdag ís `f.periodStart` gelijk aan `vandaag - 6` en telde hij de schakels
> van twee eerdere tests in hetzelfde bestand mee. Zes van de zeven dagen groen,
> en op die zesde mat hij iets anders dan hij beweerde. ⚠️ Op diezelfde dag
> botste ook de insert met `chain_links_one_per_period` en werd die uitkomst niet
> gelezen. **Vraag bij elke test die in een gedeelde tabel telt: schrijft een
> ándere test daar ook in, en op welke dag vallen die data samen?**
>
> **05-09, punt III: een migratienummer botste voor de vierde keer, en het
> gereedschap dat dat opruimt schreef het verkeerde bestand bij (QS8-277, #207).**
> `migratie:nieuw` fetchte netjes; de migratie van de andere sessie was op dat
> moment alleen nog niet gepusht. ⚠️ Bij het hernummeren schreef
> `migratie:hernummer` de kopregel van de búúrmigratie bij, plus twee regels in
> `ENGINEER-REVIEW.md` die bij hún issue hoorden — en het script *wist* dat het
> nummer gedeeld was en drukte er alleen een waarschuwing over. Sinds #207 wordt
> een kaal nummer bij een botsing **gemeld en niet geraden**; alleen een volledige
> migratienaam is bewijs. **Draai na élke hernummering `git diff` en kijk of er
> een bestand bij zit dat niet van jou is.**
>
> **04-09, punt I: `main` stond elke nacht twee uur rood, en de test had gelijk
> noch ongelijk — hij keek naar de verkeerde klok (QS8-267, #192).** Tussen 22:00
> en 24:00 UTC vielen twee RLS-tests om. Geen lek: `group_overview()` en de policy
> `chain_links_select` deden precies wat ze beloven. De tests rekenden hun datums
> in UTC uit en legden ze naast een grendel die op de **groepsklok** staat
> (`groepsdatum()`, en dus `groups.tz` — standaard Europe/Amsterdam, in september
> UTC+2). ⚠️ **De twee uur zijn niet het dure deel; de tweeëntwintig zijn dat.**
> Zolang twee klokken hetzelfde antwoord geven, kan een test die in UTC rekent de
> UTC-implementatie niet van de groepsklok-implementatie onderscheiden — hij was
> twee uur per dag ten onrechte rood en tweeëntwintig uur per dag blind. Het
> commentaar bij de epic8-test bewéérde zelfs dat de policy `current_date`
> gebruikt; een latere migratie had die grens verplaatst en de test bleef groen.
> **Vraag bij elke tijdgebonden test: op wélke klok staat de grendel die ik
> toets?** Er zijn er hier drie — UTC, groepsklok, gebruikersklok.
>
> **04-09, punt II: vijf controles meldden "geen database" terwijl de database er
> gewoon stond (QS8-268, geland).** `definers`, `klokgrens`, `kolomrechten`, `pin`
> en `zichtbaarheid` roepen `psql` aan zónder `-U`, dus die valt terug op de
> OS-gebruiker — hier `root`, waar geen databaserol voor bestaat. De poort telde
> ze bij de vier die écht productiesleutels vragen en meldde *"9 controle(s)
> zonder database"*. ✅ **Gerepareerd op 04-09**: `psqlArgumenten()` in
> `scripts/psql.mjs` noemt de gebruiker, en `PGUSER` hoef je niet meer te zetten.
> De poort telt er nu vier — nagemeten zónder die env-var. Wat de regels zijn
> geworden staat in `CLAUDE.md` bij de commando's, de redenering in
> `docs/decisions/2026-09-04-geen-database-was-de-verkeerde-reden.md`.
>
>
> **04-09, punt III: migratie 0154 is geland (#191, QS8-197) en dáármee is
> QS8-174 vrij.** Dit is het belangrijkste punt van vandaag, want het heft de
> blokkade op die twee sessies lang alles met een migratie tegenhield.
> Nagemeten ná de merge: `npm run migraties:controle` meldt **157 migraties,
> aaneengesloten**, en geen branch draagt nog een nummer dat de map mist. ⚠️ **De
> waarschuwing hieronder over 0154 is dus geschiedenis en geen stand meer** — hij
> blijft staan omdat de vórm terugkomt, niet omdat dit geval nog speelt. **Kijk
> alsnog altijd zelf** (`git branch -r`, en de controle noemt de branchnaam):
> hetzelfde is deze week drie keer gebeurd.
>
> ⚠️ **Wat QS8-174 nu nog nodig heeft is niet meer de branch maar de database:**
> de migratie op productie toepassen en daarna `npm run types:db`, want
> `database.types.ts` wordt gegenereerd en kent de nieuwe RPC anders niet. De
> volledige, lokaal geverifieerde SQL staat in het issue — herhaal het
> ontwerpwerk niet.
>
> **03-09, punt 0: van de acht is er nog één níét af.**
>
> 1. **QS8-192 was overgeslagen en is op 04-09 alsnog gebouwd.** Niet geblokkeerd,
>    niet afgewogen: de batch liep van QS8-213 naar QS8-208 naar QS8-221 en zo
>    verder, en dit issue viel er tussenuit zonder dat iemand het merkte. ⚠️ **De
>    les zit in hoe het niet opviel** en die blijft staan ook nu het issue af is:
>    de eindrapportage van die sessie telde "zeven van de acht geland" terwijl het
>    er zes waren. Tel af tegen de lijst, niet op vanuit je werk.
>    ⚠️ **En de bevinding zelf droeg een tweede les:** de reden om hem te laten
>    liggen — "expo-router exporteert geen `usePreventRemove`" — was in één
>    `package.json` na te meten en klopte al acht dagen niet meer. Een *"Wordt
>    zwaarder als"* die op een controleerbaar feit staat, meet je na bij élke
>    aanraking. Zie `docs/decisions/2026-09-04-de-terugknop-van-de-browser.md`.
> 2. **QS8-174 lag op twee blokkades en er is er op 04-09 één weggevallen.** De
>    ontworpen en lokaal geverifieerde SQL staat vóluit in dat issue; herhaal het
>    ontwerpwerk niet. Zie punt III hierboven voor wat er nog rest, en punt B
>    hieronder voor het ontwerp.
>
> **03-09, punt A: drie keer bewaakte een test de plek in plaats van de belofte,
> en alle drie zijn ze door een review gevonden en niet door de suite.**
>
> - Bij QS8-213 bewaakte een belofte-test de **naam** van een helper.
>   `herinneringStandaard({ onboarded_at: null })` bleef groen en zou de
>   dagelijkse herinnering van élke bestaande gebruiker terugzetten op 20:00 —
>   precies de belofte waar die helper voor bestaat.
> - Bij QS8-202 stond er `.toContain('punt')` onder een zin die het tegendeel van
>   domeinregel 10 beweerde. Beide lezingen bevatten dat woord.
> - Bij QS8-202 greep een groepsgrendel naar `<Weekpas` in zes bestandsnamen,
>   terwijl dat component in geen enkel scherm rechtstreeks staat: `DoelStandKaart`
>   rendert hem. Wie die kaart op een groepsscherm hergebruikt, lekt een weekpas
>   en de grendel blijft groen.
>
> ⚠️ **De ijking ving geen van drieën, en de reden is dezelfde.** Elke mutatie
> ging door een grendel die er al lag: de naamlijst, het woord, de bestandsnaam.
> `CLAUDE.md` waarschuwt hiervoor bij regel 18 — *breek de grendel die de ijking
> nóemt* — en dit is drie keer op één dag de praktijk ervan.
>
> **03-09, punt B: een feature kan af zijn, getest zijn en niets doen omdat twee
> jobs drie uur uit elkaar staan.** QS8-202 liet het weekoverzicht vragen of er
> een weekpas verbruikt was. Dat overzicht valt om het herinneringsuur (standaard
> 9:00); de rollover schrijft een gemiste week pas áf ná de coulanceperiode van
> twaalf uur. Het antwoord was dus altijd nee — voor iedereen die nooit een
> herinneringstijd instelde, en dat is de standaard, want `reminder_time` heeft
> geen kolomstandaard. En de ontdubbeling op `(user_id, kind, local_date)` liet
> die dag geen tweede melding meer toe.
>
> ⚠️ Elk schakeltje af, de keten onderbroken: regel 18 vraag 5, maar dan over
> **tijd** in plaats van over een ontbrekende knop. Geen van de belofte-tests
> raakte de klok. De grendel meet nu met de échte `closableUserCycle()` of de week
> op het gekozen uur al afgeschreven ís, in plaats van erover te redeneren.
>
> **03-09, punt C: leid de lijst van een controle af uit een aanroep, niet uit
> bestandsnamen.** De belofte-test van QS8-208 haalt zijn schermen op uit wie
> `fetchJob()` aanroept, en vond daardoor meteen een derde scherm dat niet in het
> issue stond (`app/doel/plan.tsx`) — dat wachtte net zo lang op een AI-job en
> toonde één regel tekst. Een lijst met twee bestandsnamen erin had dat per
> definitie niet gezien. Dezelfde beweging staat sinds deze sessie ook in de
> groepsgrendel van QS8-202, die zijn schermen uit `app/groep/` leest.
>
> **02-09, punt 0: productie is bijgetrokken, in twee rondes.** Eerst `0139` t/m
> `0146` (de acht van QS8-243), daarna `0147` t/m `0149` toen die landden. Allebei
> per catalogus nagemeten. ⚠️ **Ga niet uit van het nummer dat hier staat** — het
> verschoof die dag drie keer, en de map loopt vooruit zodra er een PR landt.
> Hoe dat toepassen ging en waarom een bouwsessie dat wél kan, staat bij "Waar te
> beginnen" punt 0.
> ⚠️ En één ding dat daar hoort te staan: **er is geen `pg_dump` gemaakt**, want
> de container heeft geen `SUPABASE_DB_URL`. Dat is een afwijking van onwrikbare
> regel 20 en geen detail.
>
> **02-09, punt A: een reparatie is twee keer omvergehaald door de review, en
> allebei de keren terecht.** QS8-186 sloot zeven routes waarlangs een gebruiker
> zichzélf een goedgekeurde week met punten kon geven. De eerste versie leunde op
> de koppel**toestand** en werd omvergehaald; de tweede leunde op de **handeling**
> en was te breed — een beheerder die een onverwant lid eruit zette, sloot
> daarmee de auto-goedkeuring voor een verlies dat later en buiten zijn schuld
> kwam. **En de derde bevinding was van mijzelf:** mijn ijking bewees dát er een
> venster van zeven dagen was, niet hoe **breed**. `- interval '7 days'`
> vervangen door `'1 second'` liet alle 23 tests groen.
>
> ⚠️ **Dat laatste is de les om mee te nemen.** Een mutatie die een grendel
> hélemaal weghaalt, bewijst alleen dat de grendel bestáát. Wil je een getál
> bewaken, dan moet er een geval aan weerszijden van dat getal staan.
>
> **02-09, punt B: twee dingen liggen nu bij Quinten.**
>
> 1. **De afkoeling van zeven dagen is geen slot.** Wie zijn doel ontkoppelt en
>    daarna een week niets doet, valt terug op het gedrag van 0135: elke volgende
>    week keurt weer automatisch goed, met volle punten en zonder buddy. Dat is
>    bewust ontwerp — wie maanden solo werkt ís een solo-gebruiker — maar het is
>    ook de prijs van het weglopen bij domeinregel 3, en die prijs is zeven dagen.
>    Te goedkoop? Dan is de knop een puntenmodelbesluit (domeinregel 10) en geen
>    bug. Staat als open rij in `docs/ENGINEER-REVIEW.md` en als comment op
>    QS8-186.
> 2. **QS8-264: `guard_group_update()` heeft nog nooit gesloten.** Hij beslist op
>    `current_user` terwijl hij zelf `SECURITY DEFINER` is, dus dat is binnenin
>    altijd `postgres`. Er lekt vandaag niets — de kolomgrants houden het tegen —
>    maar drie plekken in het project claimen twee grendels waar er één is, en de
>    agendarij van 16-08 staat ten onrechte op *opgelost*. Gemeten met een
>    tijdelijke kolomgrant in een teruggedraaide transactie.
>
> ⚠️ **QS8-262 is niet af.** Ronde 1 deed de twintig altijd-`false` helften; de
> vier leespolicies van domeinregel 7 en de schrijfkant van `profiles`,
> `weekly_plan_steps` en `goal_interviews` staan nog open. Zie de comment op dat
> issue voor wat er precies over is.
>
> **02-09, punt C: de tokenaudit is geland — QS8-265, PR #156 en #158.**
> `CLAUDE.md` is een kwart korter zonder dat er één regel uit is: de uitgeschreven
> geschiedenis staat nu in
> `docs/decisions/2026-09-02-de-geschiedenis-achter-de-grondwet.md`. Wat er verder
> veranderde aan hoe hier gewerkt wordt — subagents, MCP-servers, `/verder` —
> staat in `docs/WERKVOORRAAD.md` §2.
>
> ⚠️ **Eén ding daaruit verandert je gedrag en staat als werkafspraak 8 hieronder:
> `CLAUDE.md` hoef je niet in te lezen, je hebt hem al.** Dat geldt voor jou én
> voor elke subagent die je start.
>
> **3. De Todo-kolom is smaller dan hij lijkt, en de backlog juist niet.** Elk
> issue dat op Todo staat draagt `wacht-op-Quinten`: de Edge Functions deployen,
> de webbundel, twee dashboardschakelaars, de schermen doorlopen.
> ⚠️ **De migraties stonden in dat rijtje en horen er niet meer in.** Op 02-09
> bleek een bouwsessie ze wél te kunnen toepassen — niet met `psql` of
> `npm run db:push`, maar via de Supabase-MCP, die onder een eigen token draait.
> Zie punt 0 hieronder voor de werkwijze en de valkuilen. Wat overblijft vraagt
> nog steeds Quintens machine, en dat is echt zo.
>
> ⚠️ **Trek daaruit níét de conclusie dat er niets te bouwen is.** Dat is precies
> de fout die dit document op 30-08 al eens maakte ("de voorraad is leeg, begin in
> het reviewdossier") terwijl er een Doelcoach lag die vanaf het web niet aan te
> roepen was. **In de backlog staat volop werk**, waaronder een epic die op
> 01-09 is aangemaakt — zie "Waar te beginnen" punt 0.
>
> **Twee dingen die de stand van dit project veranderen, en ze wijzen dezelfde
> kant op.**
>
> **1. Op 30-08 is de app voor het eerst door een mens doorlopen.** Tot die dag
> zeiden deze documenten dat Fase 1 af was en dat alles op Quintens hand wachtte.
> Die stand kwam uit de code en uit de documenten — niemand had de app gebruikt.
> De doorloop leverde **veertien issues** op, waarvan vier op Urgent.
>
> ⚠️ Dat is geen pech maar een leemte in hoe hier gemeten wordt. De vorige regel
> hierboven zei dat de `phase:v2`-voorraad leeg was en dat je in het
> reviewdossier moest beginnen. Er lag ondertussen een Doelcoach die vanaf het
> web niet aan te roepen was en een app waarin geen enkel scherm buiten de
> tabbladen te verlaten was. **Zeven review-agents over 99.500 regels vonden dat
> geen van allen; één mens die de app tien minuten gebruikte, vond het meteen.**
>
> **2. Op 31-08 bleek dat twee van de grendels zélf niet maten.** Een
> beveiligingsdoorlichting vond drie echte gaten, en op weg daarnaartoe twee
> dingen die veel erger waren dan de gaten:
>
> - **De poort telde ongemeten controles als groen** (QS8-239). `draai()` gebruikte
>   `execFileSync`, en die geeft bij exitcode 0 alleen stdout terug — dus de
>   `OVERGESLAGEN` van `functies:controle` en `register:controle`, die naar stderr
>   gaat, werd weggegooid. In élke lokale poortrun zonder `.env` stonden die twee
>   op ✓ terwijl ze niets maten. De drieverdeling stond er, was getest, en kwam
>   voor de twee gevallen waarvoor hij geschréven is nooit aan.
> - **`main` kon het schema van productie niet opbouwen** (QS8-237). Vijf
>   migraties draaiden op productie terwijl hun bestanden op een branch zonder PR
>   stonden. De RLS-suite op `main` draaide dus tegen een schema zónder 0128 — de
>   migratie die het lek dichtzette waarbij een uitnodigingslink de `auth.uid()`
>   van acht leden meestuurde.
>
> ⚠️ **Allebei waren onzichtbaar omdat de controle die ze moest vinden zelf een
> blinde vlek had.** Lees de twee nieuwe valkuilen onderaan die sectie vóór je
> een controle vertrouwt die je niet met de hand rood hebt gekregen.

## Werk je als tweede sessie parallel? Plak dán dit, en niet de prompt hieronder

De prompt onder de streep is voor de sessie die de werkvoorraad in volgorde
afwerkt. Draait die al, en wil je er een tweede naast zetten, gebruik dan het
blok hieronder: het gaat uit van twee sessies en zet de claim vooraan.

⚠️ **Lokaal maakt `npm run claim` een eigen worktree in `<repo>-werk/qs8-<n>`** en laat de
map waar je staat met rust (sinds 19-11-2026, QS8-717); zie `docs/PROMPT-SESSIE.md` §1.

⚠️ **De bezet-lijst erin is een momentopname en de claim is de echte rem.**
Ververs hem vóór je hem plakt met `git ls-remote --heads origin`. Hij staat er
alleen omdat een sessie die meteen een bezet issue kiest, dat anders pas merkt
ná het lezen van het issue.

⚠️ **Achterhaald sinds 05-11-2026 — daarom staat de lijst niet meer in het blok.** De
momentopname van 07-09 noemde QS8-122, QS8-252, QS8-261, QS8-270, QS8-284, QS8-287,
QS8-295, QS8-296 en QS8-324 als bezet. 📏 Nagemeten in Linear: alle negen staan op Done,
tussen 24-08 en 09-09. Wie het blok ongewijzigd plakte, zei tegen een sessie dat negen
afgeronde issues bezet waren.

Ook een ververste lijst vraagt een tweede blik: een branch op de remote betekent *hier zit
iemand nu*, behalve als hij niet weg kan.
📏 Van zeven van die negen issues staat de branch er nog, acht in totaal (`quintenstrijdonk/qs8-122-…`,
`qs8-261-…` twee keer, `qs8-270-…`, `qs8-284-…`, `qs8-287-…`, `qs8-296-claim` en
`claude/qs8-252-besluiten-a53-a56`), omdat een cloudsessie geen branches kan verwijderen
(QS8-240). Lees de status in Linear erbij, en
laat `npm run claim` de beslissing nemen: hij leest sinds QS8-449 en QS8-620 ook de gelande
PR's en de claim-commits (`CLAUDE.md`, *Versiebeheer*).

```text
Je werkt aan GoalBuddies (/home/user/GoalBuddies). Lees eerst CLAUDE.md en
docs/WERKVOORRAAD.md sectie 0 — die twee zijn de grondwet en de stand.

Er draait een TWEEDE sessie in deze backlog. Werk daarom strikt zo, per issue,
en niet anders:

1. CLAIM EERST, BOUW DAARNA.
   npm run claim -- <de branchnaam die Linear voorstelt>
   Weigert hij, dan bouw je dat issue NIET. Ontbreekt er iets aan het werk van
   de ander, dan is dat een vervolgissue en geen tweede branch op hetzelfde
   issue.
2. Kies een issue dat NIET In Progress staat en waarvan geen branch op de
   remote staat. Sla alles met label `wacht-op-Quinten` over.
3. Bouw tegen de acceptatiecriteria. Verbreed de branch niet: vind je onderweg
   iets anders, maak er een Linear-issue van met de meting erin.
4. Tests die de belofte toetsen, niet het onderdeel. Beantwoord de zes vragen
   van onwrikbare regel 18 expliciet, vooral: waar knopen twee correcte
   onderdelen aan elkaar?
5. IJK ELKE GRENDEL APART. Breek de belofte met de hand, per slot, en kijk of
   juist de test rood wordt die hem noemt. Blijft een mutatie groen, dan is dat
   geen uitslag maar een vraag. Controleer met een grep dát je mutatie in het
   bestand staat vóór je de uitslag gelooft.
6. npm run poort — volledig, geen greep eruit. "OVERGESLAGEN" is ongemeten en
   niet groen.
7. Commit in het Nederlands: eerste regel wat er verandert, daarna waaróm.
8. Push, PR, wacht op groene CI, merge MET EEN MERGE-COMMIT (nooit squash).
9. Linear op Done, en vink alleen af wat echt af is.
10. Pas daarna het volgende issue. NOOIT twee branches tegelijk open.

Raakt het issue auth, RLS, punten, goedkeuring, commitments of een nieuw
groepszichtbaar oppervlak: draai de security-reviewer vóór de PR en verifieer
elke bevinding zelf tegen de bestanden. Ze hebben het ook mis.

Loopt een issue vast op iets dat Quintens hand vraagt (een sleutel, een
dashboardinstelling, een betaalde tier): label het `wacht-op-Quinten`, laat het
op Todo staan en ga door. Bouw geen work-around.

BEZET OP DIT MOMENT — NIET ververst. Vul in uit `git ls-remote --heads origin`
(het issuenummer staat in de branchnaam) en uit Linear (In Progress en In Review):

VIJF VALLEN DIE OP 07-09 ECHT ZIJN OPGETREDEN:
- Migratienummers botsen tussen de laatste groene CI en de merge. Begin met
  `npm run migratie:nieuw -- "naam"` en controleer vlak vóór het mergen opnieuw
  of jouw nummer nog vrij is. Wie als tweede merget, hernummert.
- `migraties:controle` meldt botsingen op ándere branches. Dat rood is niet van
  jou; de melding noemt de branchnaam en die naam is het antwoord.
- Force-push nooit over een branch waar een andere sessie aan zat, ook niet met
  --force-with-lease.
- De lokale stack wordt door de container opgeruimd. Herstart met
  `PGHOST=127.0.0.1 PGPASSWORD=postgres npm run rls:stack`. Ziet een meting er
  raar uit, bouw hem dan eerst opnieuw op.
- Meten, niet redeneren. "Niet te breken" is hier een meting en geen conclusie.

DRAAI JE LOKAAL, NIET IN DE CLOUD? (QS8-713, besluit Quinten 18-11-2026)
Dan werk je in een EIGEN worktree en nooit in de hoofdmap; hoe die ontstaat staat in
`docs/PROMPT-SESSIE.md` §1 (`npm run claim` maakt hem zelf) en §12g.
- Begin met `git worktree list` en `git status`. Dat zegt of je map van jou is.
- Staan er ongecommitte wijzigingen die je niet zelf schreef, of staat de map op
  een tak die je niet koos: STOP en meld het. Niet doorwerken, niet terugzetten.
- Kopieer `.env` niet naar een worktree met `RLS_TEST_ALLOW_PROD=1` erin.
Een cloudsessie heeft een eigen container en heeft dit niet nodig.
```

---

Ik bouw verder aan GoalBuddies. De repo staat op
`C:\Users\Quint\.claude\projects\GoalBuddies` — **werk met absolute paden, want de
cwd van de sessie wijst vaak naar een ander project** (DN Projectbegeleiding, de
Status Tracker). Een `git log` in de verkeerde map laat een schone, andere repo
zien en dan lijkt er niets te doen.

⚠️ **Omgevingsafhankelijk, gemarkeerd 05-11-2026.** Dit pad is Quintens eigen machine. Een
cloudsessie begint in `/home/user/GoalBuddies`, zoals het blok hierboven al zegt, en daar
is de cwd wel de repo. De les blijft staan: begin met `pwd` en
`git rev-parse --show-toplevel`; het pad niet.

`CLAUDE.md` staat al in je context en hoeft niet opnieuw ingelezen te worden —
niet door jou en niet door een subagent. Lees `docs/WERKVOORRAAD.md` (sectie 0
geeft de stand in tien regels) en dit bestand. Haal daarna de openstaande issues
op uit het Linear-project GoalBuddies.

⚠️ **Begin bij "Waar te beginnen" punt 00 en niet bij punt 0.** Deze zin zei hier tot
05-11-2026 dat de doorloopbevindingen van 30-08 voorlagen, en die zijn lang geland. Sinds
03-11-2026 is er een tweede spoor, zakelijk gebruik met organisaties en teamdoelen: besloten
en **niet gebouwd**, met als poort QS8-649 (de epic is QS8-650). **Bouw daar niets van
voordat je QS8-649 hebt gelezen.**

⚠️ **Er werkt een parallelle sessie in dezelfde repo, en op 03-09 kostte dat
werk.** **Kijk naar de remote branches vóór je iets oppakt** — `git branch -r` —
en niet alleen naar Linear. Twee dingen die daar die dag uit kwamen:

- ✅ **Opgelost op 04-09, en de vorm blijft het lezen waard.**
  `origin/quintenstrijdonk/qs8-197-apple-en-google-knop` droeg **migratie 0154**
  en was twee sessies lang niet geland. Zolang dat zo is, laat élke nieuwe
  migratie een gat in de nummering en wordt `npm run migraties:controle` rood —
  dus kan de poort niet groen en CI niet slagen. Dat blokkeerde QS8-174 volledig.
  **Wil je een migratie schrijven, kijk dan eerst of er een lager nummer op een
  open branch staat.**

  ⚠️ **En je ziet dit meteen, ook zonder iets te doen.** Op een schone `main`
  stond `npm run migraties:controle` op 03-09 rood met precies deze melding
  (nagemeten met een `git stash`). Ga er dus niet van uit dat je eigen wijziging
  hem brak; de controle meldt de branchnaam, en die naam is het antwoord. Hij
  wordt vanzelf groen zodra die branch landt — en dat is op 04-09 gebeurd met
  #191. Nagemeten: 157 migraties, aaneengesloten.
- `origin/quintenstrijdonk/qs8-266-...` is al opgepakt door een andere sessie.
  QS8-266 is op 03-09 aangemaakt (de vragenlijst na de onboarding is
  onbereikbaar); dat issue is dus niet meer vrij. Het is inmiddels geland (#189).

⚠️ **Op 04-09 gebeurde het nog een keer, en toen goed:** terwijl deze sessie aan
QS8-192 werkte, pakte een tweede sessie QS8-267 op en landde die als #192. Dat
ging zonder botsing omdat de twee elkaars bestanden niet raakten — maar dat was
geluk en geen afspraak. **Nagemeten op 04-09 stond migratie 0154 nog steeds
alleen op `qs8-197-apple-en-google-knop`,** dus de blokkade van QS8-174 staat
onveranderd.

✅ **Achterhaald sinds 04-09-2026, gemarkeerd 05-11-2026:** de ✅-regel een paar alinea's hoger
is de latere stand (#191 landde diezelfde dag), en QS8-174 zelf staat op Done sinds 07-09
(nagemeten in Linear). Deze alinea beschrijft de ochtend van 04-09.

## STAND VAN ZAKEN

⚠️ **Lees dit blok als logboek en niet als stand (gemarkeerd 05-11-2026).** Het is in de
volgorde van schrijven gegroeid: een zin in de tegenwoordige tijd was waar op de datum van
zijn subsectie, of bij de eerste alinea's hieronder op 21 t/m 28-08. Waar dat aantoonbaar niet
meer klopt, staat een **"Achterhaald sinds"** erbij, met de meting. **Dat is niet uitputtend.**
Nagelopen zijn de uitspraken over issues (tegen Linear), over commando's (tegen
`package.json`) en over de branches (tegen `git ls-remote`). De subsecties van 22-09 t/m
24-09 zijn daarna ook gelezen: ze bestaan vrijwel geheel uit lessen en niet uit stand, de
ene stand-uitspraak daarin is gemarkeerd bij 24-09 (de lokale stack), en de ene omgevingsuitspraak
die toetsbaar was (het npm-register is bereikbaar) klopte op 05-11-2026 nog. De stand zelf staat
in `docs/WERKVOORRAAD.md` §0, en bewust alleen daar.

Fase 1 is inhoudelijk af: elke epic staat, 0 t/m 12. EPIC 9 (het commitment
device) is sinds 21-08 af, en EPIC 11 op de aflevering na — zie hieronder.

⚠️ **En sinds 27-08 is Fase 2 begonnen, met Quintens goedkeuring, terwijl Fase 1
nog openstaat.** Dat mag omdat wat er van Fase 1 rest zíjn hand vraagt en geen
code. **Op 28-08 is die opening ook weer dicht:** alle vier de `phase:v2`-issues
die een sessie zelfstandig kon bouwen staan op `main` (QS8-56, QS8-65, QS8-79,
QS8-78). Wat er in de backlog overblijft vraagt Quinten of een dependency.
**Lees "Waar te beginnen" punt 0 vóór je iets doet.** ⚠️ **Achterhaald sinds
05-11-2026:** begin bij punt 00; punt 0 is van 31-08 t/m 09-09.

**De app is live op `goalbuddies.q-projects.tech`** (QS8-99/QS8-100). Deployen is
één commando:

```bash
npm run deploy      # bouwen, .htaccess, secret-scan, source maps naar Sentry, uploaden
npm run deploy:droog  # alleen tonen wat er zóu vertrekken
```

Daarvoor heb je eenmalig `HOSTINGER_API_TOKEN` in `.env` nodig.

⚠️ De secret-scan in die deploy is aantoonbaar werkend: er is met opzet een
service-role-key in `dist/` gezet en de deploy sloeg af met de vindplaats erbij.
**Een controle die nog nooit rood is geweest, is een aanname en geen controle.**

⚠️ **De source maps gaan naar Sentry en nooit naar Hostinger.** Het script haalt
ze na het uploaden uit de bundel en controleert dat er geen enkele achterblijft;
blijft er toch één staan, dan stópt de deploy. Een `.map` naast een publieke
bundel geeft iedereen je volledige broncode. Zonder `SENTRY_AUTH_TOKEN` slaat de
upload zichzelf over en gebeurt er niets ergs — de maps verdwijnen alsnog.

**De hele Sentry-keten staat sinds 26/27-08** (QS8-24, PR #16 t/m #25): de app,
de drie Edge Functions, de PII-schoonmaak en de source maps. 📏 **En sinds
14-09-2026 is hij ook gemeten**: een geforceerde fout in de browser staat in
Sentry met `server_name: app`, `runtime: web`, `globaal.fout`, `production` en
`goalbuddies@0.1.0`. QS8-24 is daarmee Done.

De rollover en de meldingenjob draaien elk uur tegen het echte project.

**QS8-115 is af** (In Review, 24-08): `src/shared/ui`, alle zeven modules én
alle schermen in `app/` lopen via de berichtencatalogus. `npm run tekst:controle`
meldt nul en draait mee in `/audit`. Eén criterium blijft open en dat vraagt een
mens: de app in het Engels doorlopen.

⚠️ **De valkuil die dat opleverde staat in de lijst hieronder** — een
meetinstrument dat groen wordt, is niet klaar met ijken.

⚠️ **Het migratiebereik en de testteller staan in `docs/WERKVOORRAAD.md` §0 en
§2, en bewust alleen daar.** Tot 23-08 stonden ze ook hier, en toen liepen ze
uiteen — vijf keer op één dag. `npm run docs:controle` wordt rood zodra ze weer
op twee plekken staan. Zie QS8-125.

⚠️ **Lees de testteller.** Staat er "skipped" bij `tests/rls/`, dan heb je géén
RLS-dekking gedraaid en zegt groen niets over autorisatie. Zie §3b van de
werkvoorraad.

**Alles staat op `main` en is gepusht.** PR #1 is op 23-08 gemerged als
`bbbd1be`. Dat was de eerste PR van dit project; zie werkafspraak 1, want dat
verandert de werkwijze.

**EPIC 8 is af**, inclusief de twee `phase:v2`-issues (QS8-79 en QS8-78, 27/28-08). QS8-77 (de
dagelijkse nudge) is op 21-08 mee afgerond met EPIC 11 en staat op Done; tot
23-08 zeiden beide overdrachtsdocumenten dat hij nog open stond. De nudge-regel
is compleet en getest — wat ontbreekt is nog steeds een bezorgd bericht, en dat
is QS8-124.

In de ronde van 21-08 afgerond: QS8-106 (de vier datalaagfuncties zonder scherm), QS8-112
(een weekdoel aanmaken kon helemaal niet), QS8-82 (adempauze), QS8-39 (mijlpalen
beheren), QS8-76 (feestelijk moment) en QS8-85 (commitments informeel, met een
test die het bewaakt). A45 is gedicht in migratie 0047.

**Begin hier.** Dit is het zwaarste openstaande punt en het is geen feature.

⚠️ **Achterhaald, en zonder referent (gemarkeerd 05-11-2026):** deze "Begin hier" wijst nergens
meer naar. De alinea's tot en met "Zolang geen van beide rond is" zijn bij eerdere bijwerkingen
uit hun context geraakt: wat met "hem" bedoeld wordt, staat er niet meer. De enige actuele
beginplek is `CLAUDE.md` → `docs/WERKVOORRAAD.md` §0, en onderaan punt 00.

⚠️ **`goals.risk_status` is dichtgezet vóórdat de radar hem ging vullen**
(migratie 0050). De drie risicokolommen wonen nu in `goal_risk`, eigenaar-only.
**Daarmee is A17 teruggedraaid.** Hoeveel verruimingen van domeinregel 7 er nog
zijn en welke, staat in `CLAUDE.md` — daar en nergens anders. Beslisdocument 002
is bijgewerkt.

⚠️ **Wat je ziet is géén melding over rate limiting** maar een fixture die
halverwege omvalt: een paar bestanden rood, de rest "skipped". Dat leest als een
kapotte policy, en je gaat in de verkeerde richting zoeken.

⚠️ **Er zijn twee dingen die hem tegenhouden, één per platform — en geen van
beide is nog een ontbrekende bibliotheek.**

* **Web** — web push is op 23-08 van nul gebouwd en de registratie is er sinds
  **QS8-124**. Wat ontbreekt is het VAPID-sleutelpaar en het bewijs dat er een
  melding aankomt; allebei vragen ze Quintens hand.
* **Native** — er is **geen build uitgerold**. Productie is de webbundel op
  Hostinger, dus daar loopt `Platform.OS === 'web'` en komt `expoPush` niet aan
  bod. Een echt toestel vraagt een Expo-project met FCM- en APNs-sleutels.

⚠️⚠️ **Hier stond bij "Native" dat `expo-notifications` ontbrak, en dat sprak
deze zelfde nota twee secties verderop tegen** (QS8-366). 📏 De bibliotheek staat
in `package.json` (~57.0.13), `expo-bron.ts` gebruikt hem, en `app/_layout.tsx`
plugt hem in. **Q-TODO B4 is af.** Het onderscheid doet ertoe omdat de twee
voorwaarden op verschillende momenten vervallen: een bibliotheek is er zodra
iemand hem toevoegt, een build zodra iemand hem uitrolt.

Zolang geen van beide rond is, blijft `push_tokens` leeg en stuurt de job niets.
📏 Nagemeten op 08-09-2026 tegen productie: nul rijen, op élk platform. De rand
eromheen is voor allebei dezelfde vorm als bij Sentry: er is een
`PushBron`-interface met een standaard die niets doet, en aanzetten is één
`zetPushBron(...)` in `_layout` — geen epic opnieuw bouwen.

Die sleutels zitten in de build, niet in de server; de Edge Function heeft er
niets voor nodig.

* **Eén set fixtures voor de hele run** in plaats van per bestand. Goedkoper,
  raakt `tests/rls/harness.ts`, maar de suites delen dan state — en dat is
  precies wat ze nu niet doen. Kijk goed naar `removeTestUsers()`.
* **Een eigen testproject** met een eigen quotum. Schoner, maar het vraagt een
  tweede Supabase-project en dus een besluit van Quinten over kosten.

Staat als **QS8-116** in Linear, met beide richtingen uitgeschreven. Overleg de
keuze; bouw hem niet zomaar.

---

**De ronde van 22–23-08: de RLS-suite bewijst weer iets.** De suite logde per
gebruiker in en liep daarbij tegen een limiet aan; hij sloeg zichzelf dan over
en was groen zonder iets te bewijzen. De harnas **tekent de gebruikerstokens nu
zelf** (HS256, `SUPABASE_JWT_SECRET`) en logt helemaal niet meer in. Winst:
`tests/rls/jwt.test.ts` draait zonder credentials en dus mee in CI.

Afgerond: QS8-116, QS8-118 (`src/shared/tekst`, codepunten als eenheid),
QS8-120 en QS8-121 (Zod-schema's los van de Supabase-client; daarbij bleken de
CHECK op `commitments.body` te ontbreken en `image_url` server-side ongevalideerd).

⚠️ **De zwaarste vondst: ontkoppelen maakte missen gratis.**
`kan_beoordeeld_worden()` uit 0064 keek of het doel op het moment van boeken aan
een groep hing — en de eigenaar mag `goal_group_links` onvoorwaardelijk
verwijderen én terugzetten, allebei een knop in de app. Ontkoppel op vrijdag,
laat de rollover langsgaan, koppel maandag terug: geen minpunt, elke slechte
week. De score kon alleen nog omhoog, precies wat domeinregel 10 verbiedt.
Migratie **0066** legt het antwoord vast op `weekly_goals.beoordeelbaar` als
grendel die maar één kant op beweegt, plus een tweede trigger die verlagen door
de eigenaar blokkeert. Uitleg in
`docs/decisions/2026-08-23-de-grendel-op-het-minpunt.md`.

⚠️ **Twee dingen uit die ronde zijn níét af:**

* **Web push is aangezet, maar nog nooit aangekomen.** QS8-124 heeft de
  registratie gebouwd: `webpush-registratie.ts`, een knop op het profielscherm en
  de `PushBron` voor web. ⚠️ **Niemand heeft nog een echte melding ontvangen** —
  dat vraagt een browser plus de VAPID-sleutels in `.env`, en dat kan een sessie
  in de cloud niet. Zolang dat bewijs er niet is, is EPIC 11 niet af. QS8-117
  (iOS) wacht hierop.
* ✅ **De migratiebestanden bouwen het schema wél op** — QS8-122 is op 24-08 af.
  `npm run schema:opbouwen` speelt ze af op een lege database; de negen
  vingerafdrukken waren alle negen gelijk aan productie.
* ✅ **De RLS-suite draait lokaal** — QS8-119, ook 24-08. `npm run rls:stack` en
  `npm run rls:lokaal`: een echte PostgREST op dat schema, geen credentials, vijf
  seconden voor 304 tests. Het echte project wordt niet meer aangeraakt.

**Volgende aan de beurt: EPIC 9, het commitment device.** QS8-85 is af
(commitments blijven informeel, met een test die het bewaakt). Open zijn QS8-83
(beloning vrijgeven bij het halen van een doel) en QS8-84 (straf verschuldigd
bij een gemiste deadline).

✅ **Achterhaald, gemarkeerd 05-11-2026:** beide staan op Done sinds 21-08-2026 (Linear), en de
alinea's bovenaan dit blok zeggen zelf dat EPIC 9 sinds 21-08 af is. Dit is een rest van een
eerdere stand.

`expo-notifications` staat erin en is ingeplugd; de job draait en selecteert
`profiles.locale`. Maar **de app draait alléén op het web**, en web push is een
ánder mechanisme: VAPID-sleutelpaar, een service worker, en een
`PushSubscription` in plaats van een Expo-token.

**Er wachten vijf besluiten op Quinten**, en twee ervan hangen aan elkaar:
A41 (mag de groep zien wat er fout gaat?) en A42 (blijven punten privé?) uit de
groene notities raken domeinregel 7 in de kern. Verder A43 (minpunten bij
zelfstandig verschuiven), A44 (is "zakelijke doelen" de koers?) en A46 (TRUNCATE
intrekken). A37 staat er ook nog.

✅ **Achterhaald sinds 24-08-2026, gemarkeerd 05-11-2026:** A37, A41, A42, A43 en A46 staan
beslist in `docs/decisions/006-besluitenronde-24-08.md`, en `CLAUDE.md` draagt ze waar ze een
regel werden (A41 bij domeinregel 7, A42 en A43 bij domeinregel 10). A44 is op 03/04-11-2026
opnieuw beslist als onderdeel van het zakelijke spoor, zie het beslisdocument van 03-11. Er
wacht hier dus geen besluit meer op Quinten; de openstaande punten staan in QS8-649.

**A47 is af** — dat was "de testsuite past niet meer twee keer in een uur", en
dat probleem bestaat niet meer sinds de suite niet meer inlogt (QS8-116).

En **B4** — `expo-notifications` — is geen besluit maar een dependency, en hij
is **af**: de bibliotheek staat erin en `_layout` plugt hem in. Wat native nog
tegenhoudt is een uitgerolde build, niet de bibliotheek. Alles staat in `docs/Q-TODO.docx`, secties H, I en J,
met de onderbouwing van de groene notities in `docs/GROENE-NOTITIES.md`.

### 22-09-2026 — de `wacht-op-Quinten`-lijst is één keer volledig nagelezen

Alle **22** issues in Backlog en Todo met dat label zijn gelezen **mét hun
reacties**, en dragen nu elk een triagecomment met een oordeel. De uitkomst is
het opschrijven waard, want hij is niet wat de vorige ronde hoopte:

> **Geen van de 22 bleek bouwbaar.** Stuk voor stuk geblokkeerd op een
> dashboardvinkje, een developer-account, een fysiek toestel, een
> productiesleutel of een productbesluit — en dus niet op capaciteit.

Bij elk issue dat een **besluit** vraagt staat dat besluit nu vóórgeschreven:
één vraag, twee of drie opties met hun prijs, zodat het antwoord één zin kan
zijn. Begin daar als je Quinten spreekt — QS8-141 (uitgavenplafond), QS8-25
(welke OAuth-provider), QS8-536 (speling op de strafklok), QS8-230
(bekenden of ook onbekenden), QS8-397 (versleutelde foto's).

⚠️ **Vier premissen bleken achterhaald, en ze stonden alle vier als feit.**
Wie ze overneemt zonder te hermeten, werkt aan het verkeerde:

| issue | wat er stond | wat er gemeten is |
|---|---|---|
| QS8-216 | code moet nog | staat sinds 06-09 op `main`; alleen het dashboardvinkje rest |
| QS8-559 | geblokkeerd op twee dingen | QS8-548 is geland als `0294`; nog één blokkade (de deploy) |
| QS8-240 | drie oude branches | **27**, en geen enkele draagt een migratie die `main` mist |
| QS8-142/143 | "de bouwomgeving kan de app niet draaien" | de sleutels zijn er wél; wat ontbreekt is een **lokale GoTrue** |

⚠️ En bij QS8-240 is de meetlat zélf stuk gebleken, voor de tweede keer:
*"staat alleen op die branch"* betekent net zo goed *"is op `main` weggehaald"*.
De bestandslijstvergelijking uit 17-09 is beter dan `git diff`, maar hij is niet
richtinggevoelig.

### En één valkuil uit diezelfde dag, want hij is de duurste soort

QS8-461 is gebouwd (migratie `0295`), maar **de eerste versie was fout en droeg
een uitgeschreven argument waarom hij goed was.** Hij splitste alleen de bovenste
OR-laag; 📏 de meeste echte policies dragen hun gesanctioneerde aanroep één laag
dieper, dus het gat bleef volledig open. Het beslisdocument legde uit waarom
dieper kijken niet nodig zou zijn — en die reden is nagemeten en was onwaar.

De `security-reviewer` vond het. **Regel 19 heeft dat betaald op een wijziging
van drie bestanden**, precies het formaat waarbij `docs/PROMPT-SESSIE.md` §6 zegt
dat een agent overbodig is. Die regel blijft kloppen voor tekstcorrecties, maar
niet voor iets dat een autorisatiegrendel raakt: **laat de review draaien zodra
je aan RLS komt, ook als het klein lijkt.**

### 22-09-2026 — wat baan B die dag deed, en wat de voorraad erna is

Vijf issues af (QS8-582, 585, 588, 592, 593) en vier dossierrijen gesloten; de
vijfde (QS8-594) is gemeten en doorgegeven. Wat er gebouwd is staat per rij in
`docs/ENGINEER-REVIEW.md` en per issue in Linear; hieronder staat alleen wat een
vólgende sessie anders zou doen.

⚠️⚠️ **De drie Hoog-rijen zijn alle drie tegen productie hermeten en blijven alle
drie terecht open.** Twee vallen onder grens 1 (de intrekknop van een straf is
een besluit van Quinten; de laag vóór PostgREST kost geld of infrastructuur), de
derde is de agenda voor november zelf. **Begin een volgende baan-B-ronde dus niet
bovenaan de lijst** — daar staat niets bouwbaars.

⚠️ **En de Middel-rijen lopen dezelfde kant op.** Van de zes die deze dag
onderzocht zijn, waren er vier bouwbaar en twee niet: rij 763 en rij 623
concluderen **zelf** dat een script hier niet kan helpen (763 rekent voor dat een
controle *"één op twee onterecht"* zou zijn). Dat is geen reden om te stoppen,
maar het betekent dat de leestijd per gesloten rij stijgt — en dat *een rij die
geen PR oplevert ook een uitkomst is*, geen mislukte ronde.

⚠️ **Eén rij stond al gesloten voordat hij aan de beurt kwam:** rij 545 werd
diezelfde dag door de ándere baan gesloten (QS8-461). Een lijst Middel-rijen die
je aan het begin van een ronde maakt, is aan het eind van die ronde al verouderd.
Hermeet voordat je hem gebruikt om iets te kiezen.

### De valkuilen van die dag — allemaal in de méting, niet in de code

⚠️⚠️ **`git checkout --` tijdens een ijking gooit ongecommit werk weg.** Om een
mutatie terug te draaien is dat het voor de hand liggende commando, en het wist
net zo hard de reparatie waar de mutatie op zat. De metingen die eruit kwamen
waren niet onwaar maar gingen over een ándere boom dan ze beweerden — QS8-411 in
het klein. **Commit vóór je ijkt**, altijd; dan is terugdraaien gratis.

⚠️⚠️ **Twee `npm run poort`-runs naar hetzelfde logbestand laten zich niet uit
elkaar houden.** Er is die dag bijna een rode `regel15:controle` gerapporteerd
die al gerepareerd was: de tweede run overschreef het bestand terwijl de eerste
er nog in schreef. Draai de poort **op de voorgrond**, of geef elke run zijn
eigen logbestand.

⚠️⚠️ **Een ijking die niets rood maakt, is eerst verdacht over zichzelf.** Bij
QS8-593 gaf de eerste handedit-meting *beide* kanten op nul, wat eruitzag als
"de nieuwe controle vindt het niet". De controle was in orde; de fixture verving
een regel met een `String.replace` die niet landde. Kijk bij een nul-uitslag
éérst of je mutatie wel echt in het bestand staat.

⚠️ **Lees een dossierrij helemaal, ook de staart.** Rij 281 opent met een meting
van 17-09 en draagt in zijn staart een hermeting van 21-09 met andere getallen.
Wie alleen de kop leest, "ververst" een rij die gisteren al ververst is. Deze
rijen zijn 1200 tot 6600 tekens lang; de nieuwste meting staat achteraan.

⚠️⚠️ **En de duurste vorm van die dag, over beide banen heen: de reparatie die
het gat draagt dat hij dicht.** Bij QS8-461 splitste de eerste versie alleen de
bovenste OR-laag terwijl de echte policies hun aanroep een laag dieper dragen.
Bij QS8-593 liet de eerste `blokken()` een overload-blok léég — precies de vorm
die onzichtbaar was en die die controle moest gaan zien. Twee keer op één dag,
in twee banen, en **geen van beide is door nadenken gevonden**: de één door de
security-review, de ander door mutatie 1 van de eigen ijking.

De les is niet "beter opletten" maar: **voer je nieuwe grendel de vorm die het
issue beschrijft, en niet een vorm die erop lijkt.** Als het issue een overload
noemt, ijk dan op een overload.

⚠️ **Een grendel in `scripts/` kan een reparatie in `src/` afdwingen, en dat is
een boomgrens.** QS8-594 is daarop blijven staan: de controle hoort in baan B,
elke correctie die hij afdwingt in baan A. Een controle die meteen twaalf
bevindingen geeft die zijn eigen baan niet mag oplossen, zet `main` rood.
**Controleer vóór je bouwt waar de reparatie landt**, niet alleen waar de
controle landt.

### 23-09-2026 — wat baan B die ronde deed, en de vorm die twee keer terugkwam

Twee issues af (QS8-589 en QS8-595), allebei met een dossierrij. Wat er gebouwd
is staat per rij in `docs/ENGINEER-REVIEW.md` en per issue in Linear; hieronder
staat alleen wat een vólgende sessie anders zou doen.

⚠️⚠️ **Een getal dat níét verandert is een bevinding, en het is het goedkoopste
signaal dat er bestaat.** De hele vondst van QS8-595 begon doordat
`tabelcellen:controle` **3867 rijen** meldde vóór én ná het toevoegen van een
dossierrij. Dat getal had niet mogen kloppen. De proef erachteraan kostte één
regel — een rij met drie cellen onder een kop van vier — en gaf exitcode **0**.
📏 De controle las 428 van de 748 datarijen van het dossier. **Print een controle
een aantal, lees dat aantal dan ook**, en vraag je af waarover het gaat.

⚠️⚠️ **Twee keer in twee dagen was een controle groen omdat hij niets vond.** Bij
QS8-589 vond de jobslezer vier van de vijf jobs en juist `poort` niet — de énige
die die controle aangaat — omdat zijn reguliere expressie de lege regel opat die
de volgende job nodig had. Bij QS8-595 las de tabelzeef 428 van de 748 rijen.
**Geen van beide is door nadenken gevonden.** De eerste door een kanarie die
eist dat de lezer `poort` bij naam teruggeeft, de tweede door het getal
hierboven.

De les is concreet: **elke nieuwe controle krijgt een kanarie die noemt wát hij
gevonden moet hebben**, niet alleen dat zijn bevindingenlijst leeg is. Een lege
lijst is ook wat je krijgt als de lezer nooit iets zag — dat staat sinds QS8-323
in dit project en het is nu twee keer opnieuw betaald.

⚠️⚠️ **Een mutatie die niets rood maakt zegt één van twee dingen, en het verschil
is te meten.** Allebei kwamen ze deze ronde voor, en ze vragen tegengestelde
reparaties:

- **de mutatie is verkeerd** — hij breekt de belofte niet. Bij QS8-589 zette
  mutatie 5 een beginwaarde om die de eerstvolgende topsleutel tóch meteen
  terugzet. Zoek dan de mutatie die de belofte wél breekt; die bijt (5b deed dat).
- **de toets is verkeerd** — de mutatie klopt en de toets die de grendel bij naam
  nóemt bewaakt hem niet. Bij QS8-595 bleef *laat een streep in een codeblok met
  rust* groen mét én zónder de codefence-knip: de fenceregel is zélf ook een
  niet-tabelregel. Schrijf dan de toets die hem wél draagt — hier een comment op
  **kolom 0**, want die sluit het `jobs:`-blok.

⚠️ Beide gevallen staan nu **met hun meting** in de suite in plaats van stil
weggehaald of stil blijven staan: een toets die geen grendel is, zegt dat in zijn
kop. Stil weghalen wist de meting; stil laten staan laat hem als grendel lezen.

⚠️⚠️ **Een toets kan het defect vástleggen, en dan is hij groen én fout.** De
suite van `tabelcellen:controle` droeg `expect(uitslag.klachten).toEqual([])` op
precies de stilte die weg moest. De naam van de toets klopte; de lege lijst
eromheen was geen belofte maar de stand van toen. **Verander je wat een controle
vindt, grep de suite dan op toetsen die de óude stilte beweren** — die zijn groen
en ze houden je tegen. Regel 18 vraag 3 in zijn vervelendste vorm.

⚠️ **Het mechanisme repareren legt instanties bloot die niemand kón zien, en die
zijn rood.** Zodra die 349 rijen gelezen werden, kwamen er twee kapotte rijen uit
`docs/decisions/002-domeinregel7-oppervlakken.md` — het document waar CLAUDE.md
de lezer bij élk nieuw groepszichtbaar oppervlak heen stuurt. **Reken erop dat
het pas net gelezen gebied rood is**, en plan dat in: de vier lege regels
weghalen kostte tien seconden, de twee rijen erachter waren het eigenlijke werk.

⚠️ **GFM-rendering meten in een cloudsessie: `npm install cmark-gfm` in een
wegwerpmap buiten de repo.** Dat is de renderer die GitHub zelf gebruikt, en het
npm-register is hiervandaan bereikbaar. Twee voor de hand liggende routes werken
**niet**: `POST /api/markdown` wordt geweigerd (*"sessions are bound to their
configured repositories"*), en de blobpagina van GitHub rendert tegenwoordig in
de browser — 📏 232 kB HTML en **nul** `<table>`. Zonder dit derde pad was "die
rijen renderen niet als tabel" een aanname gebleven; mét is het een meting van
430 naar 750 `<tr>`.

### 24-09-2026, tweede helft — de dossierbaan, en wat de poort ná groene tests nog vond

Drie Middel-rijen afgewerkt: **QS8-609** (rij 618, tijd in tests), **QS8-610**
(rij 444, de premisse onder een vrijstelling) en **QS8-612** (rij 601, een
`drop function` onder een edge-functie).

⚠️⚠️ **De lokale stack draait gewoon in een cloudsessie, en dat scheelt de
poort vijftien ongemeten controles.** 📏 Gemeten: 25 ongemeten → **10**, en
niets werd er rood van. Postgres 16 staat in het beeld
(`/usr/lib/postgresql/16/bin`), de PostgREST-binary is achter de proxy op te
halen, en `scripts/lokale-stack.sh` is precies voor dit geval geschreven
(*"Docker Hub is achter de proxy niet bereikbaar"*). De enige stap die het
script zelf niet doet is het cluster starten: `initdb` + `pg_ctl` op poort
**5433** als de `postgres`-gebruiker, want als root weigert Postgres te starten
en de scratchpad-map is voor die gebruiker niet doorloopbaar.

⚠️ **Niet overal meer waar, gemeten 05-11-2026.** In een cloudsessie van die dag stond Postgres 16
er wel, maar de PostgREST-binary niet op schijf. Of hij nog op te halen is, is niet nagemeten:
de netwerkregels verschillen per omgeving en een wijziging bereikt een lopende sessie niet
(zie "De valkuilen van 03-11 t/m 05-11-2026"). Reken dus niet op "de lokale stack draait gewoon";
kijk eerst of hij kan, en noem het als aanname als je het niet kon meten.

⚠️ **Dit is geen vondst maar een gewoonte die ik te laat aannam.** QS8-268,
QS8-426 en QS8-523 draaiden er al tegenaan, en QS8-569 beschrijft woordelijk
dezelfde beweging: een controle **voeden** in plaats van hem ongemeten laten.
Wat het oplevert is niet dat er een gat gedicht wordt — die twintig controles
draaien in CI in baan `database` — maar dat je een database-afhankelijke test
kunt **ijken**, en dat was de voorwaarde voor QS8-609.

### De valkuilen van die middag

⚠️⚠️ **Na 22 groene toetsen vond de poort nog vier dingen in mijn eigen code**
(QS8-612): `typecheck` (drie `possibly undefined`), `lint` (`max-depth` 4),
`regel15:controle` (een functie boven de vijftig, plafond omhoog) en
`jobbereik:controle`. Geen ervan had ik gezien. **Groene unit-tests zijn geen
poort**, en dat staat niet voor niets zo in CLAUDE.md.

⚠️ **De vierde is de leerzaamste.** `jobbereik:controle` zag de échte naam
`slaap_stille_groepen` in mijn SQL-*fixtures* en las die — terecht — als een
globale job zonder grens. Ik had daar een registerrij voor kunnen schrijven, en
dan had ik een uitzondering vastgelegd die er geen is. **Een verzonnen naam in
de fixture houdt beide controles scherp.** Een register is voor echte
uitzonderingen; alles wat je erin zet om van een rood af te komen, verzwakt het.

⚠️⚠️ **Ik miste een geval doordat ik per regel greppte — in het issue dat
precies die les toepast.** De voormeting van QS8-612 telde drie overlappende
functies; de controle vond er **vier**. `keur_vastgelopen_goedkeuringen_goed`
wordt aangeroepen met de naam op de tweede regel:

```ts
await db.rpc(
  'keur_vastgelopen_goedkeuringen_goed',
  { p_termijn_dagen: 7 },
);
```

`grep -oE "\.rpc\(\s*'[a-z_]+'"` leest per regel en ziet die vorm niet. Dat is
woordelijk QS8-414: **een regel die je met de hand handhaaft, handhaaf je op de
vorm die je toevallig intypt.** Vertrouw een handmatige voormeting dus nooit als
getal — gebruik hem om te weten waar je moet kijken, en laat het instrument
tellen.

⚠️ **Een mutatie die niets rood maakt, is nog steeds eerst een verdenking tegen
de mutatie.** Die valkuil staat hierboven al van de ochtend, en hij kostte mij
's middags opnieuw drie ijkingen: mijn shell-lus splitste naam en expressie op
`:`, en in `2026-01-01T06:59:00Z` staan drie dubbele punten. `sed` kreeg een
halve expressie, meldde dat, en de suite bleef groen op vijf toetsen. **Muteer
per regelnummer en print de gewijzigde regel vóór de run.**

⚠️ **Een monitor die zwijgt, heeft misschien niets gevonden in plaats van niets
gezien.** Een bewaking op de hoofdrun liep dertig minuten zonder één event,
omdat mijn API-aanroep `branch` en `head_sha` combineerde — dat levert niets op.
Laat zo'n lus altijd óók melden dát hij niets vond.

⚠️ **En ik schreef zelf een niet-ontsnapte `|` binnen backticks in een tabelcel**
(`string | null`). `review:controle` en `tabelcellen:controle` werden daar rood
op — de QS8-415-klasse, gevangen door de grendel die daarvoor bestaat. Die
grendel werkt; de gewoonte moet nog groeien.

### 05-10-2026 — QS8-233 af en uitgerold, en drie valkuilen die geld kostten

De buddywachtrij is af: `0299` (de rij), `0300` (de matcher), `0301` (de peildag
van de server) en `0302` (de security-ronde), alle vier op productie. Wat er per
bevinding gemeten is staat in Linear en in de migratiekoppen. Hieronder alleen
wat een volgende ronde anders zou doen.

⚠️⚠️ **1. Een burst die niet gelijktijdig is, meet geen race — en hij liegt in de
veilige richting.** De reparatie van B2 is een advisory lock vóór drie
lees-dan-schrijf-tellingen. Mijn eerste meting erna gaf 3 rijen, precies het
plafond, en dat zag eruit als bewijs. 📏 Dezelfde burst **zonder** de lock gaf
ook 3. Twaalf `psql`-processen uit een shell-lus moeten elk nog verbinden en
authenticeren, dus ze liepen achter elkaar en de race trad nooit op.

Met een echt gedeeld startsignaal — elke sessie `pg_sleep` tot een vaste
`timestamptz`, werkelijke spreiding 9 ms — werd het 10 zonder de lock en 3 ermee.

**De les is niet "meet concurrency beter" maar de les van `rls:dekking`:** een
instrument dat een grendel ijkt door hem weg te halen, beantwoordt in
werkelijkheid *"is de toestand anders dan ervoor"*, en dat is niet te beantwoorden
zonder "ervoor" te meten. **Meet altijd de mutant én het origineel op dezelfde
opzet.** Bij een gelijke uitslag is je instrument stuk, niet je code goed.

⚠️⚠️ **2. Een `drop function` is op deze deployroute niet uitrolbaar.** `0301`
kortte de handtekening van `buddyzoek_stand` in, en dat kan alleen met een drop.
Twee `apply_migration`-aanroepen liepen stil op een timeout van zestig seconden
— geen foutmelding, geen lock, geen zichtbare query in `pg_stat_activity`, en
niets half toegepast. De drop alleen gaf daarna `status: cancelled`: een
destructief statement vraagt bevestiging, en die kwam niet.

**Wat je in zo'n geval niet doet is hem dynamisch verpakken in een `do $$`-blok
om de classificatie te omzeilen.** Wat je wél doet staat al twee keer in dit
project: `0294` en `0186` laten de oude handtekening staan als **wrapper** die
zijn argument weggooit. Dat is hier zelfs beter dan de drop, en niet alleen
goedkoper: de reparatie landt óók op de gedeployde client, en er is geen venster
waarin de migratie erop staat en het scherm stuk is.

⚠️ **En de inertheid is dan iets om te meten.** Een weggegooid argument is
onzichtbaar in de signatuur, dus de belofte hangt aan het lichaam. De test geeft
dezelfde vraag vijf peildagen mee en eist één uitkomst. 📏 Met twee wachtenden
op +85 en +95 dagen — aan weerszijden van de 90-dagengrens van `doelperiode()` —
geeft de lekke variant 2, 2, 1, 1, 2 en de wrapper vijf keer 2. **Die opzet is
het halve werk:** met twee wíllekeurige streefdatums beweegt ook de lekke
variant niet, en dan toetst de test niets.

⚠️⚠️ **3. `psql` commit een open transactie bij afsluiten.** Een probescript dat
met `begin;` opent en zónder `rollback;` eindigt, laat zijn fixture **staan**.
📏 Dat kostte me een half uur: twee automatische groepen en acht wachtrijrijen
bleven achter, en daarna faalden vier RLS-tests die over het aantal automatische
groepen gaan. Ik heb eerst naar 0302 gekeken en pas daarna naar de database.

**Zet `rollback;` in elk probescript, ook in het script dat je één keer draait** —
en kijk bij een onverwacht rode test éérst of je eigen vorige probe nog in de
database ligt. De tests die hierop vielen waren niet kapot; ze lazen een teller
over de hele database.

⚠️ **Wat de poort hierna nog vond, en dat is het patroon om te verwachten:** twee
ratels die niemand had bijgewerkt. `plafonddekking` ziet `goal_match_queue` als
groeibaar via de `via_rpc`-tak (de INSERT-policy staat op `false`, maar
`zoek_buddies_aan()` is een definer die `authenticated` mag uitvoeren), en
`hulpfunctiemodel` zag een derde lidmaatschapstoets in
`mag_melding_als_escalatie()`. **Beide zijn geen fouten maar metingen die om een
opgeschreven reden vragen** — en ze kwamen pas boven toen de volle suite tegen
een lokale stack liep, niet uit de code.

### 24-09-2026 — de auditronde, en wat er ónder de bevindingen zat

`/audit` gedraaid en de drie punten eruit afgemaakt (QS8-597, QS8-598), plus de
bijvangst die dat opleverde (QS8-599, QS8-606, QS8-608). Wat er per issue
gebouwd is staat in het dossier en in Linear; hieronder staat alleen wat een
vólgende ronde anders zou doen.

⚠️⚠️ **Eén van mijn drie auditbevindingen was een misreading, en die vorm is het
vermelden waard.** Ik schreef op dat `stand:controle` *"niets zegt en niet in CI
draait"*, en beide helften waren onwaar: hij draait sinds QS8-417 in baan `repo`,
en zijn stilte is met opzet — `hoofd()` print op de succesweg alleen iets zónder
`--controle`, en de poort telt hem als gemeten en groen. Ik had hem **los**
gedraaid en de stilte gelezen als een gebrek. **Draai een controle nooit los om
te beoordelen of hij werkt; lees wat de poort ervan zegt.**

⚠️⚠️ **Een kop die een regel uitlegt, is geen grendel dat de code hem volgt — en
dat kwam op één dag twee keer voor.** De kop van `/audit` zei sinds 31-08 dat
`stand:controle` niet in CI draaide (📏 gemeten: 64 van de 74 draaiden er wél
in, hij erbij). De kop van `knip-controle.mjs` zei sinds QS8-574 dat er **twee**
gedeelde knippen zijn, terwijl `knipt()` er één herkende — waardoor een bestand
dat de gedéélde SQL-knip gebruikt te horen kreeg dat het *"geen commentaar
knipt"*, met een registerrij als enige uitweg. **Vraag bij een kop die een regel
uitlegt: staat die regel ook in de code, of alleen in het proza?**

⚠️ **Een controle die een token vraagt is in een cloudsessie ongemeten, en
daaronder groeit stil iets.** 📏 `adviseur:controle` — de énige controle hier die
iets kan vinden waar niemand aan gedacht heeft — stond een week rood zonder dat
iemand het zag: twee objecten van 17-09 misten op de allowlist, waarvan één op
ERROR-niveau, en een ratel stond op 47 waar de adviseur er 76 meldt. De les is
niet "zet hem in CI" (hij hoort er met reden buiten) maar: **kijk of er een
repo-kant van dezelfde vraag is.** Beide klassen volgen uit DDL, dus uit
`supabase/migrations/`, en die kant draait wél in CI.

### De valkuilen van die dag — drie ervan in mijn eigen gereedschap

⚠️⚠️ **Muteer per regelnummer en niet per string-anker.** 📏 Drie keer op één dag
landde een mutatie niet doordat mijn `python`-anker miste op de escaping van een
regex-in-een-string, en drie keer zag de groene suite er even uit als *"deze
regel doet er niet toe"*. **Druk de regel af (`grep -c`, `sed -n 'Np'`) vóór je
de suite draait** — dat kost één regel en vangt de hele klasse.

⚠️⚠️ **Commit vóór je ijkt, óók als je vijf minuten geleden al gecommit hebt.**
Bij QS8-608 is na het verbreden van een selectie geijkt zonder tussentijdse
commit, en `git checkout --` bij het terugdraaien van de mutatie wiste die
wijziging. Dezelfde valkuil als 22-09, nu in zijn subtielere vorm: het is niet
"commit aan het begin" maar "commit ná elke wijziging die je niet wilt verliezen".

⚠️⚠️ **Meet een exitcode nooit door een pijp.** 📏 `node script.mjs 2>&1 | head -1`
geeft de exitcode van `head`: tien scripts leken op 0 te staan waar er vier op 1
stonden. En **draai een oude versie op zijn eigen pad**: dezelfde vergelijking
vanuit een map in `/tmp` gaf zes valse verschillen, want daar kloppen de
relatieve paden van een script niet. `git stash` heen en terug is de goede vorm.

⚠️ **Een mutatie die niets rood maakt zegt nóg een derde ding, naast de twee van
23-09.** Bij QS8-608 maakten twee mutaties alleen een toets met een
hárdgecodeerde namenlijst rood terwijl de eigenlijke belofte-toets groen bleef —
het gemuteerde script viel buiten de selectie van die toets. **Kijk dus niet
alleen wélke toets omvalt, maar ook of de toets die de belofte draagt erbij
zit.** De reparatie was de selectie verbreden; de ijking wees hem aan.

⚠️ **Toets de belofte en niet de huisvorm, en dat verschil is te meten.** Bij
QS8-599 telde het issue tien scripts met een verkeerde main-guard, en er waren er
**veertien** stuk: vier droegen de wacht keurig en wierpen tóch, want ze
importeren een script dat hem miste. **Een regel-voor-regel-controle kent de
importgraaf niet.** De grendel werd daarom een toets die élk script importeert.

⚠️ **Zit `regel15:controle` een reparatie in de weg, overweeg dan een blok in
plaats van een functie.** 📏 Bij QS8-608 kostte de `hoofd()`-vorm acht functies
boven de vijftig regels en liep de ratel van 15 naar 21; een blok achter de
main-guard voegt geen functie toe. Top-level `await` mag daarin — nagemeten, niet
aangenomen. De prijs is één nestingniveau, dus `max-depth` kan erop omvallen.

### 17-09-2026 t/m 06-10-2026 — PR #531 t/m #650: een index en geen verhaal

⚠️ **Dit is een index en geen samenvatting, en dat is met opzet.** De lessen van deze
reeks heb ik niet apart uit de PR's gehaald. Ze staan in `CLAUDE.md` (de ⚠️-alinea's met
een datum erbij), in de beslisdocumenten (`docs/decisions/`: 71 documenten met een
datum van 17-09 t/m 06-10) en, per issue, in de kopregel van `docs/WERKVOORRAAD.md`. Wil je
weten wát een rij oploste, lees dan het issue; de titel hieronder is alles wat een
merge-commit zegt.

📏 **Hoe er geteld is, op 05-11-2026 om 07:59 UTC:** alle merge-commits "Merge pull request #N" met
N > 527 die vanaf `origin/main` bereikbaar zijn, ontdubbeld op nummer. Dat zijn er
**90**: **62** op de hoofdlijn van `main` en **28** alleen via een
zijtak (die staan wel in de geschiedenis maar niet op de first-parent-lijn, en zijn
hieronder als *(zijtak)* gemerkt). Van de 123 nummers 528 t/m 650 hebben **33** geen
merge-commit: ze zijn zonder merge gesloten, of op een andere route binnengekomen. Kop van
`main`: `8c7d1707` (06-10-2026). **De kloon waarmee dit geteld is, is ondiep** (oudste
commit 09-09-2026): de telling dekt het hele bereik, maar kan niet verder terug. **Begin
de volgende bijwerking bij #650.**

| PR | datum | issue | onderwerp |
|---|---|---|---|
| #531 | 17-09 | QS8-531 | de verlooppoort meet aan de bevroren strafklok *(zijtak)* |
| #532 | 17-09 | QS8-539 | punt AN zei twee sessies, het waren er drie *(zijtak)* |
| #533 | 17-09 | QS8-543 | rij 590: het geval is gedicht, de voorwaarden zijn ingetreden *(zijtak)* |
| #534 | 17-09 | QS8-544 | rij 587: de claim houdt op zijn eigen breedte *(zijtak)* |
| #535 | 17-09 | — | de administratie-audit van QS8-452 met de hand gedraaid *(zijtak)* |
| #538 | 18-09 | QS8-547 | het formaat van een foto komt uit de bytes *(zijtak)* |
| #540 | 18-09 | QS8-549 | rij 606: één uitzondering waren er negen *(zijtak)* |
| #542 | 18-09 | QS8-533 | het schild rond een straf meet aan de bevroren klok (0290) *(zijtak)* |
| #543 | 18-09 | QS8-552 | een branch die nog niet geland is, is geen fout *(zijtak)* |
| #545 | 18-09 | QS8-551 | dossierdrift:controle zegt ONGEMETEN bij een afgekapte kloon *(zijtak)* |
| #547 | 18-09 | QS8-554 | rij 653: de twee DELETE-triggers zeggen niets *(zijtak)* |
| #548 | 18-09 | QS8-555 | rij 764: 0279 zette het gevreesde lek dicht *(zijtak)* |
| #549 | 19-09 | QS8-556 | dossierdrift:controle schrijft op wat hij niet ziet *(zijtak)* |
| #550 | 19-09 | QS8-528 | topniveau-DML in een migratie staat onder een reden *(zijtak)* |
| #552 | 19-09 | QS8-558 | een serverklok herken je aan wat hij doet, niet aan hoe hij heet *(zijtak)* |
| #554 | 19-09 | QS8-557 | de quota-conjunct van weekly_plan_steps_insert staat onder een toets *(zijtak)* |
| #555 | 19-09 | QS8-548 | de strafpoort meet aan de bevroren klok (0294) *(zijtak)* |
| #556 | 19-09 | QS8-321 | de getuige hoort dat de straf niet meer verschuldigd is *(zijtak)* |
| #557 | 19-09 | QS8-564 | de premisse onder rij 769 staat nu onder toets *(zijtak)* |
| #558 | 19-09 | QS8-541 | typesdrift:controle telt namen in plaats van regels *(zijtak)* |
| #559 | 19-09 | QS8-566 | de uitrolstand is hermeten en het dossier volgt het gemeten getal *(zijtak)* |
| #560 | 19-09 | QS8-563 | CI beoordeelt een controle met dezelfde classificatie als de poort *(zijtak)* |
| #561 | 21-09 | QS8-566 | 0283 t/m 0294 uitgerold, dossier op de gemeten stand *(zijtak)* |
| #562 | 21-09 | QS8-562 | schema-opbouwen.sh noemt de gemeten oorzaak in plaats van de plausibele *(zijtak)* |
| #563 | 21-09 | QS8-567 | knip:controle bewaakt nu ook de knip die er niet is *(zijtak)* |
| #564 | 21-09 | QS8-568 | vijf belofte-tests knippen commentaar vóór ze toetsen *(zijtak)* |
| #566 | 21-09 | QS8-571 | catalogus:controle knipt commentaar weg *(zijtak)* |
| #571 | 21-09 | QS8-574 | acht belofte-tests knippen commentaar, en een grendel houdt de negende tegen *(zijtak)* |
| #572 | 21-09 | — | 39 dossierrijen hermeten in helft A, 7 dicht |
| #576 | 21-09 | QS8-572 | vier vormen gemeten, twee overgenomen |
| #578 | 21-09 | QS8-578 | de copy-route blijft open, en dat is besloten |
| #579 | 22-09 | QS8-583 | de werkprompt voor twee sessies staat in de repo, onder de eigenaarstoets |
| #580 | 22-09 | QS8-582 | de wachtende run is niemands uitslag |
| #581 | 22-09 | QS8-461 | leesroute_bewaking() toetst elke OR-tak apart (0295) |
| #582 | 22-09 | QS8-585 | de lijst die niemand kon afleiden |
| #583 | 22-09 | — | de overdracht draagt de triageronde en de valkuil van 22-09 |
| #584 | 22-09 | QS8-588 | een herstel dat een migratie terugdraait |
| #585 | 22-09 | — | dossierrij 545 sluit, QS8-461 is geland als 0295 |
| #586 | 22-09 | QS8-590 | de vier productbesluiten van 22-09 staan in het besluitenlog |
| #587 | 22-09 | QS8-592 | de grant die alleen opviel als niemand hem gebruikte |
| #588 | 22-09 | QS8-593 | de namen klopten en de velden niet |
| #589 | 22-09 | QS8-594 | de rij draagt het getal in plaats van alleen de klasse |
| #590 | 22-09 | — | de overdracht draagt de grendelronde van baan B en de valkuilen van 22-09 |
| #591 | 23-09 | QS8-586 | een melding komt aan, en de vier gaten die de review erin vond |
| #592 | 23-09 | — | een afgebroken run levert geen rode `Alles groen` meer op |
| #593 | 23-09 | — | 320 rijen van het dossier renderden helemaal niet als tabel |
| #594 | 24-09 | — | de overdracht draagt de tweede grendelronde van baan B |
| #595 | 24-09 | QS8-594 | een `DEFAULT NULL`-argument is getypt, of niemand stuurt er `null` heen |
| #596 | 24-09 | — | de voorwaarden-pas, één keer gedraaid tegen productie |
| #597 | 24-09 | QS8-591 | een beslisdocument is waar op zijn eigen dag |
| #598 | 24-09 | — | een nieuw adviseur-object kan niet meer landen zonder de allowlist |
| #599 | 24-09 | QS8-584 | `migratie:nieuw` leest zijn eigen bestandsnaam vóórdat hij schrijft |
| #600 | 24-09 | — | de kop van /audit leest dezelfde bron als CI |
| #601 | 24-09 | — | een script importeren werpt niet meer |
| #602 | 24-09 | QS8-587 | kan de Doelcoach zonder de Anthropic-API? |
| #603 | 24-09 | — | een uitzondering die niet over een uitzondering ging |
| #604 | 28-09 | QS8-604 | de versietoets in beoordeelHerstel() staat apart en onder toets |
| #605 | 24-09 | QS8-605 | elke `.single()` draagt een garantie dat er hoogstens één rij is |
| #606 | 28-09 | QS8-607 | herstelWatOpenstond() voert zijn oordeel onder toets uit |
| #607 | 24-09 | — | geen enkel script doet nog iets zodra je het importeert |
| #608 | 28-09 | QS8-600 | HISTORISCH_JUIST wordt gelezen, en telt alleen in een beslisdocument |
| #610 | 28-09 | QS8-601 | typesdrift-controle zet een veldverschil onder toets in de exitcode |
| #611 | 28-09 | QS8-602 | de commentaarknip in toetsRij() van defaultnull-controle staat onder toets |
| #614 | 24-09 | QS8-603 | §0 van de sessieprompt hermeten op zijn eigen commit |
| #625 | 28-09 | QS8-611 | de claim herkent een landing ook aan de claim-commit die de merge meenam |
| #626 | 28-09 | QS8-621 | §0 van de sessieprompt telt zijn negen getallen in één blok |
| #627 | 28-09 | QS8-576 | knip:controle ziet ook een knip die geen benoemde functie is |
| #628 | 28-09 | QS8-622 | audit:controle: de naad hoofd() → slotwoord() staat onder toets |
| #629 | 05-10 | QS8-625 | NAGEKEKEN: brace-expansion, braces en node-forge nagemeten met een bouw |
| #630 | 05-10 | QS8-624 | drie voorwaarden gemeten, en r746 kan niet afgaan |
| #631 | 05-10 | QS8-627 | en QS8-628 — sessieprompt draagt de gemeten getallen, en Alles groen is cancelled |
| #632 | 05-10 | QS8-623 | r755 telt elf kale stabiele aanroepen in een with check, niet twee |
| #633 | 05-10 | QS8-631 | drie beweringen uit de voorwaarden-pas rechtgezet |
| #634 | 05-10 | QS8-629 | + QS8-630 — elke aanhalingsvorm in de scriptsluiting, en een gesloten dossierrij |
| #635 | 05-10 | QS8-620 | een vaste sessiebranch is nu zichtbaar voor de andere sessie |
| #636 | 05-10 | QS8-637 | de uurjobs hebben een hartslag, en schedule: is als best-effort vastgelegd |
| #637 | 05-10 | QS8-642 | de Middel-rijen die op een besluit wachten, als voorstellen met opties en prijs |
| #638 | 05-10 | QS8-638 | de hoofdwacht ziet nu ook de stille helft |
| #639 | 05-10 | QS8-633 | r898 zegt dat de drie foute getallen er niet als feit staan |
| #640 | 05-10 | QS8-626 | een rpc-keten is leesbaar, en zijn garantie is het retourtype |
| #641 | 05-10 | — | overdracht bijgewerkt na QS8-620 |
| #642 | 05-10 | QS8-639 | eenrij:controle speelt de migraties af, zodat een gedropte of hernoemde index geen garantie blijft |
| #643 | 05-10 | — | from QS86-bot/quintenstrijdonk/qs8-632-rij-169-draagt-138-bestanden-en-precies-een-regel-geen-van |
| #644 | 05-10 | — | from QS86-bot/quintenstrijdonk/qs8-636-besluit-3-nooit-geldstraffen-mist-in-het-besluitenlog-wat |
| #645 | 05-10 | — | from QS86-bot/quintenstrijdonk/qs8-635-twee-zinnen-van-qs8-587-kloppen-niet-rij-886-zegt-2-door-in |
| #646 | 05-10 | QS8-644 | uurjobs:controle neemt de vereniging van drie runlijsten |
| #647 | 05-10 | QS8-640 | een onware testkop rechtgezet en tien ontbrekende afrondingen |
| #648 | 06-10 | QS8-647 | dossierrij 891 zegt wat er gemeten is |
| #649 | 06-10 | QS8-648 | NAGEKEKEN: compression en source-map-js nagemeten met een bouw |
| #650 | 06-10 | QS8-645 | rij 169: 11 van de 21 regels gaan over een grant |

### 20-11-2026 — een weekbelofte aangaan (QS8-760, 0314), en drie valkuilen

Wat de bouw koos staat in `docs/decisions/2026-11-20-een-weekbelofte-gaat-aan-in-de-lopende-week.md`; het
oppervlak is rij 61 in `docs/decisions/002-domeinregel7-oppervlakken.md`. 0312, 0313 en 0314 wachten op Quintens
"backup gedaan", en de bundel pas daarna (`docs/DEPLOY.md` §2.5c: de client vraagt `periode_start` op).

- ⚠️ **Een BEFORE-trigger antwoordt vóór de policy.** Elke `raise` in `bevries_belofteperiode()` staat ná de
  eigenaarstoets; een nieuwe hoort daar ook, anders leest B iets over A uit een 23514.
- ⚠️ **Een telling in een `with check` is niet veilig tegen bulk of gelijktijdigheid.** Gemeten: zonder slot op de
  profielrij staan er na twee parallelle sessies 4 beloftes waar het plafond 3 is.
- ⚠️ **Ijk met de hele voorwaarde, niet met `false and`.** `if false and A or B` blijft waar door de voorrang; de
  eerste mutatie van de UPDATE-grendel bleef daardoor groen. En een update op nul rijen "lukt" altijd: zet eerst
  zelf de rij neer die je wilt verzetten. Lokale stack: Postgres hier op **5433** gezet, PostgREST met checksum uit
  `.github/workflows/ci.yml`.

### 20-11-2026 — het beloftescherm (QS8-761, geen migratie), en drie valkuilen

Wat de bouw koos staat in `docs/decisions/2026-11-20-het-beloftescherm-vraagt-elke-keuze-en-toont-wat-het-opslaat.md`;
het scherm werkt pas na 0312 t/m 0314 op productie (`docs/DEPLOY.md` §2.5c).

- ⚠️ **`kolomrechten:controle` knipt een selectie op komma's, ook binnen een embed.** `groups!inner(id, name)` vanuit
  `group_members` las `name` als kolom van `group_members`. Draai de vraag om (`.from('groups')` met één ingebedde kolom).
- ⚠️ **Een variabele in `.insert(rij)` leest hij via de éérste `const rij` in het bestand**, en commentaar met
  `.insert(` erin telt mee in het venster van de vorige `.from(`. Zet de bouwfunctie met het objectliteraal bovenaan.
- ⚠️ **De lokale stack in deze cloudsessie:** `service postgresql start` (5432), `alter user postgres password
  'postgres'`, PostgREST v12.2.12 met de checksum uit `.github/workflows/ci.yml` in `/tmp/goalbuddies-lokale-stack`,
  dan `PGPASSWORD=postgres PGPORT=5432 PGUSER=postgres PGHOST=127.0.0.1 bash scripts/lokale-stack.sh`. 317 migraties.

### 20-11-2026 — de weekbelofte beslist (QS8-759, 0313), en drie valkuilen

De beslisregel staat in domeinregel 11 van `CLAUDE.md`; wat de bouw erbij koos staat in
`docs/decisions/2026-11-20-een-weekbelofte-beslist-aan-het-einde-van-haar-week.md`. 0312 en 0313 wachten
allebei op Quintens "backup gedaan".

- ⚠️ **Een weekpas zet de week niet op `excused`.** Hij laat `missed` staan en schrijft een `spent`-rij in
  `week_pass_events`. Wie "de week is gered" wil weten, toetst die rij en niet de status.
- ⚠️ **`carried` is een gemiste week** (0185, 0216), en geen eigen uitkomst. Elke regel die `carried` als
  niet-gemist leest, opent een uitweg. Voor de belofte ligt die vraag bij Quinten (QS8-759).
- ⚠️ **De lokale stack in deze cloudsessie:** de PostgREST-binary stond niet op schijf maar was op te halen
  (versie en checksum uit `.github/workflows/ci.yml`). Postgres draaide na `service postgresql start` op
  **5432**, dus met `PGPORT=5432`. De opbouw gaf 316 migraties.

### 21 t/m 23-11-2026 — week 48 (hoofdorchestrator QS8-785), en zes valkuilen

De stand van de week (wat geland is, wat op de uitrol van 24-11 wacht en wat daarna naar Done mag) staat in
`docs/WERKVOORRAAD.md`, in de aanvulling *week 48*, en bewust alleen daar. Het logboek met alle besluiten van
Quinten is Linear QS8-785. Hieronder alleen wat de volgende sessie moet weten om niet hetzelfde te betalen.

- ⚠️ **Een getal dat meeschuift met een stand, terwijl de datum ernaast blijft staan, is een verzonnen meting.**
  Zes ER-rijen zeiden *"productie stond op 0302 (hermeten op 19-09-2026)"*. Op 19-09 mat QS8-566 `0284`; twee latere
  sessies werkten het getal bij toen `supabase/uitgerold.json` veranderde, en lieten de datum staan. `uitrolproza:controle`
  ving dat niet, want de zin stond in de verleden tijd en droeg een datum. Werk je een productiestand bij: zet een
  nieuwe gedateerde zin erbij en laat de oude meting met rust.
- ⚠️ **Schrijf een oorzaak pas op als hij gemeten is.** Het logboek noemde de stilstand van de mergerij (08:03 tot 11:05 UTC)
  eerst *"waarschijnlijk een gebruikslimiet"*; gemeten bleek het een herstart van het werkproces van week 47. Zelfde
  vorm bij de afgebroken main-run 45070292183: `cancelled` is geen `failure`, één herstart was groen, en de oorzaak is
  ongemeten gebleven (ER-rij). Noteer *ongemeten*, niet het vermoeden.
- ⚠️ **Een stijltoets in een echte browser meet de machine, tot je de machine vastzet.** De eerste twee dispatches van
  `browsertest.yml` waren rood op tekstbreedtes: eerst door het lettertype (QS8-811, nu een vaste subset van DejaVu
  Sans in het harnas), daarna door font-hinting op de runner (QS8-812, `--font-render-hinting=none`). Lokaal groen
  zei niets over de runner. Een nieuwe browsertest start Chromium met `CHROMIUM_VLAGGEN` uit `tests/browser/lettertype.ts`.
- ⚠️ **Een statische export kan een pagina en een map met dezelfde naam maken.** `groep.html` naast `groep/` gaf op
  Apache een 301 en daarna een 403 bij direct laden (QS8-789). `scripts/htaccess-routering.mjs` toetst het nu vóór de
  upload, geijkt tegen Apache 2.4; dat Hostinger achter hcdn zich zo gedraagt is een aanname tot de meting na de deploy.
- ⚠️ **Een bouwsessie zet een ER-rij in haar afleverreactie, niet in `docs/ENGINEER-REVIEW.md`.** QS8-805 had hem in het
  document gezet en moest hem eruit halen (commit `2c3fd753`). De slotronde vouwt de rijen in één keer in.
- ⚠️ **"Done" volgt de uitrol, niet de merge.** Acht issues van deze week (666 3c-db, 784, 787, 789, 801, 806, 807 en 820)
  zijn gemerged en blijven In Review tot hun migratie of Edge Function op productie staat. Zet ze niet op Done op
  grond van een groene `main`.
  *Sinds 06-12-2026 staan 0338 t/m 0343 en de drie Edge Functions op productie; de stand staat in `docs/WERKVOORRAAD.md`.*
- ⚠️ **Een tak zonder PR heeft sinds 24-11-2026 geen CI (QS8-819, PR #824).** Verwacht na een push geen run meer;
  de regel en wat er ongemeten blijft staan in `docs/PROMPT-SESSIE.md` §12b.
- ⚠️ **Een draft-PR mag vroeg open, mergen niet (besluit Quinten 24-11-2026).** Wil je CI op je tak, open dan een
  draft-PR zodra `npm run poort` lokaal geen rood meer geeft. Gemerged wordt alleen op het sein van de orchestrator,
  bij UI pas na Quintens akkoord op de afdrukken. De regel staat in `docs/PROMPT-SESSIE.md` §12b.

### 06/07-12-2026 — de nachtronde (Orchestrator B, QS8-860), en vier valkuilen

De stand van de nacht staat in `docs/WERKVOORRAAD.md`, in de aanvulling *nachtronde 06/07-12*, en bewust alleen daar: wat er landde, wat op de uitrol wacht en welke drafts daarna in welke volgorde landen. Hieronder staat alleen wat de volgende sessie moet weten om niet hetzelfde te betalen.

- ⚠️ **Een workflow-wijziging die op een migratie leunt, landt pas na de uitrol van die migratie.** #858 haalde de uurjobs van GitHub naar `pg_cron` (0345), terwijl 0345 nog niet op productie stond. #860 moest `rollover.yml` en `notificaties.yml` weer elk uur laten lopen tot de uitrol. Leunt een workflow op een migratie, laat de PR dan wachten op de uitrol, net als de migratie zelf.
- ⚠️ **Twee PR's die kort na elkaar landen, kunnen elk groen zijn en samen een naad hebben.** Dat gebeurde twee keer die nacht:
  - 0347 (#852) en 0348 (#856) raken allebei het vormen van groepen uit de wachtrij. Met #852 op `main` moest #856 het argument voor de begrensde beurt herschrijven (merge `5a73905b`): wat met 0347 alleen waar was, gold niet meer met 0348 erbij.
  - #849 maakte `/_sitemap` dicht, en #851 liet `prerender:controle` `+not-found.html` vergelijken met `index.html`.

  Haal na de eerste merge `main` binnen in de tweede, en draai de poort opnieuw vóór die landt (`hoofdrun:stand` na élke merge, CLAUDE.md).
- ⚠️ **Een RPC die via PostgREST loopt, heeft 8 s** (QS8-862). Op productie heeft `authenticator` `statement_timeout = 8s`. Een eigen tijdsbudget in zo'n functie hoort daar ruim onder (de matcher: 6 s, 0352), en een `set statement_timeout` op de functie zelf doet niets: de timer van het buitenste statement loopt al. Meet een budget via PostgREST met die rolinstelling, niet met `psql` als eigenaar.
- ⚠️ **Een `create or replace` van een functie uit een oudere migratie zet een later venster stil terug.** #864 (0351) bouwt `neem_uurjob_slot()` op het lichaam van 0349. Een kopie van een ouder lichaam had het uurvenster van 0349 gewist, zonder conflict in git. Kopieer het lichaam van de laatste definitie, op de volgorde waarin de PR's landen, niet van wat er op `main` stond toen je begon. `registerdrift:controle` vangt alleen registers, geen vensters.
- ⚠️ **`statement_timeout` op een functie werkt niet.** 📏 Gemeten in #880: een functie met `set statement_timeout = '1s'` sliep 3 s en gaf gewoon antwoord, omdat Postgres de timer bij het begin van het buitenste statement zet. De matcher bewaakt zijn budget daarom met de klok zelf: **6 s** vanaf `statement_timestamp()`, tussen twee bakken, met `tijd_op: true` in plaats van een fout (0352 en 0355). De 60 s uit de eerste vorm van #880 bestaat niet meer; de echte grens is de **8 s** van `authenticator` (QS8-862).
- ⚠️ **Wat het budget van de matcher níét dekt: de bakquery vóór de eerste toets en de laatste bak** (QS8-862). Beide groeien met de hele wachtrij, niet met het aantal bakken. De drempels en de meting staan in `docs/decisions/2026-12-14-het-budget-dekt-niet-wat-voor-de-eerste-toets-gebeurt.md`. ⚠️ De lokale stack heeft géén `statement_timeout`. Wie een budget wil toetsen, zet de 8 s in zijn eigen test (`alter role service_role set statement_timeout`, zoals `tests/rls/matcherbudget-via-postgrest.test.ts`), niet in de shim. 📏 Met de 8 s op `authenticator` voor de hele suite viel in CI `dagplafond-batch-tien` om op een trage runner.

### 05-11-2026 — de eerste orchestratorronde, en wat er open bleef

**De rolverdeling staat op `main`** (PR #652): orchestrator, bouwsessies zonder PR,
batchsessie — `docs/PROMPT-SESSIE.md` §12, met het logboek in Linear QS8-667.
Baan A (deze sessie) leverde twee takken af, allebei zonder PR, allebei In Review,
en allebei met `git merge-tree` schoon tegen `main` = `b7586a11`:

| Issue | Tak | Sha | Wat |
|---|---|---|---|
| QS8-651 | `claude/awesome-fermat-pp7z2v` | `31fd0ab4` | `enigeOfGekozen()` in `src/modules/buddies/deling.ts`: bij twee of meer groepen of mensen geen stille eerste meer bij de hulpvraag, de begunstigde van een straf, de vervangende getuige en de deelknop van De Lijst. Rij 41 in beslisdocument 002 |
| QS8-668 | `quintenstrijdonk/qs8-668-nevenschadetestts-valt-sinds-november-om-op-een-vaste-moment` | `66cdcfee` | `nevenschade.test.ts` rekent haar seizoensmomenten uit de fixture met de helper `seizoensmomenten()` (bestand seizoensmoment.ts in tests/rls, alleen op die tak tot de batch landt); de registerrij in `scripts/jobbereik-controle.mjs` volgt mee |

✅ **Na de merge van PR #651 (batchsessie, 05-11-2026 10:25 UTC, `1d5ae19b`):** punt 1 en 2 hieronder zijn geland. QS8-669 en QS8-668 zitten in de batch, de CI was groen op `80c1c7fd`, en de ER-rijen zijn ingevouwen. Punt 3 en 4 staan nog open. Erbij kwam: `zod` (high) en `shell-quote` (critical) zijn met PR #654 (QS8-670 en QS8-671) bijgewerkt. Zod telt daardoor sinds 4.6 codepunten; `CLAUDE.md` (sectie *Emoji*) zegt dat sinds QS8-673 ook, en de telling staat onder `tests/beloftes/zod-telt-codepunten.test.ts`, zie `docs/decisions/2026-11-05-zod-telt-sinds-4-6-codepunten.md`.

⚠️ **Wat er open bleef, in volgorde van wat het blokkeert:**

1. **QS8-669 — `audit:controle` rood op `main` en op elke tak** (`shell-quote`
   critical, `zod` high, `glob`, `minimatch`, `deepmerge` nieuw; `uuid`,
   `decode-uri-component` en `node-forge` veranderd; `braces` verdwenen). Een
   baan-B-sessie heeft de tak sinds 09:53 UTC; mijn claim weigerde terecht.
   **Tot dit landt is élke PR naar `main` rood op twee jobs**, ook de batch-PR
   #651, die daarom op draft staat (besluit van Quinten, 10:00 UTC).
2. **De batch** neemt daarna de twee takken hierboven mee; de vijf ER-rijen uit
   de afleverregel van QS8-651 moeten door de batchsessie in
   `docs/ENGINEER-REVIEW.md` gevouwen worden — een bouwsessie raakt dat bestand
   niet. Twee ervan zijn bevindingen buiten de diff: het doelscherm toont met
   `commitments.find((c) => c.type === 'penalty')` de óudste straf, ook een
   ingetrokken (Middel), en wie alleen in een gearchiveerde groep zit ziet een
   strafformulier zonder uitweg (Laag).
3. **Teamgroepen (QS8-649): herbevestigen vóór de eerste migratie** dat een
   gebruiker met *alleen* een teamgroep die groep als "de enige" krijgt bij een
   hulpvraag of straf. `enigeOfGekozen()` kent geen teamgroepen; de aanroeper
   moet filteren. Staat in `docs/decisions/2026-11-05-de-eerste-groep-is-geen-keuze.md`
   §3 en hoort als reactie op QS8-649 (orchestrator).
4. **Zondag 08-11 reviewt Quinten**; het klikpad staat in QS8-667. Ronde 2 daarvan
   is QS8-651 en kan alleen als de batch zaterdag gemerged en gedeployd is.

### De valkuilen van die dag

⚠️⚠️ **`main` stond sinds 12-10 rood op zijn geplande runs, zonder dat er een
commit bij kwam, en niemand zag het.** 📏 De push-run van 06-10 was groen; de
schedule-runs van 12-10, 19-10, 26-10 en 02-11 op dezelfde sha waren rood. Twee
oorzaken die allebei van de klok of van het npm-register komen en niet van de
code: een vaste `MOMENT` tegen een `now()`-relatieve fixture (QS8-668) en nieuwe
advisories (QS8-669). `hoofdrun:stand` kijkt ná een merge; een schedule-run
kijkt niemand na. **Lees bij het begin van een ronde de laatste schedule-run op
`main`**, niet alleen de laatste push-run — en zeg erbij welke het was.

⚠️⚠️ **Een rode RLS-stap verbergt de stap erna.** De stap *Elke controle die de
database nodig heeft* was sinds 06-10 op geen enkele run gedraaid, want hij
staat achter de RLS-stap. Toen QS8-668 die groen maakte, viel hij voor het eerst
om — op `jobbereik:controle`, waarvan het register `ZONDER_GRENS` op de
aanroeptekst letterlijk sleutelt en mijn wijziging die tekst veranderde. Lokaal
is die stap zonder database niet te meten; de poort zegt dan "ongemeten" en dat
is correct maar leeg. **Verander je de tekst van een `.rpc('…')`-aanroep in
`tests/`, kijk dan in `ZONDER_GRENS` of hij daar staat** — en lees na een groene
RLS-stap altijd ook de stap erna.

⚠️ **De derde vaste datum in dezelfde testfamilie verliep.** `2026-05-13` →
`2026-11-15` → `2026-10-01`, elke keer met de uitleg erbij waarom díe datum
klopte. Een datum die een `now()`-relatieve fixture moet raken is een tijdbom
met een opschrift; **bereken het moment uit de fixture** — de vorm staat in
`seizoensmomenten()` op de tak van QS8-668 (bestand seizoensmoment.ts in
tests/rls; op deze tak bestaat het nog niet, daarom hier zonder pad). Grep op
`p_op: '20` en `MOMENT = '` vond verder niets.

⚠️ **De claim-commit zegt niet wíe er zit.** De orchestrator las de claim op
QS8-668 als werk van de batchsessie en liet Quinten besluiten dat zij het mocht
bouwen — terwijl de claim de mijne was en het werk al af. `npm run claim`
voorkwam het dubbele werk op QS8-669 wél (de andere sessie was vijf minuten
eerder), maar een claim draagt alleen een tijdstip. **Zet je sessie-id in de
AFGELEVERD-regel en meld een claim meteen in het logboek-issue**, anders raadt
de volgende lezer wie er zit.

⚠️ **Een cloudsessie krijgt de RLS-suite niet lokaal.** De Postgres-binaries
staan er, de PostgREST-download werd door de omgeving geweigerd. De meting is dan
de CI-run op de afleversha — zeg dat in de afleverregel en lees die run ook
echt, want de eerste bleek rood op iets anders dan verwacht.

⚠️ **De security-reviewer vond wat de tests niet konden zien.** De regel van
QS8-56 (*bij één groep wordt een oude keuze genegeerd*) stuurde na "kies
Vrienden, ontkoppel Vrienden" de hulpvraag stil naar de overgebleven groep, met
de keuzelijst verborgen. Een bronscan kan toestandsovergangen in een gemount
component niet toetsen; dat is de klasse waar de reviewagent voor is. De regel is
omgedraaid; `docs/decisions/2026-11-05-de-eerste-groep-is-geen-keuze.md` §3.

### 05-11-2026, tweede ronde — QS8-672 en QS8-673, en wat er open bleef

De orchestrator plande om 11:45 UTC twee banen in (QS8-667); baan A (deze
sessie) bouwde ze na elkaar, allebei zonder PR, allebei In Review:

| Issue | Tak | Sha | Wat |
|---|---|---|---|
| QS8-672 | `quintenstrijdonk/qs8-672-wachtwoord-bovengrens-telt-codepunten-bcrypt-kapt-op-72` | `5f9ef03a` | De wachtwoord-bovengrens telt **bytes**: `telBytes()` erbij in `src/shared/tekst` als vierde telling, `.max(72)` eruit, melding in nl en en noemt getal én eenheid. GoTrue weigert boven 72 bytes met een 400 en kapt níet af (aan de bron gelezen, `master`; niet tegen het project gemeten). `vertaal()` in `src/modules/auth/api.ts` kreeg een tak voor *longer than*, want de algemene wachtwoordtak gaf het omgekeerde advies |
| QS8-673 | `quintenstrijdonk/qs8-673-zods-tekstlengte-telling-staat-nergens-onder-test-en-vijf` | `639e925b` | Een belofte-test die Zod's telling vastlegt naast `telTekens()` en de vijf kale `.max(n)`-schema's tegen de CHECK-getallen van productie; tegen zod 4.4.3 in `node_modules` vallen 12 van de 15 om. De sectie *Emoji* in `CLAUDE.md` en dertien commentaren zeggen nu wat onder welke versie gemeten is. Punt 4 alleen-lezen op productie gemeten: geen clientgrens ruimer dan zijn CHECK |

⚠️ **Wat er open bleef, in volgorde van wat het blokkeert:**

1. **PR #655 (QS8-672) is gemerged, en de ER-rij van 06-09-2026 (regel 534,
   `WACHTWOORD_MAXIMUM`) is daarbij dichtgezet.** De onjuiste zin *"door bcrypt
   stilzwijgend op 72 bytes afgekapt"* is weg: GoTrue weigert (aan de bron
   gelezen, niet tegen het gehoste project gemeten, zie punt 5).
2. **PR #656 (QS8-673) is op Quintens woord gemerged als `769b37d5`**, met een
   eigen `--no-ff`-merge voor het issue. `CLAUDE.md` (sectie *Emoji*) zegt nu
   wat onder welke versie gemeten is, en de telling staat onder
   `tests/beloftes/zod-telt-codepunten.test.ts`. De CI was groen op `7ef454e1`.
3. **QS8-641 wacht op de batch van QS8-233**, en die wacht op QS8-634 (besluit
   van Quinten, 05-11 07:55 UTC). Productie draagt 0299–0302 die `main` niet
   heeft; elke nieuwe migratie vanaf `main` botst daarop.
4. **Punt 3 en 4 van de eerste ronde staan nog**: de teamgroep-herbevestiging
   voor QS8-649 (als reactie op dat issue gezet), en de review van zondag 08-11.
5. **Drie handmetingen die alleen Quinten kan doen**, uit de reviews van deze
   ronde: één aanmelding met een wachtwoord van 73 bytes tegen een wegwerpadres
   (of de GoTrue-versie van het project lezen) om *weigert, kapt niet af* ook
   voor het gehoste project te zien; aanmelden met een emoji-wachtwoord op een
   echt iOS- of Android-toestel (`TextEncoder` op Hermes is niet gemeten, al
   gebruikt `src/lib/observability/edge-rapport.ts` hem al op het clientpad);
   en de tak `quintenstrijdonk/qs8-651-…` @ `3b06ff01` — een tweede, niet
   gemergede implementatie van QS8-651 uit een dubbele sessie — van de remote
   halen, want een cloudsessie kan dat niet.
6. **Twee kleine vervolgen, geen issue waard tot iemand ze wil**: de zeef in
   `src/modules/ai/uitvoer.ts` telt met `.length` en is daarmee strenger dan
   het schema (kost hooguit een AI-voorstel met veel emoji); en de nieuwe test
   leest de zod-versie uit het pakket via de exports-regel voor `package.json`,
   waar `core.version` uit `zod` robuuster is.

### De valkuilen van die ronde

⚠️⚠️ **Een ijking die uit `HEAD` herstelt, ijkt `HEAD`.** De eerste ijkingsronde
van QS8-672 zette elke mutatie terug met `git checkout -- <bestand>` — en dat
zette óók het ongecommitte werk terug. Drie mutaties liepen daardoor tegen de
óude code en gaven alle drie dezelfde ene rode test. Het viel op doordat `<=`
naar `<` onmogelijk hetzelfde rood kan geven als *de grens weg*. **Sla je werk
eerst op als patch (of commit het) en herstel daaruit**; en als twee
onverenigbare mutaties hetzelfde rood geven, is de ijking kapot, niet de test.

⚠️⚠️ **Een ER-rij droeg een bewering die niemand gemeten had.** De rij van
06-09 zei dat bcrypt een te lang wachtwoord *stilzwijgend afkapt*; het issue
zette terecht als eerste criterium *meet dat eerst*, en de meting zei het
omgekeerde (GoTrue weigert met een 400). De *wordt zwaarder als* van die rij
was dus al die tijd een aanname die als feit stond. **Lees bij een rij die een
externe component iets toedicht of er een 📏 bij staat** — en zo niet, meet
voordat je erop bouwt.

⚠️ **Wat een dependency telt is een eigenschap van de dependency, en dertien
commentaren stelden het als eigenschap van de code.** Het issue noemde vijf
plekken; de grep die *Wie bezit welk feit* voorschrijft vond er dertien, en de
`code-critic` nog een veertiende die ik gemist had. De conclusie in al die
commentaren (`telTekens()`) was goed; alleen de reden was verlopen. **Schrijf bij
zo'n feit de versie waaronder het gemeten is**, dan verloopt het zichtbaar in
plaats van stil.

⚠️ **Een formatter zonder projectconfig herschrijft tienduizend regels.** `npx
prettier --write` op vier bestanden zette de i18n-catalogi (bijna 5000 regels
per stuk) om naar dubbele aanhalingstekens, want dit project heeft geen
Prettier en geen `.prettierrc`. Teruggedraaid en de edits opnieuw gezet. **Kijk
eerst in `package.json` welke formatter er ís**; hier is dat alleen ESLint.

⚠️ **De reviewer weerlegde mijn eigen ijkingsverhaal.** Het beslisdocument van
QS8-673 noemde twee gezinsgevallen "bewaken de naad niet"; de `code-critic`
rekende voor dat ze tegen een sprong naar grafemen juist de énige bewaking zijn,
en dat die richting beredeneerd was en niet geijkt. **Een ijkingstabel hoort
per richting te zeggen wat er gemeten is en wat beredeneerd** — en de lichte
review loont ook bij een issue dat alleen tests en commentaar raakt.

⚠️ **Alleen-lezen op productie is wél een meting.** Punt 4 van QS8-673 (heeft
elke kale `.max()` dezelfde grens als zijn CHECK) stond in het issue als
*zonder database ongemeten*. Eén `pg_get_constraintdef`-query via de
Supabase-MCP, alleen lezen, gaf alle 44 lengte-CHECKs in één keer. **"Geen
lokale stack" is niet "geen database"**: voor een lezende vraag is productie
bereikbaar, en dat mag van de bouwprompt — schrijf dan wel op dat de bron
productie is en dat die 0299–0302 vóórloopt op de map.

⚠️ **Het logboek kreeg een tijdstip dat zestien minuten in de toekomst lag.** De
afleverregel van QS8-673 in QS8-667 zegt *12:58 UTC* en is om 12:42 geplaatst;
een typefout, maar in een logboek dat juist bestaat om te zeggen wie wat wanneer
deed. **Lees de klok, typ hem niet uit het hoofd.**

### 03-11-2026 t/m 05-11-2026 — zakelijk gebruik is besloten en niet gebouwd

⚠️ **De stand en de volgorde staan in `docs/WERKVOORRAAD.md` en in Linear, en bewust alleen
daar** (QS8-125). Dit blok zegt alleen wat een nieuwe sessie moet weten om niet de verkeerde
kant op te bouwen.

- **Er is een poort.** QS8-649 sluit af wat open staat voordat het eerste issue een
  organisatie-tabel aanmaakt. De epic is QS8-650 (QS8-651 t/m QS8-666). **De eerste
  organisatie-migratie, QS8-652, is geblokkeerd door QS8-649.** QS8-651 (een expliciete
  groepskeuze in plaats van "de eerste groep") staat los en mag eerder.
- **De besluiten**, met per besluit het advies en wat een afwijking kost, staan in
  `docs/decisions/2026-11-03-zakelijk-gebruik-met-organisaties-en-teamdoelen.md`. Het
  datamodel op papier, de issueknip en de acceptatiecriteria staan in
  `docs/decisions/2026-11-03-spec-organisaties-en-teamdoelen.md`, en de vragen voor een
  jurist in `docs/research/vragen-voor-de-jurist-organisaties-en-teamdoelen.md`. A57 (het
  klassement in elke groep) is niet gebouwd en heeft zijn eigen antwoorden in
  `docs/decisions/2026-09-03-een-klassement-in-elke-groep.md`.
- **Wat er in de grondwet veranderde:** `CLAUDE.md` domeinregel 4, 7 en 10 en de
  projectregel Doel, en `PRD-accountability-app.md` §2.4 en §2.5, op 04/05-11-2026.
- **Niets hiervan is gebouwd**, en er is geen migratie aangemaakt.

### De valkuilen van 03-11 t/m 05-11-2026 — alle in mijn eigen metingen

- **⚠️ Een teller die tekst telt, telt ook commentaar (05-11).** Het aantal plekken dat
  `is_group_admin()` aanroept ging in drie metingen van een lijst met meldingsfuncties erin
  (een treffer was aan de laatste functiedefinitie erboven toegewezen), via twaalf functies,
  naar **negen functies en drie policies**. Die twaalf telden drie functies mee die de helper
  alleen in commentaar noemen. 📏 Wat de fout aan het licht bracht was het lezen van twee van
  die functies: de commentaren legden zelf uit waarom ze rechtstreeks op de tabel werken.
  **Strip commentaar vóór je telt wat code doet, en lees de verdachten voordat je het getal
  opschrijft.** Het getal staat in het zakelijke beslisdocument (besluit 34 en 36), met de
  beperking dat een script bestanden las en geen database.
- **⚠️ Een issue op Done is niet hetzelfde als gebouwd, en een verwijzing is niet
  hetzelfde als een onderbouwing (04-11).** 📏 QS8-272 (A57) staat op Done, maar zijn
  beschrijving zegt "De bouw staat nog open", en `groep_klassement()` poort in migratie 0141
  (r.267) nog op `lid_van_open_groep()`. QS8-128 (A44) verwijst voor zijn onderbouwing naar
  `docs/decisions/006-besluitenronde-24-08.md`, dat A44 niet bevat. **Lees het issue én zijn
  reacties, en toets wat het beweert aan de code of het document waarnaar het wijst.**
- **⚠️ Dat de gebruiker een netwerkwijziging deed, betekent niet dat de lopende sessie hem
  ziet (04-11).** 📏 Vier domeinen gaven `403` op de proxy-verbinding (`curl -I`, alleen de
  statuscode) terwijl GitHub doorkwam, en een dag later nog steeds. Of een wijziging pas voor
  een nieuwe sessie geldt, is niet vastgesteld. **Meet de bereikbaarheid met één statuscode,
  probeer niet te omzeilen, en schrijf op dat het ongemeten is.** Dit is wat punt 1 van de
  poort QS8-649 openhoudt.

  ✅ **Deels beantwoord op 10-11-2026, gemeten.** Via `create_environment` met
  `switch_session: network_only` ging `habithuddle.com` in een lopende sessie binnen seconden
  van `403` op de CONNECT naar `200`. Dat is de route met de omgevingstools. Of dezelfde
  wijziging, door de gebruiker in het menu gedaan, ook een lopende sessie bereikt, blijft
  ongemeten; de tool waarschuwt zelf dat de proxy een gecachte weergave tot ongeveer een uur kan
  houden. Vraag dus een omgeving aan met een concrete behoefte in plaats van te wachten op een
  menuwijziging, en meet daarna met één statuscode.
- **⚠️ Tel rijen en geen nummers (04-11).** De issueknip uit het spec-voorstel noemde "elf"
  issues, maar nummer 7 is gesplitst in 7a en 7b: het zijn er **twaalf**. Neem aantallen uit
  de tabel zelf.
- **⚠️ Twee valkuilen van de Linear-koppeling.** `replace_range` laat de `to`-tekst staan: zet
  je hem ook in de vervangtekst, dan staat hij er twee keer en faalt de volgende bewerking op
  "matches 2 locations" (de patch is atomair, dus er is niets opgeslagen). En een
  issueverwijzing naast vetgedrukte tekst wordt door Linear geëscaped, waardoor er losse
  sterretjes zichtbaar staan.

## WERKAFSPRAKEN — houd deze aan

1. **Werk landt sinds 23-08 via een PR op GitHub**, niet meer met een lokale
   `--no-ff` merge. PR #1 is de eerste; hij is via de GitHub-UI gemerged met een
   merge-commit, zodat de losse commits leesbaar blijven (squashen slaat de
   Nederlandse berichten plat). Voorwaarde blijft dezelfde: groene
   typecheck/lint/test/build vóór de PR opengaat.

   **Eén branch per Linear-issue**, met de naam die Linear zelf voorstelt — dan
   koppelt Linear de branch, de PR en het issue vanzelf aan elkaar. Vastgelegd in
   `CLAUDE.md` op 23-08-2026; dit bestand zei tot dan "één branch per epic" en
   dat geldt niet meer.

   ⚠️ Raakt je werk meerdere issues, dan zijn het **meerdere branches en meerdere
   PR's**. PR #1 deed het anders — acht issues op één branch met een zelfbedachte
   naam — en toen koppelde Linear niets, dus zijn alle acht statussen met de hand
   bijgewerkt. Leunt een issue op een ander, gebruik dan de blokkeerrelatie in
   Linear en land ze in volgorde.

   ⚠️⚠️ **Krijg je één vaste branch opgelegd, dan kun je deze afspraak niet
   houden — en dan claim je met `--hier`.** Dat is sinds QS8-620 de weg; de regel
   staat in `CLAUDE.md` bij *Versiebeheer* en de onderbouwing in
   `docs/decisions/2026-10-05-de-claim-ziet-een-vaste-sessiebranch-nooit.md`.
   Draai je de claim níet, dan ziet de andere sessie je werk nergens: dat is wat
   QS8-603 twee keer liet bouwen. **De naam van je branch is dan geen nalatigheid
   maar een gegeven; het overslaan van de claim wél een keuze.**
2. `gh` werkt (ingelogd als QS86-bot, scopes repo, workflow, read:org, gist).
   Roep hem aan via het volledige pad: `"C:\Program Files\GitHub CLI\gh.exe"` —
   de PATH van een sessie is ouder dan de installatie. PR's kunnen dus, maar we
   mergen nog steeds lokaal; overleg als je dat wilt veranderen.

   ⚠️ **Achterhaald sinds 23-08-2026 (afspraak 1 hierboven), gemarkeerd 05-11-2026:** *"we mergen
   nog steeds lokaal"* is onwaar. Werk landt via een PR met een merge-commit (`CLAUDE.md`, *Versiebeheer*).
   Het `gh.exe`-pad is Quintens machine. In de cloudsessie van 05-11-2026 was `gh` niet
   beschikbaar voor PR's en liep alles via de GitHub-MCP; `gh api -X GET search/…` was er alleen
   voor zoeken.
3. Migraties mogen direct op het echte project (ref `wehgocadxehottiiyvsc`).
   **Nummer verder vanaf 0072.** Elke migratie idempotent, met een rollback-pad
   in de kop.

   ⚠️ **Achterhaald, gemarkeerd 05-11-2026:** het nummer kies je niet met de hand en *"verder vanaf
   0072"* is een stand van 23-08. Begin met `npm run migratie:nieuw -- "naam"` (`CLAUDE.md`,
   *Commando's*). En *"mogen direct op het echte project"* is sinds 22-08 een afweging en geen
   vrijbrief (`CLAUDE.md`, *Beslisbevoegdheid*): `pg_dump` vooraf, een rollback-pad in de kop, en
   je verantwoordt het in het beslisdocument.

   ⚠️ **Sinds QS8-122 hoort er een stap bij:** de MCP-tool zet een tijdstempel
   als versie neer, ongeacht hoe je het bestand noemt. Lijn hem daarna uit — één
   UPDATE, beschreven in `docs/DEPLOY.md` §2.2 — en draai
   `npm run register:controle`. Die wordt rood als je het vergeet.
4. Vóór elke merge: `npm run typecheck`, `npm run lint`, `npm test`,
   `npm run build` — **én lees de testteller vóórdat je commit.**

   ⚠️ **Onvolledig, gemarkeerd 05-11-2026:** de poort is `npm run poort`, en niet deze vier. Die
   draait ook beide testsuites en elke `*:controle`, en CI draait dezelfde lijst
   (`CLAUDE.md`, *Commando's*). Deze vier laten de controles weg waarop een PR al eens rood ging.

   ⚠️ **Draai de suite en de commit nooit in één commando.** Dat is op 22-08
   misgegaan: ik las de uitslag pas achteraf en had toen al gecommit. De inhoud
   bleek in orde, de volgorde niet.

   ✅ **A47 is op 24-08 opgelost** (QS8-119). Er zat één aanwijsbare oorzaak
   onder: het inhalen van een gemiste ketting-mijlpaal plaatst beide berichten in
   één transactie, dus met dezelfde `created_at`, en de test sorteerde daarop.
   10 van de 10 rondes schoon met een verse database.

   ⚠️ Staat er "skipped" bij `tests/rls/`, dan heb je géén RLS-dekking gedraaid
   en zegt groen niets over autorisatie. Draai `npm run rls:stack` en
   `npm run rls:lokaal` — dat kost tien seconden en vraagt geen credentials.
   Zie WERKVOORRAAD §3b.
5. **Reviewagents naar risico, niet naar schema** (herzien 20-08-2026, zie
   CLAUDE.md regel 19 voor de onderbouwing):
   - **`security-reviewer` draait direct**, bij elke wijziging die auth, RLS,
     punten, goedkeuring, commitments of een nieuw groepszichtbaar oppervlak
     raakt. Nooit uitstellen: die bevindingen stapelen op wat je erbovenop bouwt,
     fouten worden gekopieerd naar de volgende functie, en de database is nu nog
     leeg — dat is tijdelijk.
   - **`code-critic` en `critical-user` één keer per milestone**, samen in één
     opdracht. Hun vondsten rotten niet: dode code en copy kosten over drie
     maanden evenveel om te repareren. Samen in één opdracht scheelt ongeveer een
     derde, want ze lezen anders dezelfde bestanden koud in.
   - Bij een puur UI-issue hoeft er dus geen enkele agent te draaien.
   - **Verifieer elke bevinding zelf voordat je hem verwerkt.** In de ronde van
     20-08 was de zwaarste bevinding aantoonbaar onjuist — ze las een
     migratiebestand waar de gedeployde functie strenger was — terwijl twee
     andere kritieke bevindingen wél klopten.
   - Wat je uitstelt vang je zelf op met een controlepas: dode code, dubbele
     teksten, ontbrekende loading-/error-/lege staat, een component dat op het
     verkeerde scherm kan belanden, en copy die een regel uitlegt die de
     gebruiker anders moet raden.
6. Werk Linear bij zodra iets af is, niet aan het eind.

   ⚠️ **"In Review" heeft sinds 23-08 wél een betekenis** en de oude regel
   ("gebruik hem niet, er is geen reviewer") is achterhaald door werkafspraak 1.
   Hij betekent nu: *het werk is af en gemeten, maar het zit in een PR die nog
   niet gemerged is.* Dat is precies wat er tussen het openen en het mergen van
   PR #1 gebeurde met QS8-116, 118, 120 en 121; bij de merge zijn ze op Done
   gezet. **Zet niets op Done zolang de code alleen in een open PR staat** — dan
   liegt het bord zodra die PR alsnog dichtgaat.
7. Loop je vast op iets dat mijn beslissing of toegang vraagt: zet het in
   `docs/Q-TODO.docx` en ga door met het volgende issue. Niet wachten.
8. **`CLAUDE.md` niet inlezen — je hébt hem al** (02-09-2026). Een subagent krijgt
   de volledige CLAUDE.md-hiërarchie automatisch in zijn startcontext; alleen de
   ingebouwde Explore en Plan slaan hem over, en onze zeven agents zijn eigen
   agents. Een `Read` erop is dus een tweede kopie van ruim tienduizend tokens,
   koud, per agent-start — en `/feature` ketent er meerdere.

   ⚠️ **Zet de regels ook niet in de agentbestanden.** Dat lost de tokens op en
   maakt er een erger probleem voor terug: één feit op zeven plekken. De
   eigendomsregel uit `CLAUDE.md` bestaat omdat kopieën gaan afwijken, en
   `docs:controle` bewaakt precies dat. Verwijzen mag, herhalen niet.

## VALKUILEN die deze codebase al een keer gekost hebben

- **⚠️⚠️ Een knip die niet `zonderCommentaar` heet, ontloopt zijn register — 21-09,
  QS8-579.** `knip:controle` matchte op naam, en 📏 **tien** knippen liepen
  daaromheen. Twee faalden open: één liet een zelf-opgemaakte datum door zodra er
  een URL vóór stond, en één verklaarde twee uiteenlopende kopieën van
  `shared/time` gelijk — correctheidsregel 7.

  **De vorm om te herkennen:** één regex die vanaf een `//` tot het regeleinde
  knipt. Die eet alles op ná de `//` van een URL. De gedeelde knip uit
  `scripts/zonder-commentaar.mjs` gooit een regel weg die mét `//` begint en
  heeft dat probleem niet. `knip:controle` kijkt nu naar het lichaam en meldt de
  elfde vanzelf.

  ⚠️ **En de les ernaast, voor de tweede keer in twee issues:** een testbestand
  dat in zijn kop uitschrijft waaróm het geen knip nodig heeft, kan half gelijk
  hebben. Eén kop noemde grendel 4 als vangnet; gemeten viel de mutatie op
  grendel 2, via een parser die op hol sloeg. **Meet zo'n kop in plaats van hem
  te geloven** — en kijk wélke test omvalt, niet dát er een omvalt.

- **⚠️⚠️ Een bevestigende `toContain` op ruwe bron toetst het bestand en niet de
  belofte — 21-09, QS8-568 en QS8-574.** `expect(bron).toContain('koppel(')` is
  ook waar als die aanroep uitgecommentarieerd is, en bij een tijdelijke
  uitschakeling blijft de naam juist wél staan, in de comment. 📏 Acht
  belofte-tests droegen die vorm en alle acht faalden open — waaronder de twee
  die bewaken dat de storage-emmers **privé** zijn.

  **Wat je doet:** knip op de leesplek en niet per `expect`, dan dekt hij ook de
  toetsen die er later bij komen. `zonderCommentaar` uit `tests/beloftes/roept-aan`
  voor JS/TS, `zonderCommentaarSql` uit `scripts/zonder-sql-commentaar.mjs` voor
  een migratie. `npm run belofteknip:controle` wordt rood als je het vergeet.

  ⚠️ **Een `.not.toContain()` hoeft niet** — die faalt dicht. Commentaar kan hem
  alleen rood maken, nooit stil groen.

  ⚠️⚠️ **En de val eronder is de duurdere: twee van deze acht bestanden hadden in
  hun eigen kop uitgeschreven waaróm ze geen knip nodig hadden.** Het argument
  was *"een patroon dat niet in proza kán voorkomen"* — en dat klopte voor proza
  en niet voor een uitgecommentarieerde échte regel. CLAUDE.md zegt het:
  **een afwijking die je onderbouwt is duurder dan een die je vergeet.** Kom je
  zo'n kop tegen, meet hem dan in plaats van hem te geloven.

- **⚠️⚠️ Twee blokken in `eslint.config.js` die dezelfde regelnaam zetten zijn
  niet allebei van kracht — 11-09, QS8-423.** Flat config **vervangt** de opties
  van een regel in plaats van ze samen te voegen: overlappen de `files` van twee
  blokken, dan wint het láátste volledig en is het eerste er niet meer.

  Dat kostte een nieuwe laaggrendel zijn hele werking. Hij stond er als
  `no-restricted-syntax`, las goed, en het tijdblok verderop zet diezelfde naam
  over `src/**`. 📏 `npm run lint` gaf **exitcode 0**, de config laadde, en er
  was geen grens. De ijking was het enige dat het zag.

  **Twee dingen om te doen.** Draai `npx eslint --print-config <een bestand uit
  het bereik>` en kijk of jouw opties er écht in staat — niet of de regel in het
  bestand staat. En kies liever een regelnaam die nog niet gebruikt wordt:
  `import/no-restricted-paths` botst niet met `no-restricted-syntax` en dekt
  bovendien `await import()`, wat `no-restricted-imports` níet doet (die hangt
  aan `ImportDeclaration`). 📏 Dat laatste gat is hier niet theoretisch — er
  staan veertien dynamische imports in de repo, twee in productiecode.

  `tests/scripts/laaggrenzen.test.ts` bewaakt dit nu voor beide laaggrenzen, met
  een blok dat via `calculateConfigForFile()` toetst dát de regel de opgeloste
  config overleeft. **Een gemiste vorm en een opgegeten regel zijn twee
  verschillende fouten**, en de gevallen vinden de tweede alleen bij toeval.

- **⚠️ Een verhuisd bestand onderbouwt zijn oude plek — 11-09, QS8-423.** Vijf
  verplaatste bestanden droegen een uitgeschreven argument voor een map waar ze
  niet meer stonden. Dat is duurder dan een omissie: een omissie valt op, een
  argument leest de volgende persoon als een reden om niet te twijfelen.

  📏 `padverwijzing:controle` ziet dit niet, en dat is correct gedrag — die vindt
  een pad dat niet bestáát, niet een bestand dat ergens anders staat dan zijn kop
  beweert. **Loop bij elke `git mv` de kop van het bestand na**, en vraag of de
  meting die erin staat nog hetzelfde antwoord geeft. Meestal staat de meting nog
  en is alleen de conclusie verhuisd.

- **⚠️⚠️ `is distinct from` is niet de nulls-veilige `<>` — 10-09, QS8-406.** Een
  CHECK `a is distinct from b` op twee nullable kolommen weigert de stand waarin
  ze **allebei** `null` zijn: 📏 `null is distinct from null` geeft `false`.

  Dat kostte hier bijna het aanmelden, niet de feature: `handle_new_user()` maakt
  bij elke nieuwe gebruiker een profielrij met die kolommen leeg, dus de trigger
  viel om op een CHECK die over meldingen gaat.

  **Vraag bij elke CHECK op een nullable kolom: welk pad vult deze tabel nog
  meer?** Een CHECK op een tabel die door een trigger gevuld wordt, is een CHECK
  op dát pad — ook als je dat pad niet in gedachten had. En zet het geval apart
  onder test: "aanmelden blijft werken" is een andere belofte dan "de lege stand
  mag", ook al breken ze hier samen.

- **⚠️⚠️ Een kolom toevoegen aan `profiles` is twee handelingen, niet één —
  10-09, QS8-92.** `mijn_profiel` is de view waarlangs de eigenaar zijn eigen rij
  leest, en die is een **bevroren projectie**: `select p.*` wordt bij het
  aanmaken geëxpandeerd tot een vaste kolomlijst. Een nieuwe kolom verschijnt er
  dus niet vanzelf in.

  **Zet die view opnieuw in dezelfde migratie** (`create or replace view` mag
  kolommen aan het eind toevoegen). Vergeet je het, dan is er niets kapot en
  niets rood: de kolom bestaat, de grant staat er, de policy klopt, en de
  eigenaar kan alleen zijn eigen waarde niet lezen. `tests/rls/mijn-profiel-is-volledig.test.ts`
  vangt het sindsdien, als regel en niet als lijst namen.

  ⚠️ En de tweede helft: `updateProfiel()` kopieert veld voor veld met
  letterlijke namen. Staat je kolom daar niet, dan valt hij stil uit élke patch —
  het scherm meldt succes en er verandert niets. 📏 Dat is niet door een test
  gevonden maar door `npm run kolomrechten:controle`, die vier UPDATE-grants "die
  niets gebruikt" meldde. Een controle op rechten die een kapotte keten vindt.

- **⚠️⚠️ Een controle die op een gegenereerd blok landt, toetst zijn eigen
  fixture — 09-09, QS8-404.** `docs:controle` had één meetbare tak, en die pakte
  in `WERKVOORRAAD.md` de eerste treffer: het `STAND`-blok dat `npm run stand`
  genereert. 📏 Die dag noemde de eerste alinea van dat bestand een maptelling en
  een achterstand die er allebei acht migraties naast zaten, en de controle was
  groen. **De getallen staan hier met opzet niet** — `WERKVOORRAAD.md` bezit die
  stand, en dit document is er twee keer eerder op betrapt hem over te schrijven.

  ⚠️ 📏 Dat is trouwens gemeten en niet bedacht: de eerste versie van déze
  valkuil citeerde die twee getallen wél, en `docs:controle` werd er meteen rood
  van — tak B, "dit feit staat ook in VOLGENDE-SESSIE.md".

  **Vraag bij elke controle die tekst leest: staat naast het geschreven exemplaar
  van dit feit ook een gegenereerd exemplaar?** Zo ja, dan kiest "de eerste
  treffer" vrijwel altijd het gegenereerde — dat staat in een vast blok en dus op
  een voorspelbare plek — en bewijst je controle niets over de rest.

  ⚠️ En de tweede helft, die hier een tweede poging kostte: **een ijking die zijn
  geval door een pad voert dat een éérdere grendel al afvangt, bewaakt niets van
  wat hij belooft.** De test die een zin uit `CLAUDE.md` met rust moest laten was
  groen omdat er geen productiestand in de invoer stond — hij bereikte de regex
  die hij noemde nooit. Uitleg in
  `docs/decisions/2026-09-09-een-generator-kan-niet-liegen.md`.

- **⚠️ Een issue op Backlog betekent niet dat er niemand aan werkt — 04/05-09,
  QS8-269 en QS8-270.** Twee keer op één dag lag er al een branch mét migratie
  terwijl het issue in Linear nog op Backlog stond. De ene keer was het werk al
  gedaan (PR #198 tegen mijn #199), de andere keer ving `npm run migratie:nieuw`
  het net op tijd — die fetcht sinds QS8-247 zelf en zag een branch die
  `git branch -r` twintig minuten eerder nog niet kende.

  **Wat hieruit volgt, en het is niet "kijk beter":**

  1. **Zet het issue op In Progress vóórdat je begint.** Dat is de enige rem die
     vóóraf werkt. Achteraf ontdekken dat je hetzelfde bouwde, kost een hele
     ronde.
  2. **Een beeld van `git branch -r` is zo oud als je laatste fetch.** Fetch
     opnieuw op het moment dat het ertoe doet — vlak voordat je een migratienummer
     trekt, en dat doet `migratie:nieuw` voor je.
  3. **Kijk niet alleen naar de status maar naar de branches.** De andere sessie
     verzet de status niet; de branch is het enige eerlijke signaal.

  ⚠️ **En bouw niet door op "hij staat op Backlog dus hij is vrij".** Dat is
  precies de aanname die twee keer misging.

- **⚠️ Een belofte-test die de náám van een helper bewaakt, bewaakt zijn belofte
  niet — 03-09, QS8-213.** De test stond toe dat er precies één helper gespreid
  werd in de profielpatch, en controleerde dat met een naamlijst. De
  security-review mat wat daar doorheen kwam:

  ```
  ...herinneringStandaard({ onboarded_at: profiel?.onboarded_at ?? null })   groen (juist)
  ...herinneringStandaard({ onboarded_at: null })                            groen (fout!)
  'share_moves_by_default': false        (sleutel gequote)                   groen (fout!)
  ...{ share_moves_by_default: false }   (inline spread)                     groen (fout!)
  share_moves_by_default: false          (kaal)                              rood
  ```

  Die tweede regel is de gevaarlijke: één woord korter, leest als "de
  onboarding-standaard", en zet vanaf dat moment de dagelijkse herinnering van
  élke bestaande gebruiker terug op 20:00. Dat is precies de belofte waar die
  helper voor gebouwd is.

  ⚠️ **En de ijking wees er niet naar.** Die had de helper vervangen door een
  ándere helper, en dat wordt rood op de naamlijst — de grendel die er toch al
  lag. `CLAUDE.md` zegt bij regel 18 letterlijk: *breek de grendel die de ijking
  nóemt*. Wat de test nu doet, is kijken wat er ín de haakjes staat; en een
  gequote of berekende sleutel is rood in plaats van stil.

- **⚠️ Een test die een woord zoekt, is groen op beide lezingen van dat woord —
  03-09, QS8-202.** De pushmelding zei *"Het punt voor die week krijg je wel"*,
  wat leest als *je ontvángt het punt*, en in het Engels (*"you still take the
  point"*) nog sterker. Bedoeld was het omgekeerde: dat punt ben je kwijt.
  Domeinregel 10 zegt met zoveel woorden dat die regel niet mag verwateren, en
  dit is het énige kanaal dat iemand bereikt die de app niet opent.

  De test eronder was `.toContain('punt')`. Beide formuleringen bevatten dat
  woord. **Toets bij copy die een regel draagt de ríchting en niet het
  onderwerp** — `not.toMatch(/punt.*krijg je/)` naast `toMatch(/afgegaan/)`.

  ⚠️ De juiste zin stond al in de catalogus, bij `weekpas.punt_toch_af`. Twee
  plekken die hetzelfde moeten zeggen en niet naar elkaar wijzen, lopen uiteen —
  en de nieuwste van de twee is niet vanzelf de betere.

- **⚠️ Een feature kan af zijn, getest zijn en niets doen omdat twee jobs uit
  elkaar staan — 03-09, QS8-202.** Uitgeschreven in punt B bovenaan dit bestand.
  De korte versie: het weekoverzicht vroeg om 9:00 of er een weekpas verbruikt
  was, en de rollover verbruikt hem pas na de coulanceperiode van twaalf uur.
  Altijd nee, voor de standaardgebruiker, en de ontdubbeling maakte dat voor die
  week definitief.

  ⚠️ **Dit is regel 18 vraag 5 over tijd in plaats van over een knop.** De vraag
  *"kan een gebruiker hier daadwerkelijk bij"* heeft een tweede helft die niemand
  stelde: *"en op het moment dat dit draait, ís het antwoord er dan al?"* Bij
  alles wat op een cyclusgrens hangt — rollover, weekpas, punten, meldingen — is
  dat een eigen vraag.

- **⚠️ Leid de lijst van een controle af uit een aanroep, niet uit bestandsnamen
  — 03-09, QS8-208 en QS8-202.** De belofte-test van de wachtschermen haalt zijn
  lijst op uit wie `fetchJob()` aanroept en vond meteen een derde scherm dat niet
  in het issue stond. Een groepsgrendel die zes bestandsnamen opsomde, miste
  zowel nieuwe schermen als de transitieve weg (`DoelStandKaart` rendert
  `Weekpas`, en geen enkel scherm noemt `Weekpas` rechtstreeks).

  ⚠️ **De sterkste vorm blijft de database.** Bij de weekpas is de échte grendel
  `week_pass_events_select`, die alleen je eigen rijen geeft. Een bronscan vangt
  de fout een laag eerder waar hij nog leesbaar is, maar hij is de tweede
  verdedigingslinie en niet de eerste.

- **⚠️ Tel je voortgang af tegen de lijst, niet op vanuit je werk — 03-09.** Een
  seriële batch van acht issues leverde een eindrapportage op die "zeven van de
  acht geland" zei. Het waren er zes: QS8-192 was er tussenuit gevallen zonder dat
  iemand het merkte, en het getal is opgeteld uit wat er gedaan wás. Een optelling
  van je eigen werk kan per definitie niet zien wat je niet gedaan hebt.

- **⚠️ Twee klokken die 22 uur per dag hetzelfde zeggen, zijn geen bewijs dat je
  de goede pakt — 04-09, QS8-267.** Twee RLS-tests rekenden in UTC naast een
  grendel die op de groepsklok staat. Ze waren twee uur per nacht ten onrechte
  rood, en de andere tweeëntwintig uur blind: een test die in UTC rekent kan de
  UTC-implementatie niet van de groepsklok-implementatie onderscheiden zolang die
  twee samenvallen. Toen een migratie de grens van `current_date` naar
  `groepsdatum()` verplaatste, bleef de test dus gewoon groen — en het commentaar
  erboven bleef de oude klok noemen. ⚠️ **De reparatie is niet "de test slimmer
  laten rekenen" maar de zaak zó opzetten dat de klokken uit elkaar lopen**: geef
  de groep een tijdzone die *nu* een andere datum heeft dan UTC, dan is een
  terugval naar `current_date` altijd rood in plaats van bij toeval. Vraag bij
  elke tijdgebonden test op wélke klok de grendel staat; er zijn er hier drie.

- **⚠️ "Geen database" kan betekenen dat de database er staat en jij de verkeerde
  gebruiker bent — 04-09, QS8-268.** Vijf controles (`definers`, `klokgrens`,
  `kolomrechten`, `pin`, `zichtbaarheid`) roepen `psql` aan zonder `-U` en vallen
  terug op de OS-gebruiker. Ze melden dan *"Start de lokale stack"* terwijl die
  stack draait en de RLS-suite er wél tegen meet. ⚠️ **Een melding die de
  verkeerde oorzaak noemt, is duurder dan geen melding:** hij stuurt de lezer weg
  van de oplossing en de poort telt vijf ongemeten controles als een grens van de
  omgeving. ✅ Gerepareerd dezelfde dag. ⚠️ **De duurste helft zit niet in de
  bug maar in de omweg:** dit bestand droeg sinds eind augustus twee passages die
  zeiden dát je `PGUSER` moet zetten, mét de `export`-regel erbij. Een omweg die
  je opschrijft, houdt op een bug te zijn. Vraag bij elke "zo doe je dat hier"
  in dit bestand: is dit een eigenschap van de omgeving, of een defect dat een
  vaste vorm heeft gekregen?

- **⚠️ Een reden om iets te laten liggen, veroudert net zo hard als code —
  04-09, QS8-192.** De dossierrij zei dat expo-router geen ondersteunde manier
  exporteert om een navigatie tegen te houden. Dat was op één `package.json` na
  te meten, het klopte al acht dagen niet meer, en niemand keek — de rij is in die
  periode wél twee keer gelezen. ⚠️ **Erger nog: het gegeven wees de andere kant
  op dan gedacht.** Het ontbrekende `exports`-veld maakte een diepe import juist
  *mogelijk* in plaats van onmogelijk, en zo'n import typecheckt gewoon. Lees een
  reden altijd terug tegen de bron die hij noemt, niet tegen wat je ervan
  onthouden hebt.

- **⚠️ Een getal in een rapport leest als gemeten, ook als het geraden is —
  02-09, QS8-265.** De tokenaudit meldde als bevinding met de zwaarte "MIDDEL" dat
  `npm run poort` *"alle output ongefilterd in de context dumpt"*, en beval een
  PreToolUse-hook aan om dat af te remmen. Er was toen geen enkele meting onder;
  de redenering was "34 controles, dus veel uitvoer". Plausibel, en fout:

  ```
  npm run poort   (34 controles)   40 regels   ~305 tokens
  npm test                         11 regels   ~123 tokens
  npm run lint                      0 regels        0 tokens
  npm run typecheck                 0 regels        0 tokens
  ```

  `poort.mjs` vat zichzelf al samen tot één regel per controle. De aanbevolen
  hook zou nul tokens hebben bespaard en wél iets hebben gekost: een filter
  tussen de bouwer en de uitslag van de poort, in een project waar de tests de
  enige review zijn die bestaat.

  ⚠️ **Dezelfde fout stond twee alinea's verderop in hetzelfde rapport.** De
  audit beloofde `CLAUDE.md` van 13.348 naar ~5.000 tokens te brengen, op basis
  van de grootte van de secties zonder ernaar te kijken. Na 28 verplaatste blokken
  bleek 10.172 de bodem: wat overbleef was regel en geen geschiedenis. Verder
  omlaag kan alleen door procedure te schrappen.

  **De les is niet "meet beter" maar iets specifiekers:** dit document eist al
  *gemeten en niet beredeneerd* van elke controle en elke test. Een audit valt
  daar net zo goed onder, en juist daar voelt het overbodig — je bent immers aan
  het meten. Een bevinding met een zwaartekolom ernaast ziet er meteen uit als
  bewijs. **Zet geen getal en geen zwaarte naast een bewering die je niet hebt
  gedraaid**, en zeg het hardop als je hem alsnog moet terugnemen.

- **⚠️ Een grendel die zijn eigen categorie niet haalt, is duurder dan geen
  grendel — 31-08.** `poort.mjs` deelt elke stap in drieën omdat een controle die
  zijn sleutel niet vond *ongemeten* is en niet groen. Die indeling zat in
  `beoordeel()`, stond uitgebreid onder test, en klopte. Maar `draai()` gaf hem de
  uitvoer niet: `execFileSync` levert bij exitcode 0 alléén stdout, en juist de
  twee controles waarvoor de drieverdeling geschreven is schrijven hun
  `OVERGESLAGEN` naar stderr — want, in hun eigen woorden, *"op stdout leest
  'overgeslagen' als 'gelukt'"*.

  Gemeten en niet beredeneerd:

  ```
  execFileSync bij exitcode 0 geeft terug: ""
  spawnSync stderr: "x-controle: OVERGESLAGEN — geen sleutel"
  ```

  ⚠️ **Er was geen test die groen bleef terwijl de belofte brak — er was geen test
  die `draai()` kón raken.** `beoordeel()` was het onderdeel, "de poort meldt nooit
  groen over iets dat niet gemeten is" is de belofte, en die hing aan de naad
  ertussen. Regel 18 vraag 1.

  ⚠️ **En de reparatie faalde dezelfde dag nóg een keer, op dezelfde manier.** Een
  testbestand viel om, vitest toonde een diff met de regel
  `⚠ adviseur-controle: OVERGESLAGEN — …` uit de bróncode, en dat past exact op
  het patroon. De poort noemde een **rode** suite "ongemeten". Dat was de derde
  ronde op dezelfde val, en de eerste twee reparaties waren allebei scherpere
  tekstpatronen. **Geen enkel tekstpatroon lost dit op**: elk patroon dat de échte
  melding vindt, vindt ook een citaat ervan. De grens ligt nu om de stapsoort —
  een testsuite kan geen sleutel missen.

- **⚠️ Een controle die een gat zoekt, kijkt zelden aan de bovenkant — 31-08.**
  `migraties:controle` telt de nummers tussen het laagste en het hoogste bestand.
  Ontbreekt er iets **boven** het hoogste, dan is de reeks netjes aaneengesloten
  tot waar hij ophoudt, en meldde hij letterlijk *"De nummering is
  aaneengesloten"* terwijl er vijf migraties ontbraken.

  ⚠️ **Juist de bovenkant is het gevaarlijkst.** Een gat in het midden komt van een
  oude fout. Een gat aan de bovenkant komt van de **nieuwste** migraties — die net
  op productie draaien en waarvan de bestanden nog op een branch staan. Dat is de
  normale gang van zaken hier, en dus precies waar het vaakst misgaat.

  Het is bij toeval gevonden: een nieuwe migratie sprong over het gat heen en
  toen zat het er ineens wél tússen.

  ✅ **Gerepareerd op 31-08 (QS8-238, #119).** Stap 4 van `migraties:controle`
  kijkt nu naar wat de remote branches dragen. De ijking die het issue zelf
  voorschreef — haal het hoogste migratiebestand weg — maakt hem nu rood; daarvóór
  deed hij niets.

  ⚠️ **En daar zit de les die blijft.** De eerste reproductie klopte niet: mét
  0131 aanwezig vindt de óude controle het gat óók, want dan zit het er tússen.
  Dat was precies het toeval van vanochtend en niet de fout. Pas zónder 0131 is de
  oude controle groen. **Een reproductie die je niet naspeelt tot hij de échte
  toestand is, bewijst iets anders dan je denkt.**

  ⚠️ **Wat er nog steeds niet gemeten wordt:** stap 4 kijkt naar branches en niet
  naar `supabase_migrations.schema_migrations` op productie. Dat vraagt een
  service-role-key en blijft de tweede helft van QS8-122. In dit project schelen
  die twee weinig — de volgorde is toepassen en dán landen — maar ze zijn niet
  hetzelfde.

  ⚠️ **En stap 1 t/m 3 van datzelfde script hebben nog steeds geen enkele test.**
  Bewust niet verbouwd bij QS8-238: ze werken, en aanraken is risico zonder
  aanleiding. Maar het is exact dezelfde vorm als de bevinding hierboven — een
  controle die niemand ooit gevoed heeft. Wie aan de gereedschapskist wil werken,
  begint daar.

  ⚠️ **Deels achterhaald, gemeten 05-11-2026 — de twee alinea's hierboven (31-08).** `tests/scripts/`
  telt nu veertien testbestanden rond de migratiescripts (onder meer `migratiebranches`,
  `migratieniveau` en `migraties-uitslag`), en `uitrolstand:controle` (QS8-517) legt de
  productiestand sleutelloos naast de map, als opgeschreven meting en niet als bewijs van productie.
  **Niet nagemeten:** of stap 1 t/m 3 elk een eigen toets hebben, en of de "tweede helft van
  QS8-122" daarmee dicht is. Behandel beide uitspraken als onbewezen in plaats van als waar.

- **⚠️ Een groene testsuite meet niet of de app te gébruiken is — 30-08.** Dit is
  de duurste van de lijst, want hij gold voor het hele project tegelijk. Op 30-08
  was er 1889 keer groen, 25 controlescripts, zeven review-agents over 99.500
  regels en drie overdrachtsdocumenten die zeiden dat Fase 1 af was. Toen liep er
  voor het eerst een mens door de app: **veertien issues, vier op Urgent.** De
  Doelcoach was vanaf het web niet aanroepbaar (QS8-195) en geen enkel scherm
  buiten de tabbladen was te verlaten (QS8-211).

  Beide zijn onwrikbare regel 18 vraag 5 in zijn zuiverste vorm — elk onderdeel
  af en getest, de keten op één plek verbroken — en beide waren in tien minuten
  gebruik te vinden. **Draai de app zelf, of laat hem draaien, vóór je een feature
  "af" noemt.** Een test bewijst dat een onderdeel doet wat je hem vroeg; hij
  bewijst nooit dat er een knop naartoe leidt.

- **⚠️ De grens van je testopstelling is een blinde vlek en geen achtergrond —
  31-08.** `tests/rls/` raakt de Edge Functions niet aan, en er was geen enkele
  test die een HTTP-verzoek aan een handler deed. Precies daar zat QS8-195, en
  hij kon daar jaren zitten. De reparatie was niet "beter opletten": het
  `jsr:`-specifier wijst in `vitest.config.mts` nu naar een stub, `Deno` wordt
  vóór de import als globale gezet, en `tests/beloftes/edge-cors.test.ts` voert
  de échte handlers een echt `OPTIONS`-verzoek. **Vraag bij elke laag: wat draait
  hier waar geen enkele test bij kan, en wat kost het om erbij te komen?** Hier
  was dat twintig regels configuratie.

- **⚠️ `revoke ... from public` is in Supabase niet "van iedereen" — 28-08.**
  `alter default privileges` deelt élke nieuwe functie en tabel in `public` uit
  aan `anon`, `authenticated` én `service_role`. Wie er `public` en `anon` afhaalt,
  houdt precies de rol over waaronder iedere ingelogde gebruiker draait. Migratie
  0112 deed dat bij `seizoensrecap_cijfers()` — een `SECURITY DEFINER`-functie
  zonder lidmaatschapstoets — en die stond dus **live op productie open voor elke
  gebruiker**. Honderdtwintig regels verderop in datzelfde bestand stond het wél
  goed. **De vorm is `from public, anon, authenticated`**, en sinds 0115 bewaakt
  `tests/rls/functiegrants.test.ts` het generiek: een functie die `authenticated`
  kan uitvoeren zonder dat enige migratie dat gunt, is een geërfd recht dat
  niemand besloten heeft.

- **⚠️ Een bevinding kan als opgelost worden afgevinkt op het verkeerde bewijs —
  28-08.** Het venster van De Ketting stond op acht dagen bij een periode van
  zeven, dus twee van elke zeven dagen was de afgesloten week uitleesbaar in een
  beschermde groep. Dat is in augustus **twee keer** gesloten verklaard, met *"er
  staat een venster op `p_period_start`"* en *"gedicht in 0037"*. Beide keren is
  gemeten **dát** er een venster stond, nooit **hoe breed**. De test deed hetzelfde:
  hij legt een schakel zestig dagen terug en is groen bij een venster van 8, 80 of
  800 dagen. **Een grens toets je op de grens** — en dat is een vorm van regel 18
  vraag 3 die de tabel in `CLAUDE.md` nog niet kende: de test bewaakt de belofte
  op een plek waar hij niet kán breken.

- **⚠️ Breek je grendel echt, want nadenken vindt dit niet — 28-08, twee keer.**
  Bij de pushadres-allowlist bleef de test groen terwijl de `https`-eis was
  weggehaald: elk `http`-adres erin viel al af op zijn hóst, dus de protocoltoets
  werd nergens geraakt. Er moest een geval bij dat álleen daardoor wordt
  tegengehouden. En bij QS8-78 bleef de badge-test groen bij het breken van
  `best_streak`, omdat verwijderen structureel onmogelijk is. **Beide keren was
  de test aannemelijk en bewaakte hij niets**, en beide keren bleek dat pas door
  hem daadwerkelijk stuk te maken.

- **⚠️ Een grep is geen meting, ook niet in je eigen bevinding — 28-08.**
  De rij "26 migratiebestanden zijn niet idempotent" kwam uit twee greps en
  klopte niet; het waren drie regels in twee bestanden. Eén van die greps
  (`^create table [a-z"]`) matchte `create table if not exists`, want de `i` van
  `if` valt binnen `[a-z]`. En bij een tweede controle die dag meldde een
  regel-voor-regel-toets een vals alarm op een `grant` die over twee regels loopt.
  **Plat je tekst en knip je commentaar weg voordat je een patroon telt** — een
  rollback-kop noemt `grant execute ...` ook.

- **⚠️ Twee sessies die tegelijk migraties schrijven, botsen — en het kost jullie
  allebei tijd (28-08).** Mijn drie migraties moesten twee keer opschuiven omdat
  een parallelle sessie 0107 t/m 0110 landde; hún PR schoof drie keer op om
  dezelfde reden. `migraties:controle` ving elke botsing, en dat is de reden dat
  het bij tijdverlies bleef. **Haal `main` op vlak vóór je een migratienummer
  kiest, en nog een keer vlak vóór je landt** — en vergeet niet dat het
  productieregister meeschuift als je hernummert.

  ⚠️ **De eerste helft daarvan doet `migratie:nieuw` sinds 01-09 zelf** (QS8-247):
  hij fetcht voordat hij telt, en zegt het als dat niet lukte. **De tweede helft
  blijft handwerk** — hij fetcht op het moment dat je het nummer kiest, en niet op
  het moment dat je landt. De regel en de grens met `migraties:controle` staan in
  `CLAUDE.md`.

- **⚠️ Deze drie documenten beschrijven dezelfde stand en lopen uiteen — QS8-125.**
  `CLAUDE.md`, `docs/WERKVOORRAAD.md` §0 en dit bestand zijn drie handgeschreven
  kopieën van hetzelfde. Werk je er één bij, dan liegen de andere twee. Op 23-08
  zijn er **vier** uiteengelopen paren gevonden, en drie daarvan alleen doordat
  iemand het hele bestand las:

  1. hier stond bovenin "A17 teruggedraaid, twee verruimingen" en onderin "drie
     benoemde verruimingen", terwijl `WERKVOORRAAD.md` §9 A17 nog als goedgekeurd
     opvoerde **met een openstaande herbevestiging die allang gedaan was**;
  2. "EPIC 3 is gebouwd en nooit gedraaid", twintig regels boven "de Doelcoach
     heeft voor het eerst echt gedraaid";
  3. `WERKVOORRAAD.md` noemde twee blokkades voor EPIC 11, hier stond dat
     `expo-notifications` "het enige" was;
  4. `CLAUDE.md` zei één branch per issue, hier stond één branch per epic.

  Plus zes achtergelopen tellers (539/164/383/141 tests, "migraties t/m 0038",
  "nummer vanaf 0047").

  ⚠️ **Geval 1 is het gevaarlijke.** Hier stond, in het bestand dat een nieuwe
  sessie als eerste leest, dat de groep je risicostatus mag zien — precies het
  besluit dat op 20-08 is teruggedraaid omdat `risk_status` een afgeleide van
  andermans gemiste weken werd. Er is niets misgegaan omdat er toevallig niemand
  op verder heeft gebouwd, en dat is geen bescherming.

  ⚠️ **En de fout is besmettelijk:** geval 2 en 3 zijn diezelfde dag ontstaan
  tijdens het bijwerken van deze documenten — één plek bijgewerkt, de andere
  vergeten. **Werk je hier iets bij, grep dan op het feit in alle drie de
  bestanden voordat je klaar bent.** Dat is de handmatige versie; de controle die
  hem overbodig maakt is QS8-125.

- **Een module-constante met vertaalde tekst bevriest de taal op importtijd.**
  Een `const` die `t()` aanroept, wordt één keer opgebouwd bij het importeren van
  de module — vóórdat het profiel geladen is. De tekst klópt, hij staat alleen in
  de verkeerde taal, en er is niets aan te zien. Er waren er zestien in dit
  project. ⚠️ Ik heb er zélf twee geïntroduceerd in dezelfde sessie waarin ik de
  regel opschreef; dit is dus geen kwestie van opletten maar van een lint-regel.
  Zelfde vorm bij Zod: `{ error: t(...) }` moet `{ error: () => t(...) }` zijn.
- **`engines` dat iets belooft wat de code niet houdt.** `package.json` zei
  `node >=20`; de realtime-client van supabase-js vraagt een native `WebSocket`
  en die bestaat pas vanaf Node 22. Op 20 valt élke `createClient()` om. Lokaal
  draaide alles op 22, dus dit was hier nooit te zien — **de eerste run van de
  RLS-job op een schone runner vond het binnen een minuut.** Dat is precies waar
  een tweede omgeving voor is: niet om hetzelfde nog eens te bevestigen, maar om
  te laten zien wat je machine stilzwijgend voor je oploste.

- **Een gereedheidscontrole die niet vraagt of het jóuw proces is.**
  `lokale-stack.sh` wachtte tot er íéts antwoordde op poort 3010. Draaide er nog
  een PostgREST uit een vorige ronde, dan viel de nieuwe om met "Address in use"
  en antwoordde de oude keurig met 200 — naar een database die net weggegooid was.
  De suite meldde daarna **29 fouten die geen policyfout waren**. Meten of er iets
  antwoordt is niet hetzelfde als meten of het klopt; hij vraagt nu vóór het
  starten of de poort vrij is, want dat is deterministisch.

- **Een opruimstap die stil mislukt, en een suite die daarna groen is op oude
  data.** Bij QS8-119 stopte het stackscript PostgREST pas ná het herbouwen van
  de database. `drop database` weigert op open verbindingen, dus de herbouw sloeg
  over — en de RLS-suite draaide zeventien keer tegen dezelfde database zonder
  dat er iets rood werd. **Zeventien schone runs bewezen niets.** Een mislukte
  opruiming hoort hard te zijn, niet een regel die langsglijdt; en als je
  "opnieuw opgebouwd" beweert, laat er dan een merkteken achter en zoek het daarna.

- **Een meetinstrument dat groen wordt en dus niet meer geijkt wordt.** De
  tekstcontrole van QS8-115 stond op nul en miste toen nog een hele vorm: tekst
  achter een openingstag op dezelfde regel (`<Subheading>Kop</Subheading>`), want
  zijn heuristiek eiste dat de régel met een hoofdletter begon. Eén extra ijking
  ná groen vond zeventien zinnen in mappen die al "af" heetten. **Een controle
  die nul meldt terwijl er tekst staat, geeft toestemming om te stoppen met
  kijken** — ijk hem dus juist op het moment dat hij groen wordt.

- **Een hulpscript dat niet idempotent is en tóch twee keer draait.** Bij QS8-115
  liep een migratiescript opnieuw na een fout halverwege, waardoor het
  catalogusblok dubbel in `nl.ts` kwam te staan. TypeScript ving het, maar het is
  dezelfde categorie als een SQL-migratie zonder rollback-pad — en onwrikbare
  regel 20 bestaat juist omdat "draai hem opnieuw" de standaardreactie is.

- **RLS kan geen kolommen beperken.** Is de eis "deze kolom mag je niet
  veranderen" of "niet lézen", dan heb je een kolomgrant, een view met expliciete
  kolomlijst of een rijbeperking nodig. Zeven keer misgegaan.
- **Een autorisatiegrens is pas dicht als ook het gevólg ervan op slot zit** —
  én als je álle routes naar dat gevolg hebt gezocht. Eén gat kostte deze week
  **vier migraties** (0043 t/m 0046): 0023 dichtte `weekly_goals.status` voor
  *wijzigen*, en niemand keek naar *aanmaken*, *verwijderen*, *doorschuiven* en
  *de rij wissen vóór de rollover*. Elke ronde bleek de vorige reparatie te smal,
  en in ENGINEER-REVIEW stond het al die tijd als opgelost afgevinkt.
- **Een vergelijking met een mogelijk lege waarde is in SQL geen controle.**
  `x <> y` is geen bewering over ongelijkheid zodra één kant leeg kan zijn, maar
  een derde antwoord dat zich in een `if` als "niet waar" gedraagt. Zo gaf een
  SECURITY DEFINER-functie de weekpasvoorraad van elk willekeurig doel terug.
  Goedkope test die op elke definer-functie past: roep hem aan als
  `service_role`, want daar is `auth.uid()` leeg.
- **De repo en het project lopen uit elkaar, in béíde richtingen.** Migraties
  gaan via een MCP-tool, dus `supabase/migrations/` is een verslag en geen bron.
  Andersom net zo: een reviewbevinding las een migratiebestand waar de gedeployde
  functie strenger was, en meldde een gat dat niet bestond.
  `pg_get_functiondef()` is de waarheid.
- **In een SECURITY DEFINER-RPC overleeft niets een `raise exception`.**
  PostgREST draait elke RPC in zijn eigen transactie. Elke rate limiter of
  auditregel moet in de happy path staan en een resultaat teruggeven.
- **Een ontbrekende policy weigert stil, niet luid.** Bij UPDATE en DELETE
  filtert RLS de rijen weg en dat is geen fout — de client krijgt HTTP 204 en een
  ongewijzigde tabel. Een test die op `42501` rekent wordt dan groen zonder iets
  te bewijzen. Toets de úítkomst, of trek het tabelrecht in als je een luide
  weigering wilt.
- **Een redenering die klopt zolang een tabel leeg is, is geen bescherming.**
  Vraag bij elke tabel die van leeg naar gevuld gaat: wat betekent een ontbrekende
  rij nu? `chain_links` en `week_pass_events` zijn dit stadium door; **`ai_jobs`
  is de laatste die nog leeg is.**
- **Een test kan net naast de bescherming kijken.** Drie keer gebeurd, laatst
  deze week: de domeinregel-7-test op `cancelled` draaide op twee gebruikers die
  helemaal niet samen in een groep zaten, dus hij bleef groen als je de
  bescherming eruit sloopte. **Zet bij elke "de groep mag dit niet zien"-test een
  positieve controle: de groep móét het toegestane wél zien.**
- **Domeinregel 7 per component is niet hetzelfde als per scherm.** De Ketting
  toont aantallen zonder namen; de ledenlijst eronder toont dezelfde weekstatus
  mét naam. Geen datalek, wel een inconsistentie die geen RLS-test kan vangen.
- **Een "on delete set null" sneuvelt stil op een onveranderlijkheidstrigger.**
  De referentiële actie is zelf een UPDATE; een trigger die de kolom terugzet
  draait hem in dezelfde bewerking terug, zonder fout.
- **Twee insluitingen zijn geen gelijkheid.** Toets gelijkheid, niet twee keer
  een kant.
- **Een kolomgrant intrekken breekt de app stil**; typecheck en lint blijven
  groen. Zoek na een revoke elke `.insert(` en `.update(` op die kolom in `src/`,
  `app/` én `tests/` — en schrijf meteen de tegentest ("het normale geval werkt
  nog").
- **Een comment die uitlegt waarom iets zo moet, bewijst niet dat het zo is.**
  Het scherm "Vandaag" haalde onophoudelijk gegevens op omdat er objecten in een
  dependency-array stonden — met de comment erboven die precies uitlegde waarom
  dat niet mocht.
- **Een reflexvalkuil werkt niet als tekst.** De CRLF-val stond op de lijst, was
  gelezen, en ging op één dag alsnog drie keer mis — je leest een lijst op het
  moment dat je nadenkt, niet op het moment dat je een commando intikt. Hij is
  daarom vervangen door `.gitattributes` met `eol=lf`; de bestanden staan nu als
  LF op schijf. **Schrijf je iets nieuws op, vraag dan eerst of het een controle
  kan worden in plaats van een zin.**
- **Een issue op Done betekent niet dat een mens erbij kan.** QS8-43 en QS8-44
  stonden allebei afgevinkt omdat de datalaag klaar was, terwijl er geen scherm
  was om een weekdoel aan te maken — de kernlus van de app was niet met de hand
  te doorlopen. Dat is het afgevinkte vakje uit CLAUDE.md, maar omgekeerd: geen
  gat dat als opgelost gemeld stond, maar een feature die als af gemeld stond.
  **Vraag bij een frontend-issue: welk scherm roept dit aan?**
- **Een RPC die je in één transactie nodig hebt, kun je niet uit losse
  PATCH-verzoeken opbouwen.** `milestones_goal_order_uniq` staat op DEFERRABLE
  INITIALLY DEFERRED, dus herordenen mag binnen één transactie botsen. PostgREST
  geeft je er per verzoek precies één, dus drie updates achter elkaar lopen
  gegarandeerd stuk — met een halfverschoven lijst en geen bruikbare fout.
  Herkenbaar aan: DEFERRABLE in de constraint-definitie.

- **"Herbevestigen vóór X" in een beslisdocument is goud waard — als iemand het
  leest.** A17 zei "de groep mag je risicostatus zien", met de aantekening dat
  het opnieuw bekeken moest worden vóór EPIC 12, omdat de radar die status uit
  gemiste weken afleidt. Bij het bouwen van EPIC 12 is dat gebeurd en het besluit
  ging om. **Schrijf zo'n aantekening op zodra een besluit aan een toekomstige
  feature hangt** — en lees het beslisdocument voordat je aan die feature begint,
  niet erna.

- **⚠️ `pg_proc` is niet de hele codebase. De rollover is een Edge Function.**
  Ik zocht naar wie `weekly_goals.status = 'excused'` schrijft, vond in alle
  databasefuncties niets, en concludeerde dat het lek pas bij QS8-82 scherp zou
  komen te staan. Fout: `supabase/functions/rollover/index.ts` zette die status
  al, elk uur. Wat ontbrak was invoer (niets schrijft `breathers`), niet code.
  Nul rijen betekende "geen munitie", niet "geen schrijver". **Zoek een schrijver
  altijd in `pg_proc` én in `supabase/functions/`** — die map valt buiten
  typecheck, lint en CI, en dus ook buiten je zoekopdracht. Gedicht in 0047.
- **Een CHECK-constraint die een waarde toestaat, is een belofte dat hij ooit
  voorkomt.** Vraag bij elke statuswaarde twee dingen: wie schrijft hem, en wie
  kan hem lézen. De schermen deden het hier trouwens wél goed — `rangeState()`
  verbergt `excused` netjes voor de groep. Dat is de derde keer dat de UI klopte
  en de database niet.

- **⚠️ Een aannemelijke diagnose is geen meting — de aanmeldlimiet was iets
  anders dan hier stond.** In dit bestand stond tot 23-08 dat de suite tegen een
  limiet van *ongeveer dertig aanmeldingen per uur* aanliep. Dat klopte niet. De
  auth-logs zeggen: alle 429's op `/auth/v1/token` en **geen enkele** op
  `/auth/v1/admin/users`; 370 accounts aangemaakt in één uur zonder één
  weigering; 262 geslaagde aanmeldingen in het uur dat er 13 weigeringen had; 39
  in één minuut. Het is een **burstlimiet per IP**, geen uurquotum en niets per
  project.

  Dat verschil was niet academisch: op de verkeerde diagnose was "een tweede
  Supabase-project" de logische oplossing, en die verplaatst een IP-limiet niet.
  De echte oplossing was de limiet helemaal niet meer raken — de harnas tekent
  zijn tokens nu zelf en logt niet meer in.

  **Het probleem is weg, de les niet:** het faalbeeld van een uitgeputte limiet
  ziet eruit als een kapotte policy (een paar bestanden rood, de rest "skipped"),
  en dat is het vier keer níét geweest. Een tweede gezicht hiervan is "JWT issued
  at future": klokverschil, ook geen policyfout. En let bij het snoeien van
  fixtures op de val in `createTestProfile`: **een fixture die RLS omzeilt om RLS
  te testen, bewijst niets.**

- **⚠️ De migratiebestanden kunnen het schema niet opbouwen.** De geschiedenis
  kent twee onverenigbare nummeringen: 38 genummerd (`0001`–`0038`) en 28 met een
  tijdstempel — alles wat sinds 19-08 via de MCP-tool is toegepast, want die
  kiest zelf een versie ongeacht hoe het bestand heet. Een bestandsnaam
  `0039_….sql` komt dus nooit overeen met een versie in `schema_migrations`.
  Daarbovenop ontbreken `0057` t/m `0061` als bestand.

  **Waarom dat meer is dan slordig:** zowel een lokale stack als een tweede
  cloudproject werkt door de migraties opnieuw af te spelen op een lege database.
  Een schema dat daaruit komt is niet gelijk aan productie, en dan toetst de
  RLS-suite een verzinsel — groen zonder iets te bewijzen, wat erger is dan
  tegen productie draaien.

  ✅ Opgelost op 24-08 (QS8-122). ⚠️ **Wat ervan blijft staan als valkuil:** de
  steiger waarmee je zo'n lege database opbouwt, miste eerst de standaardrechten
  die Supabase op `public` zet (`grant all` voor `anon`, `authenticated` en
  `service_role`). Daardoor bouwde hij 69 rechten waar productie er 3395 heeft —
  *strenger* dan productie, dus een RLS-test die daar bevestigt dat iets níét
  gelezen kan worden, bewijst iets wat op het echte project niet waar is. Dat is
  hetzelfde faalbeeld, met een groen vinkje eronder.

- **Een CHECK toevoegen zonder de functie mee te wijzigen breekt stil.** Migratie
  0062 zette een CHECK op `push_tokens` die websleutels verplicht stelt, maar
  liet `registreer_push_token()` ongemoeid. Elke aanroep met `platform = 'web'`
  liep op een ongevangen 23514 stuk — een ruwe Postgres-fout in plaats van
  `{ok:false, reason}`. De tabel was leeg, dus de migratie slaagde en er ging
  niets zichtbaar stuk; web push was dood zodra hij aangezet werd. Gerepareerd in
  0067. **Zoek bij elke nieuwe CHECK de functies op die in die tabel schrijven.**

- **`z.string().url()` is in zod 4 geen schema-allowlist.** Nagemeten met 4.4.3:
  `javascript:alert(1)`, `data:text/html,…` en `file:///etc/passwd` zijn alle
  drie geldig. `commitments.image_url` had daardoor server-side nul validatie, en
  een commitment is per domeinregel 11 leesbaar voor de begunstigde groep zodra
  de straf verschuldigd wordt. Nu een CHECK én een `.refine()` op `https://`
  (0068). De test die de te ruime regel als correct vastlegde is vervangen — **een
  test die een gat bekrachtigt is erger dan geen test.**

- **⚠️ Een bevinding die je terecht als "Laag" wegzet, kan zwaarder worden door
  wat je er later op bouwt.** Op 17-08 stond in `ENGINEER-REVIEW.md` de rij
  "Bewijseis te omzeilen met ontkoppelen", bewust laag omdat het zelfbedrog was
  en geen autorisatiegrens. Dat oordeel klopte. Vier dagen later maakte dezelfde
  handeling — eigenaar ontkoppelt en koppelt terug — er via 0064 een scoregat
  van, en kostte het migratie 0066 om te dichten.

  Het project heeft dit één keer wél goed gedaan: de A17-aantekening
  ("herbevestigen vóór EPIC 12") werkte precies zo. Bij die rij stond er geen.
  **Vraag bij elke nieuwe beslissing die op een bestaande primitieve handeling
  leunt: staat daar een weggelegde bevinding over?** De werkwijze eromheen is
  **QS8-123**.

  ⚠️ **En op 27-08 is die machinerie voor het eerst in de andere richting
  afgegaan, op een rij van mijzelf.** De rij over de wisselende reeks stond op
  **Laag** met de voorwaarde "wordt zwaarder als hij nog één keer omvalt". Dat
  gebeurde dezelfde dag vier keer, dus ging hij naar **Middel**. Dat is geen
  formaliteit: laat je hem staan terwijl zijn eigen aanname vervallen is, dan is
  die voorwaarde decoratie en leert de volgende dat hij hem mag negeren.

- **⚠️ Een reparatie die in het dossier stáát, is geen gemeten reparatie.** Dit
  is de duurste les van de reviewronde van 27-08, en hij ging over mijn eigen
  aantekening. Bij de rij over de wisselende reeks schreef ik als oplossing
  "fixtures per bestand een eigen naamruimte". Bij het bouwen bleek dat het
  verkeerde doel: het opruimen was al id-gescoped en de e-mailadressen waren al
  uniek per bestand. **Een naamruimte zou niets hebben toegevoegd — hij zou het
  probleem hebben hernoemd.**

  Wie die rij had gelezen en meteen was gaan bouwen, had een dag besteed aan
  isolatie die er al was. **Lees een voorgestelde reparatie als een hypothese van
  degene die hem opschreef, en meet hem voordat je hem bouwt** — ook (juist) als
  hij van jezelf is.

- **⚠️ Zonder reproductie kun je geen reparatie verifiëren, en dan bouw je
  bewijsmateriaal in plaats van een fix.** Dezelfde ronde: het faalbeeld was na
  de herstructurering van PR #54 niet meer terug te krijgen, tientallen runs
  lang, ook met het parallellisme bewust weer aan. Daarmee vervalt de enige
  manier om een fix goed te verklaren — regel 18 zegt dat je een controle pas
  vertrouwt als je hem met de hand rood hebt gekregen.

  Wat er dan wél kan: de vólgende waarneming bruikbaar maken. `reeks.test.ts`
  zegt sinds PR #55 "de fixture is onder de test uit verdwenen: 0 van de 3
  schone weken over" in plaats van een onverklaarbaar rijtje getallen. **Dat
  lost niets op en dat hoort het ook niet te doen** — het verkort de volgende
  diagnose van een halve dag naar één regel. Een onreproduceerbaar probleem
  verdient een betere meting, geen gegokte reparatie.

  ⚠️ En let op de vorm van het invariant dat zo'n vangrail bewaakt. Mijn eerste
  versie controleerde álle vijf de weekdoelen van de fixture en brak daarmee de
  test die er met opzet één van maakt. **Bewaak wat geen enkele test aanraakt**,
  niet wat de fixture bij het opzetten toevallig had.
- **⚠️ Een lokale datum ligt altijd in `[current_date - 1, current_date + 1]`.**
  `current_date` is de serverdatum in UTC; geen enkele tijdzone loopt meer dan een
  dag voor of achter. Een bovengrens op een datum die de client aanlevert moet die
  dag dus meenemen — dat is de `+ 1` uit 0037 — en een ondergrens met weken
  speling niet. Dit is het middernachtprobleem uit domeinregel 2 in een
  grénscontrole in plaats van in een berekening, en dat is precies waar niemand
  het zoekt. `npm run klokgrens:controle` houdt sinds 25-08 een register bij van
  elk voorkomen van `current_date` in het schema met de reden waarom het daar mag
  staan; `tests/rls/klokgrens.test.ts` toetst het gedrag.

  ⚠️ **En de meting van 25-08 zei twee keer iets anders dan de code deed.** Ze
  greep op `current_date` en zag de `+ 1` er niet naast staan, en concludeerde dat
  de reparatie ontbrak. Een grep is geen meting: `pg_get_functiondef()` is de
  waarheid, en je moet de héle regel lezen.

- **Let op de limieten die je zelf hebt ingebouwd:** 10 groepen per gebruiker per
  dag, 20 toetredingspogingen per dag, 12 leden per groep, 5 deadline-verzoeken
  per dag, 2 weekpassen tegelijk, 24 uur bedenktijd.
- **`supabase/functions/` valt buiten typecheck, lint én CI**, en geen workflow
  deployt ze. Wie een migratie toepast maar de deploy vergeet, heeft een half
  werkende feature zonder één signaal. Draai `npm run edge:sync` vóór elke deploy.

  ⚠️ **Deels achterhaald, gemarkeerd 05-11-2026:** *"buiten lint"* is sinds 11-09-2026 onwaar.
  `eslint.config.js` dekt `supabase/functions/` sinds QS8-422 (nesting), en `regel15:controle`
  telt er de lange functies (`CLAUDE.md`, regel 15). 📏 Nagemeten: `tsconfig.json` sluit
  `supabase/functions` nog **wel** uit van de typecheck, en geen workflow deployt ze.

  ⚠️ **En op 26-08 bleek dat niet theoretisch: er draaide in productie code die
  op géén enkele branch stond.** Een functie was ooit gedeployd vanuit een
  ongecommitte werkboom, en die versie stuurde `fout.message` en `fout.stack`
  ongeschoond naar buiten. Niets in de repo kon dat zien — de repo is niet de
  waarheid over wat er draait.

  Twee commando's dekken dat sinds PR #17 en #19 af, en allebei draaien ze mee in
  `/audit`:

  ```bash
  npm run edge:gedeployd     # haalt de gedéployde bundel op en vergelijkt de modules
  npm run edge:sync:controle # de gedeelde kopieën in _shared/ tegen het origineel
  ```

  **Deploy nooit vanuit een werkboom met ongecommitte wijzigingen.** `edge:gedeployd`
  waarschuwt daar ook expliciet voor.

  ⚠️ **Zonder `SUPABASE_ACCESS_TOKEN` kan een sessie niet fatsoenlijk deployen,
  en dat is op 27-08 duur gebleken.** De Supabase-CLI is ingelogd op Quintens
  eigen machine (token in de CLI-config), maar niet in een verse omgeving. Dan
  blijft alleen de Supabase-MCP over, en die neemt de bestandsinhoud **inline**
  mee — de hele bundel moet met de hand overgetikt worden, tot 100 kB per
  functie.

  Dat ging bij `notificaties` de eerste keer mis: vijf tekens verkeerd, allemaal
  hetzelfde soort fout (het tweede accent weggevallen in `jóú`, `níét`, `híér`).
  Alleen commentaar, geen code — maar `edge:gedeployd` was er rood op gegaan, en
  dan zoekt iemand een half uur naar vijf accenten.

  **Zet die variabele dus in de omgeving vóór je aan een deploy begint**, en
  gebruik `supabase functions deploy <naam>`: die leest van schijf en kan per
  definitie niet verkeerd overtikken. Kan het niet anders, **haal de bundel dan
  ná de deploy op en leg hem byte-voor-byte tegen de repo** — de deploy zelf
  valideert alleen dat hij kán bundelen, niet dat je goed hebt overgeschreven.

- **⚠️ `fetch()` verwerpt alleen bij een netwerkfout — een 403 is een geslaagde
  belofte.** Dat kostte op 26-08 een halve dag: de Sentry-melding rapporteerde
  netjes `'verstuurd'` terwijl de ingest de envelope wéigerde, want de `Response`
  werd weggegooid zonder naar `status` te kijken. Elke transportlaag in dit
  project geeft daarom de statuscode terug en niet alleen "het is gelukt".

  ⚠️ En dat is alleen gevonden door er één echte envelope doorheen te sturen
  (`npm run sentry:proef`). Een test die je eigen aanname over het protocol
  bevestigt, bewijst niets over het protocol.

- **⚠️ Een gerepareerd predicaat kan door een tweede functie overschreven worden,
  en dan repareer je niets.** Op 27-08 kreeg `shares_group_with_goal()` de
  ontbrekende eigenaarstoets, en de migratiekop verklaarde daarmee drie routes
  dicht. Dat klopte voor `goals_select` en **niet** voor `weekly_goals_select`:
  die heeft sinds 0077 een dérde tak, `deelt_open_groep_met_doel()`, die dezelfde
  vraag zélf beantwoordt met het oude predicaat. In een open groep bleef een
  uitgezet lid daardoor zijn `status = 'missed'` uitdelen — de gevoeligste kolom
  die er is.

  **Zoek bij een predicaat niet alleen de aanroepers maar ook de functies die het
  overschrijven.** `grep` op de tabelnaam, niet op de functienaam. Gevonden door
  de security-reviewer, niet door de suite — zie de valkuil hieronder waaróm.

- **⚠️ Een fixture kan een hele tak per constructie ongetest laten.** Diezelfde
  ronde: de vertreksuite las `goals` en al haar groepen kwamen uit
  `create_group(group_name)`, en dat maakt een **beschermde** groep. De
  open-groepstak kon dus nooit rood worden, hoe grondig de rest ook was. Groen
  betekende hier "de helft is getoetst", en niets in de uitslag zei dat.

  **Bij elke policy die per stand varieert: heeft de suite van élke stand een
  fixture?** Dat is regel 18 vraag 3 in zijn goedkoopste vorm — kan deze test
  groen blijven terwijl de belofte breekt, ja, want hij komt er niet eens langs.

- **⚠️ Een DELETE-policy op `using (false)` breekt bestaande tests stil.** Toen
  `group_members_delete` dichtging, bleef een test in `policies.test.ts` groen
  terwijl zijn premisse verdampt was: hij liet iemand "de groep verlaten" met een
  kale DELETE, die weigert sindsdien zonder fout (valkuil: RLS filtert de rij weg
  bij DELETE, dus 204 en geen `42501`), en de vertrekker was daarna gewoon nog
  lid. `mustOk` was tevreden.

  **Zoek na het dichtzetten van een werkwoord elke test die dat werkwoord
  gebruikte als ópbouw** — niet alleen de tests die het als bewering gebruikten.
  Die eerste groep wordt niet rood; hij bewijst alleen iets anders dan zijn naam
  zegt.

- **⚠️ Een migratienummer is niet van je branch maar van `main`, en dat heeft op
  27-08 vijf keer gecorrigeerd moeten worden.** Eén bestand kreeg er drie:
  `0098` → `0100` → `0101` → `0103`, elke keer omdat de parallelle sessie er
  eerder mee landde. Het hernummeren zelf is triviaal — het bestand plus elke
  verwijzing erin, in de tests en in de documenten — maar het móét gebeuren:
  `migraties:controle` gaat rood op een gat, en dat is de ernstigste van de drie
  dingen die dat script vangt.

  **De les is niet "hernummer sneller" maar: reserveer nooit een nummer
  vooruit.** Kies het pas op het moment dat je merget, en haal `main` op vlak
  vóór dat moment. Elke kop die opschrijft *waarom* dit bestand nummer N heeft
  in plaats van N−1, veroudert bij de volgende merge — de kop van `0103` zegt
  daarom alleen nog de regel.

  ⚠️ **En een hernummering naar bóven maakt tijdelijk zelf een gat.** Schuif je
  op naar `0103` terwijl `0102` op een andere branch staat, dan is jouw branch
  rood tot die ander landt — ook in CI. Dat is te accepteren (met de volgorde in
  de PR) of op te lossen door die branch erin te mergen; allebei is goed, maar
  kies bewust en schrijf op wat je koos.

- **⚠️ Stop PostgREST vóór je de lokale stack herbouwt, of je test tegen de vorige
  database.** `scripts/lokale-stack.sh` doet dat zelf via zijn pidbestand, maar
  dat kent alleen zijn eigen instantie: draait er een uit een andere ronde, dan
  weigert `drop database` en **gaat het script door op de oude database**. Wat je
  dan ziet is een uitslag die niets betekent — op 27-08 negentien rode tests die
  binnen een minuut allemaal groen waren na een schone herbouw.

  Het faalbeeld is één regel die makkelijk voorbijglijdt: `✗ goalbuddies_rls kon
  niet weg.` **Lees die regel voordat je de tests leest.** Zie ook WERKVOORRAAD
  valkuil 15: een uitgeputte limiet, een klokverschil en dit geval zien er alle
  drie uit als een kapotte policy.

  ⚠️ **En grijp dan niet naar `pkill -f postgrest`.** Dat is precies wat de kop
  van `scripts/lokale-stack.sh` afraadt, en op 27-08 nam het in één keer de
  Postgres-server mee: exit 144, waarna niets meer verbond en het faalbeeld
  verschoof van "de drop lukt niet" naar "er is geen database". Terug met
  `pg_ctlcluster 16 main start`. De nette weg is `npm run rls:stack -- --stop`,
  en als de drop dan nog weigert: `psql -c "drop database if exists
  goalbuddies_rls;"` met de hand.

  ⚠️ **`schema-opbouwen.sh` gaat uit van Postgres op poort 5433.** Draait jouw
  cluster op 5432, dan faalt `rls:stack`; `PGPORT` zetten lost dat op, en dat
  staat niet in het script omdat het per machine verschilt. ✅ **De gebruiker is
  sinds 04-09 geen probleem meer** (QS8-268): de controles noemen `postgres` zelf
  als er geen `PGUSER` staat, en een psql-fout wijst nu naar de échte oorzaak in
  plaats van naar de database.

  ⚠️ **En draai de suite nooit met `--no-isolate`.** Op 27-08 als proef
  gebruikt om te zien of testbestanden moduletoestand delen: 28 van de 30
  RLS-bestanden vielen om én de Postgres-server ging eronder onderuit, waarna
  de volgende run 438 tests overslaat omdat de stack er niet meer is. Het
  faalbeeld daarvan lijkt op een kapotte suite en is er geen. Herstellen is
  `pg_ctlcluster 16 main start` gevolgd door `npm run rls:stack`.

- **⚠️ Linear kan geen nieuwe issues meer aanmaken.** "You've exceeded the free
  issue limit for this workspace." Dat raakt de werkwijze: een bevinding die je
  onderweg doet en die een eigen issue verdient, kán er geen krijgen. Op 27-08
  gebeurde dat met de `'error'`/`'failed'`-statusbug; die is toen meegegaan in de
  PR die erop stuitte, met de reden in het beslisdocument.

  ✅ **Achterhaald sinds 30-08-2026, gemarkeerd 05-11-2026:** de limiet is weg. Dit document zegt
  zelf onder "Waar te beginnen" dat Linear weer issues aanneemt, en op 03/04-11 zijn er
  achttien aangemaakt (QS8-649 t/m QS8-666). Het "bundel in dat geval" hieronder geldt dus niet
  meer: één branch per issue is weer de regel, zonder die uitzondering.

  **Bundel in dat geval, maar schrijf op dat je gebundeld hebt en waarom** — één
  branch per issue is de regel, en een stilzwijgende uitzondering is hoe die
  regel verwatert.

- **⚠️ Een fout kan al gebouwd zijn en wachten op de feature die hem zichtbaar
  maakt — QS8-56, 27-08-2026.** Het doelscherm koos met `groepen[0]` welke groep
  over je deadlineverzoek besliste, uit een lijst zónder `order by`. Elk slot
  eromheen was dicht en gemeten: `vraag_deadline_verschuiving()` toetst
  lidmaatschap én koppeling, `beslis_deadline_verzoek()` toetst `r.group_id`,
  `deadline_requests_select` laat alleen de aangeschreven groep meelezen. Wat
  niemand toetste was of de gebruiker die groep ooit had **aangewezen**.

  ⚠️ **En dat kón niemand toetsen.** Zolang er geen scherm was dat een doel aan
  twéé groepen hing, was de toestand onbereikbaar. Er was niet "een test die
  groen bleef terwijl de belofte brak" — er was geen test die de belofte kón
  raken. Dat is een variant van onwrikbare regel 18 die de lijst in `CLAUDE.md`
  nog niet had.

  **Wat je ermee doet:** bij élke feature die een bestaande aanname van "er is er
  altijd precies één" naar "er kunnen er meer zijn" tilt, grep je eerst op `[0]`,
  `.find(`, `first`, `single()` en `maybeSingle()` in alles wat die zaak
  aanraakt. Dat kostte hier vijf minuten en leverde één echte vondst op —
  `HulpVragen` en `Straf` hádden allebei al een keuzelijst; dat `DeadlineVerzetten`
  hem niet had, was toeval en geen ontwerp.

  ⚠️ **En zet de keuze als functie neer, niet als regel in het component.** Een
  regel in een component is alleen te toetsen door te renderen of door in de
  broncode naar een letterlijke regel te grijpen, en dat tweede is precies de
  testvorm die bij QS8-85 stilletjes ophield iets te bewaken.

- **⚠️ Een nieuwe migratie op een dráaiende lokale stack vraagt een schema-reload.**
  PostgREST cachet de functielijst bij het starten. Voer je een migratie met een
  nieuwe RPC uit tegen een stack die al loopt, dan geeft die RPC `PGRST202` —
  *"Could not find the function … in the schema cache"* — en valt de bijbehorende
  test om alsof de migratie stuk is. Dat is hij niet:

  ```bash
  psql -d goalbuddies_rls -c "notify pgrst, 'reload schema';"
  ```

  Gebeurde op 27-08 met `definer_bewaking()` uit 0106. `npm run rls:stack` bouwt
  alles opnieuw op en heeft het probleem niet; dit treft alleen de snelle weg.

- **⚠️ Git maakt `FETCH_HEAD` aan zodra hij begínt, ook als hij de remote nooit
  bereikt (01-09).** Gevonden bij QS8-247, en het is een meetval van de
  gevaarlijkste soort: de eerste versie las de leeftijd van het beeld ná de
  fetchpoging, dus een **mislukte** fetch meldde "van zojuist" terwijl er niets
  was opgehaald — exact de valse zekerheid waar dat hele mechanisme tegen
  bestaat. Geen enkele unit-test kon dat zien; de fixture met een `FETCH_HEAD`
  van drie dagen oud maakte het zichtbaar in één run.

  **De algemene vorm: een tijdstempel die een gereedschap zélf schrijft, bewijst
  niet dat het gereedschap geslaagd is.** Lees hem vóór de poging, of meet iets
  anders.

- **⚠️ Een lokale poort haalt 22 van de 26 controles, en dat scheelt vier
  ongemeten in plaats van twaalf (01-09).** `RLS_DOEL=lokaal` alléén laat er acht
  ongemeten; de andere vier komen erbij zodra `psql` de lokale stack kan vinden:

  ```bash
  export PATH=/usr/lib/postgresql/16/bin:$PATH
  export PGHOST=localhost PGPORT=5433 RLS_DOEL=lokaal
  npm run poort
  ```

  ⚠️ `PGUSER` stond hier tot 04-09 bij en is er sinds QS8-268 niet meer nodig.

  Daarmee méten ook `klokgrens`, `kolomrechten`, `pin` en `zichtbaarheid` in
  plaats van zichzelf over te slaan. **Wat er dan nog ongemeten blijft is
  `adviseur`, `functies`, `register` en `wachtwoord`** — die vier vergelijken met
  het échte Supabase-project en hebben referenties nodig die een bouwsessie niet
  heeft. Noem ze in je verslag met naam; "de poort is groen" is niet waar zolang
  er vier niets gemeten hebben.

  ⚠️ Start de stack niet als root: `initdb` en `pg_ctl` moeten als `ubuntu`
  draaien, en `/var/run/postgresql` moet van `ubuntu` zijn. Draait er al een
  Postgres, dan faalt `npm run rls:stack` op *"kon niet weg"* — start dan eerst
  de server met `pg_ctl -D /tmp/goalbuddies-lokale-stack/pgdata` en draai het
  script daarna opnieuw.

  ⚠️ **De getallen in dit blok zijn van 01-09 en achterhaald, gemarkeerd 05-11-2026.** `CLAUDE.md`
  telde op 10-09 al 52 controles (QS8-417) en noemt acht die in een cloudsessie standaard
  ongemeten staan, niet vier. Zeg het getal niet uit je hoofd: `npm run poort` meldt per controle of
  hij gemeten, ongemeten of rood is. Ook de niet-root-gebruiker verschilt per beeld: hier
  `ubuntu`, op 24-09 `postgres` (STAND VAN ZAKEN); kijk met `id` wat er bestaat.

- **⚠️ Vergelijk vóór een merge de `head_sha` van de groene run met de kop van de
  PR (01-09).** Bij #125 stond het groen op een **oudere** commit, en mergen had
  een kapotte migratiemap opgeleverd; bij #128 stond een tweede run op dezelfde
  SHA en was hij alleen in de wachtrij — dan is mergen veilig. `get_status` geeft
  de SHA waarop de checks horen; staat daar iets anders dan de PR-kop, dan zegt
  het groen niets over wat je merget.

## TE ONTHOUDEN OVER HET PRODUCT

**Domeinregel 7 (falen is nooit publiek) is de belangrijkste regel.** Bij elk
nieuw ding dat de groep te zien krijgt, drie vragen: kan hieruit iemands gemiste
week worden afgeleid, kan iemand dat met één API-verzoek uitlezen buiten de UI
om, en doet een ander component op hetzelfde scherm dat alsnog?

⚠️ **Hoeveel verruimingen er zijn en welke, staat in `CLAUDE.md` bij
domeinregel 7 — en bewust alleen daar.** Tot 23-08 stond het ook hier, met een
ander getal dan tien regels verderop in ditzelfde bestand. Onderbouwing in
`docs/decisions/002-domeinregel7-oppervlakken.md` §4a. `npm run docs:controle`
wordt rood zodra het getal hier terugkeert.

**Het puntenmodel:** plafond +2, vloer +1, gemiste week −1, adempauze 0, een
buddy beoordelen +1. Een weekpas beschermt de reeks, niet het punt. Punten zijn
privé. Score en voortgang zijn twee dingen en staan nooit in één balk. Een
leesbaar overzicht van de spelregels en het motivatiemodel staat in
`docs/GoalBuddies — spelregels en motivatie.docx`.

⚠️ **Incompleet sinds 04-11-2026, gemarkeerd 05-11-2026.** De regels van het puntenmodel staan in
`CLAUDE.md` bij domeinregel 10, en dit is deels een kopie daarvan. Wat eraan ontbreekt is de
**teambonus**: een afgerond teamdoel geeft iedereen met een aandeel eenmalig `+2`, ook bij een
gemist aandeel (besloten en nog niet gebouwd). "Een buddy beoordelen +1" klopt nog met de
database (`review_given`, 1 punt) en staat alleen hier.

**Vier uitwegen als er iets misgaat, en ze zijn bewust verschillend:**
verwijderen (binnen 24 uur, niets mee gebeurd, gratis), afsluiten (`cancelled`,
telt als gemist zodra de week voorbij is), doorschuiven (het werk verhuist, de
gemiste week blijft gemist) en archiveren (voor een doel met geschiedenis).

**Nooit `REPLICA IDENTITY FULL`** op `completions`, `weekly_goals` of
`chat_messages`: die staan in de realtime-publicatie en Supabase past op
DELETE-events geen RLS toe. Er staat een test op (`realtime_bewaking()`,
migratie 0027).

## STAND VAN DE REPO

⚠️ **Dit blok is van 28-08 t/m 02-09 en is op 05-11-2026 nagemeten, niet herschreven.** 📏 Met
`git ls-remote --heads origin`: de drie rijen van de tabel (`wip/werkboom-26-08`,
`quintenstrijdonk/qs8-122-…`, `fundering-16-08`) staan er nog, en wat erbij staat klopt nog.
Wat niet meer klopt is de indruk dat de tabel *alle* oude branches noemt: de remote draagt er
38, waarvan 24 `quintenstrijdonk/…`, en daarvan zijn er nu twee actief (QS8-651 en QS8-668).
De rest is werk dat af is en dat een cloudsessie niet kan opruimen (QS8-240,
`wacht-op-Quinten`). Wie een issue mag bouwen lees je dus niet uit het bestaan van een branch,
maar uit `npm run claim` (`CLAUDE.md`, *Versiebeheer*).

⚠️ **Alles wat de bouwsessies van 28-08 t/m 01-09 opleverden staat op `main`.**
Twee stapels, allebei in volgorde geland: #71 t/m #78 (QS8-56, QS8-65, QS8-79,
QS8-78 en de idempotentie-reparatie) en #85 t/m #90 (de vijf blokkerende
bevindingen uit de controleronde). Daarvan staat **niets meer open**.

⚠️ **En 02-09 heeft daar een hele dag bovenop gezet**, met #152 t/m #156 als
laatste stapel. Er staat op dit moment niets van deze reeks meer open.

⚠️ **Er werkt een parallelle sessie in dezelfde repo**, en die landt regelmatig
eigen migraties en controlescripts. Op 28-08 waren dat #76, #77, #79 t/m #84 en
#89. Dat is de reden dat migratienummers deze dag twee keer moesten opschuiven —
zie de valkuil daarover. Blijf uit `scripts/`, `.github/workflows/` en
`src/modules/notifications/` tenzij je wijziging het echt vraagt; raak je er toch
iets aan (zoals het register van `klokgrens-controle`), zeg dat dan in de
commit-tekst.

⚠️ **Achterhaald, gemarkeerd 05-11-2026:** dit was de afspraak van 28-08 met één bepaalde
parallelle sessie. Wie waaraan werkt regelt nu de claim (`npm run claim`) en niet een verbod op
mappen, en `scripts/` is juist waar de meeste grendels van dit project wonen.

⚠️ **In deze tabel staat met opzet geen commit-hash van `main` meer.** In de
vorige versie stond hij er twee keer en op twee verschillende waarden, en tijdens
het schrijven van déze versie liep hij binnen het uur alweer achter. Een
handgeschreven hash rot; de vraag "wat staat er nu" hoort een commando te zijn:

```bash
git fetch --prune origin
git branch -r --format='%(refname:short)'
git rev-list --left-right --count origin/main...origin/<branch>   # achter / voor
```

Wat de tabel wél bewaart is het enige dat een commando níet kan zeggen: **waarom
een branch er nog is en wat je ermee moet.**

⚠️ **En dat is geen theorie: deze tabel is op één ochtend vier keer achterhaald.**
Eerst noemde hij `main` op twee verschillende commits. Toen landde PR #26
terwijl de correctie in review stond. Toen landde PR #23 en verdween de rij
`chore/gitignore-gstack` tussen het mergen en het lezen. En binnen een minuut na
die merge was er weer een sessiebranch bij. **Elke rij hier is een aanname over
iets dat buiten dit bestand verandert** — draai de commando's hierboven voordat
je erop vertrouwt.

⚠️ **Daarom noemt de tabel alleen langlevende branches, en met opzet geen
sessiebranches.** Een `claude/…`-branch bestaat zolang een sessie eraan werkt en
is daarna weg; die in een handgeschreven tabel zetten is een rij die per definitie
veroudert, en dat is vanochtend twee keer gebeurd. Wélke er nu zijn, zegt het
`git branch -r` hierboven — dat antwoord is altijd goed. Wat hieronder staat is
het tegenovergestelde geval: branches die er al dagen liggen zonder dat iemand
nog weet waaróm, en dat is precies wat geen enkel commando kan vertellen.

| branch | wat het is |
|---|---|
| `wip/werkboom-26-08` | het vangnet van 26-08. ⚠️ **Lees de alinea hieronder vóór je hem weggooit** |
| `quintenstrijdonk/qs8-122-…` | ⚠️ **verwijdert alleen.** Ten opzichte van `main` 29 bestanden en 5213 regels mínder; de migraties die hij terughaalde staan sinds PR #9 op `main`. Weggooien |
| `fundering-16-08` | **archief, laten staan** — zie de waarschuwing hieronder |

⚠️ **`wip/werkboom-26-08` draagt zes bestanden die op `main` niet bestaan, en
tóch mag hij weg.** Ze zijn allemaal vervángen, niet vergeten — onder een andere
naam, want ze zijn op 26-08 twee keer gebouwd door twee sessies tegelijk:

| alleen op `wip` | wat het op `main` geworden is |
|---|---|
| `_shared/sentry/index.ts` | `_shared/melden.ts` + `_shared/observability/` |
| `webpush-bron.ts`, `webpush-stand.ts` | `webpush-registratie.ts` |
| `2026-08-26-sentry-in-edge-functions.md` | `…-sentry-in-de-edge-functions.md` |
| `2026-08-26-web-push-toestemming.md` | `…-toestemming-achter-een-gebaar.md` |

**Controleer dit zelf voordat je hem verwijdert**, want dit is de enige plek waar
het staat:

```bash
comm -13 <(git ls-tree -r --name-only origin/main | sort) \
         <(git ls-tree -r --name-only origin/wip/werkboom-26-08 | sort)
```

⚠️ **Vier dingen zijn op 26-08 twee keer gebouwd** — Sentry in de Edge Functions,
de web-push-client, een beslisdocument en dezelfde Windows-fix — doordat twee
sessies tegelijk begonnen zonder eerst `main` op te halen. **Haal `main` op vóór
je begint, niet vóór je pusht.** Kijk ook naar de tabel hierboven en niet alleen
naar `main`: werk dat niet landt, bestaat voor de volgende sessie niet, en dat is
niet zichtbaar in een document — want het document staat op diezelfde tak. Zie
WERKVOORRAAD §2a.

⚠️ **`fundering-16-08` heeft géén gemeenschappelijke voorouder met `main`.** Het
zijn twee losse wortelhistories; `main` is rond 16-08 opnieuw geworteld. Die
branch bewaart de zeven oorspronkelijke fundering-commits, die nergens anders
meer bereikbaar zijn (de inhoud leeft wél door — `0001` t/m `0004` zijn
byte-identiek). **Zet hem nooit in een PR**: een merge zou twee historieën aan
elkaar knopen en 25 bestanden terugdraaien naar de stand van 16 augustus.

⚠️ **Kijk bij het beginnen van een sessie naar deze tabel en niet alleen naar
`main`.** Werk dat niet landt, bestaat voor de volgende sessie niet — en dat is
niet zichtbaar in een document, want het document staat op diezelfde tak. Wat
daarvan geleerd is, staat in WERKVOORRAAD §2a.

⚠️ **En dat is op 26-08 in de andere richting misgegaan ook.** Vier dingen zijn
die dag twee keer gebouwd — Sentry in de Edge Functions, de web-push-client, een
beslisdocument en dezelfde Windows-fix — doordat twee sessies tegelijk begonnen
zonder eerst `main` op te halen. **Haal `main` op vóór je begint, niet vóór je
pusht.**

⚠️ Een sessie in de cloud kan **geen tags aanmaken en geen branches verwijderen** —
dat geeft HTTP 403 op `git-receive-pack`. Gewone pushes naar een eigen branch
werken wel. Reken erop dat dit soort opruimwerk bij jou terechtkomt.

## Waar te beginnen

### 00. Sinds 05-11-2026: begin bij de poort QS8-649

⚠️ **Punt 0 en alles eronder is van 31-08 t/m 09-09 en historisch.** De prompt verwees er
tot 05-11-2026 naar. Wat er nu voorligt staat in `docs/WERKVOORRAAD.md` §0 en in Linear, en
bewust alleen daar; dit punt zegt alleen wat je moet doen om niet de verkeerde kant op te
bouwen.

1. **Lees QS8-649 en zijn reacties**, en daarna het beslisdocument
   `docs/decisions/2026-11-03-zakelijk-gebruik-met-organisaties-en-teamdoelen.md`. Wat de
   poort nog openhoudt staat als checklist in het issue.
2. **Achterhaald op 20-11-2026:** de keten staat op `main` (zie `docs/WERKVOORRAAD.md`). Wat er stond: **Bouw niets aan organisaties of teamdoelen** zolang QS8-649 openstaat. De eerste
   organisatie-migratie is QS8-652 en is daardoor geblokkeerd. Wat los van de organisaties
   staat en eerder mag, is QS8-651.

   ⚠️ **QS8-651 is niet meer vrij (nagemeten 05-11-2026).** Hij is om 07:55 UTC geclaimd, staat op In
   Review en heeft een eigen branch (`quintenstrijdonk/qs8-651-…`, laatste commit 09:43 UTC);
   het werk zit ook in `batch/2026-11-05`. Bouw hem niet opnieuw. Of er een PR open is, is niet
   nagemeten: kijk zelf voordat je iets aanraakt.
3. **Claim volgens `CLAUDE.md`** (`npm run claim`, en `--hier` op een vaste sessiebranch),
   en lees het issue én zijn reacties vóór je begint.
4. **Meet je iets anders dan het beslisdocument zegt**, corrigeer het dan zichtbaar, met de
   meting erbij en met wat er eerst stond. Zo is het getal over `is_group_admin()` op
   04/05-11 twee keer gecorrigeerd; zie "De valkuilen van 03-11 t/m 05-11-2026".
5. **Er loopt sinds 10-11-2026 een ontleding van Habit Huddle (REA) in een aparte sessie**, op
   branch `claude/habithuddle-app-ontleding`, met als uitkomst een nog niet bestaand bestand
   habit-huddle-app-ontleding.md in docs/research. Begin daar niet nog een keer aan: kijk eerst
   met `git branch -r` of de branch er is. Habit Huddle laat alleen inloggen met Google, Apple
   of Discord (gemeten op `/app/start`), dus de ingelogde schermen komen uit schermafbeeldingen
   van Quinten en nooit uit een sessie die inlogt. De sessie draait op de omgeving
   `goalbuddies-habithuddle`, waar alleen `habithuddle.com` bij openstaat.

   ⚠️ **De voorwaarden van Habit Huddle verbieden dit** (habithuddle.com/tos, in de bron
   gecontroleerd op 10-11-2026): §7 geen reverse engineering van hun software, §10 geen
   geautomatiseerde toegang zonder toestemming en geen commercieel gebruik zonder schriftelijke
   toestemming. De eerste sessie stopte daar terecht, zoals haar opdracht zei. Quinten koos daarna
   op 10-11-2026 bewust voor geautomatiseerd "op eigen risico", tegen mijn advies in, met deze
   grenzen: alleen publieke pagina's, nooit ingelogd, hooguit 40 verzoeken, `robots.txt` volgen,
   stoppen bij een blokkade, geen code, teksten, beeldmerk of assets overnemen. **Breid dat niet
   uit zonder een nieuw besluit van hem.** Dit is geen juridisch advies.

### 0. Begin bij de doorloop van 30-08 — niet in het reviewdossier

⚠️ **Dit punt zei tot 31-08 het tegenovergestelde**, en het is leerzaam waarom.
Er stond: "Er is geen Linear-issue om op te pakken — begin in het reviewdossier",
want de `phase:v2`-voorraad was leeg en de backlog vroeg Storage, een
betaalprovider of een besluit van Quinten. Dat klopte op papier. Op 30-08 liep er
voor het eerst een mens door de app en kwamen er **veertien issues** bij, vier op
Urgent — waaronder een Doelcoach die vanaf het web niet aan te roepen was en een
app waarin geen enkel scherm buiten de tabbladen te verlaten was.

**Wat er sinds 31-08 geland is** — allemaal op `main`, alle vier gemerged met een
groene poort:

| Issue | Wat het oploste | PR |
|---|---|---|
| QS8-195 / QS8-211 | de CORS-preflight en de doodlopende schermen | #116 |
| QS8-237 / QS8-239 | de twee grendels die zelf niet maten | #112, #117 |
| QS8-235 / QS8-236 | `adviseur:controle` en de limiet op `invite_preview` | #113, #114 |
| QS8-238 | `migraties:controle` keek nooit aan de bovenkant | #119 |
| QS8-145 | `herstel_weekdoelstatus()` repareerde de héle tabel — de kruisbesmetting in de RLS-suite | #125 |
| QS8-138 | de week-startdag verzet de lópende week mee; `profiles` van 14 naar 10 schrijfbare kolommen | #128 |
| QS8-241 | `migratie:hernummer`, en een kop die over zijn eigen nummer liegt is nu rood | #130 |
| QS8-247 | `migratie:nieuw` fetcht zelf voordat hij telt | #131 |

**Wat er op 03-09 bij kwam** — een seriële batch van acht doorloopbevindingen,
zes geland met een groene poort:

| Issue | Wat het oploste | PR |
|---|---|---|
| QS8-213 | de profiel-onboarding vraagt nog twee dingen in plaats van zeven | #178 |
| QS8-208 | de drie wachtschermen van de Doelcoach laten zien dát ze wachten | #179 |
| QS8-221 | datums en tijden in de notatie van het toestel, opgemaakt op één plek | #181 |
| QS8-218 | de gedachtestreepjes uit beide catalogi, met `streepje:controle` erop | #182 |
| QS8-219 | de `levend`-ratel van 27 naar 21, langs `useAsyncMetTerugval()` | #185 |
| QS8-202 | het weekoverzicht meldt dat een weekpas je reeks gered heeft | #188 |
| QS8-192 | de terugknop van de browser gooit de weekafsluiting niet meer weg | #193 |

⚠️ **Alleen QS8-174 staat nog open:** twee blokkades, `wacht-op-Quinten`. Zie
punt 0 bovenaan dit bestand.

✅ **Achterhaald: QS8-174 staat op Done sinds 07-09-2026** (nagemeten 05-11-2026).

Buiten de batch landde op 04-09 nog **QS8-267** (#192, uit een parallelle
sessie): de klokgrenstests rekenen nu op de klok van hun eigen grendel.

**Wat er op 04 en 05-09 bij kwam en geland is** — deze sessie: QS8-268 (de poort
telde negen controles zonder database waar er vier hoorden), QS8-270 (de
RLS-suite sloeg dertig tests stil over en gaf exitcode 0), QS8-212 (de
tijdzonekeuze vond alleen steden mét een eigen IANA-zone), QS8-171 (één stukke
groep kostte alle groepen hun seizoensrecap), QS8-146 (het model van de tien
lidmaatschapshulpfuncties, plus: een uitgezet lid is geen groepsgenoot meer),
QS8-276 en QS8-277. Uit de parallelle sessie: QS8-269, QS8-271 t/m QS8-275.

**Wat er op 08 en 09-09 bij kwam en geland is** — deze sessie, zes issues, elk
met een groene poort en een merge-commit:

| Issue | Wat het oploste | PR |
|---|---|---|
| QS8-367 | de `delete` in `registreer_push_token()` was een tweede mechanisme naast de `on conflict` die het werk al deed; `push_tokens_token_getrimd` maakt de premisse een grendel | #321 |
| QS8-371 | wie ooit een goedkeuring introk, kon zijn account nooit meer verwijderen (AVG art. 17) — plus een toets die élke blokkerende verwijzing naar een persoon vangt | #322 |
| QS8-372 | de naam van een verwijderd account stond nog in `chat_messages.body`; het scherm zei "Een oud-lid", een kale select zei de naam | #324 |
| QS8-376 | de derde tak van `sleutelzetters()` keek per functie in plaats van per sleutel, en GUC-namen zijn hoofdletterongevoelig | #326 |
| QS8-373 | `plan_adempauze()` begrensde niet hoe ver vooruit een pauze mag beginnen; `breathers` groeide onbeperkt | #327 |
| QS8-377 | een geweigerde pushtokenregistratie bereikte de gebruiker nooit — en het scherm zei intussen dat meldingen aanstonden | #329 |

⚠️⚠️ **Vier van die zes zijn gevonden doordat een security-ronde iets vond in
werk dat af leek, en drie keer zat de fout in wat er bij de reparatie omheen
gebouwd was** — niet in de reparatie zelf. Twee keer bleek een ijking de tékst te
meten in plaats van het gedrag, waardoor de reparatie meer leek te repareren dan
ze deed. Als je één ding uit deze sessie meeneemt: **breek de grendel die de
ijking noemt, en kijk dan of het rood dat je krijgt over het gedrag gaat.**

⚠️ **En de lijst in een issue is geen dekking.** Drie keer op rij noemde een issue
minder gevallen dan er waren: vijf functies bleken er acht (QS8-372), zes redenen
bleken er negen (QS8-377), en één ontbrekende grens bleek er twee (QS8-376).
Meten met `pg_get_functiondef()` vond ze; de opsomming overnemen niet.

**Wat er uit een parallelle sessie landde:** QS8-369 (het dagplafond op
`push_tokens`), QS8-374, QS8-375 en QS8-366.

### ⚠️ De reactieve voorraad is op 09-09 leeg

Dit is opnieuw de stand van 31-08, en punt 0 hierboven legt uit waarom dat de
vorige keer misleidend was. Wat er ná deze sessie in de backlog overblijft, valt
in vier soorten en géén daarvan is "pak het volgende issue":

| Soort | Wat het vraagt |
|---|---|
| `wacht-op-Quinten` | zijn hand: een deploy, een sleutel, een dashboardinstelling, een besluit |
| ~~`review:november`~~ | ⚠️ **Vervallen op 10/11-09: Quinten vroeg dit werk nú uit te voeren, en alle tien staan op Done.** Zie punt M bovenaan. De redenering dat het *"een oordeel en geen meting"* was, hield bij geen van de tien stand — er bleek telkens wél iets te meten of te grendelen |
| feature-epics (QS8-200, QS8-230, QS8-252) | ⚠️ **niet meer "opsplitsen" — ze zijn af.** 📏 Op 09-09 nagelopen: 15 van de 16 kinderen Done. QS8-252 is gesloten, QS8-200 en QS8-230 dragen nu `wacht-op-Quinten`. ⚠️ **Achterhaald, stand 05-11-2026:** QS8-200 is Done (22-09), QS8-233 staat op In Review en QS8-230 op Todo zonder dat label |
| ~~De Lijst (QS8-378 t/m 381, QS8-386)~~ | ✅ **helemaal af.** De drie delen op 09-09, de staart QS8-386 op 10-09 — een taak is te hernoemen, dus het schrijfrecht op `todo_items.body` heeft een aanroeper |
| De foto's (QS8-394 t/m 397) | QS8-395 en QS8-396 zijn gebouwd. **QS8-397 (versleuteling) is een besluit van Quinten** — sleutelbeheer, verlies van je sleutel is verlies van je foto's, en het raakt wat er aan een mens beloofd wordt. Niet op eigen gezag bouwen. ⚠️ **Achterhaald, stand 05-11-2026:** QS8-397 staat op Canceled in Linear; lees zijn laatste reactie voordat je hem heropent of omzeilt |

⚠️ ~~**En er ligt sinds 11-09 één concreet, afgebakend stuk werk: QS8-262 ronde
10.**~~ ✅ **Gedraaid op 11-09: 93 van de 102 meetbare policy-helften bewaakt, en
de negen die overblijven zijn exact de negen registerrijen. Zie de rij
"RLS-testdekking" in `docs/ENGINEER-REVIEW.md` en de laatste reactie op QS8-262.**
Wat hieronder stond blijft staan als beschrijving van wat die sweep kost: Het instrument is gerepareerd (punt J), maar er is daardoor **geen actueel
dekkingstotaal**: de sweep van ronde 9 gaf 91 van de 102 en is met het kapotte
instrument gemeten, dus onbruikbaar. Wat ervoor nodig is, is één volledige
`npm run rls:dekking` op een verse stack — en dat is de reden dat hij er nog niet
is: **hij duurt uren en deze omgeving pauzeert tussen beurten**. Plan hem als het
énige van je sessie, of draai hem per tabel en tel zelf op. 📏 Wat wél gemeten
is: 39 tabellen met een policy, 95 policies, 8 zonder recht, 102 meetbare
helften. Lees eerst de laatste reactie op dat issue.

**Wat dat betekent voor de volgende sessie:** ga niet zoeken naar een los issue —
dat is er niet. Kies bewust één van deze drie:

1. ~~**Een epic opsplitsen.**~~ ⚠️ **Vervallen op 09-09-2026 — er is geen epic
   meer om op te splitsen.** Alle drie waren al opgesplitst en vrijwel afgebouwd;
   ze lazen alleen als onbegonnen omdat hun eigen status in Backlog bleef staan
   terwijl hun kinderen Done gingen. QS8-252 is gesloten na een meting per besluit
   (A53 t/m A56), QS8-200 staat op Todo met `wacht-op-Quinten` omdat zijn meetlat
   een **doorloop met een vers account** vraagt en niet een telling, en QS8-230
   wacht op zijn laatste kind (QS8-233, `wacht-op-Quinten`).

   ⚠️ **Stand 05-11-2026 (Linear):** QS8-200 is Done sinds 22-09, QS8-233 staat op In Review en
   QS8-230 op Todo, allebei zonder `wacht-op-Quinten`.

   ⚠️ **De les die blijft:** een epic dat in Backlog blijft staan terwijl zijn
   kinderen aflopen, leest als voorraad die er niet is. Sluit hem, of geef hem het
   label dat zegt waar hij op wacht.
2. **Een doorloop.** De vorige keer dat deze voorraad leeg leek, liep er een mens
   door de app en kwamen er veertien issues bij, vier op Urgent. Dat is de
   goedkoopste manier om te ontdekken wat er werkelijk stuk is.
3. **De achterstand op productie.** ⚠️⚠️ **Hier heeft twee keer een getal
   gestaan en het was twee keer verouderd** — eerst "productie staat op `0186`,
   de map op 0216", daarna de gemeten stand van 09-09 om 14:40 die diezelfde
   middag alwéér niet meer klopte. **Dit document bezit die stand niet;
   `docs/WERKVOORRAAD.md` §0 bezit hem.** Kijk daar, en vertrouw ook dát getal
   niet blind: vraag het aan de database.

   ✅ **En het edge-gat is op 09-09 om 18:19 UTC gedicht.** 📏 Nagemeten met
   `list_edge_functions`: alle drie op `2026-09-09T18:19:06Z`, nieuwe sha256,
   versies 20→24, 17→19 en 15→19. Daarmee is de doorloop van QS8-200 vrij — de
   Doelcoach ís een edge-functie, en die draaide tot vandaag op code van drie
   dagen oud.

   ✅ **En het signaal is er inmiddels ook** — criterium 2 van QS8-320, gebouwd
   in PR #356. `edge:gedeployd` draait mee in de poort en slaat zichzelf
   zichtbaar over als het token ontbreekt: *ongemeten*, niet groen.

**Waar je nu begint, in deze volgorde:**

1. **Kijk eerst welke branches er open staan** (`git branch -r`). Op 03-09 droeg
   `quintenstrijdonk/qs8-197-apple-en-google-knop` migratie **0154** zonder
   geland te zijn, en `quintenstrijdonk/qs8-266-...` was al door een andere
   sessie opgepakt. Twee sessies in dezelfde bestanden is de duurste vorm van
   tijdverlies die dit project kent — en een migratie op een open branch blokkeert
   élke nieuwe migratie, want de nummering krijgt dan een gat.

   ✅ **Beide zijn op 04-09 geland** (#191 en #189), dus de nummering is heel:
   157 migraties, aaneengesloten. De gewoonte blijft, de blokkade is weg.

   ⚠️ **QS8-174 is daarmee vrij, en wat hij nog nodig heeft is de database en niet
   de branch:** de migratie op productie toepassen en daarna `npm run types:db`.
   Zonder dat kent `database.types.ts` de nieuwe RPC niet en is hij niet
   type-veilig aan te roepen. De SQL is af en staat in het issue.

   ✅ **Achterhaald: QS8-174 is Done sinds 07-09-2026**, nagemeten 05-11-2026.
2. ~~**QS8-252 — de epic van 01-09**~~ — ✅ **af en gesloten op 09-09-2026.** Alle zes kinderen Done en alle vier de besluiten in de code nagemeten; de verantwoording staat als reactie bij het issue. Wat hieronder over A53 t/m A56 staat, is daarmee geschiedenis en geen opdracht meer.
   Vier besluiten (A53 t/m A56) uit een nieuwe Habit Huddle-ronde: een doel
   krijgt een **ritme** (`daily`, `times_per_week`, `weekly`), er komt een
   **klassement per lid**, **kleur waar hij iets codeert**, en de vragenlijst
   staat ná de aanmeldmuur. Volgorde binnen de epic: ritme eerst (het verandert
   het datamodel), dan categorieën en kleur, dan het dashboard, dan het
   klassement, dan de vragenlijst.

   ⚠️ **A54 draait besluit A42 terug** — het klassement per lid raakt domeinregel
   7 én 10, en `CLAUDE.md` zegt vandaag nog "A42: zo houden". **Lees
   `docs/decisions/2026-08-31-ritme-klassement-en-kleur.md` vóór je iets aan
   punten of groepszichtbaarheid doet**, en werk `CLAUDE.md` bij zodra dat
   document geland is. Zolang die twee elkaar tegenspreken, is de constitutie
   niet te vertrouwen op precies het punt waar ze het meest telt.
3. **De losse doorloopbugs uit de backlog** als de epic te groot is om te
   beginnen. Klein, af te ronden binnen een sessie, en het zijn stuk voor stuk
   dingen die een mens tegenkwam.

   ⚠️⚠️ **Hier stond tot 05-09 een lijst met vier issuenummers, en drie ervan
   waren al af.** Dat is de vorm waar dit hele document tegen bestaat: een lijst
   die je met de hand bijhoudt, veroudert stil, en `docs:controle` ziet hem niet
   — die vangt tegenspraken mét een patroon, en een naam die intussen Done is
   heeft dat niet.

   **Vraag het daarom aan Linear en niet aan deze regel:**

   - Todo, gesorteerd op prioriteit, zónder het label `wacht-op-Quinten`. Staat
     daar niets, dan is de Backlog aan de beurt.
   - Sla de rijen over die met **🗣 REVIEW** beginnen en de dossierrijen die
     alleen een oordeel vragen: die zijn agenda voor november, geen bouwwerk. Je
     herkent ze aan een beschrijving die eindigt in *"dat is een oordeel en geen
     meting"* of *"bewust niet gerepareerd"* zonder acceptatiecriteria.
   - Kijk dan pas naar `git branch -r` én naar de migratienummers op die
     branches. Zie de valkuil bovenaan: Backlog betekent niet vrij.

   📏 Op 05-09 gemeten: de **hele Todo-kolom** draagt `wacht-op-Quinten`, op
   QS8-126 na (de repo privé maken, bewust uitgesteld tot de software af is) — dus
   in de praktijk begin je vandaag in de Backlog.
4. **QS8-251 en QS8-242** als je liever aan het gereedschap werkt: `npm run
   db:push` kán niet werken en staat toch in `package.json` én in `DEPLOY.md` als
   hét pad, en de secret-scan van de deploy meldt nul omdat hij niets kán zien.
   Die tweede is dezelfde vorm als `tekst:controle` en `keten:controle`: een
   controle die nooit rood is geweest.

   ✅ **Achterhaald: beide staan op Done sinds 01-09-2026** (nagemeten 05-11-2026). `db:push`
   staat niet meer in `package.json`. Pak ze niet op.

⚠️ **Wat je níét kunt doen, en dat is de hele Todo-kolom.** Alles daar draagt
`wacht-op-Quinten`. Het zwaartepunt is **QS8-243**, en dat issue is op 02-09
voor de helft afgewerkt: **de migraties zijn toegepast, de Edge Functions niet.**

⚠️ **Achterhaald, gemeten 05-11-2026:** de Todo-kolom telt 15 issues en 9 daarvan dragen het label.
De overige zes zijn QS8-641 (productie draagt een migratie van een ongemergede branch; er is een
branch voor), QS8-230 (de epic) en QS8-1 t/m QS8-4, die geen enkel label hebben. QS8-243 zelf staat
op In Progress, en de Edge Functions zijn op 09-09 gedeployd (zie hieronder); de migratiestand staat
in `docs/WERKVOORRAAD.md` en nergens anders.

⚠️ **En het getal noem je hier niet — deze regel heeft het op 01-09 zelf fout
gehad.** Hier stond "productie staat op 0131", overgeschreven uit QS8-243. Toen
dat met `list_migrations` gemeten werd, stond productie op 0138: 0132 t/m
0138 waren op 31-08 met psql toegepast, en dat stond alleen in QS8-251. Precies
QS8-125, en precies de val die dit document twee alinea's verderop bij het
migratiebereik beschrijft. **Vraag het aan de database, niet aan een document —
ook niet aan deze zin.**

⚠️ **De migraties bleken op 02-09 wél te kunnen, en dat corrigeert de aanname
hierboven.** De Supabase-MCP draait onder een token dat deze container niet als
env var heeft; `execute_sql` werkt dus waar `psql` en `npm run db:push` stuk
lopen. Wat daarbij geleerd is:

- **`apply_migration` niet gebruiken.** Die deelt een tijdstempel als versie uit
  en breekt daarmee de `0001`-vorm van het register. Gebruik `execute_sql` en zet
  de rij er zelf bij.
- **De transactiewikkel eruit halen.** `execute_sql` draait zijn eigen
  transactie; `begin`/`commit` in het bestand levert een fout op.
- **Nameten kan zonder `functies:controle`.** Bouw de bestanden op een lokale
  database op (`npm run rls:stack`) en vergelijk per catalogus een sómhash met
  productie. Zeven catalogi, zeven vergelijkingen — dat is dezelfde belofte als
  het controlescript, langs een weg die zonder service-role-key wél werkt.
- ⚠️ **Wat er níét was, is een `pg_dump`.** Zie §2 van de werkvoorraad; het is
  een afwijking van een regel uit `CLAUDE.md` en geen detail.

**De andere helft van QS8-243 staat nog open** en vraagt echt Quintens machine.
✅ De edge-deploy is er op 09-09 om 18:19 UTC af gegaan — wat blijft is de
migratieachterstand (`0222`+, en `0222` valt om op het eigendom van
`storage.objects`), het planpad op een vers account, en `password_min_length` in
het dashboard. Een migratie zonder de functie die hem aanroept is een halve
feature.

Daarna pas `docs/ENGINEER-REVIEW.md`, waar de bevindingen van de controleronde
van 28-08 staan met hun meting erbij.

⚠️ **Linear neemt inmiddels wél weer nieuwe issues aan** — de veertien issues van
30-08 staan er. De limietmelding *"You've exceeded the free issue limit"* van
27/28-08 geldt niet meer, dus de conventie "één branch per Linear-issue" kan weer
gewoon. Controleer dat wel even vóór je erop rekent.

### 0a. Wat de controleronde van 28-08 heeft achtergelaten

Zeven agents over ~99.500 regels: twee security-reviewers (database en
applicatie), twee code-critics (`src/` en `app/`+functions), een critical-user,
een test-engineer op de dekking, en een zoektocht naar onderbroken ketens.

**Vijf blokkerende bevindingen zijn gerepareerd** (PR #85 t/m #90), twee daarvan
lekken die live op productie stonden. Wat blijft liggen staat als rij in het
dossier; dit zijn de zwaarste, en ze staan hier omdat je er anders overheen leest:

1. ✅ **Schrijfgrants zonder policy — gedicht in 0118, ook op productie.** Het
   waren er meer dan de rij dacht: 58 voor `anon` over 21 tabellen en 18 voor
   `authenticated` over 9. `schrijfrechten_bewaking()` rekent de regel nu uit in
   plaats van een lijst van vier namen te dragen. ✅ **De deploy die hier nog
   gevraagd werd, is gelopen** (10-09; zie het blok verderop over QS8-139). Zie
   `docs/decisions/2026-08-28-een-grant-die-niets-geeft.md`.
2. ✅ **`te_beoordelen_voor()` heeft nu een inhoudelijke test** —
   `tests/rls/beoordelingsgrens.test.ts`, tien tests via `adminDb()`. Alle zeven
   clausules zijn met de hand losgeknipt en worden allemaal rood; vóór dit bestand
   was elk van de zeven nul. ⚠️ **Eén ding blijft als ontwerpvraag open:** de
   functie toetst het lidmaatschap van de beoordelaar en nergens dat van de
   eigenaar. Bij vertrek maakt dat niets uit, maar een beheerder die een lid op
   `paused` zet ontkoppelt niets. Zie de rij in het dossier en
   `docs/decisions/2026-08-28-de-grens-in-de-functie.md`.
3. ✅ **De 49 policies staan sinds 0122 in de InitPlan-vorm**, ook op productie,
   met een `md5()`-vergelijking over alle 73 policies als bewijs dat er niets
   anders veranderde. ⚠️ **Lees wel de nuance in de dossierrij:** het verschil is
   633 tegenover 41 ms bij een *sequentiële* scan en 2,3 tegenover 2,0 ms mét
   index. Nooit langzamer, soms vijftien keer sneller — geen brand. Zie
   `docs/decisions/2026-08-28-auth-uid-een-keer-per-query.md`.
4. ✅ **Gedicht in 0123, ook op productie — en het waren er veertien, niet zes.**
   Elke tekstkolom die `authenticated` mag schrijven heeft nu een lengtegrens, en
   de AI-invoer is begrensd op 8.000 codepunten (twee keer wat het formulier
   maximaal kan produceren). ⚠️ **Eén ding is er níét mee opgelost en staat als
   rij in het dossier:** `groups.tz` heeft dezelfde vorm als A38 — hij wordt
   alleen in `create_group()` gevalideerd terwijl een beheerder hem via
   `grant update (…, tz, …)` rechtstreeks mag zetten.
5. **Half af, en de helft die telt is de controle.** ✅ `keten:controle` meldde
   maandenlang nul omdat hij niets kón vinden — `grant`- en `revoke`-regels
   telden als aanroeper, dus élke functie was "levend". Gerepareerd, geijkt, en
   met open ogen vond hij meteen twaalf functies; elf zijn bewakingen en staan nu
   met reden op een lijst die zichzelf moet bewijzen.
   ✅ **En het schermwerk is er ook**: `app/doel/bewerk/[id].tsx`, een bewerkknop
   per mijlpaal, en het commitment-spoor onder de beloning- en strafkaart. De
   streefdatum van een dóél zit er bewust niet in (A7) en het scherm zegt dat.
   `tests/beloftes/bereikbaar.test.ts` bewaakt voortaan per functie dát er een
   scherm is. ⚠️ **Wat nog moet: die drie schermen één keer met de hand
   doorlopen** — zie de openstaande metingen hieronder. En de algemene detector
   voor dode exports vraagt een echte parser; staat als rij in het dossier.

✅ **`keten:controle` is gerepareerd — drie blinde vlekken, niet één.** Naast de
`grant`-regels telde ook SQL-commentaar als aanroeper, en `drop function` telde
níét mee. Alle dertien functies die daaronder zaten hebben nu een verdict; zie de
rij in het dossier.

✅ **`tekst:controle` is ook dicht.** Hij zag geen kale tekst tussen de kinderen
van een tag: een zin die over twee regels loopt breekt op allebei zijn eisen
tegelijk — de eerste helft eindigt op een komma, de tweede begint klein. Het
waren er **vier en niet drie**; de twee erbij kwamen pas boven toen de reparatie
er lag. Dezelfde volgorde als bij `keten:controle`, alleen kleiner. Uitleg in
`docs/decisions/2026-08-28-een-zin-over-twee-regels.md`.

⚠️ **De les die overblijft is de telling, niet het script.** Beide aantekeningen
noemden een aantal dat met de hand geteld was, en beide keren was het te laag —
één tegen dertien bij `keten:controle`, drie tegen vier hier. Schrijf bij een
blinde vlek een gemeten aantal op, of geen aantal.

✅ **De tweede van de drie `offset`-lijsten is om (0125).**
`openstaande_beoordelingen()` sloeg een beoordeling over zodra je er een
goedkeurde — en goedkeuren is de knop van dat scherm. Eén blijft er over,
`group_overview()`, met een lagere kans en een eigen dossierrij.

⚠️ **Twee valkuilen uit die ronde, allebei bij het bewijzen en niet bij het
bouwen.** Ze zijn hier het opschrijven waard omdat ze allebei groen waren.

- **Bouw een bug na met het origineel, niet met een schets ervan.** Ik schreef
  eerst een "offset-emulatie" in de nieuwe functie om de overgeslagen rij te
  laten zien. Die telde over de verkeerde verzameling, gaf nul overgeslagen
  rijen, en zag eruit als bewijs dat er niets aan de hand was. Pas met de échte
  oude functie en de échte fixture kwam het getal.
- **Controleer dat je mutatie de grendel raakt die hij noemt.** Bij het ijken
  brak ik de eerste clausule van een OR-keten terwijl de grendel in de tweede
  zat; de test bleef groen. Dezelfde vorm als bij `tekst:controle` een dag
  eerder, en inmiddels een regel in `CLAUDE.md`.

⚠️ **Wat de controleronde níét kon vaststellen** en wat dus jouw machine vraagt:
of `verify_jwt` echt aanstaat op `rollover` en `notificaties` (er is geen
`supabase/config.toml`, dus het staat alleen in een zin in WERKVOORRAAD), of
e-mailbevestiging aanstaat in Supabase Auth, en of er een uitgavenplafond op de
Anthropic-sleutel staat. Dat laatste is vandaag de enige bodem onder punt 4.

⚠️ **`auth_leaked_password_protection`: de adviseur meldt hem op 18-11 niet meer
(QS8-181), maar *niet gemeld* is niet *aan*.** Of de schakelaar in het
Supabase-dashboard aan staat, of op dit abonnement bestaat, is open op QS8-141.


### 0b. Wat je zelf moet deployen, en het merkt zichzelf niet

⚠️ **Sinds 31-08 staat de CORS-reparatie bovenaan dit lijstje, en die merkt
zichzelf wél — maar pas als je de app gebruikt.** QS8-195 is gemerged, maar de
Edge Functions op productie draaien nog de oude bron zonder preflight. Tot

```bash
npx supabase functions deploy doelcoach rollover notificaties
```

gedraaid is, blijft de Doelcoach vanaf het web onbereikbaar: de browser stuurt
`OPTIONS`, krijgt 405, en voert de POST nooit uit. De job blijft dan op `queued`
staan en het scherm wacht twee minuten voor het opgeeft — dus het lijkt op "de AI
doet het niet" en niet op "er is niets gedeployd".

✅ **Achterhaald sinds 09-09-2026 18:19 UTC, gemarkeerd 05-11-2026:** de drie Edge Functions zijn
toen gedeployd (zie bij "De achterstand op productie" de ✅ over het edge-gat). Het commando
hierboven is uitgevoerd; wat blijft is dat een deploy die ontbreekt zichzelf niet meldt.

⚠️ **Sinds 01-09 is dít lijstje niet meer de bron — QS8-243 is dat.** Daar staat
het volledige stappenplan voor de achterstand op productie: de dump vooraf, de
volgorde, `notify pgrst, 'reload schema'`, het uitlijnen van het register en
`npm run types:db`. Wat hieronder staat is de uitleg per stuk; de volgorde staat
in het issue. **Werk daar, niet hier** — twee lijstjes die dezelfde stand
beschrijven is precies QS8-125.

⚠️ **En één ding dat geen deploy is maar een schakelaar** (QS8-234): zet
`password_min_length` in het Supabase-dashboard onder Authentication → Policies
gelijk aan `WACHTWOORD_MINIMUM` uit `src/modules/auth/schemas.ts`. Tot dat
gebeurd is, is dat minimum **alleen Zod in de browser** — één
POST naar `/auth/v1/signup` met de anon-sleutel, die per definitie in elke bundel
zit, omzeilt hem. Draai daarna `npm run wachtwoord:controle` met een
`SUPABASE_ACCESS_TOKEN` in de omgeving. Doe hem in dezelfde ronde als de
schakelaars van QS8-141.


✅ ~~**Twee dingen wachten op `npm run deploy` van de webbundel.**~~ **De deploy
is gelopen — hermeten op 14-09-2026 (QS8-139).** Het ging om twee migraties die op
productie stonden terwijl de gedeployde bundel de oude vorm nog aanriep:

1. `goal_group_links` — de bundel deed nog de oude `upsert`, die een UPDATE-recht
   eist dat 0118 heeft ingetrokken. Koppelen gaf `42501`.
2. `openstaande_beoordelingen()` — 0125 gaf de functie een cursor in plaats van
   een `offset`, dus de oude aanroep met `p_offset` bestond niet meer. Het scherm
   *Beoordelen* en de kaart "er wachten er N op jou" gaven `PGRST202`.

📏 **Waarom dit nu dicht is, als keten en niet als aanname.** Allebei de
aanroepen in de bron zijn op **28-08** al omgezet — `ignoreDuplicates: true` in
`koppelDoelAanGroep()` en de cursorvorm (`p_na_at`/`p_na_id`) in
`fetchBeoordelingen()`; `p_offset` komt in de hele boom niet meer voor voor deze
functie. En er is op **10-09** gedeployd: de source-maps-upload van QS8-24 liep
toen, en het Sentry-event van 14-09 komt uit een productiebundel mét DSN, wat
sinds 30-08 een harde stop in `npm run deploy` is. Een bundel van ná 10-09 draagt
dus per constructie beide reparaties.

⚠️ **Wat er niet mee bewezen is: de twee handelingen zijn niet in een browser
gezien.** Het productiedomein is vanuit een sessieomgeving niet bereikbaar (de
egress-proxy weigert `goalbuddies.q-projects.tech`), dus dit is een redenering
over data die klopt en geen waarneming. Twee minuten klikken sluit hem; de stappen
staan op het issue.

⚠️ **En beide fóutklassen zijn sindsdien bewaakt**, wat de echte winst is: een
`.rpc()` met een parameter die niet bestaat glipt langs `tsc` en wordt nu gevangen
door `npm run rpc:controle`, en een schrijfrecht zonder policy door
`npm run kolomrechten:controle`. Allebei draaien ze in de poort én in CI.

**Nagemeten vóór het toepassen van 0125: één gebruiker op productie, nul
voltooiingen, nul wachtende beoordelingen.** Er was dus geen lijst die stukging —
dat is waarom de migratie is toegepast in plaats van tot de deploy te wachten. Zou
er wél data staan, dan was de volgorde andersom geweest.


✅ ~~**De `rollover`-functie op productie kent `maak_seizoensrecaps()` niet.**~~
**Opgelost op 09-09-2026 (QS8-140).** Gemeten op 28-08 tegen de gedeployde bron
stonden `verbruik_weekpas`, `maak_straffen_verschuldigd` en
`slaap_stille_groepen` erin en `maak_seizoensrecaps` **nul keer**: de migratie
(0112) stond wél op productie en de RPC bestond, maar niets riep hem aan. De
seizoensrecap van QS8-79 draaide daardoor niet, en dat zou pas op de volgende
kwartaalgrens gebleken zijn.

📏 Dezelfde meting herhaald op 09-09 om 20:38 UTC tegen de gedeployde bundel —
niet tegen de deploy-uitvoer, want die slaagt ook als de aanroep ontbreekt:
`verbruik_weekpas` 3 · `maak_straffen_verschuldigd` 2 · `slaap_stille_groepen` 1
· **`maak_seizoensrecaps` 3**. Alle vier aanwezig als echte aanroepplek
(`await db.rpc('maak_seizoensrecaps')`), niet als commentaar.

⚠️ **Wat wél goed staat, en dat was een openstaande vraag uit de review:**
`verify_jwt` is `true` op alle drie de functies (`rollover`, `doelcoach`,
`notificaties`), gemeten via de Management API. De securityreview kon dat niet
vaststellen omdat er geen `supabase/config.toml` in de repo staat — de instelling
klopt dus, maar hij staat nergens in code. Zolang dat zo blijft, is het een
momentopname en geen grendel.

### 0c. Wat er al openstond en nog steeds openstaat

Deze punten stonden vóór 28-08 al in dit bestand en zijn niet opgelost. Ze zijn
hier bewust bewaard, want ze verdwijnen anders bij het herschrijven van de
bovenliggende secties — en dat is precies hoe een openstaand punt stil sterft.

- ⚠️ **Er is nooit een echte aanroep naar een Edge Function gedaan.** De proxy van
  de bouwomgeving weigert `supabase.co/functions/v1/*` met een 403 op de
  CONNECT-tunnel. Alle drie staan op `ACTIVE` met aantoonbaar de juiste bron;
  **dát een echte job er goed doorheen komt, moet vanaf jouw machine.**
- ⚠️ **Draai `npm run edge:gedeployd` een keer zelf.** Dat script vraagt
  `SUPABASE_ACCESS_TOKEN` uit `.env` en kon in de bouwomgeving niet draaien. De
  vergelijkingen hierboven zijn met de hand gedaan langs dezelfde bron — hetzelfde
  werk, niet dezelfde weg, en de weg die in `/audit` zit is die van het script.
- ⚠️ **Meet bij de eerste echte proef hoeveel van de zes weekstapvoorstellen de
  zeef overleven.** Blijft dat structureel onder de helft, dan is de prompt het
  probleem en niet de zeef — en dan voelt dit voor de gebruiker als "de coach doet
  niets".
- ⚠️ **Eén open vraag die geld raakt (grens 1).** De tip-generatie put uit
  hetzelfde dagquotum van tien als het opsplitsen van een doel en de weekstappen.
  Twee gescheiden potten zijn beter voor de gebruiker maar brengen het plafond naar
  dertien calls per dag. Onderbouwing in
  `docs/decisions/2026-08-27-de-doelcoachtip-per-mijlpaal.md` §5.
  ⚠️ **Sinds 06-09 is die vraag van vorm veranderd** (QS8-296, migratie 0182):
  het dagquotum telt geen jobs meer maar weegt **dollarcent**, en het plafond is
  `ai_dag_limiet() × ai_job_voorschot_cent()`. Twee gescheiden potten is dus niet
  langer "dertien calls" maar "hoeveel cent per pot", en dat is een andere en
  eerlijkere vraag. De invoer was al begrensd sinds 0123. Wat blijft: het antwoord
  raakt grens 1 en is niet aan Claude.
- ⚠️ **De wisselende reeks in `tests/rls/reeks.test.ts` is nog steeds niet
  verklaard.** De suite draait sinds PR #54 sequentieel over `tests/rls/`, wat de
  kans erop wegneemt maar niet de oorzaak. PR #60 heeft er twee plausibele
  verklaringen áfgehaald — gedeelde module-state en een globale veegfunctie,
  allebei gemeten en allebei uitgesloten — maar wélk bestand het doet is niet
  aangewezen, en sinds de herstructurering is het niet meer te reproduceren.
  **Ga hier niet op gokken**; zie de valkuilen over reproductie en over
  reparaties-uit-het-dossier.

- ⚠️ **De statusbug uit QS8-41** (`'error'` in de app tegenover `'failed'` in de
  database) hoort een eigen issue te zijn en is meegegaan in een andere PR, omdat
  Linear geen nieuwe issues aanneemt. Maak hem alsnog aan zodra dat kan.

  ✅ **Achterhaald, gemeten 05-11-2026:** de bug is er niet meer. `JOB_STATUSSEN` in
  `src/modules/ai/job-schemas.ts` is `queued`, `running`, `done`, `failed`, gelijk aan de CHECK
  `ai_jobs_status_valid`, en dat bestand beschrijft de bug zelf. Er hoeft geen issue voor.

### En daarna: de metingen die er al lagen


⚠️ **Hier stonden twee dingen die alleen op een meting op jouw eigen machine
wachtten; sinds 14-09-2026 is het er nog één** (QS8-124, punt 2). Ze zijn
code-compleet en gemerged; wat ontbreekt is het bewijs dat het in het echt werkt.
Dat is precies het soort openstaande punt dat stil maanden blijft liggen, dus het
staat bovenaan.

📏 **Punt 1 hieronder heeft er negentien dagen gestaan**, en dat is de maat voor
hoe lang zo'n punt blijft liggen als het niet bovenaan staat. Het kostte
uiteindelijk twee minuten.

1. ✅ **QS8-24 is bewezen — 14-09-2026, en daarmee Done.** Hier stond negentien
   dagen lang dat er nooit een gebeurtenis uít de app in Sentry was aangekomen.
   Quinten heeft de rooktest gedraaid en de gebeurtenis staat er, met alle vijf
   de velden uit het stappenplan: `server_name: app`, tag `runtime: web`, tag
   `waar`/`logger: globaal.fout`, `environment: production` en
   `release: goalbuddies@0.1.0`.

   📏 **`server_name: app` wás de hele meting.** Uit een Edge Function was al op
   26-08 een envelope aangekomen, maar dat is dezelfde envelope-bouwer en dus een
   afgeleide; alleen de app-kant bewees dat de sink in de gepubliceerde bundel
   ook werkelijk gezet is. Dat was precies de bug van 26-08 — `setErrorSink()`
   werd door niets in de productiecode aangeroepen — en die kan hiermee niet meer
   stil terug zijn.

   ⚠️ **Wat dit óók bewijst, zonder dat iemand het apart hoefde te meten:** de
   deploy is gelopen mét de DSN in de bundel. `release: goalbuddies@0.1.0` en
   `environment: production` komen uit de gepubliceerde build, en
   `npm run deploy` breekt sinds 30-08 hard af als de DSN er niet in zit. De
   `.env`-val hieronder is daarmee ook weerlegd in de praktijk: de DSN kwam uit
   `STANDAARD_SENTRY_DSN` in `src/lib/env.ts`.

   📏 **De source maps zijn wél gemeten, op 10-09-2026.** `SENTRY_AUTH_TOKEN`,
   `SENTRY_ORG` en `SENTRY_PROJECT` staan op Quintens machine en `sentry-cli`
   uploadde in één keer, zonder fout erna — dus stacks zijn leesbaar in plaats van
   `bundle.js:1:284213`. Twee dingen die daarbij boven kwamen staan nu in
   `docs/DEPLOY.md` §Source maps en in `.env.example`: ORG en PROJECT zijn de
   **slugs** en niet de id's uit de DSN, en er is **géén `SENTRY_URL`** nodig ook
   al wijst de DSN naar `ingest.de.sentry.io`. ⚠️ Dat token is **wél geheim**,
   anders dan de DSN — die staat in elke clientbundel en hoort daar.

2. **QS8-124 bewijzen.** Draai `npm run vapid:genereer`, zet
   `EXPO_PUBLIC_VAPID_PUBLIC_KEY` in `.env` en alle drie de waarden met
   `npx supabase secrets set` (de privésleutel hoort níét in `.env` van de
   webbuild), draai de app, klik op Profiel → Meldingen aanzetten, en controleer
   of er een rij in `push_tokens` staat mét `p256dh` en `auth`. Lukt dat niet,
   lees dan de `reason` uit `registreer_push_token()` — sinds 0067 is dat een
   nette `{ok:false, reason}`.

3. **De drie nieuwe schermen van 28-08 zijn nooit door een mens gelopen.** Een
   doel bewerken (`/doel/bewerk/<id>`), een mijlpaal bewerken (knop in de
   mijlpalenlijst) en het commitment-spoor (onder de beloning- en strafkaart).
   Bewezen is dat de keten verbonden is en dat een test dat ziet; de
   bouwomgeving heeft geen `.env` en kan de app niet draaien. ⚠️ Let bij de
   mijlpaal specifiek op dat een titelcorrectie de omschrijving láát staan — dat
   was de val die tijdens het bouwen boven kwam.

4. **De schermen van EPIC 13 zijn nooit door een mens gelopen.** De epic zelf is
   af (QS8-132, Done sinds 25-08, migraties 0076 t/m 0080), maar er bestáát geen
   open groep: wat een lid daarvan te zien krijgt, is uitsluitend door de
   RLS-suite bewezen. Maak er één aan en loop hem door.

⚠️ **En dan houdt het op: in Fase 1 staat geen bouwwerk meer open.** Op 27-08
nagemeten in Linear en in de code, en dat is een stand die je makkelijk verkeerd
leest — vier issues stáán op In Progress, maar geen ervan wacht op code:

| Issue | Wat er nog ontbreekt | Van wie |
|---|---|---|
| ~~QS8-24~~ | ✅ **gedaan op 14-09-2026** — de gebeurtenis staat in Sentry met `server_name: app` | — |
| QS8-124 | een rij in `push_tokens` met `p256dh` en `auth` | jij, punt 2 |
| QS8-117 | één melding op een échte iPhone met de app op het beginscherm | jij — manifest, iconen, content-type en de iOS-uitleg staan er allemaal |
| QS8-91 | ⚠️ **niets meer.** Het enige open criterium was "web push ontbreekt"; dat is sinds QS8-124 onwaar — `notificaties/index.ts` leest `p256dh`/`auth` en roept `verstuurWebPush()` aan | het bord liep achter: ✅ Done sinds 30-08-2026 (nagemeten 05-11-2026) |
| QS8-25 | OAuth-providers aanzetten (Apple Developer-account, Google Cloud-project) en twee dashboardvinkjes | jij — grens 1 |

📏 **Stand 05-11-2026 (Linear):** QS8-124, QS8-117 en QS8-25 staan op Todo met `wacht-op-Quinten`
en niet meer op In Progress. QS8-91 is Done sinds 30-08 en QS8-24 sinds 14-09.

En de backlog is uitsluitend `phase:v2` en `phase:v3`. De regel was dat die pas
begint als Fase 1 zijn exit haalt — **een groep van drie draait ≥4 opeenvolgende
cycli** (WERKVOORRAAD §4) — en dat is zelf geen bouwwerk maar gebruik. Op 27-08
heeft Quinten daar een benoemde uitzondering op gemaakt; zie hieronder.

⚠️ **En sinds 28-08 is die uitzondering opgebruikt.** De vier `phase:v2`-issues
die zonder overleg te bouwen waren, zijn gebouwd. De zes die overblijven vragen
Storage, een betaalprovider, een dependency, een illustrator of een module waar
een parallelle sessie in werkt — de tabel met redenen staat in WERKVOORRAAD §4.
**Het werk ligt nu in `docs/ENGINEER-REVIEW.md`, niet in Linear.**

⚠️ **Dus was "wat bouwen we nu" de verkeerde vraag geworden** — en op 27-08 is
daar een antwoord op gekomen dat je moet kennen voordat je deze alinea leest als
een verbod.

**Quinten heeft Fase 2 bewust vrijgegeven terwijl Fase 1 nog openstaat.** Dat is
geen verwatering van de exit-eis: wat er van Fase 1 rest, vraagt zijn hand en
geen code — de vijf metingen hierboven. Er lag dus werk stil dat niet op code
wachtte, en werk dat wél op code wachtte lag ernaast te wachten op iets waar geen
enkele sessie iets aan kan doen.

⚠️ **Wat dat níét is: een sein om de v2-backlog af te gaan.** Er zijn vier issues
vrijgegeven, met naam, en die staan sinds 28-08 alle vier op `main`. De exit-eis
staat onverkort — **een groep van drie draait ≥4 opeenvolgende cycli** — en die
haal je niet met meer features. Wie een sessie begint met "ga verder met de
volgende epic" doet nog steeds precies wat deze alinea verbiedt; dat de backlog
nu leeg is aan bouwbare issues, maakt dat alleen makkelijker.

**De juiste vraag blijft welke van de vijf metingen als eerste gedaan wordt.**

**Twee procesvragen die niets blokkeren maar wel af horen te zijn vóór november**,
want dan komt er een tweede lezer: **QS8-123** (hoe merk je dat een als *Laag*
weggelegde bevinding zwaarder wordt door wat je erop bouwt) en **QS8-125** (deze
drie documenten die dezelfde stand beschrijven en uiteenlopen). Het is dezelfde
familie — niet *"wat is waar"* maar *"wie merkt het wanneer het niet meer waar
is"* — dus behandel ze in één ronde.

✅ **Achterhaald sinds 24-08-2026, gemarkeerd 05-11-2026:** beide staan op Done (Linear). QS8-123
werd de regel `**Wordt zwaarder als:**` met `review:controle`, QS8-125 de eigendomsregel in
`CLAUDE.md` met `docs:controle`. Ze zijn niet meer "af te hebben vóór november".

Vraag alleen als doorgaan-onder-aanname echt onveilig zou zijn.
