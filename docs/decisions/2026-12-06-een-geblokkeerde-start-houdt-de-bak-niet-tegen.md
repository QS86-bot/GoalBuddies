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
