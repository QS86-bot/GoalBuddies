# Een onvormbare bak houdt een vormbare niet meer tegen — 06-12-2026 (QS8-832)

**Beslist door:** een bouwsessie, onder *Beslisbevoegdheid*. Het is geen commitment device en kost geen geld. Het is ook niet onomkeerbaar: de migratie is één `create or replace` met dezelfde handtekening, en het rollback-pad staat in de kop. Het raakt wel groepsvorming in groepen van onbekenden, dus de `security-reviewer` heeft gedraaid (onwrikbare regel 19).

## De meting

Gemeten op `vorm_buddygroepen()` zoals 0302 hem definieert:

- **De selectie.** De bakquery groepeert wachtende, niet-verlopen rijen op (categorie, periodeband, week-startdag). Hij houdt bakken met minstens drie verschillende mensen en sorteert op dat aantal, aflopend.
- **De grens.** `limit p_max_groepen`, en de Edge Function `koppelen` geeft 20 mee. Die limiet telt bakken die *bekeken* worden, niet groepen die *gevormd* worden.
- **Het gat.** De binnenlus gooit daarna nog drie soorten mensen weg: wie al in tien groepen zit, paren met een blokkade, en rijen die een gelijktijdige run vergrendeld houdt. Een bak die zo niets vormt, houdt toch een plek in de twintig bezet. Niets aan zo'n bak verandert tussen twee runs.

📏 Met 24 bakken van vier mensen (één van hen blokkeert de andere drie) en één vormbare bak van drie gaf 0302 `gevormd: 0`. Dat bleef zo, run na run. De vormbare bak verloopt dan na veertien dagen zonder ooit bekeken te zijn.

## Wat er verandert

1. **De grens telt gevormde groepen.** De lus loopt over elke bak en stopt bij `p_max_groepen` gevormde groepen. Regel 10 blijft gelden, want de sleutelruimte is eindig en klein: 12 categorieën × 4 banden × 7 week-startdagen = **336** bakken hoogstens, los van het aantal gebruikers. De binnenquery was al begrensd op 50 rijen per bak.
2. **De bakken komen op volgorde van hun oudste wachtende rij**, niet meer op grootte. Zie hieronder.
3. **De bakquery telt alleen mensen onder de tien-groepengrens**, net als de binnenquery. Dat is zuinigheid en geen grendel: de blokkade is een eigenschap van een paar en kan hier niet in. Punt 1 blijft de grendel.
4. **Een grens van null of kleiner dan één vormt niets.** Op 0302 betekende `limit null` onbegrensd.

## Waarom op leeftijd en niet op grootte

Het issue vraagt dat elke vormbare bak binnen een **begrensd** aantal runs aan de beurt komt. Punt 1 alleen geeft dat niet als er meer dan twintig bakken vormbaar zijn. Een grote bak die blijft aanvullen, kan een kleinere bak dan steeds voor blijven.

Op leeftijd sorteren geeft die bovengrens wel. `vorm_een_buddygroep()` neemt de oudste rij van zijn lijst altijd mee, want de eerste kandidaat botst met niemand. Elke bak die een groep vormt, schuift zo zijn eigen oudste rij door. Een bak wacht dan alleen op rijen die ouder zijn dan zijn eigen oudste rij. Dat aantal groeit niet: nieuwe aanmeldingen zijn altijd jonger.

⚠️ **Wat dit verandert voor een gebruiker:** alleen wie het eerst gekoppeld wordt als er meer dan twintig vormbare bakken tegelijk zijn. Niemand wordt een volgorde beloofd. De wachtrij belooft "binnen veertien dagen, of verlopen", en "wie het langst wacht eerst" past daar beter bij dan "de grootste bak eerst". Daarom valt dit niet onder grens 1.

## Wat "vormbaar" hier betekent, en het gat dat overblijft

Vormbaar betekent in dit document: `vorm_een_buddygroep()` maakt een groep vanaf de lijst die de bak hem geeft. Dat is smaller dan "er bestaat een geldige groep van drie in de bak".

⚠️ De `security-reviewer` vond het verschil, en het bestond al vóór 0347. De functie begint bij de oudste rij. Heeft die persoon de anderen geblokkeerd, dan vormt de bak niets, ook als de anderen samen een groep zouden zijn. Ze wachten dan tot zijn rij verloopt, hoogstens veertien dagen. Dat lekt niets, maar het laat wel anderen wachten. Het staat als vervolg in QS8-836 en als rij in `docs/ENGINEER-REVIEW.md`. Wie het repareert, schrijft het argument hierboven opnieuw: dat leunt erop dat de oudste rij altijd meegaat.

## Wat dit niet verandert

- Geen tabel, kolom, grant, policy of index. Dezelfde handtekening, en de `revoke` staat er weer.
- `vorm_een_buddygroep()` is niet aangeraakt. De harde eisen (week-startdag, één rij per persoon, geen blokkade, hoogstens vijf leden) blijven daar staan.
- Het lichaam is gekopieerd van `main` na 0343 (registerdrift, QS8-358). Geen andere tak op de remote herdefinieert deze functie.
- De Edge Function geeft nog steeds 20 mee. Alleen de naam van de constante en het commentaar veranderen: `GROEPEN_PER_RONDE`. Opnieuw uitrollen hoeft niet voor het gedrag.

## Getoetst

`tests/rls/buddywachtrij-verhongering.test.ts`, en elke grendel apart met de hand gebroken:

| Mutatie | Wat er rood werd |
|---|---|
| de functie van 0302 terug | alle drie de tests; de eerste met `gevormd: 0` |
| alleen `limit p_max_groepen` terug op de bakquery | de eerste test (de verhongering) |
| alleen de sortering terug naar grootte, zonder limit | alleen de tweede test (wie het langst wacht) |

## Wordt zwaarder als

- er een vierde bakdimensie bijkomt, of de categorieën flink groeien. Dan is 336 geen kleine bovengrens meer, en hoort er een eigen grens op het aantal bekeken bakken.
- de binnenlus een rij weggooit die niet de oudste is, terwijl de oudste rij níet gekozen wordt. Dan schuift een vormende bak zijn oudste rij niet door, en vervalt het argument voor de bovengrens.
