# De stempel kijkt per open week: wie haalde de stem weg die nog kon komen

**Datum:** 23-12-2026
**Issue:** QS8-1027 (vervolg op QS8-1021; gevonden door de security-review van 0394)
**Besluit:** Quinten, 23-12-2026, via MC bij Orchestrator B. Eerst **4a**: een eigen issue met de vorm *per open
voltooiing*, en 0394 blijft zoals hij is. Daarna **optie (a)** op de blokkerende bevinding van de security-review (reactie
op QS8-1027, grens 1): *een week krijgt een stempel zodra het uit de groep zetten van een buddy de bevroren drempel
onbereikbaar maakt. De eigenaar moet dan opnieuw indienen. Een eerlijke eigenaar die iemand verwijdert die nooit
reageert, moet ook opnieuw indienen; dat is bewust zo gekozen.*
**Migratie:** `0428_een_stem_die_nog_kan_komen_houdt_de_stempel_tegen_per_open_week.sql`. ⚠️ Het nummer is voorlopig: de
tak staat op batch #1055 (0367–0418) en landt via ronde 2 van E2, waar hij hernummerd wordt.

## Wat er mis was

📏 Gemeten in `tests/rls/quorumgat.test.ts` op 0418, met echte JWT's: vier van de zes eerste tests rood. Het geval
uit het issue:

- de groep heeft `approval_rule = 'quorum'` en `approval_quorum = 2`, met leden O (eigenaar), B1 en B2;
- B2 keurt de week goed (1 van 2) en O zet B1 eruit;
- `heeft_nog_beoordelaar()` ziet B2 nog als beoordelaar, dus O krijgt geen stempel;
- na zeven dagen keurt de termijn de week goed met één stem: `approved`, +2.

Hetzelfde kan via ontkoppelen of archiveren, zodra de groep die overblijft alleen nog een buddy heeft die al stemde.

Op productie (alleen gelezen, 23-12-2026) staan 3 groepen, alle drie op `any`. Er valt niets te herstellen.

## Wat er gebouwd is

Twee helpers en een ondergrens.

**`drempel_haalbaar(voltooiing, eigenaar, groep, lid)`** vraagt of de bevroren drempel van één open voltooiing nog te
halen is, in minstens één gekoppelde actieve groep. *Te halen* is `gedaan + wie nog kan >= nodig`, waarbij `gedaan` en
`nodig` precies zo geteld worden als in `bevestigingsstand()`. Met `groep` en `lid` rekent de helper de toestand ervóór:
die groep telt mee alsof hij nog gekoppeld en actief is, en dat lid alsof het nog actief lid is.

**`beoordelaar_valt_weg(doel, eigenaar, groep, lid)`** staat in alle drie de stempeltriggers. De triggers zijn
AFTER-triggers, dus de helper leest de toestand **erna**. De toestand **ervoor** is die van erna, plus wat de
handeling weghaalde. Dat is één lid bij eruit zetten, of de actieve leden van één groep bij ontkoppelen en archiveren.

Er komt een stempel als de handeling iets omzet van "kan nog" naar "kan niet meer". Dat kan op twee niveaus:

1. **Het doel.** Er was een actieve buddy en nu is er geen meer. Dit is wat 0394 al deed, en het dekt ook de week
   die pas ná de handeling wordt ingediend.
2. **Een open voltooiing.** De bevroren drempel was ervóór nog te halen en erna niet meer. Dat is besluit (a). Een
   eerste vorm vroeg alleen "kan er nog iemand stemmen", en daar glipte de omgekeerde volgorde doorheen (zie onder).

Een lid **kan nog** iets doen als het:

- (a) voor deze voltooiing nog niet gestemd heeft;
- (b) om toelichting vroeg of zijn goedkeuring introk. Dit is de tweede helft van `beurt_bij_eigenaar` in
  `vastgelopen_goedkeuringen()`.

Een goedkeuring van iemand die eruit gezet is, blijft tellen, net als in `bevestigingsstand()`. Wie een buddy eruit
zet die al goedkeurde, maakt de drempel dus niet onbereikbaar.

