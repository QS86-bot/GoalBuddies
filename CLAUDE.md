# CLAUDE.md — GoalBuddies

> Grondwet van deze codebase. Claude Code en alle subagents lezen dit bij elke sessie.
> De eerste beslissingen in dit project zijn de duurste; ze gaan jaren mee.

## 👉 Begin hier

**Nieuwe sessie? Lees `docs/WERKVOORRAAD.md`.** Daar staat waar het project
staat, wat er nog moet, in welke volgorde, en waar je jezelf pijn doet als je
het overslaat. Sectie 0 geeft de stand in tien regels. Dit bestand zegt hoe je
werkt; dat bestand zegt wat er aan de beurt is.

**`docs/VOLGENDE-SESSIE.md`** bevat de startprompt om in een nieuwe chat te
plakken: de stand, de werkafspraken en de valkuilen die dit project al een keer
gekost hebben. Werk hem bij aan het eind van elke sessie.

Verder bouwen doe je met **`/verder`**. Die pakt zelf het volgende issue uit
Linear en werkt het af tot een pushbare branch.

## Webbrowsen

Gebruik `WebFetch` en `WebSearch`. Nooit `mcp__claude-in-chrome__*`.

## Project
- **Naam:** GoalBuddies
- **Doel:** Accountability- en doelen-app: AI-gestuurde doelopsplitsing, buddy-groepen
  met onafhankelijke doelen, peer-goedkeuring van voltooiingen, commitment devices,
  en een instelbare start-van-de-week per gebruiker, en sinds 04-11-2026
  organisaties met teams en teamdoelen.
- **Schaaldoel:** 100k+ users.
- **Team:** Quinten (product owner, architect én enige developer).
  Claude Code is de primaire implementer. Engineer-review vanaf eind okt/nov 2026.

### Wie bezit welk feit — vastgelegd 23-08-2026 (QS8-125)

| Document | Bezit | Bezit níét |
|---|---|---|
| `CLAUDE.md` | de regels en conventies — domeinregels, verruimingen, werkwijze | de stand |
| `docs/WERKVOORRAAD.md` | de stand en de volgorde — testteller, migratiebereik, wat af is | de regels |
| `docs/VOLGENDE-SESSIE.md` | de startprompt en de valkuilen | allebei de andere |

**Staat een feit in het ene document, dan verwijst het andere ernaar — het
herhaalt het niet.** `npm run docs:controle` wordt rood zodra dat wel gebeurt en
draait mee in `/audit`.

⚠️ **Een script vangt alleen wat een patroon heeft** — een tegenspraak zonder
getal ontsnapt eraan. Daarom ook de handmatige regel: **werk je iets bij, grep dan
op dat feit in alle drie de bestanden voordat je klaar bent**, en controleer bij
het afsluiten van een issue of Linear en de documenten hetzelfde zeggen.

### Documenten
| Bestand | Wat erin staat |
|---|---|
| `PRD-accountability-app.md` | Productdefinitie, epics, user stories |
| `docs/PRODUCT-PROPOSAL.md` | Product- en ontwerpvoorstel, incl. de vier goedgekeurde beslispunten |
| `docs/research/habit-huddle-teardown.md` | Concurrentieanalyse Habit Huddle |
| `docs/decisions/NNN-*.md` | Architectuurbeslissingen |
| `docs/ENGINEER-REVIEW.md` | Agenda voor de engineer-review in november |
| `docs/DEPLOY.md` | Deploy- en migratiehandleiding |
| `docs/PROMPT-SESSIE.md` | De afspraken tussen twee gelijktijdige sessies, met de meting die het sessieaantal draagt (QS8-583) |

**Linear:** project GoalBuddies in team `QS86-bot Linear` (prefix `QS8`).
**Supabase:** project `goalbuddies`, ref `wehgocadxehottiiyvsc`, regio `eu-west-3`.
**GitHub:** `QS86-bot/GoalBuddies`, hoofdbranch `main`.

### Versiebeheer
- **⚠️ Claim eerst, bouw daarna — `npm run claim -- <branchnaam van Linear>`.**
  Dat fetcht, kijkt of het issuenummer al ergens op de remote staat, en zet
  anders een lege claim-commit neer. Sinds 06-09-2026 (QS8-294), en de aanleiding
  is dat er **op één dag drie keer hetzelfde issue gebouwd is** — QS8-287,
  QS8-286 en QS8-214, elke keer allebei helemaal af.

  ⚠️⚠️ **Hij leest twee bronnen sinds 13-09-2026 (QS8-449), en ze wegen
  verschillend.** Een branch op de remote betekent *hier zit iemand nu* en
  weigert hard. Een **gelande PR op `main`** betekent *hier is werk geweest* en
  weigert deze keer **zonder te pushen** — met `--vervolg` als expliciete uitweg,
  want er zijn issues die terecht openstaan nadat er werk voor geland is
  (QS8-216, QS8-243, QS8-433).

  De aanleiding is dat de branchlijst een **neveneffect** is en geen eigenschap:
  ze antwoordt op *"zit hier iemand"*, en werd gelezen als antwoord op *"is dit
  al gebouwd"*. 📏 Van QS8-437 en QS8-438 was de branch na de merge opgeruimd, en
  toen gaf de claim allebei vrij — twee keer een claim-commit op een issue dat af
  was. **Hoe netter er opgeruimd wordt, hoe vaker dat gebeurt.** Dat is het
  spiegelbeeld van QS8-240, waar een branch die niet weg kán juist bezetting
  voorwendt die er niet is.

  ⚠️ **En de reden dat het een rem werd en geen melding:** QS8-411 vond de fout
  allebei de keren, maar die controle komt ná de push die de schade maakt — en
  een cloudsessie krijgt een claim-commit niet meer weg. Uitleg in
  `docs/decisions/2026-09-13-een-opgeruimde-branch-is-geen-vrij-issue.md`.

  ⚠️ **De gelande PR herkent hij sinds 24-09-2026 (QS8-611) ook aan de
  claim-commit die de merge meenam**, en niet alleen aan de titel. 📏 Van de 24
  merges sinds 13-09 zonder issuenummer in het onderwerp brachten er 8 een
  claim-commit mee, en QS8-606 is zo opnieuw geclaimd. Een squash laat die commit
  niet achter; ook daarom een merge-commit. Uitleg in
  `docs/decisions/2026-09-24-de-titel-van-een-merge-is-vrij-de-claim-commit-niet.md`.

  ⚠️⚠️ **Werk je op één vaste branch, claim dan met `--hier` — sinds 05-10-2026
  (QS8-620).** Een opgelegde sessiebranch (`claude/…`) draagt per constructie
  nooit een issuenummer, en de branchlijst zag zulk werk daarom niet; QS8-603 is
  zo twee keer gebouwd. `--hier` zet de claim-commit op de branch waar je al
  staat en pusht hem, en een derde bron leest die commits terug.

  ⚠️ **De standaardweg weigert nu op zo'n branch**, met `--hier` en
  `git checkout main` als de twee uitwegen. Dat is geen pesterij: `zetClaim()`
  doet `checkout -b … origin/main` en haalt je anders van je eigen werk af —
  precies de reden dat zo'n sessie dit gereedschap niet gebruikte. Uitleg en de
  meting in
  `docs/decisions/2026-10-05-de-claim-ziet-een-vaste-sessiebranch-nooit.md`.

  ⚠️⚠️ **Lokaal claimt hij in een eigen `git worktree` — sinds 19-11-2026
  (QS8-717).** In één gedeelde werkmap zette een claim van sessie B de tak van
  sessie A om. Buiten de cloud maakt `npm run claim` daarom een worktree in
  `<repo>-werk/qs8-<nummer>` en laat hij de map waar je staat met rust; in de
  cloud (`CLAUDE_CODE_REMOTE=true`) blijft het de map zelf. De afspraak staat in
  `docs/PROMPT-SESSIE.md` §1.

  ⚠️ **Het issue op In Progress zetten is géén claim gebleken.** Bij QS8-214 is
  dat gedáán, vóór de eerste regel code, en de andere sessie begon daarna
  alsnog. Wat wél gelezen wordt is de remote branchlijst, want daar leunen
  `migratie:nieuw` en `migraties:controle` toch al op. Zet het issue dus
  *ook* op In Progress, maar vertrouw daar niet op.

  ⚠️⚠️ **Lees het issue én zijn reacties, en dat is sinds 10-09-2026 (QS8-411)
  een regel en geen vanzelfsprekendheid.** 📏 Op QS8-408 stond een besluit van
  Quinten in een **reactie**, geplaatst vóór de eerste regel code, en dat ging
  over meer dan het getal waar het over leek te gaan — het schreef ook de vórm
  voor (*"geen eigen constante en geen tweede knop"*). De bouwsessie las bij het
  claimen de beschrijving, bouwde het tegenovergestelde, **verdedigde** die keuze
  in de migratiekop en het beslisdocument, en zette er een test onder die de
  verkeerde vorm vastlegde. Het is gemerged.

  De les is niet "beter opletten" maar waar besluiten belanden: bij een issue
  dat dagen openstaat terwijl er parallel gewerkt wordt, is de reactie precies de
  plek waar het antwoord op een openstaande vraag landt — de beschrijving is dan
  de oudste tekst die er staat.

  ⚠️ **En een afwijking die je onderbouwt is duurder dan een die je vergeet.**
  Een omissie valt op; een uitgeschreven argument leest de volgende persoon als
  een reden om er niet aan te twijfelen.

  ⚠️ **En een claim is een afspraak en geen slot.** Niets in git houdt een
  tweede branch tegen; dit werkt alleen zolang beide kanten kijken. Vindt de
  claim een botsing, dan bouw je dat issue niet — is er iets aan hún werk dat
  ontbreekt, dan is dat een vervolgissue en geen tweede branch op hetzelfde
  issue. Zo is QS8-290 ontstaan.
- **Eén branch per Linear-issue, en dat is vastgelegd op 23-08-2026.** Gebruik de
  naam die Linear zelf voorstelt
  (`quintenstrijdonk/qs8-98-08-rls-testsuite-met-echte-jwts`) — dan koppelt Linear
  de branch, de PR en het issue automatisch aan elkaar. `npm run claim` neemt die
  naam over als je hem meegeeft; met alleen een issuenummer maakt hij een
  terugvalnaam en zegt hij erbij dat Linear dan niet automatisch koppelt.

  ⚠️ **Raakt je werk meerdere issues, dan zijn het meerdere branches en meerdere
  PR's.** Kan een issue niet los landen omdat het op een ander leunt, gebruik dan
  de blokkeerrelatie in Linear en land ze in volgorde. Bundelen mag alleen als de
  issues één ondeelbare wijziging zijn — en dan hoort er één issue te zijn, geen
  acht.

  ⚠️ **Eén benoemde uitzondering sinds 05-11-2026: de batch-PR van
  `docs/PROMPT-SESSIE.md` §12.** De batchsessie mag meerdere afgeleverde issues
  in één PR naar `main` brengen, mits elk issue zijn eigen tak houdt en met een
  eigen `--no-ff`-merge landt waarvan het onderwerp het issuenummer draagt
  (`Merge QS8-nnn: titel`). Het zijn dan nog steeds aparte takken en aparte
  merge-commits; wat gedeeld wordt is de PR en dus de CI-uitslag. De afweging
  staat in
  `docs/decisions/2026-11-05-orchestrator-en-batchsessie-zonder-gedeelde-tak.md`.
  Buiten §12 geldt de regel hierboven onverkort.
- Nooit rechtstreeks op `main` committen zodra er code staat.
- **Werk landt via een PR op GitHub**, met een merge-commit en niet met een
  squash: de commit-berichten in dit project dragen het waaróm, en squashen slaat
  dat plat.
- Commit-berichten in het Nederlands: eerste regel wat er verandert, daarna
  waaróm. Bij een niet-vanzelfsprekende keuze een verwijzing naar
  `docs/decisions/NNN-*.md`.
- Een PR gaat pas open nadat de reviewagents gedraaid hebben die bij die
  wijziging horen — zie onwrikbare regel 19, die sinds 20-08-2026 naar risico
  indeelt in plaats van alle drie op elke epic.

## ⚠️ Solo-fase — geldt tot de engineer er is
Er is niemand die jouw werk nakijkt.
1. **Tests zijn de enige review die bestaat.** Niet optioneel.
2. Bij twijfel over een architectuurkeuze: kies en bouw door — zie *Beslisbevoegdheid*.
3. Documenteer elke niet-vanzelfsprekende keuze in `docs/decisions/NNN-titel.md`.
4. Houd `docs/ENGINEER-REVIEW.md` bij als agenda voor november.

## Agentsturing naar risico — vastgelegd 17-09-2026

> Overgenomen uit de *Installed agents guidance* van het Linear-project, zodat
> hij ook geldt voor een sessie die Linear niet leest.

⚠️⚠️ **Eén zin uit die guidance is hier níet overgenomen, en dat is met opzet.**
De aanhef beschrijft een project in *"vroege bouwfase, codebase moet nog
grotendeels ontstaan"*. 📏 Gemeten op 17-09-2026: **290** migraties, **65**
controles, **208** beslisdocumenten, **443** testbestanden, **350**
bronbestanden, productie live op `0282`, en dit bestand zelf telt er **1062**.

Dat verschil is geen muggenzifterij. Wie deze sectie over een half jaar leest en
er *"greenfield, snelheid gaat voor"* uit meeneemt, leest de rest van dit bestand
met de verkeerde bril — en dit project heeft op 17-09 tweemaal betaald voor een
kop die een gemeten onwaarheid droeg (QS8-525 en QS8-529). **De prioriteiten
hieronder gelden onverkort; de toestandsbeschrijving eromheen is vervangen door
de meting.**

⚠️ **De snelheidsafweging leest hier dus als een verhouding en niet als een
vrijbrief.** "Lichter" betekent: lichter dan de drie strenge gebieden hieronder —
niet lichter dan de onwrikbare regels, die geen risicoschaal kennen.

