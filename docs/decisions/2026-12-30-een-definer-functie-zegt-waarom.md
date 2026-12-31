# Een definer-functie zegt waarom

**Datum:** 30-12-2026
**Issue:** QS8-181 (besluit Quinten 30-12-2026, meerkeuze via Orchestrator B, optie A; sessie B229)
**Status:** gebouwd. Geen migratie en geen zichtbare wijziging.
**Raakt:** `scripts/definerkeuze-controle.mjs`, `tests/scripts/definerkeuze-controle.test.ts`, `package.json`
**Verwant:** `scripts/adviseur-controle.mjs` (de ratel op `authenticated`), `scripts/definers-controle.mjs` (het lees- en schrijfregister), `definer_bewaking()` (0106)

## 1. De vraag

QS8-181 stelt sinds 15-08-2026 een ontwerpvraag die geen enkele controle stelde:
**wat is de standaard voor een nieuwe functie, en wie toetst die keuze?** In de
praktijk was de standaard `SECURITY DEFINER`, en dat was nergens opgeschreven.

📏 Gemeten op productie op 30-12-2026, alleen met `select` (productie en `main` op 0451):

| | aantal |
| -- | -- |
| functies in `public` | 558 |
| daarvan `SECURITY DEFINER` | **418** (75%) |
| waarvan triggerfuncties | 130 |
| definer en uitvoerbaar voor `authenticated` | 166 (gelijk aan het plafond in `adviseur-controle.mjs`) |
| definer en uitvoerbaar voor `anon` | 3 (geregistreerd) |
| definer zonder `set search_path` | 0 |
| rijen uit `definer_bewaking()` | 0 |

De grendels die er al waren, toetsen allemaal een **eigenschap** van zo'n functie:
het `search_path`, de grant aan `anon` en `authenticated`, en of hij in een kerntabel
leest of schrijft. Geen ervan toetst of de **keuze** voor definer gemaakt is.

## 2. Het besluit

**DEFINER mag, maar alleen met een opgeschreven reden.** Elk statement in een
nieuwe migratie dat een functie of procedure definer maakt, in welk schema ook,
heeft in het aaneengesloten `--`-blok direct erboven een regel

```sql
-- definer: leest-met-poort — alleen de rijen van de aanroeper, toets op auth.uid()
```

"Definer maken" betekent hier drie dingen: `create [or replace] function|procedure
… security definer`, `alter function|procedure|routine … security definer`, en een
definer-routine hernoemen (`alter … rename to`). Een nieuwe migratie is elk bestand
dat ná `0452_een_zin_terug_is_te_melden.sql` sorteert, dus ook een deelmigratie
`0452a_…`. ⚠️ De grens was eerst 0451. Migratie 0452 (QS8-1073) landde op `main`
terwijl deze controle in review was, met drie definer-functies zonder reden, en een
geplaatste migratie bewerk je niet, ook niet in haar commentaar. De grens is daarom
de laatste migratie op `main` op het moment dat deze controle landt.

De reden komt uit een vaste lijst:

| reden | wanneer |
| -- | -- |
| `rls-recursie` | een RLS-hulpfunctie die onder invoker zichzelf via een policy zou aanroepen (`is_group_member()`) |
| `leest-met-poort` | leest rijen die de aanroeper zelf niet mag lezen, achter een eigen toets in de functie |
| `schrijft-met-poort` | schrijft wat de aanroeper zelf niet mag schrijven, achter een eigen toets in de functie |
| `systeem` | draait namens het systeem (geplande taak of `service_role`) en is niet voor een client |
| `trigger` | een triggerfunctie die een tabel raakt waar de schrijvende rol geen recht op heeft |

Een statement zonder die regel, of met een reden die niet in de lijst staat, maakt
`npm run definerkeuze:controle` rood. Dat gebeurt ook bij een `create function` die
niet te ontleden is (dat faalt dicht), en bij een tekstliteral die
`create … function … security definer` in één stuk draagt (dynamische SQL). De
melding noemt ook de andere uitweg: `security invoker`, als de routine de rechten
niet nodig heeft.

⚠️ **De lijst is smal bedoeld.** Een zesde reden is een besluit en geen bijvangst.
Past een nieuwe functie in geen van de vijf, dan is dat precies het moment om te
vragen of hij definer moet zijn.

## 3. De bestaande voorraad: een ratel en een vingerafdruk

Wat tot en met 0452 staat, heeft geen reden en kan die niet krijgen: een migratie
verander je achteraf niet. Het aantal definer-functies in `public` zonder reden staat
daarom als `RATEL`, en dat getal mag alleen dalen. 📏 Op 0451, gelijk aan productie:
418. Met 0452 erbij (gemeten op de map, nog niet op productie): **419**; precies één
nieuwe functie, `meld_zin_terug(uuid, text, text)`, en de andere twee definer-functies
in 0452 zijn herdefinities. Het daalt door een
`drop function`, door `alter function … security invoker`, door een
`create or replace` zonder `security definer`, of door een herdefinitie mét reden.
De ratel werkt in twee richtingen, net als `regel15:controle` en `levend:controle`:
erboven is rood, en eronder zonder dat `RATEL` meezakt is ook rood.

