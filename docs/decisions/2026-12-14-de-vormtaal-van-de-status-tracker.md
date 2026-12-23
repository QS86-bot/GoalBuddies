# De vormtaal van de Status Tracker, met de kleuren van de zeven uiterlijken

**Datum:** 14-12-2026 · **Issue:** QS8-897 (epic QS8-896) · **Migratie:** geen

> ⚠️ **Op één punt vervangen op 23-12-2026 (QS8-1026, besluit Quinten): de hoeken.** Paneel, kaart in een kaart,
> melding, knop, pictogramknop, keuzeknop, veld en uitklaplijst hebben nu allemaal de hoek van het blok (4, het token
> `vorm.hoek`). De hoeken 2 en 3 in de tabel hieronder gelden daar niet meer. Uitleg in
> `docs/decisions/2026-12-23-een-hoek-voor-blok-en-bediening.md`.

## Besluit van Quinten

Besloten op 14-12-2026 (QS8-896): de vorm van alle schermen wordt **exact** zoals in de Status Tracker. Het gaat om
afronding, randen, panelen, knoppen, velden, sectiekoppen en lege staten. De kleuren van de zeven uiterlijken
(QS8-722) blijven.

Daarbij hoort ook dit besluit: **knoppen en velden hebben geen minimale hoogte van 44px meer.** Quinten kiest
daarmee bewust voor een strakker scherm, ook al is het op de telefoon minder makkelijk aan te tikken.

De bron is de tracker op `83aaed7`, `src/index.css` in die repository. De regelnummers staan bij elke waarde in de
code.

## Wat er veranderd is

| Onderdeel | Waarde (tracker) | Waar in GoalBuddies |
|---|---|---|
| Afronding | 2 (knop, chip, merkteken), 3 (veld, kaart, melding), 4 (paneel, modal), pil | `radius` en `vorm` in `src/shared/theme/tokens.ts` |
| Schaduw | donker `0 4px 12px rgba(0,0,0,.3)`, licht `0 3px 10px rgba(30,30,40,.05)` | `shadow` in `tokens.ts` |
| Paneel | rand 1, padding 10/13, hoek 4, 11 tussen blokken | `src/shared/ui/Card.tsx` (`nested` is een kaart: 9/12, hoek 3) |
| Knop | 12px, ,04em, accenttekst, vulling `panelDark`, rand 1, padding 6/12, hoek 2 | `src/shared/theme/knop.ts` en `src/shared/ui/Button.tsx` |
| Knop actief | bij hover, focus of gekozen alleen de rand in accent | idem |
| Gevaar | rode tekst, transparant, rand rood op 45%; hover rood op 12% | nieuwe variant `gevaar` |
| Link | 13px, accent, onderstreept, zonder zichtbare rand | nieuwe variant `link` |
| Veld | 14px, regelhoogte 1,3, `panelDark`, rand 1, padding 6/10, hoek 3; focus: rand accent | `src/shared/ui/Field.tsx` |
| Veldlabel | 10,5px, hoofdletters, ,07em | `Veldlabel` in `src/shared/ui/Text.tsx` |
| Sectiekop | 12px, hoofdletters, ,1em, secundaire kleur | `Sectiekop` in `Text.tsx` |
| Paneeltitel | 11px, hoofdletters, ,1em, accent | `Eyebrow` in `Text.tsx` |
| Lege staat | één gedempte regel van 13px met de actie ernaast | `src/shared/ui/EmptyState.tsx` |
| Keuzeknop | een chip is een knop: de norm, en de keuze is alleen een accentrand (`aria-pressed`) | `src/shared/ui/Choice.tsx` |
| Voorvertoning | de knop in het scherm Uiterlijk is de norm, niet meer gevuld | `src/schermen/uiterlijk/Voorvertoning.tsx` |

De oude hoeken (4, 8, 14 en 22) zijn weg. `radius.lg` gebruikte niemand meer en is vervallen. De sleutels `sm`,
`base` en `md` zijn gebleven en hebben nieuwe waarden, zodat de negentien bestanden die ze gebruiken meeveranderen
zonder dat iemand ze aanraakt. Dat geldt ook voor `Taakbalk.tsx`, waar sessie QS8-899 parallel in werkt.

## De 44px vervalt

