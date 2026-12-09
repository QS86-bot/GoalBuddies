# Een geblokkeerde start houdt de bak niet meer tegen — 06-12-2026 (QS8-836)

**Besluit Quinten 06-12 18:42 (optie a).** Dit verandert wie met wie gekoppeld wordt. Daarom zijn er drie opties aan Orchestrator B voorgelegd voordat er gebouwd werd. Die koos A, en Quinten heeft dat via de hoofdorchestrator bevestigd.

Het is geen commitment device en kost geen geld. Het is ook niet onomkeerbaar: migratie 0348 is één `create or replace` met dezelfde handtekening, met het rollback-pad in de kop. Het raakt groepsvorming in groepen van onbekenden, dus de `security-reviewer` draait direct.

## Het probleem

De `security-reviewer` vond het bij QS8-832; het bestaat sinds 0300. `vorm_een_buddygroep()` kiest gretig en begint bij de oudste rij.

📏 A (de oudste) blokkeert B en C, en D staat er ook. Na A vallen B en C af, D komt erbij, en twee leden is geen groep. Het resultaat is `gevormd: 0`, run na run. B, C en D vormen samen een geldige groep, maar wachten tot de rij van A verloopt: hoogstens veertien dagen. Wie zijn vorige groepsgenoten blokkeert en zich opnieuw aanmeldt, kan zo een dunbezette bak tegenhouden.

## De opties

| Optie | Wat | Oordeel |
|---|---|---|
| **A** | Lukt het vanaf rij 1 niet, dan wordt rij 2 de startrij, dan rij 3, enzovoort. De rest gaat mee in volgorde van aanmelding, en de eerste poging met drie leden wint. | **Gekozen; besluit Quinten 06-12 18:42.** |
| B | Wie in de lijst iemand blokkeert, valt uit die ronde. | Afgewezen: dat is een nieuwe straf op blokkeren. Wie één persoon blokkeerde, zou ook niet met de rest gekoppeld worden. |
| C | Zoek de grootst mogelijke groep. | Afgewezen: te duur en te complex voor een groep van 3 tot 5. |

## Wat A belooft, en wat niet

- **De eerste poging is precies de oude functie.** Wie vandaag gekoppeld wordt, wordt dat ook met 0348, met dezelfde mensen. Er verandert alleen iets in een bak die eerst niets vormde.
- **De harde eisen gelden per kandidaat, in elke poging:** zelfde categorie en week-startdag als de startrij, één rij per persoon, geen blokkade met iemand die al gekozen is, hoogstens vijf leden.
- **Wie de anderen blokkeert, wacht zelf langer.** In het voorbeeld worden B, C en D gekoppeld en blijft A wachten. Dat volgt uit zijn eigen blokkade. Wie één persoon blokkeert, kan nog steeds met de rest gekoppeld worden.
- **Regel 10:** hoogstens `n` pogingen over hoogstens `n` rijen, en de enige aanroeper geeft er hoogstens 50.

## Wat dit doet met de bovengrens van QS8-832