### 1. Modelkeuze naar risico

| werk | model |
| -- | -- |
| scaffolding, UI-schermen, gamification | het lichtste dat het aankan |
| **datamodel, AI-decompositielaag, commitment-device en penalty's, auth** | het zwaarste |
| uitvoering nádat die keuze gemaakt is | weer het lichtste |

⚠️ Het zware model is voor de **keuze**, niet voor het typen dat erop volgt. Een
migratie uitschrijven waarvan de vorm al vastligt, is uitvoering.

⚠️ **Vermijd `Auto` als standaard.** Dat gold vanaf "meer dan een paar bestanden"
en is hier dus allang voorbij.

### 2. Eén ronde per issue

**Schrijf vóór delegatie op wat "klaar" betekent.** Dat is hier geen nieuwe
regel maar de acceptatiecriteria die elk issue in dit project al draagt; nieuw is
dat het ook geldt voor klein werk.

⚠️ **Eén afgebakend issue per feature, niet één sessie op een heel
PRD-hoofdstuk.** Dat sluit aan op de regel die er al staat: één branch per
Linear-issue, en raakt je werk meerdere issues, dan zijn het meerdere branches en
meerdere PR's — zie *Versiebeheer*.

### 3. Review in verhouding tot risico

| wat | review |
| -- | -- |
| UI, gamification, cosmetisch | één lichte controle volstaat |
| **geld en penalty's** | volledige, kritische review |
| **gebruikersdata tussen leden van een buddy-groep** | idem |
| **de AI-decompositielogica** | idem |

⚠️ **Dit versoepelt onwrikbare regel 19 niet, het bevestigt hem.** Die deelt de
reviewagents al naar risico in: `security-reviewer` direct bij alles wat auth,
RLS, punten, goedkeuring, commitments of een nieuw groepszichtbaar oppervlak
raakt; `code-critic` en `critical-user` één keer per milestone. De drie strenge
gebieden hierboven vallen alle drie onder die eerste categorie.

⚠️ **"Automatische tests vanaf de eerste sprint"** is hier al onwrikbare regel 18
en de Solo-fase-regel *tests zijn de enige review die bestaat*. Het lichte pad
van rij 1 gaat over de **review**, nooit over de tests.

### 4. Sandboxtijd

**Rapporteer een aanname expliciet in plaats van door te blijven verifiëren in
een omgeving die het antwoord niet kan geven.** Een integratie die nog niet
bestaat, een productiesleutel die er niet is, een platform dat hier niet draait —
dat zijn geen dingen om op door te meten.

⚠️⚠️ **Maar "ik kan het niet meten" is iets anders dan "het is in orde", en dat
verschil is hier een grendel.** De poort houdt *ongemeten* en *groen* uit elkaar
en faalt op allebei; acht controles staan om deze reden standaard op ongemeten in
een cloudsessie. Een aanname rapporteren betekent hem **als aanname** opschrijven,
met wat je wél gemeten hebt ernaast.

### 5. Wat nooit versoepelt

1. **Penalty- en betaallogica: geen ongeteste code richting een branch die naar
   productie kan.** Sluit aan op domeinregel 5 en 11, en op grens 1 van de
   *Beslisbevoegdheid* — een commitment device is precies "wat een gebruiker als
   consequentie beloofd is", en dat is een beslissing voor Quinten.
2. **Privacy tussen buddy-groepen: nooit aannemen dat toegang afgeschermd is —
   altijd expliciet toetsen.** Dat is domeinregel 7 met zijn twee vragen, plus de
   les die dit project betaald heeft: **de regel is pas afgedwongen als de
   dátabase hem afdwingt**, en RLS kan geen kolommen beperken.
3. **Nieuwe architecturale keuzes in een besluitenlog.** `docs/decisions/NNN-*.md`,
   vanaf de eerste dag en nog steeds.

### 6. Rapporteren

Kort, en in deze volgorde: **wat gebouwd, wat getest, wat een aanname is, wat de
volgende afgebakende stap is.**

⚠️ Het derde punt is het punt. Een verslag dat alleen zegt wat er gebouwd en
getest is, laat de lezer raden welk deel gemeten is en welk deel aangenomen —
en dat is de klasse fout waar dit hele bestand over gaat.

## ⚠️ Greenfield — de eerste beslissingen zijn de duurste
Voordat er één feature gebouwd wordt:
1. **Datamodel eerst, volledig, met RLS.** Doelen, buddy-groepen, lidmaatschappen,
   voltooiingen, goedkeuringen, commitments. Op papier vóór in code.
2. **Week-start is een fundamentele keuze, geen instelling achteraf.** Elke query
   die "deze week" berekent, moet de voorkeur van de gebruiker respecteren.
   Bouw hier vanaf de eerste dag een gedeelde helper voor; los het nooit ad hoc op.
3. Kies de conventies één keer en leg ze hier vast zodra ze er zijn.

## Stack
- Frontend: React + Expo (web + mobiel) + TypeScript (strict)
- Backend: Supabase — **gratis tier op dit moment**
- Hosting: **Hostinger** (testfase), later Vercel
- Observability: Sentry
- Werkvoorraad: Linear
- Visuele richting: **vervangen op 19-11-2026 (QS8-722, besluit Quinten).** 📏 Gemeten
  09-12-2026: QS8-723 staat op `main`. `src/shared/theme/uiterlijken.ts` levert **zeven
  uiterlijken** (A, B en vijf kleurvarianten van C), elk in donker en licht, en het scherm
  Uiterlijk kiest ertussen. Het uiterlijk **B** is het oude navy-stelsel (`tokens.ts`) en
  blijft de standaard. De richting is een **eigen, kleurrijker stelsel van
  zeven uiterlijken** die de gebruiker kiest, met een indeling zo dicht mogelijk bij
  Habit Huddle en **eigen kleurwaarden, pictogrammen en teksten** (nooit overgenomen:
  hun voorwaarden §7 verbieden hun trade dress). De Status Tracker en GoalBuddies
  mogen uit elkaar lopen. Dit vervangt A55 en het productvoorstel *rustig
  gereedschap*; uitleg, ToS-afweging en de twee nieuwe dependencies in
  `docs/decisions/2026-11-19-de-nieuwe-huisstijl-vervangt-a55-en-rustig-gereedschap.md`.
  *(Vervangt de navy-richting van 15-08-2026, QS8-87, die zelf de emerald-richting uit
  PRD 10.1 verving.)* ⚠️ **Verzin geen eigen kleur in een component** — nieuwe waarden
  komen in de tokens en in `uiterlijken.ts`, niet in een scherm.

  ⚠️ **Eén benoemde uitzondering sinds 14-09-2026 (QS8-470, besluit 4 van
  QS8-468): het heldenpalet.** De zes helden dragen elk een kleurenpaar uit
  `docs/helden-codex.html`, en 📏 geen van die twaalf waarden staat in de
  Q-Projects-tokenset. Ze staan als `heldkleurenNavy` en `heldkleurenNavyLight`
  in `src/shared/theme/tokens.ts`.

  **De uitzondering geldt uitsluitend voor heldenoppervlakken.** Krijgt een knop,
  kaart of badge die niets met een held te maken heeft een heldenkleur, dan is de
  regel niet verruimd maar afgeschaft — en dat is precies hoe een standaard
  verschuift zonder dat iemand het besloten heeft. Bij twijfel is het antwoord
  navy.

  ⚠️ **`primair` is een vulling en `accent` een voorgrond**, en die twee worden
  verschillend getoetst. 📏 Elke `primair` zakt op navy onder de contrastdrempel
  (1.08–2.94) en dat is geen fout: hij tint de badge, hij ís geen lijn. Een
  contrasteis op `primair` tegen de schermgrond toetst iets wat nooit beloofd is.

  ⚠️⚠️ **De zes helden zijn één kleurfamilie en `MIN_AFSTAND` geldt hier niet.**
  📏 De onderlinge afstand van de accenten is **1.08** waar die drempel 10 is.
  Codexprincipe 01 wil dat zo: *"één systeem, zes gezichten — alleen het
  kleurenpaar en symbool verschillen"*. Het **symbool** draagt de identiteit van
  een held, de kleur zijn stemming. Zes onderscheidbare kleuren zijn wél haalbaar
  (📏 maximaal 16.07 op navy, 19.35 op licht), maar alleen door twee helden naar
  bijna-wit en grijs te duwen of door de tinten los te laten waar de namen en
  symbolen op gebouwd zijn; dat is op 14-09-2026 mét die meting voorgelegd en
  afgewezen. `src/shared/theme/heldkleuren.test.ts` legt de gemeten afstand vast
  als bodem, zodat "één familie" een keuze blijft en geen grens die stil
  verschuift.

### Live-adressen
| Omgeving | Adres |
|---|---|
| GoalBuddies | `goalbuddies.q-projects.tech` (Hostinger, `public_html/goalbuddies`) |
| Status Tracker | `tracker.q-projects.tech` — herkomst van het navy-stelsel; geen bindende designreferentie meer (QS8-722) |

## ⚠️ Supabase gratis tier
- Projecten pauzeren na inactiviteit.
- Beperkte opslag, bandbreedte en actieve gebruikers.
- **Geen automatische backups.** `pg_dump` vóór elke migratie.
- Geen read replicas; connection pooling vanaf dag één.

  ⚠️ **Sinds 24-08 een controle:** `npm run verbindingen:controle` wordt rood
  zodra er een Postgres-driver in `package.json` staat of een verbindingsstring in
  `src/`, `app/` of `supabase/functions/`. De regel klopt vandaag omdat álles via
  PostgREST loopt — dat is geen instelling maar de afwezigheid van iets, en die is
  stil kwijt te raken. `max_connections` is **60** voor de héle database; wat er
  moet gebeuren zodra er een langdraaiende Node-server bijkomt staat in
  `docs/DEPLOY.md` §2.7.
- Markeer alles wat een betaalde tier vereist met `// TODO(paid-tier)`.

## ⚠️ Hostinger + Expo
- Geen Vercel-specifieke API's, packages of Edge Runtime.
- Server-side code als gewone langdraaiende Node-server.
- Alle configuratie via env vars.
- Houd `docs/DEPLOY.md` actueel als migratiehandleiding.
- Expo: houd web- en native-code gescheiden waar platformen verschillen;
  deel de datalaag, niet de platformspecifieke UI.

## Domeinregels (specifiek voor GoalBuddies)

1. **Twee klokken, expliciet gescheiden.** `shared/time` levert er twee, en beide
   bestaan vanaf dag één:
   - `currentUserCycle(userId)` — de persoonlijke week-startdag. Bepaalt wanneer
     weekdoelen resetten en wanneer punten tellen.
   - `currentGroupPeriod(groupId)` — de huddledag van de groep. Bepaalt de
     weekafsluiting, De Ketting en het groepsoverzicht.

   Geen enkele query, streak-berekening of UI-component rekent dit zelf uit.
   Test elke week-afhankelijke feature met minstens twee verschillende week-starts.

2. **Tijdzones.** Alles in UTC opslaan. "Vandaag" en "deze week" worden berekend in
   de tijdzone van de gebruiker. Een streak die om middernacht verkeerd breekt,
   kost je een gebruiker.

3. **Peer-goedkeuring is een autorisatiegrens.** Alleen een lid van dezelfde
   buddy-groep mag een voltooiing goedkeuren. Nooit jezelf. Afgedwongen in RLS
   **én** met een database-constraint, niet alleen in de UI. Test dit expliciet.

   ⚠️ **Besloten 21-12-2026 (QS8-923): goedkeuren is optioneel per groep.** De groep
   kiest of goedkeuren nodig is. Zelf afvinken telt in een groep waar het uit staat
   meteen voor de reeks en de punten. **Een straf of weekbelofte vervalt alleen na
   goedkeuring van een buddy, ook in een groep waar goedkeuren uit staat.** (Drie
   benoemde uitzonderingen sinds 22-12-2026, QS8-941: domeinregel 11.) Wat
   blijft: waar goedkeuring gevraagd wordt, is ze een autorisatiegrens zoals
   hierboven (een groepsgenoot, nooit jezelf, RLS én constraint), en teamgroepen
   blijven streng. Gebouwd in QS8-926 (migratie 0387, `zet_groepsgoedkeuring()`); wie
   kiest, en de weigering `straf_loopt`, staan bij domeinregel 11. De open vragen van
   toen staan in `docs/decisions/2026-12-21-habit-huddle-niveau.md` §5.

4. **Buddy-groepen hebben onafhankelijke doelen.** Een groepslid ziet de doelen
   van anderen alleen voor zover de groepsinstellingen dat toestaan — RLS bepaalt
   dit, niet de UI.

   ⚠️ **Eén gedeeld object, sinds 04-11-2026: een teamdoel.** De aandelen eronder
   blijven persoonlijke doelen. Collega's zien de teambalk en hun eigen aandeel,
   nooit hoe ver een ander is (besluit 11 en 21 in
   `docs/decisions/2026-11-03-zakelijk-gebruik-met-organisaties-en-teamdoelen.md`).

   ⚠️ **Besloten 21-12-2026 (QS8-923): "half".** Titel, vloer en plafond zijn
   zichtbaar voor de groep. Notities en foto's alleen als je ze deelt. Wat blijft:
   teamgroepen streng, groepen van onbekenden beschermd, een bestaande beschermde
   groep alleen met toestemming per lid (QS8-925), uitdrukkelijke toestemming bij
   gezondheids- of verslavingsdoelen, en nooit een titel in een systeembericht.
   "Half" is een kolomgrens: een kolomgrant, view of RPC, nooit een policy alleen.
   Gebouwd onder QS8-929: titel, vloer en plafond op het profiel in QS8-960 (0373),
   delen per voltooiing in QS8-962, notitie en foto dicht in QS8-954 (0419), en het
   gezondheidsdoel in QS8-955, QS8-977 en QS8-1052 (0367, 0368, 0436). Uitleg in
   `docs/decisions/2026-12-21-habit-huddle-niveau.md`.