`VOORRAAD_HASH` is een sha256 over naam en inhoud (met LF-regeleinden) van elke
migratie tot en met 0452. Wordt er een oude migratie bewerkt, of komt er een bestand
tussen, dan is de controle rood. ⚠️ **Een bewuste wijziging aan een oude migratie
vraagt dus ook dat getal bij te werken, met de reden erbij.** Zonder deze grendel
was het bewerken van een oude migratie een achterdeur: daar geldt geen reden-eis, en
de ratel kon worden gecompenseerd met een drop.

## 4. Hoe hij leest: een eigen lexer, statements en geen tekst

De controle speelt de map af: `create`, `drop` (met en zonder handtekening, ook in
een lijst) en `alter` (beveiliging en hernoeming), voor `function`, `procedure` en
`routine`. Bestanden gaan op naamvolgorde, statements binnen een bestand op
tekstvolgorde.

⚠️ **Hij gebruikt niet de gedeelde SQL-knip, en dat is gemeten.** De eerste versie
matchte reguliere expressies op de ruwe tekst en knipte met
`scripts/zonder-sql-commentaar.mjs`. De security-review van 30-12-2026 liet zeven
vormen groen doorkomen (§5). Twee daarvan zitten in de gedeelde knip zelf: hij kent
geen `"…"`-namen en geen `E'…'`-tekst, zodat `select 1 as "/*";` de rest van het
bestand tot commentaar maakt. Deze controle heeft daarom een eigen lexer die de
Postgres-scanner volgt voor de vormen die in de toetsen staan: `'…'`, `E'…'` met `\`, `"…"`,
`$tag$…$tag$`, en geneste blokken. Daarna werkt hij op statements (gesplitst op `;`
buiten literals), niet op tekst. Het gat in de gedeelde knip zelf staat als eigen rij
in `docs/ENGINEER-REVIEW.md`, want de andere gebruikers hebben het ook.

📏 **Geijkt tegen productie op 30-12-2026.** Het afgespeelde eindbeeld gaf 418
definer-functies van de 558 in `public`. De lijst is per naam en handtekening in de
database zelf vergeleken met `pg_proc` (`proname` plus `oidvectortypes(proargtypes)`),
met alleen een `select` op een meegegeven array. Uitkomst: **nul verschillen, in
beide richtingen.** Na de omzetting naar de lexer is de lijst opnieuw gemaakt en
is hij regel voor regel gelijk aan de geijkte lijst.

## 5. Wat de security-review vond, en wat ermee gebeurd is

De security-reviewer draaide direct (onwrikbare regel 19) en oordeelde over de
eerste versie **blokkerend**. Elke bevinding is zelf nagespeeld en staat nu als toets
in `tests/scripts/definerkeuze-controle.test.ts`, in het blok "wat de
security-review vond":

| # | vorm die groen doorkwam | nu |
| -- | -- | -- |
| 1 | `alter function … security definer`, plus een oude functie opruimen zodat de ratel gelijk bleef | rood: een `alter` die definer maakt vraagt een reden |
| 2 | `default ')'` brak het einde van de parameterlijst, en de functie telde als invoker | rood: haakjes in tekst zijn eigen lexemen |
| 3 | commentaar tussen `create` en `function`, of vóór het haakje | rood |
| 4 | namen buiten `\w`: `"f-x"`, `één`, `f$x` | rood |
| 5 | `"/*"` en `E'\'/*'` lieten de knip de rest als commentaar lezen | rood; het gat in de gedeelde knip staat als ER-rij |
| 6 | `create procedure`, `alter procedure`, `alter routine` | rood |
| 7 | een deelmigratie op het grensnummer (`0451a`, nu `0452a`), en het bewerken van een oude migratie | rood: naamvolgorde en de vingerafdruk |
| 8 | definer-functies buiten `public` | rood: de reden geldt in elk schema; de ratel telt `public` |
| 9 | een reden in een tekst, boven een ander statement, of twee statements op één regel | rood |
| 10 | dynamische SQL | rood als de tekst `create … function … security definer` in één stuk draagt; aan elkaar geplakt niet (§7) |
| 11 | een oude definer-functie hernoemen | rood |
| 12 | de ijking vergeleek alleen het aantal | dat was niet zo: de vergelijking per naam en handtekening staat in §4 |

Tijdens het ombouwen kwam er nog een fout boven die de review niet noemde: een
`drop function f` of `alter function f security definer` **zonder** handtekening
raakte niets, omdat het voorvoegsel zijn haakje hield. Ook dat faalde open, en ook
dat staat nu als toets.

### De tweede ronde

De security-reviewer draaide opnieuw op de versie met de lexer en oordeelde weer
**blokkerend**. Er kwamen nog vijf vormen groen door, allemaal nagespeeld:

| # | vorm | waarom | nu |
| -- | -- | -- | -- |
| K1 | een losse `\r` | Postgres beëindigt daar een `--`-commentaar, de lexer niet | elke `\r` wordt een regeleinde |
| K2 | `€$$`, `$€$…$€$`, een dollar-tag van 70 tekens | de lexer kende de tekenklassen van de Postgres-scanner niet (elke byte vanaf 0x80 is een identifier-teken) en kapte tags af | de tekenklassen van `scan.l`, geen lengtegrens |
| K3 | `alter … security definer` op een doel met een andere typespelling (`float` tegen `double precision`), via `search_path`, of na een `execute` | de keuring hing aan het afgespeelde beeld | de grove regel hieronder |
| K4 | `returns table(security invoker) … security definer` | de eerste `security` won | alleen haakjesdiepte 0, en `definer` wint |
| K5 | `security /**/ definer` of een escape in dynamische SQL | het patroon eiste letterlijke witruimte | de grove regel hieronder |
| M1 | `set standard_conforming_strings = off` | dan leest Postgres `\'` anders | rood |
| M2 | `set schema` en daarna hernoemen | `set schema` werd niet afgespeeld | afgespeeld, en een verhuizing van een definer-routine vraagt een reden |
| L1 | `select 1; -- definer: systeem` op de regel vóór de create | de reden stond achter een ander statement | de reden moet op een eigen regel staan |
| L2 | `alter function … owner to` op een definer-functie | de rechten waaronder hij draait veranderen | vraagt een reden |

