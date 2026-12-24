# De stempel kijkt per open week: wie haalde de stem weg die nog kon komen

**Datum:** 23-12-2026
**Issue:** QS8-1027 (vervolg op QS8-1021; gevonden door de security-review van 0394)
**Besluit:** Quinten, 23-12-2026, via MC bij Orchestrator B. Eerst **4a**: een eigen issue met de vorm *per open
voltooiing*, en 0394 blijft zoals hij is. Daarna **optie (a)** op de blokkerende bevinding van de security-review (reactie
op QS8-1027, grens 1): *een week krijgt een stempel zodra het uit de groep zetten van een buddy de bevroren drempel
onbereikbaar maakt. De eigenaar moet dan opnieuw indienen. Een eerlijke eigenaar die iemand verwijdert die nooit
reageert, moet ook opnieuw indienen; dat is bewust zo gekozen.*
**Migraties:** `0428_een_stem_die_nog_kan_komen_houdt_de_stempel_tegen_per_open_week.sql` (ronde 2 van E2; was 0419) en
het vervolg met "ja, meetellen" en ronde 8, `0432_een_eigen_uitzetting_in_de_keten_telt_mee.sql` (ronde 3). Dat vervolg was
een bewerking van 0419; omdat 0428 al op `main` stond, is het een eigen migratie geworden die het hele lichaam opnieuw
afspeelt.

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
2. **Een open voltooiing.** De bevroren drempel is erna nergens meer te halen, en de handeling nam iets weg dat nog kon:
   ervóór was hij nog te halen, óf wie wegviel kon voor deze week nog stemmen of reageren. Het eerste is besluit (a),
   het tweede besluit (b) op vraag 1 van ronde 3. Een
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
| B1: tak 2 alleen "ervóór te halen" (zonder (b)) | 2: de twee stempeltests na een vrijwillig vertrek |
| B2: wie toelichting vroeg telt niet als weggevallen "kan nog" | 1: na vertrek, buddy met toelichting eruit |
| B3: wie nog niet stemde telt niet als weggevallen "kan nog" | 1: na vertrek, no-show eruit |
| B4: geen toets of de drempel erna nog te halen is | 8: de must-allows waarin een ander nog kan goedkeuren |
| N1: ervóór telt een nieuwkomer in de weggehaalde groep mee | 1: een groep met een nieuwkomer ontkoppelen |
| N2: het eruit gezette lid telt ook als nieuwkomer | 1: een nieuwkomer eruit zetten |
| N3: de ondergrens telt een eruit gezette nieuwkomer mee | 1: idem |
| N4: de of-tak (b) telt een nieuwkomer mee | 2: beide nieuwkomertests |
| R5b: de ondergrens meet nieuwkomers tegen de eerste in plaats van de laatste eerdere indiening | 1: B2 trad toe vóór het opnieuw indienen |
| R5a: `drempel_haalbaar()` meet tegen de eerste indiening van de week | 0: niet apart te breken, want de of-tak (b) dekt hetzelfde geval. Hij blijft staan, zodat de twee takken dezelfde maat gebruiken. |
| R6a: ervóór telt een eerder door de eigenaar eruit gezet lid niet mee | 1: een nieuwkomer maskeert een eerdere uitzetting |
| R6b: ervóór telt ook een lid dat een ander eruit zette | 0, gelezen: in één groep kan de eigenaar alleen iemand eruit zetten als hij beheerder is, en een tweede beheerder komt er niet bij. Alleen over twee groepen te bereiken; niet gemeten. |
| R6c: ervóór telt ook een eruit gezette nieuwkomer | 1: twee nieuwkomers na elkaar eruit zetten |
| R7: het spook telt in elke groep, ook zonder weggehaald lid | vervallen met het besluit "ja, meetellen"; die test is weg |
| KT1: `beoordelaar_valt_weg()` zonder `p_spoken` | 1: maskering over twee groepen, via ontkoppelen |
| KT2: `noteer_uitzetting_in_de_keten()` doet niets | 1: eerst eruit zetten, dan vertrekt een ander zelf |
| KT3: de uitzetting hoeft niet ná de eerste indiening van de week te zijn | 1: een uitzetting vóór de eerste indiening |
| KT4: het spook hoeft er bij de indiening niet al te zijn | 3: de drie nieuwkomertests |
| KT5: ook een uitzetting door een ander telt als spook | 3: de drie tests met een andere beheerder |
| KT6: niet alleen de laatste uitzetting telt | 1: telt alleen de laatste uitzetting |
| R8a: de bevroren regels tellen niet mee in de kring | 1: de groep van het spook ontkoppelen |
| R8b: een groep met een spook komt niet in de drempelgroepen | 2: de groep van het spook ontkoppelen en archiveren |
| R8c: de stempel schuift ook op een week die hij al dekt | 1: een oude week die terecht vastzit (eerst 0: verouderen maakte B1 een nieuwkomer; de test zet `joined_at` nu mee terug) |
| R9a: de kring leest alleen de regels van deze indiening | 1: opnieuw indienen na het ontkoppelen |
| R9b: geen hoogste regel van de week voor een groep zonder regel | 1: idem |
| R9c: het spook hoeft niet de oorzaak te zijn | 1: een overbodige uitzetting en daarna de groep ontkoppelen (eerst 0: N keurde in een any-groep meteen goed; de test laat N nu vertrekken) |
| R9d: de spooktak van `beoordelaar_valt_weg()` zonder dekkingstoets | 1: een eigen handeling terwijl een oude week terecht vastzit |
| R10a: de ondergrens telt een uitzetting van vóór de eerdere indiening | 1: een uitzetting uit een eerdere week |
| R10b: de ondergrens telt een lid dat er bij geen eerdere indiening was | 1: een nieuwkomer eruit zetten |
| R10c: `bevries_goedkeuringsdrempel()` stempelt een week die al gedekt is | 1: een vastzittende week opnieuw indienen |
| KT3/KT4 (nieuwe vorm): het spook hoeft niet ná een indiening eruit gezet te zijn, of er niet bij een indiening te zijn | 4 en 4, waaronder de vreemde tussen twee indieningen |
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
  toelichting, en O zet B1 eruit. Er kwam geen stempel, want de drempel was al niet te halen. B2 keurde goed, en de
  termijn gaf `approved` met +2. ✅ **Quinten koos (b) en dit is dicht**: de stempel volgt nu ook als wie wegviel nog kon
  stemmen of reageren. Drie tests, waarvan één must-allow (wie al goedkeurde eruit zetten blijft pad 3), en elke grendel
  apart gebroken (B1–B4 hieronder).