5. **Commitment devices raken vertrouwen.** Alles wat een consequentie oplegt
   (inzet, verlies, publieke zichtbaarheid) moet expliciet bevestigd zijn,
   auditeerbaar, en nooit stilzwijgend geactiveerd.

   ⚠️⚠️ **Nooit geld — besloten 22-09-2026 (QS8-86).** Een straf legt de gebruiker
   nooit een geldbedrag op. Geen betaalprovider, geen escrow, geen inzet in euro's.
   Wat een consequentie wél mag zijn: trakteren, of iets anders dat de gebruiker
   zelf gekozen heeft — **en ook dat is vrijblijvend.** De app maakt een afspraak
   zichtbaar; hij dwingt niets af en houdt geen schuld bij.

   📏 De stand klopt daar vandaag al mee: `commitments.body` is vrije tekst, een
   verstreken deadline zet de straf op `due` en maakt hem **zichtbaar** voor de
   begunstigde groep of getuige, en er is nergens een inning. **Er hoefde dus
   niets af — wat er bij kwam is de grens.** PRD 9.4 vervalt.

   ⚠️ Dat het hier staat en niet alleen in een beslisdocument is met opzet: de
   PRD noemt echte-geld-commitments nog steeds als fase 3, en een regel die
   alleen in `docs/decisions/` staat wordt gelezen door wie ernaar zoekt.
   Uitleg in `docs/decisions/2026-09-22-vier-besluiten-en-twee-ervan-zijn-een-regel.md`.

   ⚠️ **De woorden zijn besloten op 24-12-2026 (K63–K66, gebouwd in QS8-1067).** De
   gebruiker leest "afspraak" en "getuige", en `due` heet "nu aan de beurt" (EN
   "agreement", "witness", "Up now"). "Straf" staat alleen nog in de kop
   (`straf.kop`) tot Quinten anders beslist. Een buddy "bevestigt" een week (EN
   "confirm"); dat is een ander woord voor dezelfde autorisatiegrens van
   domeinregel 3. De kolom en de status in de database (`commitments`, `due`)
   veranderen niet. Stijl van het Engels: `docs/stijl/engels.md`; uitleg in
   `docs/decisions/2026-12-24-afspraak-getuige-en-bevestigen-in-plaats-van-straf-en-goedkeuren.md`.

6. **Streaks en voltooiingen zijn append-only.** Corrigeren gebeurt via een
   correctie-record, niet door geschiedenis te overschrijven.

7. **⚠️ Falen is nooit publiek.** De groepsfeed, systeemberichten, het
   groepsoverzicht, De Ketting, seizoensrecaps en notificaties bevatten uitsluitend
   positieve signalen: afgeronde weekdoelen, mijlpalen, goedkeuringen,
   aanmoedigingen. **Nooit** een gemiste week, verbroken reeks of achterstand van
   iemand anders. Eigen tegenvallers zijn privé zichtbaar voor jezelf.

   Er zijn precies drie routes waarlangs tegenslag de groep bereikt, en alle drie
   lopen via de gebruiker zelf: vraag 2 van de weekafsluiting, de knop "vraag je
   groep om hulp" van de Risico-radar, en het verzoek om je streefdatum te
   verschuiven (A7). De enige uitzondering is een straf die de gebruiker zelf
   vooraf heeft ingesteld en bevestigd.

   ⚠️ **Twee benoemde verruimingen.** De groep mag je reeks zien (A15) en je
   deadline-verschuiving zien (A7 — die vraag je zelf aan). Ze staan met
   onderbouwing in `docs/decisions/002-...md` §4a. Ze verruimen de regel op twee
   plekken; ze schaffen hem niet af. Voor élk ander oppervlak geldt hij
   onverkort, en bij twijfel is het antwoord nee.

   ⚠️⚠️ **Een derde benoemde verruiming (QS8-958, besluit Quinten 22-12-2026,
   migratie 0375): de weekpas en de adempauze.** De groep ziet "Weekpas" bij je naam
   in de week na een gemiste week, en weet daarmee dát je een week gemist hebt. Ze
   ziet "Adempauze" zolang er op minstens één doel een pauze loopt. **Alleen van wie
   ja zei op "meer laten zien"**, nooit in een teamgroep, een automatisch gevormde
   groep of een groep die vindbaar is of was. Geen datum, geen doel, geen voorraad,
   geen systeembericht en geen melding.

   ⚠️ **Deze twee functies verraden een adempauze achteraf niet**, en dat is een
   eigenschap van allebei samen: `groep_pauzes()` zwijgt erover en `groep_deze_week()`
   mag zo iemand dan niet weglaten. (De reeks herstelt wel zichtbaar, zoals altijd.) Wie een van de twee herdefinieert, leest eerst
   `docs/decisions/2026-12-22-de-groep-ziet-een-adempauze-en-een-weekpas.md` (rij 77
   in 002).

   ⚠️⚠️ **Besloten 21-12-2026 (QS8-923): Habit Huddle-niveau, een benoemde
   verruiming.** De groep ziet per lid wie deze week al iets gedaan heeft en wie nog
   niet. Ze ziet de reeks, ook een terugval. Porren mag. De groep ziet "pauze" bij een
   weekpas of adempauze. **Een bericht "X heeft gefaald" blijft verboden, en een
   teller die daalt ook.** Wat expliciet blijft: teamgroepen streng (DPIA en
   ondernemingsraad), groepen van onbekenden beschermd, realtime nooit `FULL`, en
   een bestaande beschermde groep gaat niet om: elk lid krijgt één keer de vraag of
   zijn groep meer mag zien, en wie niet antwoordt blijft beschermd (optie (b),
   QS8-925). Dat is de AVG-vloer, en die gaat boven het productniveau: dat Habit
   Huddle iets doet, maakt het voor ons niet toegestaan. Welke oppervlakken opengaan
   staat in `docs/decisions/002-domeinregel7-oppervlakken.md` §7. Onderbouwing in
   `docs/research/habit-huddle-vergelijking-2026-12.md` §3c, besluit en open vragen
   in `docs/decisions/2026-12-21-habit-huddle-niveau.md`. **Wat daar niet genoemd is, blijft beschermd.** Gebouwd: de
   toestemming per lid (QS8-925, 0370), de groepsrij (QS8-927, 0374), porren
   (QS8-928, 0378) en de pauze (QS8-958, 0375). "De reeks, ook een terugval" is
   de huidige reeks, ook op nul, en dat kon al (A15); `best_streak` blijft in een
   beschermde groep gemaskeerd (besluit Quinten 30-12-2026, optie (a), 002 §7b).

   ⚠️ **A17 was de derde en is op 20-08-2026 teruggedraaid** — migratie 0050,
   kolommen naar `goal_risk`, eigenaar-only. De les die blijft: **schrijf
   "herbevestigen vóór X" op zodra een besluit aan een toekomstige feature hangt.**

   ⚠️ **Besluit A41 (24-08-2026): een keuze per groep — standaard beschermd.**
   Bij het aanmaken kiest een groep tussen **beschermd** (de standaard) en **open**
   (de groep ziet ook tegenslag). De regel afschaffen is afgewezen.

   Wat dat besluit **niet** is: geen verruiming van bestaande groepen (die zijn
   beschermd), geen tweede pad naast RLS — de keuze is een kolom op `groups` die
   **voor geen enkele client schrijfbaar** is en waar de policies op variëren, en
   die nooit alleen in de UI mag bestaan — en geen
   omzetting die stilzwijgend gebeurt. Omzetten verandert met terugwerkende kracht
   wat er over ándere leden zichtbaar wordt, dus het loopt via
   `zet_groepszichtbaarheid()` met de zorgvuldigheid van een commitment device
   (domeinregel 5).

   ⚠️ **"Open" betekent nooit "alles open".** Zes oppervlakken blijven dicht óók
   in een open groep: systeemberichten over tegenslag, realtime, ingetrokken
   goedkeuringen, de weekpassen (wél van wie daar zelf ja op zei, QS8-958), de teller
   van De Ketting en de mijlpaalaankondiging. Het waren er zeven tot 01-09-2026; A54 haalde de punten
   eruit, en alléén het groepstotaal per lid — die grens staat bij domeinregel 10.
   Wie er nog een wil verruimen, leest eerst de rij en de reden in
   `docs/decisions/002-domeinregel7-oppervlakken.md` §6b.

   ⚠️ **Voor élk níeuw oppervlak is beschermd het antwoord tot iemand het
   tegendeel besluit.** Bouw niets "vast open"; dat is precies hoe een standaard
   verschuift zonder dat iemand het besloten heeft.

   *Waarom:* in een groep van drie vrienden doodt één schaamtemoment de hele
   groep — de belangrijkste vondst uit de Habit Huddle-analyse. Bij zakelijk
   gebruik weegt dat zwaarder, niet lichter: zit er een leidinggevende in de groep,
   dan beschermt de regel niet tegen schaamte maar tegen een beoordelingsgesprek.

   ⚠️⚠️ **En sinds 22-09-2026 (QS8-230) hoeft een groep niet meer uit bekenden te
   bestaan.** Tot dat besluit was er één weg naar binnen — een uitnodigingscode —
   en daarmee rustte er een aanname onder dit hele model: elke groep bestaat uit
   mensen die elkaar gekozen hebben. Die aanname is weg.

   **De regel verandert daar niet van; zijn bereik wel.** Bij een vreemde is de
   vraag niet "schaamte tegenover een vriend" maar *wie is dit en wat doet hij met
   wat hij ziet* — en je kunt een groep van onbekenden niet verlaten zonder
   gezichtsverlies bij mensen aan wie je niets verschuldigd bent. **Dat maakt
   domeinregel 7 zwaarder, niet lichter**, precies zoals bij zakelijk gebruik.

   ⚠️ Een groep met onbekenden hoort daarom **beschermd** te zijn, en dat is een
   eigenschap van `groups` en geen keuze in een scherm. Zichtbaarheid `open` is
   besloten (A41) voor groepen van vrienden; wie die keuze wil uitbreiden naar
   groepen van vreemden, leest eerst rij en reden in
   `docs/decisions/002-domeinregel7-oppervlakken.md` §6b.

   ⚠️ **Teamgroepen (04-11-2026).** Voor een groep van een organisatie geldt deze
   regel zwaarder, niet lichter. Aandeeldoelen blijven ook in een **open** teamgroep
   beschermd, er is in een teamgroep nooit een klassement, een organisatiebeheerder
   ziet niet meer dan een lid, en de teamteller bevat geen persoon. Een commitment met
   een teamgroep als begunstigde wordt leesbaar zodra de straf verschuldigd is, zoals
   bij elke begunstigde groep. Dat is het schaamtemoment waar deze regel voor bestaat,
   in een groep die niet vrijwillig gekozen is, en het is een bewuste afwijking
   (besluit 12, 18, 21, 22 en 29 in
   `docs/decisions/2026-11-03-zakelijk-gebruik-met-organisaties-en-teamdoelen.md`).

   **Bij élk nieuw ding dat de groep te zien krijgt, twee vragen:** kan hieruit
   iemands gemiste week worden afgeleid, én kan iemand dat met één API-verzoek
   uitlezen buiten de UI om? De les van EPIC 5 is dat de schermen de regel netjes
   aanhielden terwijl de database hem lekte. **De regel is pas afgedwongen als de
   dátabase hem afdwingt.** RLS kan geen kolommen beperken: is de eis "deze kolom
   mag je niet lezen", dan heb je een kolomgrant, een view met expliciete
   kolomlijst of een rijbeperking nodig — een policy alleen is altijd te weinig.

   De volledige inventarisatie van elk groepsoppervlak staat in
   `docs/decisions/002-domeinregel7-oppervlakken.md`, inclusief wat er vandaag nog
   lekt en met welke deadline. **Werk dat document bij bij elk nieuw oppervlak.**

   Drie sloten die je niet mag omzeilen:
   - **Een nieuw type systeembericht vraagt een migratie.** De CHECK
     `chat_messages_system_event_bekend` is een allowlist en geldt ook voor
     `service_role`. De kopie in `src/modules/buddies/chat-schemas.ts` staat onder
     test — een toevóeging is daar ook een rode test, niet alleen een verkeerde.
   - **Een systeembericht noemt de persoon en de gebeurtenis, nooit een titel,
     notitie of niveau.** Een bericht is een onveranderlijke kopie die de
     autorisatie overleeft waaronder hij gemaakt is; ontkoppelen trekt de
     toestemming in, maar wist geen chat. Uitleg in beslisdocument 002 §3.

     ⚠️ **Eén benoemde uitzondering sinds 08-09-2026 (QS8-335, migratie 0247):
     accountverwijdering.** Wie zijn account opzegt, neemt de systeemberichten
     over zijn eigen **commitments** mee — `commitment_due` en
     `commitment_unlocked` waarvan hij het onderwerp is. Verder niets: zijn
     gewone berichten blijven staan met een lege afzender, en `goal_completed`
     blijft ook staan. Besluit van Quinten; de afweging staat in
     `docs/decisions/2026-09-08-wat-een-straf-overleeft.md` §4.

     *Waarom die uitzondering er is:* zonder haar was het geen wisrecht maar een
     halve wissing. De cascade wiste het commitment en zijn auditspoor, en het
     bericht bleef staan — mét de naam als platte tekst erin, want die wordt bij
     het plaatsen ingebakken. De groep hield de bewering en verloor de
     administratie die haar kon staven. 📏 Gemeten in QS8-335.

     **Verleg die grens niet als bijvangst.** Elk ander systeembericht valt
     onverkort onder de regel hierboven, en er weer een uit halen is een besluit
     met dezelfde zwaarte als dit.

     ⚠️ **Een tweede benoemde uitzondering, besloten 19-11-2026 (QS8-722 en
     QS8-736): het gedeelde prestatiebericht.** Wie zijn account opzegt, neemt de
     `prestatie_gedeeld`-berichten mee waarvan hij het **onderwerp** (`subject_id`)
     is, gewist vóór de accountdelete en in dezelfde transactie. **Alleen dat type**;
     verder niets, en de eerste uitzondering blijft zoals ze is. Het bericht noemt de
     persoon en de prestatie (de badgesleutel), **nooit een titel, notitie, niveau,
     XP of datum**, en wordt alleen geplaatst op een uitdrukkelijke handeling van de
     gebruiker (nooit voorgeselecteerd, nooit een prompt per badge), in één groep
     naar keuze en alleen voor een prestatie op een deelbaar-lijst. Besluit van
     Quinten, rechtstreeks op QS8-722 (reactie van 13:37); de afweging tegen 0247
     staat in
     `docs/decisions/2026-11-19-de-nieuwe-huisstijl-vervangt-a55-en-rustig-gereedschap.md`,
     het oppervlak in rij 53 van `docs/decisions/002-domeinregel7-oppervlakken.md`.

     *Waarom, en wat dat niet is:* ⚠️ **niet omdat er een naam achterblijft.** Sinds
     0213 bakt geen enkel bericht nog een naam in; na verwijdering staat er *"Een
     oud-lid"*. De uitzondering is een keuze van Quinten voor wat een wisverzoek
     meeneemt, en een derde type kan zich er niet op beroepen. **Het delen is gebouwd in
     QS8-736 (migratie 0309, wacht op Quintens backup): `deel_prestatie()` wist
     bij accountverwijdering in `verwijder_mijn_account()` precies dit type, en
     een expliciete deelbaar-lijst (`prestatie_deelbaar()`) bepaalt welke
     prestaties gedeeld kunnen worden.** Voor een teamgroep staat het uit tot
     QS8-649 geland is én zijn eigen besluit er ruimte voor maakt. **Verleg ook deze
     grens niet als bijvangst.**

     ⚠️ **Een derde benoemde uitzondering, besloten 22 en 23-12-2026 (QS8-987,
     migratie 0408): de weekafsluiting.** Anders dan de eerste twee gaat deze over
     **gebruikerstekst** en niet over een systeembericht. Wie zijn account opzegt,
     neemt drie dingen mee: zijn weekafsluitingen, **de reacties van anderen
     daaronder**, en zijn eigen reacties onder die van anderen. Het loopt via de
     foreign keys (`on delete cascade`) en niet via `verwijder_mijn_account()`, dus
     ook als een account buiten de app om verwijderd wordt. Dit draait 0035 bewust
     terug: "wat zat tegen" kan over gezondheid gaan. Chatberichten, goedkeuringen
     en De Ketting blijven zoals ze zijn. Uitleg in
     `docs/decisions/2026-12-23-een-weekafsluiting-gaat-mee-met-het-account.md`.
     **Verleg ook deze grens niet als bijvangst.**

   - **⚠️ Nooit `REPLICA IDENTITY FULL` op een tabel in de realtime-publicatie**
     (`completions`, `weekly_goals`, `chat_messages`). Supabase past RLS toe op
     INSERT en UPDATE, maar **niet op DELETE**: met `FULL` gaat bij een
     verwijdering de volledige oude rij over de lijn — inclusief
     `status = 'missed'`, de notitie of de tekst van een privégesprek — naar
     iedereen die zich abonneert, lid of niet. `publish` is een optie van de
     publicatie en niet per tabel in te stellen, dus er is geen technische rem.
     `realtime_bewaking()` (migratie 0027) maakt het testbaar; de test staat in
     `tests/rls/epic7.test.ts`. Abonneer je bovendien nooit op DELETE.