**De grove regel.** Vier van die vormen waren varianten van "het afgespeelde beeld
klopt niet", en daar valt patroon na patroon tegen te schrijven. In plaats daarvan
vraagt nu **elk statement in een nieuwe migratie dat het woord `definer` ergens
buiten commentaar noemt** een reden: als woord, als gequote naam of in een tekst.
Dat hangt niet van het beeld af. Het faalt dicht: een invoker-functie met
`'definer'` in een foutmelding vraagt ook een reden. Dat is een prijs die bij een
grendel op de RLS-verdediging past. Daarnaast is elke literal of elk commentaar dat
niet sluit rood, en ook een hernoeming of verhuizing van iets dat niet in het beeld
staat.

📏 Na de tweede ronde is het eindbeeld opnieuw regel voor regel gelijk aan de tegen
productie geijkte lijst van 418.

### De derde ronde

De derde review speelde elk geval ook af op een echte Postgres 16 met
`psql -v ON_ERROR_STOP=1 -f`, de route waarmee productie migraties krijgt, en las
daarna `pg_proc.prosecdef`. Oordeel weer **blokkerend**, met een duidelijke grens:
drie vormen zijn met een patroon te dichten en moesten vóór de merge dicht, de rest
hoort bij de catalogus.

| # | vorm | nu |
| -- | -- | -- |
| K1 | `E'a'`, een regeleinde, `'\' -- '; create function … security definer …; --'`: Postgres plakt doorlopende tekst aan elkaar en houdt het tweede stuk in de E-stand (`xqs`/`quotecontinue` in `scan.l`), de lexer zag commentaar | de lexer volgt de doorloop: witruimte en `--`-commentaar met minstens één regeleinde, daarna `'`, in dezelfde stand |
| K2 | `set "standard_conforming_strings" = off` en `set_config('standard_conforming_strings', …)` | de tekststand wordt in elk lexeem gezocht, ook in een naam of tekst |
| K3 | psql-metacommando's: `\set k defi ner` met `security :k`, `\gexec`, `\ir` naar een bestand buiten de map, en `\!` | elke `\` buiten een tekst of naam is rood; 📏 geen enkele bestaande migratie gebruikt er een |

De vier routes zonder het woord (dynamische SQL met een escape binnen het woord,
een aggregaat op een bestaande definer-functie, een extensie in `public` en een view
zonder `security_invoker`) staan met het voorstel voor een catalogustoets als ER-rij
van 30-12-2026 in `docs/ENGINEER-REVIEW.md`. 📏 De gevallenbestanden van de reviewer
zijn daarna door de controle gehaald: K1 tot en met K3 rood, de vier routes zonder
het woord groen, precies zoals die rij zegt.

### De vierde ronde

Een verificatieronde bevestigde dat K1 tot en met K3 dicht zijn, ook op Postgres
(`psql -v ON_ERROR_STOP=1 -1 -f`), en dat de doorloop zelf geen nieuw gat opent. Ze
vond wel drie nieuwe vormen in dezelfde klasse: een statische
`create function … security definer` die de lexer als commentaar las.