- **Een groep die na de indiening gekoppeld wordt, heeft geen bevroren drempel.** Wie een eigen `any`-groep koppelt,
  omzeilt het quorum van de strenge groep. Dat kon al vóór 0428. Quinten liet hiervoor een eigen issue maken, samen met
  M1: QS8-1048. Ook de "masker"-variant van ronde 3 hoort daarbij: een later gekoppelde groep die eerst een uitzetting maskeert.

**Ronde 4 (na (b)) was blokkerend op één geval, en dat is dicht.** Een nieuwkomer die pas ná de eerste indiening van de
week toetrad, telde als iemand die nog kon stemmen. 📏 Nagemeten: quorum 2, B2 keurt goed, B1 vertrekt zelf, S treedt toe
en stemt nooit, en de eigenaar zet S eruit. Dat gaf een stempel en een ondergrens van 2, dus opnieuw indienen hielp niet,
terwijl de week zonder S via pad 3 was goedgekeurd. Een vreemde in een vindbare groep kon een eigenaar zo vastzetten. Nu
telt in de toestand ervóór, in de of-tak en in de ondergrens alleen wie er bij de eerste indiening al was. Er zijn twee
must-allows bij (een nieuwkomer eruit zetten; een groep met een nieuwkomer ontkoppelen), en N1–N4 zijn apart gebroken.
Dit is een aanname in dezelfde richting als het besluit: het verruimt niets voor wie de drempel mee bepaalde.

**Ronde 5 was blokkerend op die grens, en dat is dicht.** "Nieuwkomer" werd gemeten tegen de **eerste** indiening van de
week. Maar de drempel wordt per indiening bevroren. 📏 Nagemeten: quorum 2, alleen B1 is lid, en C1 bevriest op 1. B2 treedt
toe en de eigenaar dient opnieuw in, waardoor C2 op 2 bevriest. B2 vraagt om toelichting en de eigenaar zet hem eruit.
Gevolg: geen stempel, en een derde indiening bevroor weer op 1, zodat de week meteen `approved` was. Nu meet
`drempel_haalbaar()` en de of-tak tegen de voltooiing zelf, en de ondergrens tegen de laatste eerdere indiening. Een vreemde
die vóór een opnieuw indienen toetrad en de drempel zo verhoogde, kan de eigenaar daarmee wel vastzetten. Dat is consistent
met besluit (a), en het staat in de MC.

**Ronde 6 was blokkerend op een maskering, en die is dicht.** Een nieuwkomer kon een eerdere uitzetting door de eigenaar
verbergen. 📏 Nagemeten met een tweede account van de eigenaar: quorum 2, een nieuwkomer N treedt toe, de eigenaar zet B1
eruit (geen stempel, want B2 en N kunnen nog), dan N (geen stempel, want N is nieuw), en na de termijn was de week
`approved` met 1 van 2 en +2. Nu telt `drempel_haalbaar()` in de toestand ervóór ook wie de eigenaar eerder zelf eruit zette
en er bij de indiening al was. Dat is dezelfde vorm als de ondergrens. Wie zelf vertrok heeft geen rij meer, dus pad 3 blijft
(gemeten: twee nieuwkomers na elkaar eruit zetten na een vrijwillig vertrek geeft geen stempel en de termijn keurt goed).