8. **De vloer telt.** Een weekdoel kan een vloer hebben (de versie die je op je
   slechtste week nog haalt) naast het plafond. De vloer is optioneel, maar de UI
   moedigt hem actief aan. Vloer gehaald betekent dat de week telt: de reeks loopt
   door en goedkeuring verloopt identiek. Alleen de punten verschillen.
   De reeks dient de gebruiker, nooit andersom.

9. **De Dagzet is standaard privé** en levert nooit punten of goedkeuring op. De week
   blijft de enige eenheid die telt. De Dagzet is aanwezigheid, geen prestatie — een
   dagboekregel die je desgewenst met je groep deelt. Een dag overslaan heeft geen
   enkel gevolg.

   ⚠️ **Besloten 21-12-2026 (QS8-923): een nieuwe Dagzet is standaard zichtbaar voor
   de groep.** Bestaande Dagzetten blijven privé. Wat blijft: geen punten en geen
   goedkeuring, een dag overslaan heeft geen gevolg, nooit standaard publiek,
   teamgroepen streng en groepen van onbekenden beschermd. **Gebouwd in QS8-956
   (0372): de schrijver kiest één groep; zonder keuze is een Dagzet privé.** De groep
   leest alleen via `groep_dagzetten()`. Uitleg in
   `docs/decisions/2026-12-23-een-dagzet-heeft-een-gekozen-groep.md`.

10. **Het puntenmodel.** Plafond gehaald `+2`, vloer gehaald `+1`, week gemist `−1`,
    adempauze `0`. Elk doel heeft een puntenplafond: de som van de plafondpunten van
    zijn weekdoelen. Taken toevoegen verhoogt het plafond.

    Drie regels die daaruit volgen en niet mogen verwateren:
    - Een **weekpas beschermt de reeks, niet het punt.** Anders is missen gratis en
      zegt de score niets.
    - **Je persoonlijke puntentotaal is privé.** `points_ledger` is alleen voor de
      eigenaar leesbaar. Een dalend totaal is zichtbaar bewijs van een gemiste week,
      en dat botst met domeinregel 7.

      ⚠️ **A42 (24-08-2026): zo houden.** Een gedeeld totaal is competitiever
      én het lekt: wie het totaal deelt, deelt het missen via een omweg. Wat wél
      mag is een teller die **alleen optelt**, zoals De Ketting.

      ⚠️ **A54 (31-08-2026, gebouwd 01-09, migratie 0141): één smalle
      uitzondering.** Een **open** groep krijgt een klassement per lid — niet je
      persoonlijke totaal maar wat je **in díe groep** verdiend hebt. Drie
      grendels dragen dat verschil en geen ervan mag weg: `cycle_missed` boekt
      zónder `group_id` (CHECK `points_ledger_gemist_is_niet_van_een_groep`), dus
      het klassement kan niet dalen van een gemiste week; `groep_klassement()`
      geeft geen delta en geen datum; in een beschermde groep geeft de RPC nul
      rijen via `lid_van_open_groep()`. Redenering in
      `docs/decisions/2026-08-31-ritme-klassement-en-kleur.md` §2, rij 28 in 002.

      ⚠️ **A57 (besluit Quinten 20-11-2026, QS8-666, migratie 0333) vervangt de
      grens van A54: het klassement is niet meer van de zichtbaarheid maar van een
      schakelaar op de groep.** `groups.klassement_aan` is voor geen enkele client
      schrijfbaar; de poort van `groep_klassement()` is `lid_van_levende_groep()`
      (actief lid, niet gearchiveerd; een eigen helper naast `is_group_member()`) plus de
      schakelaar plus de teamtoets. Een beschermde groep kan dus een klassement
      hebben; een bestaande beschermde groep heeft het uit tot een beheerder het
      aanzet, en een groep die open wordt krijgt het erbij (besluit 45). De drie
      grendels blijven: de CHECK `points_ledger_gemist_is_niet_van_een_groep`, geen
      delta en geen datum, en **een teamgroep en een automatisch gevormde groep
      hebben nooit een klassement** (CHECK's `groups_team_geen_klassement` en
      `groups_automatisch_geen_klassement`). ⚠️ `points_ledger` bewaart de
      `group_id` altijd, dus aanzetten maakt ook de al verdiende punten van die
      groep zichtbaar: dat staat in de bevestiging van `zet_groepsklassement()` (0336, PR 2: een beheerder, met
      bevestiging, een `group_events`-rij en een bericht; geen wachttijd; nooit voor een teamgroep, een
      automatisch gevormde groep of een gearchiveerde groep). Een nieuwe groep zonder organisatie begint met het
      klassement aan, ook een beschermde (besluit 42/43). Gebouwd in vier PR's; PR 1 en 2 gaan samen uit.

      ⚠️ **Sinds 23-12-2026 (QS8-959, migratie 0377, besluit Quinten MC1 tot en met MC4): in het klassement staat alleen
      wie ja zei op de toestemming per lid (QS8-925), met de punten vanaf dat ja.** Ook in een nieuwe groep. Uit en weer aan
      kost niemand punten; intrekken en opnieuw ja zeggen begint opnieuw. Een groep die vóór 0377 al een klassement had,
      houdt de oude regel. ⚠️⚠️ **MC3 vervangt het besluit van 21-11-2026: een groep die vindbaar is of ooit was, kan geen
      klassement meer hebben, ook niet door een beheerder en ook niet nadat ze weer verborgen is** (CHECK
      `groups_vindbaar_geen_klassement`). Wie erin staat en met hoeveel punten staat op één plek, `klassement_standen()`;
      bouw er geen tweede naast. Uitleg in `docs/decisions/2026-12-23-het-klassement-telt-vanaf-je-ja.md`.

    - **Score en voortgang zijn twee dingen.** Voortgang is mijlpaalgebaseerd en loopt
      alleen omhoog; de score kan dalen. Nooit in één balk tonen.

      ⚠️ **Eén benoemde uitzondering op "alleen omhoog" (besluit Quinten 22-12-2026,
      QS8-919, migratie 0388): het herstel van een mis-tik.** Een gehaalde mijlpaal
      mag tot 24 uur na het afvinken terug naar open. Daarna niet meer, onder een
      afgerond doel ook niet, en naar "laten vallen" nooit. De database dwingt het af, voor elke rol. Badge, XP,
      teambalk en het groepsbericht draaien niet mee terug. **Verruim het venster
      niet als bijvangst.** Uitleg in
      `docs/decisions/2026-12-22-een-gehaalde-mijlpaal-mag-een-dag-terug.md`.

    ⚠️ **XP is een tweede, aparte teller (besloten 19-11-2026, QS8-722 en QS8-734):
    hij raakt het puntenmodel hierboven niet.** Hij telt alleen op en daalt nooit
    (een gemiste week en een adempauze boeken geen negatieve rij), is alleen voor de
    eigenaar leesbaar, en staat alleen op het Prestatiescherm en je eigen profiel:
    nooit in het menu, nooit in één element met je punten, en voor een groepslid
    alleen via de verruiming hieronder.
    Bedragen, drempels en de terugwerkende migratie staan in
    `docs/decisions/2026-11-19-de-nieuwe-huisstijl-vervangt-a55-en-rustig-gereedschap.md`.

    ⚠️ **Besloten 21-12-2026 (QS8-923): XP en rang zijn zichtbaar voor de groep, en
    het klassement staat standaard aan.** Dat vervangt "nooit voor een groepslid"
    hierboven. ⚠️ **"Standaard aan" geldt voor een nieuwe groep** (trigger in 0377);
    een bestaande groep met het klassement uit houdt het uit tot een beheerder het
    aanzet via `zet_groepsklassement()` (besluit Quinten 30-12-2026, optie (a), op
    QS8-923), en wie erin staat telt vanaf zijn ja (QS8-959). **Het puntentotaal met −1
    blijft privé**: `points_ledger` eigenaar-only, en de CHECK
    `points_ledger_gemist_is_niet_van_een_groep` blijft. Wat ook blijft: XP telt
    alleen op, nooit in één element met je punten, geen klassement in een teamgroep of
    een automatisch gevormde groep.

    ⚠️⚠️ **Benoemde verruiming van "XP nooit voor een groepslid" (QS8-957, besluiten
    Quinten 21-12, 22-12 en 23-12-2026, migratie 0376).** Een groepsgenoot ziet het
    **XP-totaal en het niveau**, en "rang" is dat niveau. **Alleen van wie ja zei op
    "meer laten zien"**, nooit in een teamgroep, een automatisch gevormde groep of een
    groep die vindbaar is of was. `groep_xp()` is de enige deur: `xp_grootboek` en
    `points_ledger` blijven eigenaar-only, en er gaat geen bron, bedrag of datum mee.
    Twee dingen laat de functie met opzet weg: wie nog geen niveau heeft (een nul zou
    verraden wie ja zei), en **XP uit teamdoelen van het werk**. Wie steeds opnieuw
    kijkt, ziet aan de stap dat er een week bij kwam; dat is voorgelegd en gekozen.
    Uitleg in `docs/decisions/2026-12-23-de-groep-ziet-xp-en-niveau.md` (rij 55 in 002).

    ⚠️ **De teambonus (besluit 28, 30 en 35, 04-11-2026): een uitzondering op
    "missen is niet gratis".** Bij een afgerond teamdoel (een lid rondt af, een
    teamgenoot keurt goed, nooit jezelf) krijgt iedereen die een aandeel had
    **eenmalig `+2`, ook bij een gemist aandeel**, en ten hoogste één teambonus per
    persoon per seizoen. Dat is een tweede beloning voor werk dat al punten opleverde
    (de dubbeltelling die 0132 voor `goal_done` wegnam), en voor dit deel maakt een
    gehaald of gemist aandeel geen verschil. Quinten koos dat bewust. De bonus staat
    alleen in `points_ledger` van de eigenaar; geen bericht of overzicht noemt wie hem
    kreeg. Uitleg in
    `docs/decisions/2026-11-03-zakelijk-gebruik-met-organisaties-en-teamdoelen.md`.

    ⚠️ **Een deadline verschuiven kost geen punten** — een besluit, geen omissie
    (A7, herbevestigd 24-08-2026 als A43). De rem is het akkoord van een buddy en
    niet een minpunt: zonder akkoord blijft de datum staan, en met een minpunt
    erbij betaal je twee keer voor één gebeurtenis. Dit zou bovendien de enige
    plek in het model zijn waar je je uit een afspraak kunt kópen. Alleen
    `correction` mag verder negatief boeken.