| # | vorm | nu |
| -- | -- | -- |
| N1 | `set_config('standard_conforming' \|\| '_strings', 'off', false)` en daarna `'\' -- '; create …` | een gewone `'…'`-tekst met `\'` erin is rood, hoe de stand ook omgezet is; 📏 geen enkele bestaande migratie heeft er een |
| N2 | hetzelfde via `execute` in een `do`-blok | idem |
| N3 | `set client_encoding = 'SJIS'` of `set names 'SJIS'`, waarna `0x95 0x5C` één teken is | de bestanden worden strikt als UTF-8 gelezen (een `\` als tweede byte is nooit geldig), en `client_encoding` en `set names` zijn rood |

## 6. IJking

Elke grendel is apart gebroken, en steeds viel de toets om die die grendel draagt:

| mutatie | wat omviel |
| -- | -- |
| `"…"` niet als naam lezen | bevinding 5 |
| `E'…'` zonder backslash-escape | bevinding 5 |
| blokcommentaar als code lezen | bevinding 3, en de echte map |
| `alter … security definer` niet melden | bevindingen 1, 1b, 1c, 1d en 6 |
| hernoemen niet melden | bevinding 11 |
| `procedure` niet herkennen | bevinding 6 |
| `alter`/`drop` alleen voor `function` | bevinding 6 |
| dynamische SQL niet melden | bevinding 10 |
| het `--`-blok niet aaneengesloten eisen | "gescheiden door een lege regel of code" |
| nieuw op nummer in plaats van op naam | bevinding 7 |
| vingerafdruk zonder inhoud | de vingerafdruktoets, en de echte map |
| een onleesbare create niet melden | "faalt dicht" |
| commentaar binnen een statement meetellen als kop | "commentaar binnen het statement" |
| de grove `definer`-regel uit | K3, K5, bevinding 10 en "definer in het lichaam" |
| alleen `\r\n` als regeleinde | K1 |
| identifier-tekens volgens Unicode in plaats van `scan.l` | "de lexer leest € als identifier-teken" |
| dollar-tags afkappen op 64 tekens | "dollar-tags van elke lengte" |
| een literal die niet sluit niet melden | "een literal die niet sluit" |
| `standard_conforming_strings` niet melden | M1 |
| de reden niet op een eigen regel eisen | L1 |
| `security` op elke diepte lezen | "diepte 0" |
| invoker laten winnen van definer | "definer wint" |
| `set schema` niet afspelen | "het beeld speelt set schema af" |
| een onbekend doel van een hernoeming niet melden | "faalt dicht" |
| een eigenaarswissel niet melden | L2 |
| geen doorlopende tekst | K1, beide toetsen |
| doorloop zonder regeleinde toestaan | "niet zonder regeleinde" |
| een blokcommentaar tussen de stukken toestaan | "of over een blokcommentaar" |
| de tekststand alleen als woord zoeken | K2 |
| metacommando's niet melden | K3 |
| elke `\` melden, ook in tekst | "een backslash in een tekst of naam is geen metacommando" |
| een gewone tekst met `\'` toestaan | N1 en N2 |
| `set names` toestaan | N3 |
| `client_encoding` uit de tekststand halen | N3 |
| ongeldige UTF-8 niet melden | N3, het bestand |

⚠️ **Vier mutaties bleven eerst groen**: de tekenklassen, de taglengte, de diepte en
`set schema`. De grove regel ving hun gevallen al af, dus de laag eronder stond
onbewaakt. Daarom heeft elke laag nu een toets die hem rechtstreeks voedt (het blok
"elke laag los").

Met tijdelijke migraties in de map is de controle zelf gedraaid:

- 0452 met `create /* x */ function public.ijk(p text default ')') … security definer`: rood, exitcode 1.
- Dezelfde functie met `-- definer: leest-met-poort`: groen (419 definer, 418 zonder reden).
- 0452 met een hernoeming van een oude definer-functie: rood.
- Een regel toegevoegd aan een oude migratie: rood op de vingerafdruk.

Daarna is alles weer weggehaald.

## 7. Wat deze controle niet doet

- **Of de reden wáár is, toetst hij niet.** Dat is een oordeel en geen patroon. Het
  blijft werk voor de security-reviewer, die bij een nieuwe definer-functie toch al
  verplicht is (onwrikbare regel 19). De controle zorgt alleen dat het oordeel
  geveld en opgeschreven wordt.
- **Routes zonder het woord `definer` in één stuk** ziet hij niet: dynamische SQL met
  een escape binnen het woord of in stukken geknipt, `decode()`, `chr()`, een
  aggregaat op een bestaande definer-functie, een extensie in `public`, en een view
  zonder `security_invoker`. Dat is met patronen niet te vangen. Sinds QS8-1096
  vangt `definercatalogus:controle` ze na het afspelen; zie §8.
- **Hij sluit QS8-181 niet.** De architectuurvraag of driekwart van het schema
  definer hoort te zijn, blijft een gesprek voor de engineer-review (besluit Quinten
  10-12-2026, V20 = a, en opnieuw 30-12-2026).

## 8. De catalogustoets na het afspelen (QS8-1096)

Besluit Quinten 30-12-2026, via MC bij Orchestrator B: nu bouwen. `npm run
definercatalogus:controle` (`scripts/definercatalogus-controle.mjs`) speelt de
migraties af op een eigen lege database, `goalbuddies_catalogus`, met dezelfde
opbouw als `idempotent:controle`. Daarna legt hij de catalogus naast het beeld dat
deze controle uit de tekst afspeelt.

| Grendel | Rood als |
| -- | -- |
| definer, tweezijdig | een routine met `prosecdef` niet in het tekstbeeld als definer staat, of andersom |
| aggregaat | een `pg_aggregate` een definer-functie als trans-, final-, combine-, (de)serial- of moving-functie heeft |
| extensie | een extensie in `public` staat, of een object van een extensie in `public` |
| dubbel | een sleutel meer dan eens voorkomt, in de catalogus of in het tekstbeeld |
| view | een view of materialized view vanaf `FirstNormalObjectId` (oid 16384) als eigenaar leest en niet in `VIEWS_ALS_EIGENAAR` staat, of een andere definitie heeft dan het register, of een registerrij geen view meer heeft die als eigenaar leest |
| rule | er een eigen rule staat die niet de `_RETURN` van een view is |
| schaduwtype | een eigen type de naam (of de getoonde naam) van een type in `pg_catalog` draagt |
| overerving | er een rij in `pg_inherits` staat met een eigen tabel als ouder of kind |
| eigenaar | een eigen relatie, routine, type of schema een andere eigenaar heeft dan `postgres` |
| opbouw | de opbouw omvalt, of exitcode 0 geeft zonder slotregel |

**Het tekstbeeld is de voorraad plus de sleutels.** De definers tot en met
`LAATSTE_ZONDER_REDEN` (419) en elke definer met een `-- definer:`-reden komen uit
`speelAf()`; deze controle telt ze niet opnieuw. De ratel blijft bij
`definerkeuze:controle`. De twee definers van de steiger (`supabase/shim`) haalt hij
met dezelfde lexer uit dat bestand, niet uit een lijst.

📏 **Gemeten op 30-12-2026, map tot en met 0452:** 421 definer-routines in de
catalogus, 419 in het tekstbeeld, plus de 2 van de steiger. Nul aggregaten op een
definer, nul extensies in `public`, en drie views die als eigenaar lezen
(`group_visible_streaks`, `mijn_profiel`, `mijn_doelvelden`). Die drie staan met
reden in het register en dragen alle drie `security_barrier`.

📏 **IJking, elk geval met een tijdelijke migratie 0453 op een echte Postgres 16.**
In alle zes was `definerkeuze:controle` groen en deze controle rood, op precies de
bedoelde grendel:

1. `execute 'create function … security d' || 'efiner …'`: definer in de database
   die de tekst niet ziet.
2. Dezelfde functie met `E'… d\145finer …'`: idem.
3. `create aggregate … (sfunc = <definer met reden>)`: alleen de aggregaatgrendel.
4. `create extension citext schema public`: de extensiegrendel, per object.
5. `create view … as select 1`: de viewgrendel.
6. Een definer achter `savepoint` en `rollback to savepoint`: definer in de tekst
   die de database niet heeft.

Een view met `security_invoker = true` bleef groen. Met de hand in de code: een
registerrij hernoemd gaf beide viewmeldingen, en de steiger weglaten gaf de twee
shimfuncties als definer die de tekst niet ziet. In
`tests/scripts/definercatalogus-controle.test.ts` is elke grendel apart weggehaald,
en telkens viel precies de toets van die grendel om. Ook de naad tussen
`format_type()` en `sleutel()` staat daar onder toets.

### De security-review (30-12-2026)

De eerste versie was te omzeilen, en de review toonde dat end-to-end aan. 📏 Elk van
deze vier las daarna als `authenticated` de privé `points_ledger`-rij (met de −1) van
een ander, terwijl `definerkeuze:controle` en deze controle allebei groen stonden:

- **K1, een tab in een naam.** `"shares_group_with_user<TAB>uuid"()` werd met de
  uitvoer `soort<TAB>wat` gelezen als `shares_group_with_user(uuid)`, en een `Set`
  maakte van twee gelijke sleutels er één. Nu komt de uitvoer als JSON, en een sleutel
  die twee keer voorkomt is rood.
- **K2, een eigen type `public.uuid`.** `public.` eraf halen maakte van
  `is_group_member(public.uuid)` de sleutel van de bestaande `is_group_member(uuid)`.
  De multiset vangt dat, en de soort `schaduwtype` meldt het type zelf.
- **K3, een view in `information_schema` of aan een extensie gehangen.** Beide vielen
  buiten de viewtoets. Nu telt elke relatie vanaf oid 16384, zonder uitzondering voor
  extensieleden; vandaag kost dat niets, want `pgcrypto` heeft geen views.
- **K4, een rule op een tabel.** Een rule voert zijn acties uit met de rechten van de
  eigenaar van de tabel. Er staan er vandaag nul.
- **M2, een view op naam.** `create or replace view public.mijn_profiel …` met een
  andere `where` bleef groen. Het register draagt nu de md5 van `pg_get_viewdef()`.
- **M3, de naad tussen vraag en lezer** stond niet onder toets.
  `tests/rls/definercatalogus-vraag.test.ts` zet elke route als echt object in de
  database, in een transactie die teruggedraaid wordt, en haalt de echte uitvoer door
  `ontleed()` en `vergelijk()`. Een route telt tegen een nulmeting, want andere
  RLS-toetsen laten een definer achter in het schema `testhulp`.

📏 Elk van K1–K4 en M2 is daarna opnieuw nagespeeld met een tijdelijke migratie, en
elk werd rood op de eigen grendel. De zes gevallen hierboven ook.

**Ronde 2** vond nog vier paden. Ook die lazen de privé punten van een ander, en ook
dan stonden beide controles groen:

- **R1, een rule die in de catalogus tot `_RETURN` hernoemd is.** Dat lukte met
  `update pg_catalog.pg_rewrite`. Nu is `_RETURN` alleen vrij in de vorm van een view
  (`ev_type = '1'` op een view).
- **R2, een rule op een tabel uit `initdb`** (`information_schema.sql_features`). Nu
  telt de oid van de rule en niet die van de tabel.
- **R4, overerving.** `alter table points_ledger inherit <ouder>`: wie de ouder leest,
  krijgt de rijen van het kind onder de policies van de ouder. Nu is elke rij in
  `pg_inherits` rood. 📏 Vandaag nul, lokaal en op productie.
- **Laag: een schaduwtype onder de getoonde naam** (`public."integer"` tegen `int4`).
  Nu wordt ook `format_type()` vergeleken. De multiset ving de botsing al.

Alle drie staan als route in `tests/rls/definercatalogus-vraag.test.ts`. Zet je het
filter van ronde 1 terug, dan wordt die toets rood.

**R3 is niet gebouwd, en dat is gemeten.** Wie een bestaande view uit `initdb` vervangt
(`create or replace view information_schema.…`), houdt de oude oid, en dan valt die
view onder de grens van 16384. R1 en R2 vragen eveneens een superuser. 📏 **Op
productie (30-12-2026, alleen lezen) is `postgres` geen superuser**
(`rolsuper = false`), en `information_schema` is van `supabase_admin`. Daar kan geen
van de drie. Lokaal en in CI draait de opbouw wél als superuser, en daarom zijn R1 en R2
toch gedicht: dat kostte twee filterregels. Een nulmeting van alle views uit `initdb`
hangt af van de minor-versie van Postgres, en daarom staat R3 als ER-rij.

**Ronde 3** zocht paden die geen superuser nodig hebben. Ze vond er drie; die werken
alleen als eigenaar van een tabel:

- **F3, eigenaarschap aan een clientrol.** Na `alter table … owner to authenticated`
  leest elke ingelogde gebruiker de hele tabel, want de eigenaar omzeilt RLS.
  📏 Op productie (30-12-2026, alleen lezen) is `postgres` lid van `authenticated`;
  dit kan daar dus echt. Nu is de soort `eigenaar` rood. Alles is vandaag van
  `postgres`: lokaal en op productie.
- **F2, een foreign key met `on delete cascade` (of `set null`, of `on update`).** De
  actie schrijft met de rechten van de eigenaar van de tabel, buiten RLS om.
- **F1, een foreign key als orakel.** Een insert verraadt of een id bestaat in een tabel
  die je niet mag lezen.

F1 en F2 zijn niet gebouwd in QS8-1096. 📏 Op productie staan er al **151** foreign keys met een
actie, en een register van die omvang is een eigen besluit. Ze zijn bovendien geen
definer-route maar een eigenschap van elke foreign key. ✅ Besluit Quinten 31-12-2026:
vervolgissue nu. Gebouwd in QS8-1101, zie §9.

**Wat open blijft en als ER-rij staat:** een trigger die een bestaande
definer-triggerfunctie aan een nieuwe tabel hangt (M1; 📏 Postgres toetst bij het
afgaan geen `EXECUTE`), en een eigenaarswissel of `search_path`-wijziging van een
bestaande definer via `execute`.

**Wat hij níét ziet.** Een dynamische `create or replace` die het lichaam van een
functie vervangt die al definer was: `prosecdef` verandert niet. Dat is geen nieuwe
keuze voor definer maar een nieuw lichaam, en dat blijft voor de security-reviewer.
Ook ziet hij alleen het eindbeeld: een definer die ontstaat en in dezelfde reeks weer
verdwijnt, ziet hij niet. 📏 Een procedure met `out`-parameters geeft dezelfde sleutel: in Postgres 16 bevat
`proargtypes` alleen de invoerargumenten (nagemeten in de review). Een type met
hoofdletters (`public."Mixed"`) geeft een vals rood: de tekst spelt het met kleine
letters. Dat faalt dicht.

## 9. De foreign keys met een actie (QS8-1101)

Besluit Quinten 31-12-2026, via MC bij Orchestrator B: het vervolg op F1 en F2 nu
bouwen. `definercatalogus:controle` kent daarvoor twee soorten erbij, en een register
`FK_ACTIES` in `scripts/definercatalogus-controle.mjs`. Geen migratie.

**F1: een actie schrijft buiten RLS.** Een `on delete cascade`, `set null` of
`set default` (en dezelfde drie bij `on update`) voert de schrijfactie uit als eigenaar
van de tabel. `restrict` en `no action` schrijven niets en tellen dus niet.

**F2: een foreign key verraadt of een id bestaat.** De controle van een foreign key
draait als eigenaar; een insert die erop valt, zegt dat het id er niet is.

| Grendel | Rood als |
| -- | -- |
| nieuw | een foreign key met een schrijvende actie niet in `FK_ACTIES` staat |
| weg | een sleutel uit `FK_ACTIES` niet meer in de catalogus staat (de foreign key is weg, of heeft een andere actie, andere kolommen of een ander doel) |
| verkeerde groep | een sleutel onder een andere ouder staat dan zijn doel |
| dubbel | een sleutel twee keer in de catalogus of twee keer in het register staat |
| reden | een groep geen reden voor F1 of F2 heeft, of geen sleutels |
| ouder verwijderbaar | `clientVerwijdert` niet klopt met de catalogus: `DELETE`-recht voor `authenticated` of `anon`, én RLS uit of een permissieve policy voor een clientrol die niet letterlijk `false` is |
| ouder wijzigbaar | `clientWijzigt` niet klopt: een `UPDATE`-recht op een doelkolom van een `on update`-actie, met zo'n policy |

**De sleutel is de vorm, niet de naam.** `tabel(kolommen) → doel(kolommen) on delete …
on update … (set null-kolommen)`, met `quote_ident()` op elke kolom en zonder het schema
`public`. Een hernoemde constraint is groen; een andere actie is rood op "nieuw" én
"weg".

**De groep is de ouder.** Wie de cascade aftrapt, is wie de ouder kan verwijderen. Dat
is ook wat de reden draagt, en daarom staat het als vlag in het register en vergelijkt
de controle het met de catalogus. Krijgt een client het recht, dan klopt de reden niet
meer en is het rood.

📏 **Nulmeting, 31-12-2026.** 157 foreign keys, waarvan 151 met een schrijvende actie
(110 `on delete cascade`, 40 `on delete set null`, één `on delete cascade on update
cascade`) over 16 ouders, en vier `on delete restrict` naar `organizations`. Lokaal
(map tot en met 0455) en op productie (tot en met 0452, alleen gelezen) dezelfde 151,
met dezelfde md5 over de gesorteerde sleutels. Op productie is daarbij alleen `public`
geteld (`connamespace`): daar staan ook de cascades van Supabase zelf in `auth` en
`storage`, die de lokale steiger niet heeft. Een client kan de ouder verwijderen bij
zes groepen: `chat_messages`, `goal_group_links`, `milestones`, `todo_fotos`,
`todo_items` en `week_reviews`. In alle zes is wat meegaat van de verwijderaar zelf, of
is het een besluit (de reacties onder een weekafsluiting, QS8-987). Geen client kan een
doelkolom van de enige `on update cascade` wijzigen.

📏 **F2 leunt op de volgorde in Postgres.** De `with check` van RLS gaat af vóór de
foreign key, want die is een `after`-trigger aan het einde van het statement.
Nagespeeld op `goal_interviews` met een onbekend doel-id: als eigenaar valt de insert
op de foreign key (23503), als `authenticated` op RLS (42501, "new row violates
row-level security policy"). Dat staat als toets in
`tests/rls/definercatalogus-vraag.test.ts`. Een kolom die de `with check` aan
`auth.uid()`, een eigen doel of een eigen groep bindt, kan dus geen id van een ander
peilen. Per groep staat in `FK_ACTIES` waarom.

⚠️ **Eén bevinding, en die staat als ER-rij.** `weekly_goals_update` en
`weekly_plan_steps_insert` toetsen alleen dat het doel van `auth.uid()` is, niet dat
`milestone_id` bij datzelfde doel hoort. Een client kan dus elk mijlpaal-id invullen:
de foreign key verraadt of het bestaat, en het weekdoel wijst dan naar de mijlpaal van
een ander. 📏 Nagespeeld door de security-review: een onbekend id gaf 23503 op
`weekly_plan_steps_milestone_id_fkey`, en het id van de mijlpaal van een ander, die de
client niet kan lezen, werd aangenomen. Geen functie leest
via deze kolom de mijlpaal van een ander (📏 `schuif_weekdoel_door()` en
`weekplanstap_naar_weekdoel()` kopiëren hem alleen), en het id is een
`gen_random_uuid()`. Repareren vraagt een migratie, en dat valt buiten dit issue.

📏 **IJking, elk geval met een tijdelijke migratie 0453 op Postgres 16.** Elk rood op
precies de eigen grendel:

1. een nieuwe kolom met `references goals(id) on delete cascade`: nieuw;
2. `reports_message_id_fkey` van `set null` naar `cascade`: nieuw en weg;
3. `reports_message_id_fkey` weg: weg;
4. een tweede, gelijke foreign key: dubbel;
5. een `delete`-policy en -recht op `goals`: ouder verwijderbaar;
6. een `update`-recht op `completions.user_id` met een policy: ouder wijzigbaar.

Een nieuwe kolom met `on delete restrict` bleef groen. In de code is elke tak van
`fkMeldingen()` apart weggehaald, en telkens viel de toets van die tak om; daarbij
bleken twee toetsen te zwak (de melding "nieuw" viel zonder zijn tak in "verkeerde
groep", en niets toetste dat `vergelijk()` de meldingen meenam), en die zijn
aangescherpt. In de vraag zijn `('c', 'n', 'd')`, de `false`-uitzondering, de rolgrens
van een policy, `confdelsetcols` en `quote_ident()` elk apart gebroken, en telkens werd
de databasetoets rood.

### De security-review (31-12-2026)

Geen kritieke bevinding. Twee routes waarlangs een migratie toch een schrijfactie als
eigenaar kon toevoegen terwijl de controle groen bleef, beide nagespeeld op Postgres 16:

- **M2, een policy via een tussenrol.** `create role x; grant x to authenticated with
  inherit true;` en een `delete`-policy `to x` op `goals`: een client wiste zijn doel,
  met de afspraak eronder, en `clientVerwijdert` bleef `false`. ✅ Gerepareerd: de
  rolgrens toetst nu lidmaatschap (`pg_has_role(…, 'MEMBER')`, dicht falend ook zonder
  `inherit`), met een databasetoets die rood werd met de oude vorm.
- **M1, een trigger of CHECK op een kindtabel.** De cascade-DML draait als eigenaar van
  het kind, en alles wat daarin afgaat ook: een `before`-trigger en een functie in een
  CHECK, ook als die `security invoker` is, terwijl `auth.uid()` de client blijft. Een
  invoker-trigger die bij een lege `milestone_id` punten boekt, gaf een client die zijn
  eigen mijlpaal wiste +100. 📏 Vandaag zijn alle triggers op de kinderen van de zes
  ouders die een client kan wissen onschuldig (door de review nagelopen). Niet gebouwd:
  dat is een tweede register van triggers en CHECK's, en het staat als ER-rij.

En vier lichtere: twee F1-redenen noemden `verwijder_doel()`, `neem_aandeel()` en
`verwijder_weekdoel()` niet (rechtgezet), de mijlpaalbevinding is nu nagespeeld, en L3
en L4 hieronder.

**Wat hij níét ziet.** Een definer-functie die een ouder verwijdert, trapt dezelfde
cascade af; die gaat langs de security-reviewer, zoals elke definer. Een trigger of
CHECK op een kindtabel die tijdens de cascade als eigenaar draait (M1, ER-rij). Een
foreign key **zonder** actie is net zo goed een id-orakel (F2), en die toetst hij niet
(L3, ER-rij). Hij volgt geen keten: wordt het kind van een ouder die een client kan
wissen zelf een ouder met een cascade, dan blijft `clientVerwijdert: false` van die
tweede groep stil onwaar (L4, ER-rij; 📏 vandaag niet zo). En `set default` leest de
`default` van de kolom, die buiten de sleutel om kan veranderen; 📏 vandaag bestaat er
geen `set default`. Een `unique`- of
`exclusion`-constraint verraadt net zo goed of een waarde bestaat; dat is een ander
orakel en staat hier niet. En de reden zelf toetst hij niet: dat is een oordeel.