**Wat er nu geldt:** op een computer met muis geldt geen minimum. Op een aanraakscherm is het minimum 32px. Native
telt altijd als aanraakscherm. Op web beslist `pointer: coarse`, net als in de tracker (`index.css:4818-4831`).
De waarde staat als `RAAKMAAT_GROF` in `tokens.ts`. De keuze maakt `src/shared/ui/raakmaat.ts`, en
`raakmaat.test.ts` toetst de drie gevallen.

**De afweging:** 44 punten is de maat die Apple aanraadt voor een tikdoel. 32 zit daaronder. Een knop wordt nu
ongeveer 28px hoog met een muis en 32px op een telefoon; een tikdoel van 44 punten is daarmee weg. Daar staat
tegenover dat het scherm strakker en dichter wordt, en dat GoalBuddies en de Status Tracker dezelfde vorm hebben.
Quinten heeft die prijs bewust gekozen.

**Wat de raakmaat nu krijgt:** `Button` (alle vijf varianten), `Field` en `Choice`.

**Wat eerst nog op 44 stond, en nu niet meer (QS8-909):** `Taakbalk.tsx`, `MeerKnop.tsx`, `RootVangnet.tsx`,
`Schakelaar.tsx` en `Instellingenscherm.tsx` hadden elk een eigen tikvlak van 44. ⚠️ **QS8-705 is voor het menu
vervangen: besluit van Quinten, 14-12-2026** (rechtstreeks via MC bij Orchestrator B). Ook het menu volgt nu
`raakminimum()`: 32 op een aanraakscherm, geen minimum met een muis. De test die 44 eiste
(`tests/beloftes/groepentab-en-menu.test.ts`, en `menu-stijl.test.ts`) eist nu dat de hoogte uit `raakminimum()`
komt, en `tests/beloftes/geen-eigen-44.test.ts` maakt een nieuwe `minHeight|minWidth|width|height: 44` in `src/` of
`app/` rood. Eén 44 blijft met opzet staan: `AANRAAK_MIN` van de afvinkcirkel (`afvinkcirkel-vorm.ts`), dat onder de
regelcomponent van QS8-898 valt.

Er was geen test of controle die 44 eiste voor `Button` of `Field`. Voor die twee hoefde er dus niets aangepast te
worden. Wel aangepast: de stijlmeting in `tests/browser/spatiebalk.test.ts` (`STIJL_VOOR`). Die legde `Choice` vast op
40 hoog met padding 8/12 en een hoek van 8. Nu is dat 30, 6/12 en 2, en de rijen eronder schuiven 10 op. De meting is
opnieuw gedaan met hetzelfde vaste lettertype.

## Wat ik zelf koos (Beslisbevoegdheid)

- **`primair`, `secundair` en `stil` tekenen dezelfde knop.** Het issue zegt het letterlijk: *"er is geen gevulde
  primaire knop meer"*. In de tracker zijn `.btn-primary`, `.btn-secondary` en `.btn-small` ook dezelfde knop
  onder drie namen. De namen blijven, omdat 275 aanroepen ze dragen en ze nog iets zeggen over de bedoeling.
  `knop.test.ts` wordt rood zodra er een weer anders gaat tekenen.

  Het spec-plan stelde voor om de primaire knop zijn vulling te laten houden. Dat sprak het issue tegen, dus ik
  heb het niet overgenomen. `stil` als randloze tekstknop is ook afgewezen: die vorm bestaat in de tracker niet,
  en voor een tekstactie is er nu `link`.
- **De tekst van een knop is `knop`, niet `accent`.** In de tracker is het `--bp-accent`, maar die heeft voor licht
  een eigen, donkerder goud (`#7e5b12`). Hier blijven de kleuren van de uiterlijken. Het lichte goud van B
  (`#a87a22`) komt op `panelDark` maar op **3,37**. `knop` is per palet al de accenttint die 4,5 haalt; in de
  donkere paletten is het gewoon `accent`. Er komt dus geen nieuwe kleur bij. `knop.test.ts` toetst 4,5 voor elk
  palet.
- **Het veldlabel is ook `knop`, niet `accentDim`.** `accentDim` haalt op het paneel geen 4,5 in drie donkere
  paletten: C-avondgloed (4,19), C-pruim (4,10) en C-koraal (3,98). Gemeten op 14-12-2026. `vormtaal.test.ts`
  toetst het label op paneel en achtergrond.