11. **Een straf treedt alleen in werking bij een verstreken deadline.** Een gemiste
    week kost een minpunt, meer niet. De begunstigde groep krijgt pas leesrecht op het
    commitment op het moment dat het verschuldigd wordt.

    ⚠️ **Eén benoemde verruiming, en die hangt aan een handeling en niet aan een
    stand (QS8-370, 09-09-2026, migratie 0218).** Vraag je je groep om je
    streefdatum te verschuiven, dan weet **díé** groep dát er een straf op dat
    doel staat — vanaf `set`, en ook nadat er beslist is. De reden is de
    spiegelzijde van domeinregel 5: `beslis_deadline_verzoek()` mag een straf
    vooruit schuiven (dat is de route die 0184 met zoveel woorden openlaat), en
    dan mag het akkoord niet blind zijn. Een commitment device gaat nooit
    stilzwijgend aan, en dus ook nooit stilzwijgend losser.

    ⚠️⚠️ **De verruiming is "dát" en niet "wat", en dat verschil is een RPC en
    geen policy.** `straffen_bij_uitstelverzoek()` geeft één kolom terug:
    `goal_id`. De tekst van de straf, de foto en de aangewezen getuige gaan niet
    mee, en de stand ook niet. Een vierde tak op `commitments_select` gaf dat
    alles wél weg — **RLS kan geen kolommen beperken** — en gaf bovendien de
    stand `due` weg aan een groep die de begunstigde niet is, en `due` betekent
    "de streefdatum niet gehaald". Dat is precies het schaamtemoment waar
    domeinregel 7 voor bestaat. Zelfde vorm en zelfde reden als
    `getuigenissen()` (0169). Wil je de tekst zélf ooit delen, dan is dat een
    eigen besluit onder grens 1 en niet iets dat een policy erbij geeft.

    ⚠️ **Wat die verruiming verder níet is.** Geen verruiming van
    `commitment_zichtbaar_voor_groep()` — die lijst gaat over de **begunstigde**
    groep en blijft `unlocked, due, resolved`. Geen oppervlak dat op
    `groups.zichtbaarheid` varieert: een beschermde groep die gevraagd wordt,
    weet het óók. Geen oppervlak dat je overkomt: de eigenaar leest vóór de
    verzendknop wat er opengaat en wat niet. En geen oppervlak zonder randen —
    een ingetrokken verzoek telt niet, een ingetrokken straf ook niet,
    ontkoppelen trekt de toestemming in (en sluit dan óók de goedkeurknop, niet
    alleen de waarschuwing), en de bit leeft nooit langer dan het doel waar hij
    over gaat. Onderbouwing in
    `docs/decisions/2026-09-08-de-groepsroute-is-geen-uitweg.md`, rij 31 in
    `docs/decisions/002-domeinregel7-oppervlakken.md`.

    ⚠️ **Een tweede benoemde verruiming, voor de weekbelofte (QS8-759, 20-11-2026,
    migratie 0313; akkoord van Quinten op het besluit van poort QS8-744).** Een
    belofte die de gebruiker vooraf zelf heeft ingesteld en bevestigd, wordt aan
    het einde van **haar eigen week** `due` als die week gebroken is. Dat is een
    verstreken deadline in de zin van de eerste zin: het einde van de week ligt
    vast vanaf het aangaan, in de bevroren `commitments.tz`. **Een gemiste week
    zelf kost nog steeds een minpunt en verder niets**: de belofte boekt geen punt
    (A43), en zonder belofte verandert er niets.

    **Gebroken** is: in die week staat een weekdoel op `missed` zonder bestede
    weekpas, en niets op `approved` of `pending`. Al het andere is **gehouden**, en gehouden
    eindigt op `cancelled` met `actor_id null`, **nooit op `resolved`** (dat maakt
    de tekst leesbaar voor de begunstigde). Bij twijfel niet verschuldigd. De
    belofte beslist pas als de rollover de week heeft gesloten (geen weekdoel meer
    op `todo` of `cancelled`), dus één run na het sluiten. Wie zijn doel binnen de
    week afrondt, heeft haar gehouden. Zolang ze loopt, weigert
    `zet_week_startdag()` met `weekbelofte_loopt`. Wat gehouden betekent en welke
    uitwegen openstaan staat in
    `docs/decisions/2026-11-20-een-weekbelofte-beslist-aan-het-einde-van-haar-week.md`.
    **Verruim de definitie van gebroken niet als bijvangst**: elke strengere lezing
    is een besluit onder grens 1.

    ⚠️ **Een derde benoemde verruiming, besloten door Quinten op 22-12-2026
    (QS8-926, migratie 0387): `straf_loopt`.** Een groep kan goedkeuren uitzetten.
    Zolang er aan die groep een doel van een actief lid hangt met een straf of
    belofte op `set`, of met een doelstraf op `due`, weigert
    `zet_groepsgoedkeuring()` dat met de reden `straf_loopt`. Een
    straf kan namelijk nooit aan een doel in een groep zonder goedkeuring hangen.
    Dat geeft één ding vrij, en dat zeggen we eerlijk: **een beheerder kan door
    op uitzetten te drukken stil peilen dát er in zijn groep een straf of belofte
    loopt.** Een weigering laat geen spoor na. **In een groep van twee weet hij dan
    ook van wie.** ⚠️ **En hij kan er meer uit afleiden dan "er loopt iets".** De
    streefdatum is zichtbaar voor de groep. Krijgt hij na een verstreken
    streefdatum nog steeds `straf_loopt`, dan weet hij in de praktijk dat een
    deadline gemist is en dat de straf verschuldigd is. Dat ligt aan het
    mechanisme: telde de reden alleen `set`, dan verried de omslag rond de
    deadline hetzelfde. In een groep van twee, of als maar één doel over
    zijn streefdatum is, weet hij ook wélk doel. 📏 Gemeten in de slotreview van
    QS8-926; herbevestigd door Quinten op 22-12-2026 (ronde 2). De tekst van de straf ziet hij nooit, en
    het lid ziet de geweigerde poging niet; Quinten koos dat zo. Een variant zonder dit lek is
    overwogen en afgewezen (QS8-951, geannuleerd). **Verruim ook deze grens niet
    als bijvangst**: een reden die een persoon of doel noemt, of een kanaal waarin
    de weigering zichtbaar wordt, is een nieuw besluit. Uitleg in
    `docs/decisions/2026-12-22-een-groep-kiest-of-een-voltooiing-goedkeuring-vraagt.md`.

    ⚠️⚠️ **Benoemde uitzondering op "vervalt alleen na buddy-goedkeuring" (besluit
    Quinten 22-12-2026, QS8-941, optie (b): zo laten).** Het besluit van 21-12
    (domeinregel 3) geldt op deze drie paden niet:

    1. **Een weekbelofte met een keuring die nog loopt is gehouden.**
       `beslis_weekbeloftes()` telt `pending` als `approved` (0313). Waarom: een
       keuring die nog loopt kan de week alsnog laten tellen, en een `due` is niet
       terug te draaien. Bij twijfel niet verschuldigd.
    2. **Een doelstraf vervalt als de eigenaar zelf de mijlpalen afvinkt en op tijd
       afrondt** (`rond_doel_af()`, 0057; het vervallen zelf in
       `wikkel_commitments_af()`, 0313). Geen buddy komt eraan te pas, en een doel
       zonder mijlpalen is meteen af te ronden. Waarom: het besluit van 21-08-2026
       dat afronden de handeling is die je straf laat vervallen. Dit wijkt af van
       het advies (dichtzetten).
    3. **Een week die niemand meer kan keuren, wordt na zeven dagen goedgekeurd**
       (`keur_vastgelopen_goedkeuringen_goed()`, 0267). Waarom: zonder beoordelaar
       blijft hij anders voorgoed `pending`, door iets wat de eigenaar niet in de
       hand heeft. Een slapende groep met leden kan nog keuren en valt hier dus niet onder
       (besluit Quinten 23-12-2026, QS8-1050, 0437).
       Een al ingediende week waarvan de eigenaar daarna zelf de buddy weghaalde, valt
       hier niet onder en blijft open, ook na opnieuw indienen of een kopie van die
       week (besluit Quinten 23-12-2026, QS8-1015 en QS8-1021, 0393 en 0394).
       "Zelf weggehaald" telt alleen als er vóór de handeling nog een actieve buddy
       was; vertrok die al uit zichzelf, dan valt de week hier wél onder.

    **Dit zijn er drie en niet meer.** Een vierde pad is een nieuw besluit onder
    grens 1. Meting in
    `docs/decisions/2026-12-22-drie-paden-zonder-buddy-blijven-en-de-minimumleeftijd.md`.

## Emoji — vastgelegd 22-08-2026 (QS8-111)

**De app zelf gebruikt geen emoji in tekst.** Niet in knoppen, statuslabels,
systeemberichten, meldingen of UI-componenten. Ze vertalen slecht, ze renderen per platform
anders, en een schermlezer leest "gezicht met vreugdetranen" midden in een zin.

**De gebruiker mag ze overal typen.** Eén uitzondering waar de app ze zelf wél
gebruikt: reacties op een bericht (A24). Daar ís de emoji de boodschap.

⚠️ **Een tweede benoemde uitzondering, besloten 19-11-2026 (QS8-722), gebouwd in
QS8-732: het prestatiecomponent.** Emoji uitsluitend op de prestatiekaarten van het
Prestatiescherm, nooit in een knop, label, systeembericht of melding. Ze komen uit
één vaste lijst in één bestand, `src/schermen/prestaties/prestatie-emoji.ts`
(geen vrije invoer), staan in een apart veld dat voor schermlezers verborgen is met
de tekstnaam ernaast, zijn alleen positief (medaille, ster, schild, vlam, trofee) en
verschijnen alleen bij een **behaalde** prestatie. De gebruiker kan ze uitzetten met
de schakelaar in het scherm Uiterlijk (vijfde voorkeur, QS8-731); uit is geen emoji-teken
in de kaart, en de vector blijft altijd staan.

⚠️ **De uitzondering is één bestand met een reden en met zijn tekens, nooit een map.**
`npm run emoji:controle` kent hem via `UITZONDERINGEN` in `scripts/emoji-controle.mjs`:
een emoji in een ander bestand is rood, een zesde teken in dit bestand is rood, en een
register-ingang die een map of patroon is laat de controle werpen. Een nieuwe prestatie
met een emoji vraagt dus een bewuste wijziging op twee plekken. Uitleg in
`docs/decisions/2026-11-19-emoji-op-de-prestatiekaart-een-bestand-met-reden.md`.

⚠️ **Dit is sinds 23-08 een controle en geen zin meer:** `npm run emoji:controle`
draait mee in `/audit` en wordt rood zodra er emoji in app-tekst staat.
Commentaar en testbestanden tellen niet mee — de ⚠️ hierboven is huisstijl, en
de tests vóéden juist 😀 en 👨‍👩‍👧‍👦 aan `telTekens()`.

⚠️ **Gevolg.** Omdat gebruikers ze overal mogen typen, mag geen enkele plek
gebruikerstekst afkappen met `charAt(0)`, `[0]` of `.slice(0, n)`: JavaScript telt
in UTF-16-eenheden, een emoji kost er twee en een samengesteld gezin elf, en
snijden op zo'n grens rendert als een vervangingsteken. Gebruik de gedeelde
helpers uit `src/shared`, nooit de kale string-methodes.

**Eén eenheid overal: codepunten, want dat is wat de database telt.** Gebruik
`telTekens()` uit `src/shared/tekst`, ook in een teller onder een invoerveld — een
teller in grafemen bij een grens in codepunten is een nieuwe fout en geen
reparatie. `telGrafemen()` is voor waar je écht zichtbare tekens bedoelt, zoals
een preview, nooit voor een grens. JavaScript's `.length` telt
UTF-16-eenheden; `char_length` in Postgres telt codepunten.

⚠️ **Wat Zod telt is een eigenschap van een dependency, en die is al eens
gewisseld — vastgelegd 05-11-2026 (QS8-673).** 📏 Onder zod 4.4.3 telden
`.max()`, `.min()` en `.length()` UTF-16-eenheden; sinds 4.6 tellen ze
codepunten, net als `char_length`. Dat maakt een kale `.max(n)` op gebruikerstekst
vandaag gelijk aan de CHECK ernaast — en morgen misschien weer niet. Daarom
blijft `telTekens()` de regel en niet de uitzondering: hij telt wat de database
telt, onafhankelijk van wat Zod deze versie doet.
`tests/beloftes/zod-telt-codepunten.test.ts` legt Zod's telling vast en wordt
rood zodra die verschuift; onder 4.4.3 is dat met de hand gemeten.

⚠️ Bij een **ondergrens** gaat het verschil de gevaarlijke kant op: `.length` is
altijd ≥ `char_length`, dus een client die in UTF-16 telt laat door wat Postgres
weigert. Zie `docs/decisions/2026-08-28-tekst-zonder-grens.md` (QS8-118). Voor
Zod's eigen `.min()` speelt dat sinds 4.6 niet meer; voor elke handgeschreven
`.length`-toets nog onverkort — en het is de reden dat een ondergrens op
gebruikerstekst hier `telTekens()` heet.

## Architectuur
Modulaire monoliet. Module-communicatie alleen via `modules/<naam>/index.ts`.

```
src/
  modules/
    goals/          doelen, opsplitsing, mijlpalen
    buddies/        groepen, lidmaatschappen, uitnodigingen
    completions/    voltooiingen, peer-goedkeuring, streaks
    commitments/    commitment devices
    ai/             doelopsplitsing via AI
  shared/
    time/           ⚠️ week-start, tijdzone, "vandaag" — één bron van waarheid
  lib/
supabase/migrations/
docs/decisions/
```

## Onwrikbare regels

