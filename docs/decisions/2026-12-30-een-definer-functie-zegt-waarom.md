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

**DEFINER mag, maar alleen met een opgeschreven reden.** Een migratie ná 0451 die
een functie in `public` met `security definer` aanmaakt, heeft in het
aaneengesloten commentaarblok direct boven die `create function` een regel

```sql
-- definer: leest-met-poort — alleen de rijen van de aanroeper, toets op auth.uid()
```

De reden komt uit een vaste lijst:

| reden | wanneer |
| -- | -- |
| `rls-recursie` | een RLS-hulpfunctie die onder invoker zichzelf via een policy zou aanroepen (`is_group_member()`) |
| `leest-met-poort` | leest rijen die de aanroeper zelf niet mag lezen, achter een eigen toets in de functie |
| `schrijft-met-poort` | schrijft wat de aanroeper zelf niet mag schrijven, achter een eigen toets in de functie |
| `systeem` | draait namens het systeem (geplande taak of `service_role`) en is niet voor een client |
| `trigger` | een triggerfunctie die een tabel raakt waar de schrijvende rol geen recht op heeft |

Een functie zonder die regel, of met een reden die niet in de lijst staat, maakt
`npm run definerkeuze:controle` rood. De melding noemt ook de andere uitweg:
`security invoker`, als de functie de rechten niet nodig heeft.

⚠️ **De lijst is smal bedoeld.** Een zesde reden is een besluit en geen bijvangst.
Past een nieuwe functie in geen van de vijf, dan is dat precies het moment om te
vragen of hij definer moet zijn.

## 3. De bestaande voorraad: een ratel

Wat tot en met 0451 staat, heeft geen reden en kan die niet krijgen: een migratie
verander je achteraf niet. Het aantal definer-functies zonder reden in het
eindbeeld staat daarom als `RATEL = 418`, en dat getal mag alleen dalen. Het daalt
door een `drop function`, door `alter function … security invoker`, door een
`create or replace` zonder `security definer`, of door een herdefinitie mét reden.

De ratel werkt in twee richtingen, net als `regel15:controle` en `levend:controle`:
erboven is rood, en eronder zonder dat `RATEL` meezakt is ook rood.

## 4. Waarom uit de migraties en niet uit de database

De controle speelt de map af: `create`, `drop` (met en zonder handtekening, ook in
een lijst) en `alter function` (beveiliging en hernoeming), op nummervolgorde en
binnen een bestand op tekstvolgorde. Wat in commentaar staat telt niet; dat bepaalt
de gedeelde SQL-knip (`scripts/zonder-sql-commentaar.mjs`). Een
`security definer` die alleen in het lichaam van een functie staat, telt ook niet.
Daardoor draait de controle in CI zonder sleutel.

📏 **Geijkt tegen productie op 30-12-2026.** Het afgespeelde eindbeeld gaf 418
definer-functies van de 558. Daarna is de lijst per naam en handtekening in de
database zelf vergeleken met `pg_proc` (`proname` plus `oidvectortypes(proargtypes)`),
met alleen een `select` op een meegegeven array. Uitkomst: **nul verschillen, in
beide richtingen.**

## 5. IJking

Elke grendel is apart gebroken. Bij elke mutatie viel de toets om die die grendel
draagt, en niet alleen "iets":

| mutatie | wat omviel |
| -- | -- |
| ontbrekende reden niet melden | "zonder reden … is rood" |
| onbekende reden niet melden | "onbekende reden is rood", "alleen die uit REDENEN" |
| commentaarblok niet laten stoppen bij code of een lege regel | de twee toetsen op een losstaande reden |
| het lichaam meetellen | "niet als security definer alleen in het lichaam staat", en de echte map |
| `isCode()` altijd waar | de drie toetsen op commentaar |
| ratel onderkant of bovenkant weg | elk precies zijn eigen toets |
| elke migratie als oud behandelen | alle zeven toetsen op een nieuwe migratie |
| `drop` of `alter` niet toepassen | de afspeeltoetsen, en bij `drop` ook de echte map |
| andere schema's meetellen | "niet buiten public" |
| `out`-parameters meetellen in de handtekening | de twee sleuteltoetsen |

Met een tijdelijke migratie 0452 is de controle zelf gedraaid. Zonder reden: rood,
exitcode 1. Met reden `gemak`: rood. Met `leest-met-poort`: groen (419 definer, 418
zonder reden). Met een `drop` van een bestaande definer-functie: rood op de
onderkant van de ratel. Daarna is de migratie weer weggehaald.

## 6. Wat deze controle niet doet

- **Of de reden wáár is, toetst hij niet.** Dat is een oordeel en geen patroon. Het
  blijft werk voor de security-reviewer, die bij een nieuwe definer-functie toch al
  verplicht is (onwrikbare regel 19). De controle zorgt alleen dat het oordeel
  geveld en opgeschreven wordt.
- **Hij sluit QS8-181 niet.** De architectuurvraag of driekwart van het schema
  definer hoort te zijn, blijft een gesprek voor de engineer-review (besluit Quinten
  10-12-2026, V20 = a, en opnieuw 30-12-2026).
- Een `create function` die binnen een tekstliteral staat (dynamische SQL in een
  `do`-blok), telt hij mee als echte definitie. Dat faalt dicht: in een nieuwe
  migratie vraagt hij dan een reden die er niet hoeft te zijn. 📏 Op de map van
  vandaag levert dat geen verschil op met productie (zie §4).
