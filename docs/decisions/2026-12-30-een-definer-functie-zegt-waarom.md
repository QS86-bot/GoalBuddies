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
  zonder `security_invoker`. Die horen bij een toets op de catalogus na het afspelen;
  het voorstel staat in de ER-rij van 30-12-2026. Dat is met patronen
  niet te vangen. Het staat als ER-rij, met de voorwaarde waaronder het zwaarder
  wordt.
- **Hij sluit QS8-181 niet.** De architectuurvraag of driekwart van het schema
  definer hoort te zijn, blijft een gesprek voor de engineer-review (besluit Quinten
  10-12-2026, V20 = a, en opnieuw 30-12-2026).
