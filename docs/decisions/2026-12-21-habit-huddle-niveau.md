# Habit Huddle-niveau: vijf regels versoepeld, met de AVG als vloer

| | |
|---|---|
| **Status** | ✅ Besloten 21-12-2026 door Quinten. Vastgelegd, nog niets gebouwd |
| **Linear** | QS8-923 (EPIC), vastgelegd in QS8-924 |
| **Bron van het besluit** | De keuzepagina (artifact `8rAZDLWuQzwPuqNpY58kKV`, db `keuzes/quinten`, versie 1) en een meerkeuzevraag van 21-12-2026 |
| **Onderbouwing** | `docs/research/habit-huddle-vergelijking-2026-12.md` §3c (openbare bronnen, geen app-code, niet de vormgeving van Habit Huddle) |
| **Raakt** | `CLAUDE.md` domeinregel 3, 4, 7, 9 en 10 · `docs/decisions/002-domeinregel7-oppervlakken.md` §7 |
| **Geen migratie** | Dit document legt het besluit vast. Elke verruiming wordt gebouwd in haar eigen issue (QS8-925 t/m QS8-929) |

> Dit document schrijft op wat Quinten koos, met zijn woorden. Waar het besluit iets openlaat, staat dat in §5
> als **open vraag**. Het is niet ingevuld. Een sessie die een open vraag tegenkomt, beslist hem niet als
> bijvangst. Ze legt hem voor, of ze bouwt de strengere lezing.

## 1. De besluiten per regel

Woordelijk uit de EPIC (QS8-923). Het besluit staat in de middelste kolom. De rechterkolom zegt wat het
concreet is.

| Regel | Besluit | Wat het concreet is |
|---|---|---|
| DR7 falen nooit publiek | **Habit Huddle-niveau** | De groep ziet per lid wie deze week al iets gedaan heeft en wie nog niet. Ze ziet de reeks, ook een terugval. Porren mag. Een bericht "X heeft gefaald" blijft verboden, en een teller die daalt ook. |
| DR4 wat de groep van je doelen ziet | **Half** | Titel, vloer en plafond zijn zichtbaar voor de groep. Notities en foto's alleen als je ze deelt. |
| DR3 peer-goedkeuring | **Optioneel per groep** | De groep kiest of goedkeuren nodig is. **Een straf of weekbelofte vervalt alleen na goedkeuring van een buddy, ook in een groep waar goedkeuren uit staat** (meerkeuzevraag 21-12). Zelf afvinken telt daar meteen voor de reeks en de punten. |
| DR9 Dagzet | **Habit Huddle-niveau** | Een nieuwe Dagzet is standaard zichtbaar voor de groep. Bestaande Dagzetten blijven privé. |
| DR10 punten en XP | **Habit Huddle-niveau** | XP en rang zijn zichtbaar voor de groep, en het klassement staat standaard aan. **Het puntentotaal met −1 blijft privé.** |
| Weekpas en adempauze | **Habit Huddle-niveau** | De groep ziet "pauze". |
| Bestaande beschermde groepen | **(b)** | Elk lid krijgt één keer de vraag of zijn groep meer mag zien. Wie niet antwoordt, blijft beschermd. |

De volgorde is ook besloten:

1. Eerst het besluit vastleggen (dit document, `CLAUDE.md` en 002).
2. Dan de toestemming per lid (b), QS8-925. **Elke DR7- en DR10-verruiming voor een bestaande groep hangt
   daarvan af.**
3. Daarna de regelverruimingen en de functies.

Alles met een migratie landt pas na prompt E. De `security-reviewer` draait verplicht bij elk issue dat iets
nieuws zichtbaar maakt voor de groep.

## 2. Wat wettelijk (AVG) altijd blijft en niet versoepeld wordt

Woordelijk uit de EPIC:

* Nooit standaard publiek: privacy by default.
* Uitdrukkelijke toestemming bij gezondheids- of verslavingsdoelen.
* Het wisrecht en de bewaartermijnen.
* In Nederland een minimumleeftijd van 16.
* Geen realtime-lek naar niet-leden: nooit `REPLICA IDENTITY FULL`.
* **Teamgroepen blijven streng.** Daar is een DPIA nodig en instemming van de ondernemingsraad.
* **Groepen van onbekenden blijven standaard beschermd.**
* De afdwinging gebeurt in de database: RLS, kolomgrants en RPC's. Niet alleen in het scherm.

De jurist toetst deze punten nog (`docs/research/vragen-voor-de-jurist-organisaties-en-teamdoelen.md`). De
artikelnummers in het onderzoeksdocument komen uit algemene kennis en zijn daar niet tegen een bron
gecontroleerd.