**De ondergrens bij opnieuw indienen.** `bevries_goedkeuringsdrempel()` bevriest bij elke indiening per groep minstens de
hoogste drempel die eerder voor dezelfde week bevroren is, maar alleen zolang de groep niet echt kleiner werd. "Dezelfde
week" is het venster van `vastgelopen_goedkeuringen()`: zelfde doel, cyclus binnen zeven dagen. Zo telt een kopie van het
weekdoel (0394, A) ook als opnieuw indienen, en niet alleen de keten van `superseded_by`. Voor die
ondergrens telt een lid dat de eigenaar zelf eruit zette mee, en een lid dat zelf vertrok (de rij is weg) of dat een
andere beheerder eruit zette niet. Wie wie eruit zette, staat in `group_events` (`member_removed`, geschreven door
`meld_uitzetting()`); de laatste uitzetting telt. Zo zakt de
drempel niet door een eruit gezette buddy, en wel als een buddy zelf gaat. Een beheerder die de regel van de groep
verlaagt, laat de ondergrens wel zakken. Dat kon altijd al en is een handeling die de groep ziet.

**De stempel bij opnieuw indienen.** Houdt de ondergrens de drempel in een groep hoger dan de groep van nu vraagt, dan
komt dat door een buddy die eruit gezet is. Is de drempel daardoor in geen enkele groep meer te halen, dan stempelt de
trigger, alleen als de eigenaar het zelf doet. Dit dekt de volgorde stem, eruit zetten, opnieuw indienen: de stem van de
eruit gezette buddy telt eerst nog, en vervalt pas bij het opnieuw indienen.

`groep_had_beoordelaar()` uit 0394 is gedropt. Tak 1 doet nu wat die helper deed, en een helper zonder aanroeper is
een tweede waarheid die niemand toetst. `heeft_nog_beoordelaar()` blijft bestaan, want tak 1 gebruikt hem en
`src/modules/goals/weekly.ts` spiegelt hem. Het slot van 0394 (C) blijft ook.

## ⚠️ De aanname: (b) staat niet in de tekst van het issue

Het issue vraagt *"een actief lid dat voor déze voltooiing nog niet gestemd heeft"*. Dat is (a). Er zijn twee gevallen
waarin alleen (a) verkeerd uitpakt, en die staan allebei onder test:

| Geval | Met alleen (a) | Met (a) en (b) |
|---|---|---|
| `any`, B2 vraagt om toelichting, O zet B1 eruit | stempel. Een eerlijke week waar B2 nog op reageren kan, verliest de termijn. | geen stempel, de beurt blijft bij de eigenaar |
| quorum 2, B2 keurt goed, B1 vraagt om toelichting, O zet B1 eruit | geen stempel ("was al niet te halen"), en na zeven dagen `approved` met 1 van 2 | stempel |

Met (b) raakt deze migratie geen enkele `any`-groep waar nog een buddy over is, en op productie bestaan alleen die. Wijkt
Quinten hiervan af, dan is dat één `or` in `drempel_haalbaar()` en twee tests.

## ⚠️ Het gevolg van (a), bewust

Een eerlijke eigenaar in een quorum-2-groep zet een no-show eruit en houdt één buddy over. Hij krijgt een stempel, en
**opnieuw indienen alleen helpt hem niet**: de ondergrens houdt de drempel op 2. Wat wel helpt:

- **een buddy erbij.** Die kan de bestaande week goedkeuren, zonder dat de eigenaar opnieuw indient;
- **een beheerder verlaagt de regel van de groep.** Daarna laat opnieuw indienen de drempel zakken.

Beide handelingen ziet de groep. De eigenaar ziet vandaag geen tekst die dit uitlegt: de stempel is sinds 0236 voor geen
client leesbaar. Welke tekst er komt, is als MC aan de orchestrator voorgelegd (afdrukken in `docs/afdrukken/qs8-1027/`).
Daarbij hoort de waarschuwing dat een tekst "dien opnieuw in" in dit geval niet klopt.