**Ronde 7 vond dat die fix te ruim was, en dat is ingeperkt.** 📏 Gemeten: de eigenaar zet no-show B1 eruit (geen stempel,
B2 en B3 kunnen nog), B3 vertrekt zelf, B2 keurt goed, en daarna ontkoppelt de eigenaar een lege tweede groep. Dat gaf een
stempel op het spook B1, terwijl de handeling niemand weghaalde. Nu telt het spook alleen in de groep van de handeling, en
alleen als het lid dat nu wegvalt nog kon stemmen of reageren. Het geval van ronde 6 blijft dicht.

Twee dingen uit ronde 7 lagen bij Quinten: **de volgorde** (B1 eruit terwijl B3 de drempel nog haalbaar houdt, B3
vertrekt zelf, en de termijn keurt goed met 1 van 2) en **de maskering over twee groepen**.

### Besluit Quinten 23-12-2026: "ja, meetellen"

> Zat er een uitzetting door de eigenaar in de keten en is de drempel daarna nergens te halen, dan volgt een stempel.
> Dat geldt ook als een ander daarna zelf vertrekt, en ook bij maskering over twee groepen.

Gebouwd als vervolgcommit in 0419 (op `main` en in de batch: 0432):

- `drempel_haalbaar()` krijgt een vijfde argument `p_spoken` (standaard `false`). Daarmee telt "ervóór" ook elk lid dat
  de eigenaar zelf eruit zette, in élke gekoppelde groep, mits:
  - de uitzetting ná de eerste indiening van de week was (het venster van `vastgelopen_goedkeuringen()`);
  - het lid er bij deze indiening al was (`joined_at`);
  - het de laatste uitzetting van dat lid in die groep was, en die van de eigenaar.

  Dat vervangt de ronde-6- en ronde-7-tak, die alleen in de groep van de handeling telde.
- `beoordelaar_valt_weg()` stempelt ook als de drempel mét die spoken te halen was. Dat dekt de eigen handelingen:
  eruit zetten, ontkoppelen en archiveren.
- **Nieuw: `noteer_uitzetting_in_de_keten()`**, een trigger op `group_members` (status en delete) en op `groups` (status).
  Hij draait na élke handeling die een lid of groep weghaalt, wie hem ook doet: zelf vertrekken, een andere beheerder,
  een accountverwijdering, archiveren of slapen. Is een open week daarna nergens te halen, maar mét de eigen
  uitzettingen van de eigenaar wel, dan zet hij de stempel van díe eigenaar. Zonder eigen uitzetting in de keten gebeurt
  er niets, en blijft pad 3 zoals het was.

**Wat dit bewust kost:** de eigenaar die een no-show eruit zet terwijl de drempel nog haalbaar is, kan later een stempel
krijgen door een handeling van een ander. Dat is wat "meetellen" betekent. Hetzelfde geldt voor een lege groep
ontkoppelen na zo'n uitzetting: die test van ronde 7 (*geen stempel*) is vervallen. Tekst A (QS8-1053) vertelt de
eigenaar wat er aan de hand is.

📏 **Wie zelf vertrekt, laat geen rij achter** (`verlaat_groep()`). Wie eruit gezet werd, terugkwam en daarna zelf
vertrok, kan dus geen spook meer zijn. Een aparte toets op `member_left` bleef bij breken groen en is weggelaten.

### Security-review ronde 8, op het besluit

Ronde 8 vond twee gemeten Middel-bevindingen, en beide zijn gerepareerd in dezelfde 0419 (in de batch: 0432):

- **M1, de groep van het spook zelf weghalen.** De eigenaar zet B1 eruit in G terwijl N in H de week openhoudt,
  ontkoppelt of archiveert daarna G, en N vertrekt. De spooktelling keek alleen naar groepen die nu gekoppeld en actief
  zijn, dus de uitzetting viel uit de keten: +2 met nul stemmen. Nu zoekt `drempel_haalbaar(…, p_spoken)` een spook in
  elke groep die nog gekoppeld is (ook gearchiveerd of slapend) en in elke groep die bij de indiening een bevroren
  drempel kreeg (`completion_approval_rules`, die een ontkoppeling overleeft). Zo'n groep telt alleen mee als er een
  spook in zit. Dat blijft binnen het besluit: zonder eigen uitzetting telt een weggehaalde groep niet.