## 3. Waarom de AVG de vloer is en niet Habit Huddle

"Habit Huddle-niveau" is een **productniveau**: hoeveel de groep van elkaar ziet. Het is geen juridisch
niveau. Uit hun openbare privacyverklaring en voorwaarden (onderzoeksdocument §3b) blijkt **niet** dat Habit
Huddle aan de AVG voldoet. De AVG wordt er niet genoemd, er staat geen rechtsgrond, het wisrecht staat niet in
de lijst en er is geen doorgiftemechanisme. **Dat zij iets doen, maakt het voor ons dus niet toegestaan.**

Daaruit volgen twee dingen:

* **Waar het productniveau en de AVG botsen, wint de AVG.** Daarom gaan teamgroepen en groepen van onbekenden
  niet mee, en daarom is er voor bestaande groepen toestemming per lid nodig en geen omzetting (optie (b)).
  Wat in een beschermde groep nu verborgen is en zichtbaar wordt, is nieuwe verwerking van bestaande gegevens
  voor andere ontvangers. Daarvoor moet je informeren en toestemming vragen. Stilzwijgen is geen toestemming
  (daarom niet optie (c)).
* **De les van 002 blijft de maatstaf:** een regel is pas afgedwongen als de database hem afdwingt. RLS kan
  geen kolommen beperken. Wordt een oppervlak "half" open (DR4), dan is dat een kolomgrant, een view met een
  expliciete kolomlijst of een RPC, en nooit een policy alleen.

## 4. Wat expliciet blijft zoals het is

Dit besluit verruimt vijf regels. Het schaft er geen af. Deze grenzen blijven gelden, ook na het besluit:

* **Teamgroepen streng.** Domeinregel 4 en 7 voor teamgroepen veranderen niet: aandeeldoelen beschermd, geen
  klassement (CHECK `groups_team_geen_klassement`), een organisatiebeheerder ziet niet meer dan een lid.
* **Groepen van onbekenden beschermd.** Een automatisch gevormde groep heeft nooit een klassement (CHECK
  `groups_automatisch_geen_klassement`).
* **Geen bericht over falen en geen dalende teller.** De allowlist `chat_messages_system_event_bekend` krijgt
  geen type dat tegenslag meldt. De Ketting en elk ander groepsgetal tellen alleen op.
* **Het puntentotaal privé.** `points_ledger` blijft eigenaar-only. De CHECK
  `points_ledger_gemist_is_niet_van_een_groep` blijft, dus het klassement kan niet dalen door een gemiste week.
* **Straf en weekbelofte vragen goedkeuring.** Ook in een groep waar goedkeuren uit staat. Domeinregel 5 en 11
  en de weekbelofte (0313) veranderen verder niet.
* **Realtime nooit `FULL`.** Geen `REPLICA IDENTITY FULL` op `completions`, `weekly_goals` of `chat_messages`.
* **Een systeembericht noemt nooit een titel, notitie of niveau.** DR4 "half" maakt de titel zichtbaar op het
  oppervlak van het doel. Het slot op systeemberichten (002 §3) verandert daar niet door.
* **Voor elk oppervlak dat hier niet genoemd is, blijft beschermd het antwoord** tot iemand het tegendeel
  besluit.

## 5. Open vragen (niet besloten, niet ingevuld)

Deze vragen volgen uit het besluit. Het besluit beantwoordt ze niet. Ze zijn voor Quinten, of voor het issue
dat ze raakt.

1. **De standaard voor een nieuwe groep.** A41 zegt "standaard beschermd". Het besluit noemt alleen wat er met
   **bestaande** beschermde groepen gebeurt (b). Krijgt een nieuwe groep zonder organisatie en zonder
   onbekenden vanaf nu Habit Huddle-niveau als standaard? Of blijft ze beschermd tot iemand kiest?
2. **Wat "meer" omvat bij de toestemming per lid (b).** Is het één ja voor alle oppervlakken in §7 van 002
   tegelijk, of per oppervlak? (QS8-925)
3. **Open groepen.** Een lid van een groep die al open staat (A41), heeft daar zelf voor gekozen. Krijgt hij
   de nieuwe oppervlakken zonder vraag, of ook één keer de vraag (b)?
4. **"Deze week" in de groepsrij.** Is dat de persoonlijke cyclus van elk lid (`currentUserCycle`) of de
   groepsperiode (`currentGroupPeriod`)? Domeinregel 1 laat beide klokken bestaan. Het besluit kiest er niet
   een. (QS8-927)