## Wat er niet verandert

- **Tak 1 is 0394.** De vraag ervóór wordt breder, van "deze groep" naar "deze groep en wat er overblijft", maar als er
  erna niemand meer is, komt dat op hetzelfde neer.
- **Pad 3 van domeinregel 11 blijft intact.** Vertrekt de buddy die nog niet stemde zelf, dan keurt de termijn goed. Dat
  geldt ook als er al eerder een buddy zelf vertrok en de eigenaar daarna iemand eruit zet die al stemde. En een eerste
  indiening ná zo'n vertrek bevriest gewoon wat er over is. Alle drie staan als must-allow in de test.
- **`groep_demping` telt niet mee**, net als in `vastgelopen_goedkeuringen()`. Dempen gaat over meldingen en neemt
  niemand de keuring af.

## Ijking

Elke grendel is apart gebroken op de lokale stack, met een gemuteerde kopie van 0428 via `psql` en daarna de echte terug.
Daarbij is gekeken **welke** test rood werd, over `quorumgat.test.ts` en `vastgelopen.test.ts` samen (72 tests voor H1–H6,
77 na ronde 2; H7–H9 zijn na ronde 2 opnieuw gedraaid):

| Mutatie | Rood |
|---|---|
| H1: tak 2 weg | 9 |
| H2: (a) telt niet als "kan nog" | 8 |
| H3: (b) telt niet als "kan nog" | 4: de must-allow met toelichting in `any`, de gevallen met toelichting en opnieuw indienen quorum 2 |
| H4: het weggehaalde lid telt ervóór niet mee | 7 |
| H5: de weggehaalde groep telt ervóór niet mee | 2: ontkoppelen en archiveren |
| H6: `gedaan` telt niet mee | 3: quorum, meerderheid, toelichting-quorum |
| H7: geen ondergrens bij opnieuw indienen | 4: opnieuw indienen quorum 2, K1, K2 en de must-allow met een tweede groep |
| H8: de ondergrens telt alleen wie niet `inactive` is | 4: idem |
| H9: de ondergrens neemt `greatest` in plaats van `least` | 2: de must-allows waarin een buddy zelf vertrok en de eigenaar opnieuw indient |
| K1: geen stempel bij opnieuw indienen | 1: stem, eruit zetten, opnieuw indienen |
| K1b: stempel zonder toets of de drempel nog te halen is | 1: de must-allow met een tweede groep die nog kan goedkeuren |
| K1c: stempel ook als de ondergrens niet bindt (`>=`) | 1: "vertrok de buddy zelf, dan houdt opnieuw indienen de termijn niet tegen" (0394) |
| K2: ondergrens alleen via `superseded_by` | 1: de kopie van het weekdoel in dezelfde week |
| R3: elke uitzetting telt mee in de ondergrens, ook die van een andere beheerder | 1: de must-allow "een andere beheerder zet B1 eruit" |
| H8 opnieuw (na ronde 3): geen enkel eruit gezet lid telt mee | 4: opnieuw indienen quorum 2, K1, K2 en de must-allow met een tweede groep |
| K2b: venster één dag te breed | 1: de must-allow "een andere week van hetzelfde doel volgt de groep zoals hij nu is" |

De mutaties op triggerniveau uit de eerste ronde (elke trigger terug naar per doel, en tak 1 weg) gelden onveranderd. Ze
werden rood op respectievelijk ontkoppelen, archiveren, het eruit zetten, en route 1 van 0147.

## De security-review

**Ronde 1 (eerste vorm, alleen "kan er nog iemand stemmen") was blokkerend.** De eerste bevinding is nagemeten met echte
JWT's:

1. **Eerst eruit zetten, dan stemmen.** Quorum 2: O zet B1 eruit vóór iemand gestemd heeft. B2 kon nog stemmen, dus
   kwam er geen stempel. Daarna keurde B2 goed, 1 van 2, en na zeven dagen was de week `approved` met +2.
2. **Eruit zetten en opnieuw indienen.** Sinds 0111 bevroor de nieuwe indiening de drempel op wat er nog over was, en
   B2 keurde de week meteen goed.