### Beveiliging
1. Elke tabel heeft RLS met policies voor SELECT, INSERT, UPDATE én DELETE.
2. Autorisatie op de server. Groepslidmaatschap wordt in RLS afgedwongen.
3. Alle input servergevalideerd met Zod.
4. Secrets alleen via env vars.

   ⚠️ **Elke `revoke` noemt `authenticated` met zoveel woorden.** In Supabase
   deelt `alter default privileges` élke nieuwe functie en tabel in `public` uit
   aan `anon`, `authenticated` én `service_role`. `revoke ... from public, anon`
   ziet eruit als "van iedereen" en houdt precies de rol over waaronder iedere
   ingelogde gebruiker draait. De vorm is `from public, anon, authenticated`.
   Sinds 0115 een grendel: `tests/rls/functiegrants.test.ts` legt elke functie die
   `authenticated` mag uitvoeren naast de `grant`-regels — een recht zonder
   grant-regel is geërfd en niet besloten. Het geval dat dit opleverde staat in
   `docs/decisions/2026-08-28-revoke-from-public-is-niet-van-iedereen.md`.

   ⚠️ **Een nieuwe `SECURITY DEFINER`-functie zegt waaróm — sinds 30-12-2026
   (QS8-181).** Direct boven het statement dat een functie of procedure definer
   maakt (`create`, `alter … security definer` of een hernoeming) staat
   `-- definer: <reden>`, met een reden uit `REDENEN` in
   `scripts/definerkeuze-controle.mjs`; anders is `npm run definerkeuze:controle`
   rood. Een migratie tot en met 0452 bewerk je niet; de controle legt ze vast. Heeft hij de rechten niet nodig, maak hem
   dan `security invoker`. Uitleg in
   `docs/decisions/2026-12-30-een-definer-functie-zegt-waarom.md`.

5. **Rate limiting op AI-calls, uitnodigingen en auth.** Uitnodigingen zijn een
   spam-vector; bouw een limiet per gebruiker per dag.
6. Elke AI-call kost geld: cache, dedupliceer, quota per gebruiker, log kosten per user-id.

### Correctheid (belangrijkste categorie hier)
7. Geen enkele tijd- of weekberekening buiten `shared/time`.
8. AI-jobs draaien nooit synchroon in de request. Job-tabel + polling of realtime.
9. Goedkeuringen in een transactie; dubbele goedkeuring is onmogelijk (unieke constraint).

### Schaalbaarheid
10. Geen ongepagineerde lijstquery's.
11. Index op elke foreign key en elke kolom in WHERE/ORDER BY.
12. Geen N+1 — met name in groepsoverzichten (klassieke valkuil hier).

### Code
13. TypeScript strict. Geen `any`, geen `@ts-ignore` zonder reden.
14. Geen lege catch. Elke externe call heeft een timeout.
15. **Functies <50 regels, nesting <3 diep** — en sinds 05-09-2026 (QS8-190) is
    dat geen zin meer maar drie grendels, want het stond hiervoor alléén op
    papier: elke functie in de schermlaag overtrad hem en niets werd er rood van.

    | Waar | Wat er geldt | Wie het afdwingt |
    |---|---|---|
    | overal in `src/`, `app/`, `scripts/` en `supabase/functions/` | nesting <3 | `max-depth` in `eslint.config.js` |
    | logica: `src/` buiten `shared/ui` | <50 regels | `max-lines-per-function` |
    | componenten: `src/shared/ui` | een plafond dat vandaag bindt | `max-lines-per-function` |
    | de schermlaag: `app/` | het **aantal** functies boven de 50 mag alleen dalen | `npm run regel15:controle` |
    | de scripts: `scripts/` | idem — het **aantal** mag alleen dalen | `npm run regel15:controle` |
    | de Edge Functions: `supabase/functions/` | idem — het **aantal** mag alleen dalen | `npm run regel15:controle` |

    ⚠️ **`scripts/` viel tot 06-09-2026 helemaal buiten de linter** (QS8-291):
    `eslint.config.js` dekte alleen `**/*.ts(x)` en die map is `.mjs`, dus 57
    bestanden en 14.170 regels zagen geen enkele coderegel — precies de map waar
    de grendels van dit project wonen. De nesting is er hard aan gegaan; de
    vijftig staat er als ratel, om dezelfde reden als in `app/`.

    ⚠️⚠️ **En `supabase/functions/` viel tot 11-09-2026 buiten élke coderegel**
    (QS8-422) — `eslint.config.js` sloot `supabase/*` uit en `deno lint` kent geen
    complexiteitsregels. 📏 Bij het aanzetten: **22** nesting-overtredingen, en
    **achttien** ervan had niemand geschreven. Het waren twee lussen boven
    elkaar — `for await (const pagina of paginas(…))` met `for (const rij of
    pagina)` erin — waarvan het lichaam bij het invoeren van de paginering nooit
    herschreven is, dus de binnenste lus stond op dezelfde inspringing als de
    buitenste. **Zet je een lintregel voor het eerst op een map aan, dan meldt hij
    niet alleen wat er fout aan is maar ook wat er per ongeluk in staat** — en
    hier was dat vier vijfde van het totaal. `rijen()` in `src/shared/bladeren`
    haalt die laag weg.

    ⚠️ **Tel de vijftig met dezelfde opties als de lintregel: `skipBlankLines` en
    `skipComments`.** 📏 Zonder die twee telt dezelfde map er tien boven de
    vijftig met een langste van 710; mét, zoals overal elders in dit project, zijn
    het er zes met een langste van 282. Een plafond in een andere eenheid dan de
    lintregel is een plafond dat de volgende meting niet terugvindt — zelfde
    klasse als een teller in grafemen bij een grens in codepunten. Uitleg in
    `docs/decisions/2026-09-11-de-nesting-die-erbij-kwam-zonder-dat-iemand-hem-schreef.md`.

    ⚠️ **Een component wordt anders geteld dan een functie, en dat is geen
    uitvlucht.** Het lichaam van een React-component is grotendeels JSX: één
    `return` met opmaak erin. Zestig regels opmaak zijn niet het probleem waar
    deze regel voor bestaat; vertakking is dat wel, en daar gaat `max-depth`
    over — die geldt in de schermlaag onverkort.

    ⚠️ **Testbestanden tellen niet mee.** `describe(() => …)` is voor ESLint een
    functie, en een suite van tweehonderd regels is één blok met gevallen erin.
    Een regel die dát meldt, leer je uitzetten.

    ⚠️ **De ratel slaat twee kanten op.** `regel15:controle` wordt rood als er een
    lange functie bij komt, én als het aantal zákt zonder dat het plafond
    meezakt — anders is het een plafond waar je onder kunt blijven zitten en
    glijdt de volgende lange functie in de vrijgekomen ruimte. Splits je een
    scherm, verlaag dan het plafond in `scripts/regel15-controle.mjs`. Zelfde
    vorm als `levend:controle`.
16. Elke async view heeft loading-, error- én empty-state.

⚠️⚠️ **Een gegenereerd bestand werk je niet met de hand bij — vastgelegd
21-09-2026 (QS8-569).** `src/lib/database.types.ts` is een afschrift dat
`npm run types:db` in zijn geheel overschrijft. Klopt het niet met de database,
dan is de vraag wélke van twee dingen er aan de hand is:

- **het loopt achter** → hergenereren, en verder niets;
- **de generator kán het niet weten** — een NOT NULL-kolom zonder `DEFAULT` die
  een trigger vult, een functieargument dat NULL aanneemt, een
  `RETURNS TABLE`-kolom die NULL kan zijn → dan hoort de correctie in
  `src/lib/database.types.correcties.ts`, met de meting erbij, en onder de
  tweezijdige toets in `tests/beloftes/typecorrecties.test.ts`.

⚠️ **En de reden dat dit een regel is en geen gewoonte:** hij stond sinds `0136`
al in het commentaar van `src/modules/ai/jobs.ts`, woordelijk en juist. 📏 Er
kwamen in dat bestand tóch **veertien** handgeschreven correcties bij, over acht
functies en één view, en ze zijn bij de eerste hergeneratie allemaal verdwenen
zonder dat er iets rood van werd. Uitleg in
`docs/decisions/2026-09-21-de-correcties-stonden-in-het-bestand-dat-overschreven-wordt.md`.

### Proces
17. Elke feature begint met `spec-planner`.
18. Elke feature eindigt met tests die de acceptatiecriteria dekken — en
    minstens één daarvan staat op de náád. Zie hieronder.
19. **Reviewagents naar risico, niet naar schema** — zie hieronder.
20. Migraties zijn idempotent, met rollback-pad en dump vooraf.

    ⚠️ **Sinds 24-08 een controle:** `npm run migraties:controle` wordt rood bij
    een gat in de nummering, twee migraties met hetzelfde nummer, of een migratie
    zonder rollback-pad in zijn kop. Het gat is de belangrijkste: de bestanden
    zijn de enige manier om dit schema ergens anders op te bouwen, en ontbreekt er
    één, dan toetst de RLS-suite daar een ánder schema dan productie — groen
    zonder iets te bewijzen.

    ⚠️⚠️ **En de regel geldt niet alleen voor migraties — beslist 10-09-2026
    (QS8-209).** Een eenmalig hulpscript dat repobestanden herschrijft valt in
    dezelfde categorie: de standaardreactie op een half gelukte run is *"draai
    hem opnieuw"*, en dan is niet-idempotent een dubbele schrijfactie. 📏 Dat is
    één keer gebeurd — bij QS8-115 liep een hulpscript twee keer door een fout
    halverwege en kwam het catalogusblok dubbel in `nl.ts` en `en.ts`.

    **Maar de eis is niet "elk wegwerpscript moet idempotent zijn".** Dat is een
    gewoonte die niemand afdwingt, en de vorm die dit project duur betaalt. De eis
    is scherper en hij is te toetsen:

    > **Wat een hulpscript schrijft, staat onder een controle die rood wordt als
    > het script twee keer draait.**

    Is die er, dan mag het script wegwerpcode zijn — een tweede run kost je een
    rode build en geen zoektocht. Is die er níet, dan hoort het script idempotent
    te zijn, want dan is er niets anders dat je opvangt.

    📏 **Voor het geval dat deze regel opleverde is dat vandaag waar, en het is
    met de hand gemeten en niet aangenomen** (10-09-2026): een dubbele sleutel in
    `src/shared/i18n/nl.ts` met de hand teruggezet geeft **allebei** de netten —
    `tsc` met `TS1117` en ESLint met `no-dupe-keys`. Twee onafhankelijke, en
    structureel: ze gelden voor elk object-literal in elk `.ts`-bestand.

    ⚠️ **Wat er toevallig aan was, was juist de téstsuite.** Een dubbele sleutel
    die dezelfde parameters draagt laat alle tests groen; de breuk van QS8-115
    werd alleen rood doordat het duplicaat toevallig een `{naam}` liet vallen.
    Reken dus niet op de tests voor deze klasse — reken op `tsc` en de linter.

    ⚠️ Dit is een besluit onder *Beslisbevoegdheid* en geen wet: de
    engineer-review in november mag hem omgooien. Wat hij vervangt is een open
    vraag die er sinds 22-08 stond.

    ⚠️ **"Idempotent" betekent: idempotent tegen de toestand waarvoor de migratie
    geschreven is.** Verandert een latere migratie de vorm van hetzelfde object,
    dan is de botsing bij herhaling correct gedrag en geen defect — die weigering
    is soms het enige dat een ongewenste terugzet tegenhoudt. **Zo'n fout neem je
    nooit weg.** De grendel staat in `tests/migraties/idempotentie.test.ts` en
    draait mee in `npm test`; hij vindt de echte fouten en laat die tweede klasse
    met rust. Meting en beide klassen in
    `docs/decisions/2026-08-28-idempotent-betekent-niet-altijd-doorlaten.md`.

    ⚠️⚠️ **En sinds 10-09-2026 wordt die belofte ook echt uitgevoerd**
    (QS8-413): `npm run idempotent:controle` speelt élke migratie **direct na
    zichzelf** nog een keer af op een eigen lege database. Dat "direct" is het
    ontwerp en geen detail — de uitzonderingsklasse hierboven kan zo niet
    optreden, want de latere migratie heeft nog niet gedraaid. 📏 Gemeten:
    naïef alles achteraf herhalen meldt **14** bestanden, deze vorm **0**.

    Aanleiding is 0252: twee constraints die van elkaar afhingen, elk mét zijn
    eigen `drop … if exists`, en tóch een botsing bij de tweede run omdat de
    unieke constraint niet weg kon zolang de foreign key eraan hing. 📏 Met die
    oude vorm teruggezet blijft de **statische** grendel groen op 23 tests. Een
    per-object-regel kan een volgordefout **tussen** twee objecten niet zien;
    dat is een eigenschap van het geheel. Uitleg in
    `docs/decisions/2026-09-10-een-migratie-die-op-zichzelf-botst.md`.

    ⚠️ **De drop-uitzondering leest de handtekening en niet alleen de naam.** Een
    migratie die de vorm van een functie verandert móet hem eerst droppen, want
    `or replace` kan een returntype niet wijzigen. Maar een drop van
    `f(uuid, text, text)` dekt geen nieuwe `f` met zes argumenten — dat is een
    andere functie. Een controle die op naam vergelijkt, laat precies die bug door.

#### Regel 19 uitgeschreven (herzien 20-08-2026)

**De maatstaf is of een bevinding rot als je hem laat liggen.**

| Agent | Wanneer | Waarom |
|---|---|---|
| `security-reviewer` | **Direct**, bij elke wijziging die auth, RLS, punten, goedkeuring, commitments of een nieuw groepszichtbaar oppervlak raakt | Bevindingen stapelen. Zie hieronder. |
| `code-critic` | Eén keer per **milestone** | Dode code, laagscheiding en complexiteit kosten over drie maanden evenveel om te repareren als vandaag |
| `critical-user` | Eén keer per **milestone**, samen met code-critic in één opdracht | Idem voor tekst, toon en randgevallen |