- **Gevaar volgt de bodem van het statusrood.** Rood als tekst haalt in donker geen 4,5. Dat is het besluit van
  QS8-743, met een bodem van 4,3 in `statusrood.test.ts`. De tracker gebruikt hier een eigen `--bp-red-tekst`,
  maar dat zou een nieuwe kleur zijn. Bij hover legt de rode vulling van 12% het contrast nog iets lager, tot
  **3,83** (C-koraal donker). Dat is een stand die alleen geldt zolang de muis erop staat. Die bodem staat in
  `knop.test.ts`; hij mag niet verder zakken.
- **De focusring blijft.** De tracker maakt bij focus alleen de rand accentkleurig. `focusRing()` doet dat ook, maar
  legt er een tweede ring van schaduw omheen (QS8-88). Die laat ik staan: alleen een randkleur is op een vlak met
  bijna dezelfde tint te zwak voor wie met het toetsenbord werkt. Een link heeft daarom een transparante rand
  van 1 in plaats van geen rand (de tracker: `border: none`, en daar tekent de browser de focus). Zonder die rand
  had een link in React Native geen zichtbare focus.
- **De lege staat is één regel met de titel en de uitleg erachter.** De tracker heeft één regel (*"Nog geen
  mijlpalen"*), en een eerste versie liet daarom de uitleg (`body`) weg. `tests/render/instellingenpanelen.test.ts`
  werd daar rood van, en terecht: bij een lege staat zonder actie is de uitleg de enige aanwijzing (*"Log uit en
  opnieuw in"*). De uitleg staat nu achter de titel, in dezelfde gedempte regel van 13px.
- **De actie in de lege staat houdt het label van het scherm, zonder een vaste "+ Toevoegen".** Niet elke lege
  staat voegt iets toe. "Naar het begin" op de pagina die niet bestaat is een voorbeeld. Het label van het scherm
  zegt welke stap het is. Dit is een afwijking van de letter van het issue; de afdrukken laten zien hoe het
  uitpakt. Wil Quinten toch overal een plusteken, dan is dat één regel in `EmptyState.tsx`.
- **De schaduw in licht is één laag.** React Native kent één schaduwlaag. De laag van 1px en 6% valt weg; op een
  rand van 1px is die niet te zien.
- **De accentlijn boven het hoofdpaneel is er nog niet.** Geen van de vijf schermen heeft vandaag één paneel waar
  het om draait. Welk paneel dat wordt, is een keuze per scherm. Die keuze hoort bij het inspringen (punt 2 van de
  epic), waar de panelen opnieuw ingedeeld worden.
- **De sectiekop staat op één scherm.** `Sectiekop` vervangt de kop boven de privé- en werkgroepen in
  `app/(tabs)/groep.tsx`. Er zijn 190 `Subheading`s. Een deel daarvan is een sectiekop, een deel een titel van
  een doel of een naam, en die horen niet in hoofdletters. Uitzoeken welke welke is, hoort bij het inspringen
  (punt 2 van de epic: *"sectiekoppen die inspringen"*).

De afdrukken staan in `docs/afdrukken/qs8-897/`, met wat er nagemaakt is in de LEESMIJ.

## Getoetst

- `src/shared/theme/knop.test.ts`: elke knopvariant in alle veertien paletten, met contrast en de maten van de
  tracker.
- `src/shared/theme/vormtaal.test.ts`: het thema zoals de app het bouwt, voor alle zeven uiterlijken in donker en
  licht. Toetst de schaduw per modus, het veldlabel, de hoeken en de ruimte.
- `src/shared/ui/raakmaat.test.ts`: geen minimum met een muis, 32 op een aanraakscherm.
- `tests/beloftes/geen-eigen-afronding.test.ts`: de naad. Geen enkel bestand in `app/` of `src/` buiten het thema
  kiest een eigen hoek. Hij ligt naast `geen-kleurliteralen-in-schermen.test.ts`, die hetzelfde voor kleur doet.
  Het register heeft één rij: de stip in `Taakbalk.tsx`, om de reden hierboven.

Elke grendel is met de hand gebroken. Welke toets daarbij rood werd, staat in de kop van elk testbestand.

## Wat een aanname is

- Dat 32 op een telefoon goed genoeg te raken is. Dat is niet op een toestel gemeten. Het is de maat die de
  tracker al gebruikt.
- Hoe de knop aanvoelt op native. Hover bestaat daar niet, dus een ingedrukte knop krijgt de accentrand. Dat is
  alleen op web nagekeken.