QS8-832 (migratie 0347, PR #852) zet de bakken op volgorde van hun oudste wachtende rij. Het argument voor een begrensde beurt leunt erop dat een bak die vormt, zijn oudste rij altijd meeneemt. Met 0348 geldt dat alleen nog voor de eerste poging.

Vormt een bak vanaf een latere startrij, dan blijft zijn oudste rij hangen en houdt hij zijn plaats vooraan. Dat duurt hoogstens tot die rij verloopt, veertien dagen; daarna geldt de bovengrens weer. Het eerlijkere alternatief, de bak sorteren op de oudste rij die nog te vormen is, kan de bakquery niet weten zonder voor elke bak alle pogingen te doen. Dat weegt niet op tegen een uitzondering van hoogstens veertien dagen.

✅ De Middel-rij uit #852 in `docs/ENGINEER-REVIEW.md` staat op opgelost, en het argument in `docs/decisions/2026-12-06-een-onvormbare-bak-houdt-een-vormbare-niet-tegen.md` is herschreven: alleen de eerste poging neemt de oudste rij mee.

## Getoetst

`tests/rls/buddywachtrij-geblokkeerde-start.test.ts`:

1. De oudste blokkeert twee anderen: de andere drie worden gekoppeld, en hij wacht.
2. De oudste blokkeert iedereen en B blokkeert C: er bestaat geen groep, en er komt er geen.
3. Zonder blokkade vormen de oudste vier de groep, zoals op 0302.
4. Zes wachtenden zonder blokkade: de oudste vijf vormen de groep en de zesde wacht.
5. Een directe aanroep met een gemengde lijst. De oudste blokkeert twee anderen, er is een andere dag, een andere categorie, een verlopen rij, een blokkade in de andere richting en een blokkade tussen twee latere rijen. Precies de drie die mogen, vormen de groep.

Test 4 en 5 kwamen er na de security-review. Met alleen de eerste drie bleef alles groen als de pogingen in omgekeerde volgorde liepen. En via de matcher komen een andere dag, categorie of verlopen rij nooit in één lijst, dus geen test raakte die toetsen in een latere poging.

| Mutatie | Wat werd rood |
|---|---|
| de functie van 0302 terug | test 1, met `gevormd: 0` |
| de blokkadetoets weg uit de nieuwe lus | test 1 (A kwam in de groep) en test 2 (er werd een groep gevormd) |
| de pogingen in omgekeerde volgorde | test 4 |
| de toetsen op dag en categorie alleen bij de eerste poging | test 5 |

## Wordt zwaarder als

- de lijst die `vorm_buddygroepen()` meegeeft groter wordt dan 50 rijen. Het werk groeit kwadratisch met die lengte.
- iemand de pogingen laat beginnen bij iets anders dan rij 1. Dan verandert wie er vandaag gekoppeld wordt, en dat is een eigen besluit.

## Vervolg QS8-854 en QS8-862 (07-12-2026): de worstcase is gemeten en begrensd, migratie 0349

📏 **Gemeten, alleen lokaal** (Postgres 16.15, 4 vCPU): 336 bakken × 50 wachtenden,
driehoekvrij geblokkeerd (K25,25), zodat er nooit een groep vormt. Op 0348 duurde
`vorm_buddygroepen(current_date, 20)` **40,5 s**, met 1.226.400 aanroepen van
`blokkade_tussen()`. Met alleen de tien startrijen is dat **13,5 s**. De volledige
meting staat in QS8-854.

📏 **De grens die telt is 8 s, niet de wandklok van 150 s** (QS8-862, gemeten door
B28). Op productie heeft `authenticator` `statement_timeout = 8s`, en `koppelen`
roept de matcher via PostgREST aan. De eerste vorm van 0349 had een budget van 60 s
met een `raise`; lokaal nagebootst met PostgREST 12.2.12 en dezelfde rolinstelling
gaf die na **8,0 s** een `500` met 57014. Elke run in de worstcase faalde dus, en dan
vormt niemand een groep: precies optie B, die hieronder afgewezen staat.

**Besluit Orchestrator B: optie A, bijgesteld in QS8-862.**

1. `vorm_een_buddygroep()` probeert hoogstens **tien** startrijen.
2. `vorm_buddygroepen()` stopt na **6 s**, gerekend vanaf `statement_timestamp()`
   (hetzelfde moment als de time-out van PostgREST, dus inclusief het wachten op het
   slot), en **houdt wat hij gevormd heeft**. De toets staat tussen twee bakken; er
   blijft nooit een half gevormde groep achter. Het antwoord zegt `tijd_op: true`.
   📏 Via PostgREST met de 8 s op de rol, in de worstcase: drie runs van **6,0 s**,
   `200`, en **197 tot 208 van de 336 bakken** bekeken.

**Waarom 6 s.** De marge van 2 s tot de 8 s dekt de laatste bak, die na de toets nog
afloopt (door de tien startrijen begrensd: lokaal ~40 ms, op een tragere machine een
veelvoud), plus de commit en het antwoord. Een krappere marge wint een handvol bakken
en riskeert precies de time-out die dit moet voorkomen.

**De prijs.**
- Een bak die alleen vanaf startrij 11 of later kan vormen, wacht tot de wachtrij
  verschuift: een oudere rij verloopt (hoogstens veertien dagen) of wordt in een andere
  poging gekoppeld. Wie de anderen blokkeert, wacht zelf langer; met elf of meer
  blokkeerders vooraan wacht ook de rest van de bak.
- Staan er meer onvormbare bakken vooraan dan er in 6 s passen (lokaal ~200, op een
  tragere machine minder), dan bereikt geen run de vormbare bakken erachter tot de
  wachtrij verschuift. Dat is de verhongering van 0347 (optie C hieronder), nu pas
  boven die drempel. Vandaag zijn er geen echte gebruikers; **wordt zwaarder als:**
  de wachtrij boven ~5.000 rijen komt.

**Afgewezen.**
- **B, een budget met `raise`.** In de worstcase faalt elke run en vormt niemand meer
  een groep. Dat was de eerste vorm van 0349, en QS8-862 liet zien dat hij dat ook deed.
- **C zonder drempel, een `exit` zonder de tien startrijen.** Dan passen er minder
  bakken in het budget, en ligt de verhongeringsdrempel veel lager.
- **D, niets bouwen.** De worstcase loopt dan altijd in de 8 s van PostgREST.

⚠️ **Een `statement_timeout` op de functie werkt niet.** 📏 Lokaal: een functie met
`set statement_timeout = '1s'` sliep 3 s en gaf gewoon antwoord; `set_config(…, true)`
in het lichaam ook. Postgres zet de timer bij het begin van het buitenste statement.
Daarom de klok zelf. `goalbuddies.matcher_budget_s` kan het budget alleen verlagen
(`least(6, …)`), voor de test.

**Niet in deze migratie:** `koppelen` geeft `tijd_op` nog niet door aan Sentry of aan
zijn antwoord. Dat vraagt een Edge-deploy en is een vervolgstap.

**Grendel:** `tests/rls/buddymatcher-begrensd.test.ts`, per grendel geijkt.

## Vervolg QS8-870 (09-12-2026): eerst per persoon, dan de grens van 50 (migratie 0350, voorlopig)

De binnenste query van `vorm_buddygroepen()` pakte per bak de oudste 50 wachtende
rijen en ontdubbelde pas daarna per persoon. De wachtrij begrenst per doel, niet
per persoon, dus één persoon met 50 doelen in één bak vulde die 50 alleen. Na het
ontdubbelen bleef er één over, en de bak werd elk uur overgeslagen: de verhongering
van 0347, één niveau dieper.

**Gebouwd:** eerst per persoon de oudste rij (`distinct on`), dan de oudste 50
daarvan, en pas dan het slot op precies die rijen (`for update skip locked` in de
subquery onder `array_agg`, met status en verloop opnieuw getoetst). Er komt geen
slot meer op rijen die daarna worden weggegooid.

**Afgewezen:** een grens op het aantal wachtende doelen per persoon. Dat raakt wat
een gebruiker mag, en het is niet nodig: per bak telt hij nu één keer.

**De prijs:** is iemands oudste rij op dat moment door een andere transactie
vergrendeld, dan doet die persoon deze ronde niet mee en wordt zijn volgende rij
niet gebruikt. De advisory lock sluit een tweede matcher uit, dus dat is alleen een
gelijktijdige afmelding.

**Grendel:** `tests/rls/buddymatcher-per-persoon.test.ts` gaat door de matcher
zelf (55 doelen van één persoon, drie anderen erachter). Geijkt: het oude lichaam,
`limit 2` en zonder `distinct on` geven elk rood.