- **M2, de stempel schoof op en nam latere weken mee.** Dit was een regressie van de vorige commit. Zolang één oude
  week terecht vastzat, zette de trigger bij élke ledenwijziging, ook van een vreemde, de stempel op nu. Omdat
  `vastgelopen_goedkeuringen()` per doel kijkt, liep daarmee ook een latere week vast waarin de eigenaar niemand eruit
  zette. Nu slaat `uitzetting_in_de_keten()` een week over die de stempel al dekt (dezelfde toets als in
  `vastgelopen_goedkeuringen()`).

  ⚠️ Eerst heb ik de voor-en-na-vorm van `beoordelaar_valt_weg()` geprobeerd. Die negeert een nieuwkomer die
  vertrekt (ronde 4), en juist zo'n nieuwkomer kan de uitzetting maskeren: de M1-tests werden daarmee rood. Het besluit
  telt de keten, dus de bewaking moest op de stempel zitten en niet op de handeling.

**De herreview van die reparaties vond er nog drie, alle drie gemeten, en ook die zijn gerepareerd:**

- **M1', opnieuw indienen na het ontkoppelen.** De nieuwe voltooiing kreeg geen regel voor de ontkoppelde groep, dus
  die viel uit de kring. Nu neemt `kring` de regels van élke indiening in het weekvenster. In de spookmodus geldt voor
  een groep zonder regel voor deze indiening de hoogste bevroren regel van de week. 📏 Zonder dat laatste gold
  `vereiste_goedkeuringen()` met alleen wie er over was (1 in plaats van 2), en leek de groep zonder het spook al
  haalbaar.
- **R1, een overbodige uitzetting zette een eerlijke eigenaar vast.** Dit was een regressie van de M1-fix. Een groep
  die alleen via een spook meetelde, kwam met al haar actieve leden terug. Nu moet het spook de oorzaak zijn: met
  `p_spoken` is de drempel te halen mét de spoken, en met dezelfde groepen zónder de spoken nergens.
- **M2', hetzelfde verschuivingslek via de eigen triggers van de eigenaar.** De spooktak in `beoordelaar_valt_weg()`
  slaat nu ook een week over die de stempel al dekt. De dekkingstoets staat op één plek: `stempel_dekt_week()`.

**De derde review (op fce9a45c) vond nog drie regressies voor een eerlijke eigenaar, en een omweg.** De regressies
zijn gerepareerd:

- **M1, een vreemde die tussen twee indieningen kwam en ging.** Die telde als spook, en opnieuw indienen zette de
  eigenaar voorgoed vast. Nu moet een spook lid geweest zijn bij een indiening in het weekvenster, en ná die indiening
  eruit gezet zijn (de CTE `venster`). De ondergrens in `bevries_goedkeuringsdrempel()` telt op dezelfde manier.
- **M3, een uitzetting uit een eerdere week.** Die tilde de ondergrens van een latere week op. Dat is dicht met
  dezelfde regel.
- **M2, `bevries_goedkeuringsdrempel()` schoof de stempel op.** Een vastzittende week opnieuw indienen zette de
  stempel naar nu, en dat nam een latere week mee. Ook die stempeltak vraagt nu `stempel_dekt_week()`.

De omweg (**K1**: ontkoppelen, opnieuw indienen en weer koppelen, en dan 1 van 2 met +2) hoort bij de klasse van
QS8-1048: een groep die na de indiening gekoppeld wordt, heeft geen bevroren drempel. Die staat als Middel-rij in de
ER. Quinten besloot op 23-12 over QS8-1048 (besluit A: een quorum is een belofte over de week), en dat dekt K1. Het wordt daar gebouwd en niet hier, zodat er geen twee sessies tegelijk aan de goedkeuringsroute werken.

De Laag-bevindingen L1, L2, L3 en L5 staan als rij in de ER, en de bestaande rij over het vertrek uit de organisatie
(L4) is aangevuld.

Een buddy eruit zetten die al goedkeurde en de laatste actieve buddy is, blijft een stempel. Dat is tak 1 van 0394, en
besloten in QS8-1015.

Ronde 4 vond verder een bestaand gat dat niet van 0428 is: **een slapende groep** (`slaap_stille_groepen()`, na 30 dagen
stilte) telt in de hele keten als "geen beoordelaar", terwijl de leden er nog kunnen stemmen. Een week wordt dan na zeven
dagen goedgekeurd zonder één stem. Daarnaast kan een eigenaar in een slapende groep een buddy eruit zetten zonder stempel,
omdat de lid-trigger `gr.status = 'active'` eist. Dit staat als Middel-rij in `docs/ENGINEER-REVIEW.md`, met het advies
om er een eigen issue van te maken.

## Gezien en niet gerepareerd

- `m.status = 'active'` bij wie wegvalt is net zo verdedigend als in 0394 en vandaag niet apart te breken.
- Een stempel wordt nooit gewist. Dat is de bestaande Laag-rij van 23-12. Elke stempel die erbij komt, verlengt dat
  effect.