⚠️ **De security-reviewer wacht nooit**, om drie redenen die alle drie in de
praktijk gezien zijn: wat je uitstelt groeit mee met wat je erop bouwt, fouten
worden gekopieerd (elke definer-functie is een kopie van de vorige), en de
database is nu leeg — wat tijdelijk is. Uitgewerkt in
`docs/decisions/2026-09-02-de-geschiedenis-achter-de-grondwet.md` §2.

⚠️ **Verifieer elke bevinding zelf voordat je hem verwerkt.** Ze hebben het ook
mis: in één ronde was de zwaarste bevinding aantoonbaar onjuist — ze las een
migratiebestand waar de gedéployde functie strenger was — terwijl twee andere
kritieke bevindingen wél klopten. `pg_get_functiondef()` is de waarheid.

#### Regel 18 uitgeschreven: elk onderdeel klopt en het geheel lekt (24-08-2026)

Zeven keer is de duurste fout dezelfde fout geweest, en elke keer was er een
uitgebreide, groene testsuite die er niets van zag. De gevallen staan met issue en
migratienummer in `docs/decisions/2026-09-02-de-geschiedenis-achter-de-grondwet.md` §3.

**De vorm is elke keer dezelfde:** de test toetst een eigenschap van een
ónderdeel, terwijl de belofte een eigenschap van het gehéél is. Onderdelen zijn
makkelijk te testen en naden niet, dus de naad blijft onbewaakt — en dat is
precies waar een refactor, een migratie of een tweede schrijver langskomt.

**Zes vragen bij elke feature die af is:**

1. **Waar knopen twee correcte onderdelen aan elkaar?** Daar hoort een test, en
   niet alleen op weerszijden ervan.
2. **Toetst deze test de belofte, of een eigenschap van het onderdeel?** "De
   melding is duidelijk" is het onderdeel; "er gaat geen gebruikerstekst de deur
   uit" is de belofte. Alleen de tweede blijft kloppen als iemand code verplaatst.
3. **Kan deze test groen blijven terwijl de belofte breekt?** Zo ja, dan bewaakt
   hij niets.
4. **Grijpt deze test naar een plek in plaats van naar de belofte?** Een test die
   een letterlijke zin in een schérmbestand zoekt, verhuist niet mee als die zin
   verhuist — hij wordt niet rood, hij bewaakt iets anders. Toets de sleutel én de
   catalogus, niet het bestand waar de zin vandaag toevallig staat.
5. **Is de keten ergens onderbroken terwijl elk schakeltje af is?** De variant
   zonder kapot onderdeel, en dus de variant die geen enkele test vindt. Vraag bij
   een feature die "klaar" heet: kan een gebruiker hier daadwerkelijk bij, en langs
   welke knop?

   ⚠️ **Voor schermen is dit sinds 09-09-2026 een controle** (QS8-383):
   `npm run schermingang:controle` wordt rood zodra een route in `app/` nergens
   vandaan geopend wordt. Aanleiding is dat `/doel/plan` — de kérn van een
   Urgent epic — af en gemerged in de codebase lag terwijl beide knoppen nog naar
   het formulier wezen dat dat epic juist wilde wegnemen. `keten:controle` dekt
   deze klasse niet: die kijkt naar databasefuncties zonder aanroeper, één laag
   lager. Een route die er met reden geen ingang heeft, staat met zijn meting in
   `ZONDER_PUSH` in dat script — en dat register is smal bedoeld.

   ⚠️ **Er zijn drie sporten en ze dekken elk een andere laag** (QS8-194):
   `schermingang:controle` de route, `exports:controle` de TypeScript-functie
   zonder pad naar een scherm of geplande taak, en `keten:controle` de
   databasefunctie, trigger of CHECK-waarde zonder aanroeper. Alle drie dragen
   een register met een reden per rij, en alle drie zijn met de hand rood
   gemaakt — de metingen staan bij de dossierrij van 21-08-2026.

   ⚠️⚠️ **Wat geen van de drie vindt, en dat is de reden dat vraag 5 een vraag
   blijft:** een keten die op wáárde-niveau bínnen een functie doodloopt. EPIC 9
   hád een aanroeper — een trigger die netjes aan een tabel hing en wachtte op
   een status die niets ooit zette. Van de vijf historische gevallen vangen de
   scripts er vier. **De vijfde is handwerk, en dat blijft zo.**
6. **Tilt deze feature een aanname van "er is er altijd precies één" naar "er
   kunnen er meer zijn"?** Dan staat de fout er waarschijnlijk al en heeft niemand
   hem kunnen zien — er is dan geen test die de belofte kón raken. Grep op `[0]`,
   `.find(`, `first`, `single()` en `maybeSingle()` in alles wat die zaak
   aanraakt, vóór je de feature bouwt.

⚠️ **Vraag 3 beantwoord je niet door erover na te denken, maar door de belofte
met de hand te breken en te kijken of hij rood wordt.** Dat is in dit project de
standaard voor élke nieuwe controle en elke test die een regel bewaakt — en het
is dezelfde gedachte als bij de secret-scan in de deploy: eentje die nog nooit
rood is geweest, is een aanname.

⚠️⚠️ **En een meting die op "er werd iets rood" leunt, moet weten wát er rood
werd — en of dat er vóór de meting al was.** Een instrument dat een grendel ijkt
door hem te breken, beantwoordt in werkelijkheid *"is de toestand na mijn mutatie
anders dan ervoor"*, en dat is niet te beantwoorden zonder "ervoor" te meten.
📏 Dat kostte `rls:dekking` op 10-09-2026 een uitslag die precies omkeerde toen
er één dagteller volliep, zonder dat er iets aan de code veranderd was — en de
gevaarlijke richting is dat een gat er dan uit komt als bewaakt. ⚠️ Meet je
"ervoor" één keer aan het begin en één keer aan het eind, dan vind je daarmee
niet de drift die zíchzelf herstelt; die grens hoort je instrument op te
schrijven in plaats van hem te overschreeuwen. Uitleg in
`docs/decisions/2026-09-10-een-rood-is-niet-vanzelf-jouw-rood.md`.

⚠️ **Breek de grendel die de ijking nóemt, niet zomaar iets — anders is de ijking
zelf de aanname.** Een controle heeft meestal meer dan één grendel achter elkaar,
en een ijking die zijn geval door een pad voert dat een éérdere grendel al
afvangt, bewaakt niets van wat hij belooft. **Mutatie per grendel, en niet één
mutatie voor de hele controle.**

**Een controle die je niet kunt voeden, kun je niet ijken.** Elk script dat een
regel bewaakt heeft daarom een geëxporteerde functie en een test die hem élke vorm
los aanbiedt — de vormen die hij moet vinden én de vormen die hij met rust moet
laten. Die tweede helft is even belangrijk: een controle die alles meldt, leert je
hem te negeren. Zie `tests/scripts/tekst-controle.test.ts` en
`tests/scripts/migratieregister.test.ts`.

⚠️ Twee van die zeven gevallen kwamen boven bij een **verhuizing** —
code die naar een ander bestand ging. Dat is de gevaarlijkste beweging die er
is: de tests verhuizen mee en blijven groen, want ze toetsen wat er in het
bestand staat en niet wat het bestand belóófde. **Loop bij elke verhuizing na
welke belofte eraan hing en of die nog ergens getoetst wordt.**

⚠️⚠️ **En noem je een grendel bij naam, dan is dat sinds 10-09-2026 een controle**
(QS8-412): `npm run padverwijzing:controle` wordt rood zodra een bestand een
repo-pad tussen backticks noemt dat niet bestaat. 📏 Aanleiding: negen bestanden
noemden een testbestand dat er niet was, en het zuiverste geval was
`src/shared/ui/Foto.tsx` — dat legde zijn belofte uit, waarschuwde in dezelfde
kop voor verhuizingen, en wees naar een toets die nooit geschreven is. **Een
ontbrekende test valt op; een test waarvan in de bron staat dát hij er is, valt
niet op.** De controle vindt dat de grendel er niet ís; of hij het júíste toetst
blijft handwerk. Scope, register en de ijking staan in
`docs/decisions/2026-09-10-een-grendel-die-alleen-in-een-comment-staat.md`.

⚠️⚠️ **Kijk bij een ijking wélke test omvalt, niet dát er een omvalt.** 📏 Bij
QS8-412 werd de suite rood op een ándere toets dan de grendel die de mutatie
noemde, en de bedoelde grendel bleef groen — de knip die commentaar uit de bron
haalt (`\/\/[^\n]*`) at alles op ná de `//` van een URL. Dezelfde knip stond in
twee testbestanden en was in allebei blind voor die vorm; met
`const x = 'https://opslag/x'; Linking.openURL(x);` in `Document.tsx` bleef de
suite groen op eenenzestig tests. **De knip die een controle scherp houdt, is
zelf een grendel.**

#### Een bevinding die je wegzet, zegt wanneer hij terugkomt (QS8-123)

Elke rij in `docs/ENGINEER-REVIEW.md` met risico **Laag** draagt de zin
`**Wordt zwaarder als:** …` — de aanname die hem laag houdt. `npm run
review:controle` wordt rood zodra er een Laag-rij zonder staat, en draait mee in
`/audit`.