5. **De zes oppervlakken die ook in een open groep dicht zijn** (002 §6b). Het besluit opent er één met name:
   de weekpas ("pauze"). Realtime, systeemberichten over tegenslag en de teller van De Ketting blijven dicht
   (§4). **Ingetrokken goedkeuringen en de mijlpaalaankondiging zijn niet genoemd.** Ze blijven dicht tot er
   een besluit over ligt.
6. **"Pauze": weekpas en adempauze apart of samen?** De groep ziet "pauze". Ziet ze ook welke van de twee het
   is? En ziet ze het voor de huidige week of ook voor eerdere weken? (QS8-929)
7. **"Rang" bestaat nog niet in GoalBuddies.** XP heeft drempels (zie
   `docs/decisions/2026-11-19-de-nieuwe-huisstijl-vervangt-a55-en-rustig-gereedschap.md`). Is de rang het
   niveau dat bij een XP-drempel hoort, of iets nieuws? (QS8-929)
   **Beantwoord op 22-12-2026 (q7, optie (a)): het niveau bij een XP-drempel.** Gebouwd in QS8-957 (0376).
8. **Klassement standaard aan in een bestaande beschermde groep.** Aanzetten maakt ook de punten zichtbaar die
   al in die groep verdiend zijn (A57). Hangt dat aan de toestemming per lid (b), of geldt "punten vanaf het
   moment van omzetten"? Het onderzoeksdocument noemt beide. Het besluit kiest niet.
   **Beantwoord op 22 en 23-12-2026 (q8, h9 en MC1): per lid, vanaf zijn ja.** Gebouwd in QS8-959 (0377), zie
   `docs/decisions/2026-12-23-het-klassement-telt-vanaf-je-ja.md`. **En op 30-12-2026 (optie (a), op QS8-923):**
   een bestaande groep met het klassement uit gaat niet vanzelf om; een beheerder zet het aan.
9. **Goedkeuren optioneel: wie in de groep kiest, en met welke bevestiging?** Moet een groep die goedkeuren
   uitzet, iets bevestigen? Komt er een `group_events`-rij? En geldt het voor teamgroepen? Daar hangt de
   teambonus aan een goedkeuring van een teamgenoot (besluit 28). (QS8-926)
10. **"Een straf of weekbelofte vervalt alleen na goedkeuring".** Een weekbelofte wordt nu gehouden zonder
    goedkeuring: ze eindigt op `cancelled` als er geen gebroken week is (0313, `approved` of `pending` in die
    week). Moet een voltooiing in een groep zonder goedkeuren dan toch door een buddy goedgekeurd worden
    voordat ze de belofte laat vervallen? Of telt ze daar als gehouden? Dit raakt wat een gebruiker als
    consequentie beloofd is (**grens 1**). (QS8-926)
11. **Een Dagzet bij een gebruiker in meerdere groepen.** Welke groep ziet de nieuwe Dagzet standaard? Alle
    groepen behalve een teamgroep en een groep van onbekenden? Of één groep naar keuze? (QS8-929)
    **Beantwoord op 22-12-2026 (QS8-956): één groep naar keuze**, zie
    `docs/decisions/2026-12-23-een-dagzet-heeft-een-gekozen-groep.md`.
12. **Gezondheids- en verslavingsdoelen.** DR4 maakt de titel zichtbaar. De AVG vraagt uitdrukkelijke
    toestemming bij zulke doelen. Hoe weet de app dat een doel daaronder valt: een vraag bij het aanmaken, een
    keuze van de gebruiker, of iets anders? (QS8-929)
    **Beantwoord op 22-12-2026 (q12, optie (a)): een vraag bij het aanmaken van een doel.** Gebouwd in QS8-955,
    QS8-977 en QS8-1052 (0367, 0368, 0436).
13. **De minimumleeftijd van 16.** **Beantwoord op 22-12-2026** (besluit Quinten, optie (b)): de leeftijd staat
    alleen in de voorwaarden en wordt niet afgedwongen. Zie
    `docs/decisions/2026-12-22-drie-paden-zonder-buddy-blijven-en-de-minimumleeftijd.md`.

## 6. Wat er verandert in de documenten

* `CLAUDE.md`: per regel (3, 4, 7, 9, 10) een alinea "besloten 21-12-2026 (QS8-923)" met wat er verandert en
  wat blijft. De oude tekst blijft staan. De alinea zegt waar die niet meer geldt.
* `docs/decisions/002-domeinregel7-oppervlakken.md` §7: de oppervlakken die opengaan en hun voorwaarde.
* `docs/research/habit-huddle-vergelijking-2026-12.md`: het onderzoeksdocument, overgenomen van de brontak
  `bron/habit-huddle-vergelijking-2026-12` (commit `50815586`). De brontak zelf wordt niet gemerged.