3. **Een eerlijke eigenaar kan voorgoed open blijven staan.** Zet hij een no-show eruit (stempel) en vertrekt de buddy
   die wél stemde later uit zichzelf, dan keurt de termijn niet meer goed.

Besluit (a) maakt 1 en 2 dicht: tak 2 en de ondergrens. Beide staan onder test in "volgorde maakt niet uit" en "opnieuw
indienen". 3 is de bewuste prijs van (a) en blijft een Laag-rij in `docs/ENGINEER-REVIEW.md`.

**Ronde 2 (vorm (a)) was opnieuw blokkerend, op twee nieuwe wegen.** Beide zijn nagemeten met echte rollen en
JWT-claims, en daarna dichtgemaakt:

- **K1: stem, eruit zetten, opnieuw indienen.** B1 keurt goed, de eigenaar zet B1 eruit (geen stempel, want de stem
  telt nog) en dient opnieuw in. De stem vervalt, B2 keurt goed (1 van 2), en de termijn keurde de week goed met +2.
  Nu stempelt het opnieuw indienen.
- **K2: een kopie van het weekdoel in dezelfde week.** De ondergrens keek alleen naar `superseded_by`, dus de kopie
  bevroor op 1 en B2 keurde hem meteen goed met +2. Nu komt de ondergrens uit het venster van de week.

De review vond ook drie dingen die een besluit vragen. Ze zijn niet gebouwd, maar aan Quinten voorgelegd en als rijen in
`docs/ENGINEER-REVIEW.md` gezet:

- **M1: een beheerder verlaagt de regel van de groep en dient opnieuw in.** Daarmee zakt de drempel. Dat kan sinds 0111,
  ook zonder iemand eruit te zetten, en de regelwijziging laat geen `group_events`-rij en geen bericht na.
- **M2: de eerlijke eigenaar zit vast** (zie hierboven). Vertrekt de buddy die wel stemde later uit zichzelf, dan helpt
  ook opnieuw indienen niet meer.
- **M3: eruit zetten vóór de eerste indiening** verlaagt de drempel zonder stempel. Dat is bewust (er is nog geen bevroren
  drempel), en het staat als must-allow in de test.

**Ronde 3 was blokkerend op een regressie van ronde 2, en die is dicht.** De ondergrens telde elk eruit gezet lid mee, ook
als een andere beheerder hem eruit zette. 📏 Nagemeten: A (beheerder) zet B1 eruit, vraagt om toelichting, en de eigenaar
O antwoordt met `dien_opnieuw_in()`. De drempel bleef 2, de stempel ging aan, en de week bleef na 60 dagen `pending`, terwijl
O niemand weghaalde. Nu telt alleen een uitzetting door de eigenaar zelf. De drempel wordt 1, er komt geen stempel, en A
keurt goed. Dit staat als must-allow in de test.

Ronde 3 vond ook twee besluitvragen, die aan Quinten zijn voorgelegd en als rij in `docs/ENGINEER-REVIEW.md` staan:

- **Een kritische buddy eruit zetten nadat een ander zelf vertrok.** Neem quorum 3: B3 vertrekt zelf, B1 vraagt om
  toelichting, en O zet B1 eruit. Er komt geen stempel, want de drempel was al niet te halen. B2 keurt goed, en de termijn
  geeft `approved` met +2, terwijl de vraag van B1 de week had tegengehouden. De kop van 0428 sluit dit bewust uit om
  pad 3 heel te houden.
- **Een groep die na de indiening gekoppeld wordt, heeft geen bevroren drempel.** Wie een eigen `any`-groep koppelt,
  omzeilt het quorum van de strenge groep. Dat kon al vóór 0428.

## Gezien en niet gerepareerd

- `m.status = 'active'` bij wie wegvalt is net zo verdedigend als in 0394 en vandaag niet apart te breken.
- Een stempel wordt nooit gewist. Dat is de bestaande Laag-rij van 23-12. Elke stempel die erbij komt, verlengt dat
  effect.