⚠️ **De voorwaarde, niet de datum.** De A17-aantekening ("herbevestigen vóór
EPIC 12") werkte, maar noemde een feature die al gepland was. Dat kon niet bij de
rij van 17-08 over het ontkoppelen: QS8-110/optie C bestond toen nog niet als
plan. Wat je wél altijd kunt opschrijven is waaróm iets nú laag is. Vervalt die
aanname, dan is het geen Laag meer.

⚠️⚠️ **Een `|` in een tabelcel schrijf je als `\|`, óók binnen backticks.**
GFM knipt een tabelrij op élke niet-ontsnapte streep — een codespan wordt pas ná
het knippen herkend — en de overtollige cellen vallen weg aan het **eind**, dus
precies op de risicokolom. 📏 Op 10-09-2026 (QS8-415) renderden **18** rijen
iets anders dan hun risico en verloren er **3** de tekst erachter, terwijl de
brontekst overal klopte. `review:controle` knipt sinds dat issue zoals GFM
knipt; hij deed het daarvóór van rechts naar links, mét een comment dat een cel
nu eenmaal een streep kan dragen. **Een controle die een lastig geval omzeilt in
plaats van het te melden, bewaakt vanaf dat moment de omweg en niet de belofte.**
Uitleg in `docs/decisions/2026-09-10-de-kolom-die-de-lezer-niet-ziet.md`.

⚠️ **Vraag bij elke nieuwe beslissing die op een bestaande primitieve handeling
leunt: staat daar een weggelegde bevinding over?** Een rij die terecht Laag was
werd vier dagen later een scoregat, toen een migratie het minpunt aan precies die
handeling ophing. Het geval staat in
`docs/decisions/2026-09-02-de-geschiedenis-achter-de-grondwet.md` §4.

**Wat je uitstelt, vang je zelf op** met een controlepas langs wat die twee
agents historisch vinden: dode code, dubbele teksten, ontbrekende loading-,
error- of lege staat, een component dat op het verkeerde scherm kan belanden, en
copy die een regel uitlegt die de gebruiker anders zelf moet raden.

## Commando's
```bash
npm run dev
npm run poort          # ⚠️ dit is de poort vóór een push — zie hieronder
npm run typecheck
npm run lint
npm run test
npm run build
```

⚠️ **`npm run poort` draait álles: typecheck, lint, beide testsuites en elke
`*:controle`.** Draai die en niet een greep eruit. Een PR is al rood gegaan op een
controle die niet meegedraaid was: de controle deed precies zijn werk, de poort
was de inschatting van een mens over zijn eigen werk.

⚠️⚠️ **En CI draait ze sinds 10-09-2026 óók allemaal, uit dezelfde lijst**
(QS8-417). Daarvóór somde `ci.yml` ze met de hand op: 📏 **26 van de 52** stonden
in geen enkele workflow, waaronder `schermingang:`, `registerdrift:`, `exports:`
en `hoofdrun:controle`. Dat liep de verkeerde kant op — een nieuwe grendel stond
automatisch in de poort (een commando dat een mens typt) en automatisch niet in
CI (dat op elke PR en op `main` draait; sinds QS8-819 niet meer op elke push). `scripts/ci-controles.mjs --baan repo|database`
deelt ze nu in vanuit `package.json` en `HEEFT_DATABASE_NODIG`; wat CI niet kan
draaien staat mét reden in `ZONDER_CI`, en `cidekking:controle` wordt rood zodra
er weer een handmatige stap naast komt.

⚠️ **De les eronder is breder dan CI:** de rij van 27-08 die dit al eens
repareerde stond op *opgelost*, en had **acht van de zeventien** instanties
opgeruimd zonder het mechanisme. **Een reparatie die de instanties opruimt en het
mechanisme laat staan, groeit terug — en hij doet dat onder een rij die
"opgelost" zegt.** Uitleg in
`docs/decisions/2026-09-10-de-poort-ontdekt-en-ci-somt-op.md`.

⚠️ **`npm test` is sinds 18-11-2026 alleen de `unit`-groep, en de RLS-suite
kiest productie nooit uit zichzelf** (QS8-702). Een kale `npm test` en de poort
draaiden de suite tegen productie zodra `.env` de sleutels droeg. Productie
vraagt nu `RLS_DOEL=productie` **én** `RLS_TEST_ALLOW_PROD=1`, en een
service-role-sleutel zonder doel faalt luid. **Die twee komen alleen uit de
procesomgeving** (QS8-703): zet `.env` het slot, dan maakt `src/lib/test-env.ts`
elke test rood, en het psql-pad weigert elke host die niet lokaal is. Uitleg en
de ijking in
`docs/decisions/2026-11-18-productie-is-nooit-een-stille-standaard-voor-de-rls-suite.md`.

⚠️ **Een controle zonder database is niet groen maar *ongemeten*.** De poort houdt
die twee uit elkaar en faalt op allebei. `functies:controle` en
`register:controle` printen "OVERGESLAGEN" en geven daarna exitcode 0; wie alleen
naar de exitcode kijkt, telt ze als bewijs.

⚠️ **De rls-groep is niet alleen database.** Een deel van de tests in `tests/rls/` heeft geen stack nodig, en de poort draait
die sinds 16-12-2026 (QS8-918) apart in de stap `RLS zonder stack`, met een schone omgeving zonder sleutels en zonder doel. Een
bronlezend bestand in die map is dus niet meer "ongemeten" en kan een PR niet stil rood laten gaan in CI. Uitleg, meting en
ijking in `docs/decisions/2026-12-16-de-poort-draait-de-database-vrije-rls-tests.md`.

⚠️ **Maar "geen database" moet dan wel waar zijn.** Sinds 04-09-2026 (QS8-268)
deelt `scripts/psql.mjs` een mislukte verbinding in vier: er is geen server, de
database bestaat niet, de gebruiker wordt geweigerd, of het is iets anders.
Alleen de eerste twee heten **OVERGESLAGEN**; een geweigerde gebruiker is een
kapotte instelling en dus **rood**, want de database ligt er gewoon. Zes scripts
zeiden jarenlang "start de lokale stack" terwijl die draaide, en de poort telde
er daardoor negen ongemeten waar er vier hoorden.

⚠️ **En dat gold niet voor de RLS-suite, tot 04-09-2026 (QS8-270).** Drie
testbestanden stonden op de verkeerde poort, sloegen zichzelf stil over en gaven
exitcode 0 — dertig tests weg, poort groen. `stackBeschikbaarOfFaal()` in
`tests/rls/psql-stack.ts` **werpt** nu zodra `RLS_DOEL` gezet is: zwijgen mag
alleen als niemand beweerde te meten. Uitleg in
`docs/decisions/2026-09-04-een-suite-die-zegt-te-meten.md`.

⚠️ **Een controle die `psql` aanroept, bouwt zijn eigen aanroep niet.** Dat is
zesmaal dezelfde vergeten vlag geweest. `psqlArgumenten()` is de enige weg; een
uitzondering hoort in het register in `tests/scripts/psql-verbinding.test.ts`,
mét reden. Uitleg in
`docs/decisions/2026-09-04-geen-database-was-de-verkeerde-reden.md`.

⚠️⚠️ **En dat geldt sinds 10-09-2026 ook voor de testboom** (QS8-414). Dat
register keek alleen in `scripts/`; de tests roepen `psql` óók aan. 📏 Toen de
controle er kwam meldde hij er **vijf**, waarvan drie een woordelijke kopie van
`psqlMetInvoer()` — de vorm van QS8-270 nog een keer. Een handmatige `grep` had
er één gevonden: vier van de vijf schrijven `execFileSync(` en `'psql'` op
verschillende regels. **Een regel die je met de hand handhaaft, handhaaf je op
de vorm die je toevallig intypt.**

De regel is niet *"gebruik `psqlArgumenten()`"* maar *"bouw je eigen aanroep
niet"*. De twee bomen mogen een eigen standaard hebben — `scripts/` zet `-h`/`-p`
in de argumenten, `tests/` haalt ze uit `PSQL_OMGEVING` — zolang ze er elk maar
één hebben. In `tests/` is dat `psqlBasisArgumenten()` uit
`tests/rls/psql-stack.ts`. Uitleg in
`docs/decisions/2026-09-10-het-register-keek-de-andere-kant-op.md`.

⚠️ **Een nieuwe migratie begint met `npm run migratie:nieuw -- "naam"`.** Die
kijkt naar élke branch die de remote kent en niet alleen naar je eigen map, en hij
**fetcht zelf** (sinds 01-09-2026, QS8-247). Migratienummers zijn vier keer
gebotst, de vierde keer mét de tool: `refs/remotes/origin` is zo oud als je laatste
fetch. **Een gereedschap dat bestaat om een botsing te voorkomen, mag zijn
juistheid niet laten afhangen van een handeling die het zelf niet doet** — dan is
de waarschuwing een disclaimer en verplaats je het probleem naar de lezer.

⚠️⚠️ **Wat die branches bepalen is sinds 08-09-2026 de wáárschuwing en niet het
nummer** (QS8-365). Het nummer sluit aan op je eigen map; deed het dat niet, dan
staat er een gat, en CI ziet de branch die dat gat vult niet — `actions/checkout@v4`
haalt één branch op. 📏 Drie keer op één dag gaf de tool een nummer dat CI
weigerde, en drie keer is dat met de hand teruggezet. **Het gat is erger dan de
botsing:** een gat is onverwerkt (CI meteen rood, de map bouwt het schema niet op),
een botsing is verwerkt — wie als tweede merget, hernummert. Uitleg in
`docs/decisions/2026-09-08-het-gat-is-erger-dan-de-botsing.md`.

Er komen drie signalen uit, en ze vragen om verschillende handelingen: het nummer,
de branches die datzelfde nummer dragen (een afspraak, geen fout), en — apart, want
dit is de énige echte fout — dat `origin/main` vóórloopt en je moet pullen.

De grens loopt tussen twee soorten scripts, en die is er een om aan te houden:

| Soort | Fetcht | Waarom |
|---|---|---|
| **Deelt een nummer uit** — `migratie:nieuw`, `migratie:hernummer` | ja | een verouderd beeld is hier een verkeerd antwoord |
| **Controleert** — `migraties:controle` | nee | draait in de poort en in CI, waar een netwerkaanroep de uitslag afhankelijk maakt van bereikbaarheid — en CI draait toch al op een verse checkout |

Mislukt de fetch, dan telt het script dóór — zonder netwerk moet je een migratie
kunnen beginnen — maar noemt hij hoe oud het beeld is. **Het verschil tussen "van
net" en "van eergisteren" ís het risico**; één tekst voor beide gevallen leest als
een disclaimer, en die leer je overslaan.

⚠️⚠️ **En dat geldt sinds 12-09-2026 ook voor de controlerende kant — een
branchmelding is pas een bevinding ná een verse `git fetch --all`** (QS8-435).
`migraties:controle` fetcht niet en blijft dat niet doen, maar hij noemt vanaf nu
bij elke **branch**bevinding hoe oud zijn beeld is: vers, ouder dan vijf minuten,
of nooit gefetcht sinds de kloon — drie gevallen, drie teksten. Voor een gat of
een duplicaat in je eigen map zegt hij er niets over, want die leest hij van
schijf.

📏 De aanleiding is dat de vaste zin die er stond — *dit beeld is zo oud als je
laatste `git fetch`* — precies niets deed: hij stond er ook bij een ref van tien
seconden oud. Op 11-09-2026 belandde een branchbevinding daardoor op het issue van
iemand anders terwijl hij al een uur onwaar was; de branch was om 15:03 UTC
hernummerd en de melding is om 16:13 UTC geschreven, met alleen
`git fetch origin main` gedraaid. **Voor je eigen nummer maakt een oud beeld niet
uit — dat sluit aan op je eigen map — maar voor wat je over het werk van een ander
beweert wel.** Uitleg in
`docs/decisions/2026-09-12-de-waarschuwing-die-er-altijd-stond.md`.

⚠️⚠️ **En dragen twee PR's toch hetzelfde nummer: wie als tweede merget,
hernummert.** Dat is sinds QS8-318 een regel en geen gewoonte. Het venster tussen
de laatste groene CI en de merge is er per definitie — het nummer wás vrij toen
het uitgedeeld werd — en het wordt breder naarmate er meer parallel gewerkt
wordt. 📏 Op 07-09-2026 landden er zo twee migraties `0182` op `main`, acht
seconden na elkaar.

Wat je daarvoor terugkrijgt is een melding en geen verhindering: `main` wordt
rood zodra de tweede landt. Controleer dus vlak vóór het mergen opnieuw of jouw
nummer nog vrij is, en hernummer erna als je te laat was. `migratie:hernummer`
neemt de verwijzingen mee; de kale die hij niet aanraakt print hij, en die lees
je stuk voor stuk — een blinde `sed` heeft daar al eens de dossierrij van een
ánder issue mee overschreven.

⚠️⚠️ **Na élke merge: `npm run hoofdrun:stand`.** Het venster van QS8-318 geldt
niet alleen voor migratienummers — het geldt voor álles wat een eigenschap van
het gehéél toetst. 📏 Op 09-09-2026 landden twee PR's twee minuten na elkaar: de
ene voegde een kale `await` toe, de andere liet de grendel juist die vorm
herkennen. Allebei terecht groen, samen rood, en `main` stond vijfentwintig
minuten rood.

Detectie was er al en was gratis — CI meldde het om 11:51. Wat ontbrak was dat
iemand keek. **Rood op `main` is werk nu, en het is van wie als laatste merde**,
dezelfde afspraak als bij een migratienummer. Draait de run nog, dan ben je niet
klaar: het commando zegt dat, en je draait hem zo nog eens.

⚠️ Wat dit *niet* is: preventie. Vóór het mergen nog eens verifiëren versmalt het
venster maar sluit het niet — op dit geval had het verloren, want er zat één
minuut tussen de twee merges. De enige echte grendel is GitHub's *"Require
branches to be up to date"*, en die is een dashboardinstelling met serialisatie
als prijs; de afweging staat in
`docs/decisions/2026-09-09-twee-groene-prs-samen-rood.md`.

⚠️ **Een run op `main` wordt nooit afgebroken**, en dat is de andere helft van
diezelfde reparatie. `cancel-in-progress` geldt op elke branch behalve `main`:
daar is elke commit een toestand die uitgerold wordt, en een afgebroken run laat
die zonder uitslag achter — niet groen, niet rood, er niet. `hoofdrun:controle`
bewaakt dat. Uitleg in `docs/decisions/2026-09-07-de-uitslag-die-er-niet-was.md`.

⚠️ Beide kanten staan onder test in `tests/scripts/migratie-fetch.test.ts`, met
een echte remote op schijf — niet met een zelfgevoerd object, want dan is "klopt
dat object" niet te stellen. Vraag 3 in zijn zuiverste vorm.

⚠️⚠️ **Een register in een functielichaam botst op precies dezelfde manier, en
git ziet dáár geen conflict.** Twee migraties die allebei
`create or replace function public.f()` doen staan in verschillende bestanden, dus
de merge is schoon; de hoogste nummer wint en het register van de ander verdwijnt
zonder een woord. 📏 Op 08-09-2026 verloor `sleutelzetters()` zo bijna drie
sleutels (QS8-358). **Breid je een register uit, ververs dan eerst je beeld van
`main` en kopieer het lichaam van dáár** — en `registerdrift:controle` wordt rood
zodra een herdefinitie een rij laat vallen die er niet bewust uit gehaald is.

Het register blijft met opzet in het functielichaam en verhuist niet naar een
tabel: daar zou het uitbreiden een `insert` worden en dus conflictvrij, maar een
register in een tabel is niet meer in één blik naast de code te lezen, vraagt RLS
en een grant, en kan léég raken zonder dat iemand het merkt. `sleutelzetters()`
faalt vandaag dicht — een onbekende sleutel wordt gemeld — en dat is de
eigenschap die het zwaarst weegt.

## Beslisbevoegdheid — vastgelegd 22-08-2026

**Claude beslist zelf en werkt af.** Er zijn precies twee redenen om te stoppen
en te vragen:

1. **De keuze bepaalt wat er tegen een mens beloofd of in rekening gebracht
   wordt.**
2. **De handeling is onomkeerbaar vernietigend.**

In élk ander geval: kies de conservatiefste optie die het werk áf maakt, bouw
door, en zet de aanname zichtbaar in het issue én in het beslisdocument.
Niet wachten, niet vragen, niet halverwege stoppen.

### Wat die twee hier betekenen

Zonder vertaling is grens 1 leeg — er zijn nog geen betalende klanten, en dan
staat er in de praktijk "vraag nooit iets". Dit is de vertaling:

**Grens 1 — beloofd of in rekening gebracht.**
- Een **commitment device**: alles wat een gebruiker te horen krijgt als een
  consequentie die hij draagt — inzet, verlies, een straf die verschuldigd
  wordt. Dat is hier het contract. Domeinregel 5 staat er niet voor niets.
- Iets dat **Quinten geld kost** of hem extern vastlegt: een betaalde tier, een
  tweede Supabase-project, een betaalde API, een domein, een developer-account.
- Een **eerste uitgaande stroom naar echte mensen** die niet meer terug te nemen
  is: een e-mail of pushmelding naar de hele gebruikersgroep.

**Grens 2 — onomkeerbaar vernietigend.**
- Gegevens of geschiedenis weggooien die niet terug te halen is: `drop`,
  `truncate`, een `delete` zonder filter, een migratie zonder rollback-pad op
  een **gevulde** tabel, gebruikers in bulk verwijderen.
- `git push --force` over werk dat niet van jou is.
- Een sleutel roteren of intrekken waarmee je jezelf of Quinten buitensluit.

Een migratie die kolommen **toevoegt** aan een lege tabel valt hier niet onder.
Rollback in de kop, doorgaan.

### Wat gewoon verboden blijft — dat is iets anders dan vragen

Harde regels, geen vragen:
- Geen tijd- of weekberekening buiten `shared/time` (correctheidsregel 7).
- Geen Vercel-specifieke API of package.
- Geen `REPLICA IDENTITY FULL` op een tabel in de realtime-publicatie.
- Geen nieuw type systeembericht zonder migratie.

En deze zijn van gate naar afweging gegaan — je beslist ze zelf, maar je
verantwoordt ze in het beslisdocument: een dependency toevoegen, het datamodel
van een bestaande tabel wijzigen, auth-/RLS-/goedkeuringslogica aanpassen, een
migratie op het echte project draaien, meer dan 15 bestanden aanraken.
