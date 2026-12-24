# Een lettertype, een typeschaal en een gevulde hoofdknop — QS8-1064 (expertronde T3)

**Datum:** 24-12-2026
**Besluit van:** Quinten, rechtstreeks via MC bij Orchestrator B (bundelpagina QS8-1043, verstuurd 10:58 UTC).
**Gebouwd in:** QS8-1064, in twee PR's. Deel **a**: tokens, knop, typeschaal, lettertype (en de focusring en
veldrand die de gevulde knop nodig heeft). Deel **b**: pictogrammen, raakmaat, gekozen optie en het verloop op
scherm en kopbalk.

Dit document legt vast wat er gekozen is, wat daarbij een eigen afweging van de bouwsessie was, en waar dat
gemeten is. De keuzes zelf staan op de bundelpagina; hieronder staat alleen wat de bouw eraan toevoegde.

## 1. K02 A — de gevulde hoofdknop

`knopkleuren(c, 'primair')` geeft nu `knop` als vulling en als rand, en `knopTekst` als tekst. In uiterlijk C
tekent `Knopvulling` het accentverloop (`Theme.verloop.accent`) onder de inhoud. `secundair` blijft de omlijnde
norm van de tracker; `stil` is dezelfde knop met een transparante rand van 1px (hij verspringt dus niet bij hover).

- Dit draait de norm van QS8-897 terug (*"er is geen gevulde primaire knop meer"*). Die norm stond in de kop van
  `src/shared/theme/knop.ts`; de kop zegt nu wat er geldt.
- **Geen nieuwe kleur.** `knop` en `knopTekst` stonden al per palet en haalden al 4,5. Nieuw is de toets dat
  `knopTekst` ook op beide uiteinden van het C-verloop 4,5 haalt (`knop.test.ts`).
- Het label is 15/600: de maat `knop` van de typeschaal (K50). De afstanden (6/12) blijven: K51 is C, de vormtaal
  verandert niet.
- ⚠️ **Een losse pictogramknop houdt zijn rand.** `Pictogramknop` variant `stil` leest de omlijnde norm
  (`secundair`) en niet de nieuwe randloze `stil`: een symbool zonder rand en zonder tekst is geen knop meer om te
  zien. Dat is een keuze van de bouwsessie.
- ⚠️ **"Eén per scherm" is niet afgedwongen.** 📏 65 plekken dragen `variant="primair"`, `app/doel/[id].tsx` er
  twaalf (de meeste in kaarten die elkaar uitsluiten). Een toets die dat telt, kan niet zien welke kaarten tegelijk
  op het scherm staan. De afdrukken zijn hier de controle; een tweede gevulde knop op een scherm is een bevinding.

## 2. K54 A — de hoofdknop is nooit alleen een symbool

`<Button variant="primair" symbool=…>` krijgt altijd zijn tekst, en wordt gevuld zoals elke hoofdknop. 📏 Dat
raakt vijftien knoppen, waaronder "Groep aanmaken" (een vinkje), "Opnieuw indienen" (een vliegtuigje) en "Opslaan"
(een diskette) uit de bundel.

⚠️ **Aanname.** K54 zegt *"altijd een symbool met tekst"*. Deel a zorgt dat een hoofdknop met een symbool zijn
tekst draagt. Een hoofdknop met alleen tekst krijgt in deel b een symbool, samen met de ene lijnset van K53, zodat
elk symbool één keer gekozen wordt.

## 3. K49 A — één lettertype: Inter

- **Inter**, via `@expo-google-fonts/inter` (MIT voor de code, **OFL-1.1** voor het lettertype) en `expo-font`
  (stond al als afhankelijkheid van `expo` en `@expo/vector-icons` in de boom, nu ook rechtstreeks).
- Waarom Inter en niet Lato, dat in de tokens stond: Lato werd nooit geladen, en Inter is gemaakt voor schermen,
  heeft tabulaire cijfers (`tnum`) en dekt alle talen die de app nu heeft. Beide zijn OFL; de afweging is dus geen
  licentiekwestie maar leesbaarheid op 12 en 13 px.
- **Drie gewichten als drie families** (`LETTERFAMILIE`: 400, 600, 700). Android kiest bij een geladen lettertype
  het gewicht niet zelf, en een `fontWeight` bovenop een halfvette familie laat de browser hem nog eens vet maken.
  Daarom zet niets meer een `fontWeight`; `lettertype(gewicht)` in `src/shared/ui/lettertype.ts` is de enige weg.
- **Tabulaire cijfers overal** (`fontVariant: ['tabular-nums']`), niet alleen in tellers: dan springt geen
  getal in een balk, teller of datum, ook niet in lopende tekst.
- **Laden in `app/_layout.tsx`**, samen met de hydratie: de app tekent pas als het lettertype er is of niet kon
  laden. Een laadfout houdt hem niet tegen; dan tekent hij de systeemletter (op het web via de stack in `fontSans`).
- Grendel: `tests/beloftes/een-typeschaal.test.ts` wordt rood zodra een bestand `Text` of `TextInput` uit
  `react-native` haalt zonder `lettertype()`, of ergens een `fontWeight` zet.

## 4. K50 A — één typeschaal

`typeschaal` in `tokens.ts`: titel 34, kop 26, sectie 20, tekst 17, knop 15, label 13, elk met een regelhoogte.
Eén kapitaalstijl `kapitaal` van 12/16, letterafstand 0,96, halfvet, voor bovenkop, sectiekop en veldlabel.

- 📏 Wat verandert: `Body` 15 → 17, `Subheading` 17 → 20, het veldlabel 10,5 → 12, de bovenkop 11 → 12, de
  knop 12 → 15, het invoerveld 14 → 17 (onder 16 zoomt Safari op iOS bij elke tik), de foutstaat 22 → 26, de
  tellers 28/40 → 26/34.
- **Een berekende maat telt niet als letterlijk**, maar houdt `TEKST_MINIMUM` (12) aan: de letters in een avatar
  waren `size * 0.4`, en bij een avatar van 28 is dat 11,2.
- ⚠️ **Gevolg.** Tekst wordt groter, dus schermen worden langer en sommige rijen breken eerder af. Dat is wat de
  schaal kiest; de afdrukken laten zien waar het knelt.

## 5. K52 A — rand of schaduw

`kaartscheiding(theme)` in `src/shared/theme/kaart.ts`: in donker een rand en geen schaduw, in licht een schaduw
en een transparante rand (zelfde breedte, dus geen verspringing bij het wisselen van modus).

## 6. K56 A — invoervelden die je ziet

Een nieuw palettoken `veldRand`, gekozen uit de bestaande kleuren: `grey` van elk palet. 📏 Laagste contrast
tegen `bg`, `panel` en `panelDark` over de veertien paletten: 3,72 (C-pruim licht); `border` haalde 1,15 tot 1,55.
`Field` en de knop van `Keuzelijst` lezen hem. Toets: `src/shared/theme/accentafstand.test.ts`.

## 7. K58 A — de focusring op het web

Eén CSS-regel in `<head>` (`src/shared/web/focusring.ts`): `:focus-visible` met een outline van 2px in het accent,
op 2px afstand. `focusRing()` doet op het web daarom niets meer; native houdt zijn accentrand.

- Waarom in deel a en niet in b: de gevulde hoofdknop heeft een rand in de kleur waarin `focusRing()` hem bij
  focus kleurde. Zonder K58 was de focus op juist die knop onzichtbaar.
- `!important`, omdat react-native-web op invoervelden zelf `outline: none` zet.
- Toets: het accent haalt 3:1 op `bg`, `panel`, `panelDark` en (in C) op beide tinten van het achtergrondverloop.

## 8. K60 A — uiterlijken die op elkaar lijken

📏 Vóór: A donker en C-baai donker hadden hetzelfde accent (afstand 0,0), A licht en Baai licht lagen op 1,1, en
Avondgloed en Pruim op 6,8 (donker) en 7,0 (licht). De drempel is `MIN_AFSTAND` (10), dezelfde als bij de helden.

| uiterlijk | modus | was | is |
|---|---|---|---|
| A | donker | `#22d3ee` | `#60a5fa` |
| A | licht | `#0b6b8f` | `#1d4ed8` |
| C-pruim | donker | `#c084fc` | `#c4b5fd` |
| C-pruim | licht | `#8020d0` | `#7c3aed` |

- **Baai houdt zijn blauwgroen**: het is de naam van het uiterlijk. A werd blauw, en zijn oude blauwgroen is in A
  nu de toon `info` (K61), zodat A zijn tweede kleur houdt.
- Pruim schoof van paars naar lavendel en violet, weg van het roze van Avondgloed.
- De nieuwe waarden zijn gekozen met de toetsen die er al stonden: contrast op `bg` en `panel`, afstand tot groen,
  oranje en rood, tot de categoriekleuren, en `knopTekst` op het verloop.
- ⚠️ **Dit zijn nieuwe kleurwaarden en dus de huisstijl** (QS8-722). Quinten koos A ("de accenten herzien"); de
  waarden zelf keurt hij goed via de afdrukken.
- Toets: `src/shared/theme/accentafstand.test.ts`, alle 21 paren per modus.

## 9. K61 A — de toon "blauw"

De symbooltoon `blauw` las één vaste waarde (`pictogramkleuren….blauwRand`) in elk uiterlijk. Nu leest hij het
palettoken `info`. B en de C-paletten houden die oude waarde (`#60a5fa`, `#1d4ed8`); in A, waar die waarde nu het
accent is, is `info` het oude blauwgroen van A (`#22d3ee`, `#085873`). Toets in `symbooltoon.test.ts`: `info`
ligt in elk palet op ten minste 10 van `knop`, `accent`, groen, oranje, rood en grijs, en haalt 3:1 op zijn rondje.

## 10. Wat níet gemeten is

- Native (iOS, Android): het laden van Inter, de familienamen per gewicht en de tabulaire cijfers zijn op het web
  gemeten en niet op een toestel. Dat is een aanname.
- "Eén hoofdknop per scherm": zie §1.
- De afdrukken staan in `docs/afdrukken/qs8-1064/`; daar ziet Quinten wat de nieuwe accenten doen.

## 11. Drie fixes na de beoordeling van Quinten (24-12-2026)

Quinten keurde deel a goed op voorwaarde van drie fixes (reactie op QS8-1064, 12:22 UTC). Afdrukken in
`docs/afdrukken/qs8-1064-fix/`.

1. **De placeholder van de Dagzet werd afgekapt bij tekst 17.** Het veld is nu meerregelig (`Dagzetveld` in
   `src/schermen/vandaag/Dagzet.tsx`).
   - **Afgewezen:** een korter voorbeeld. Dat past op 390 en kapt op een smaller scherm toch weer af.
   - Een regeleinde was in de database al toegestaan (`daily_moves_body_len`, 1 tot 2000 tekens), en het schema weigert
     het niet.
   - **Aanname:** dat een Dagzet nu een regeleinde kan bevatten, is geen inhoudelijke verandering. Het blijft een regel
     uit je dagboek.
2. **De verlopen van Avondgloed en Koraal leken in donker op elkaar.**
   - 📏 De eerste tinten van het accentverloop lagen op 8,4. Dat was het enige paar accenttinten onder `MIN_AFSTAND`.
   - Koraal begint nu op rozewit (`#fecdd3`) in plaats van perzik (`#fdba74`). De afstand tot Avondgloed is 19,1, tot
     Pruim 12,0 en binnen het eigen verloop 20,7. De knoptekst haalt overal 6,52:1.
   - Een nieuwe toets in `uiterlijken.test.ts` houdt per modus elke tint van elk accentverloop op `MIN_AFSTAND` van
     dezelfde tint van elk ander.
   - De achtergrondverlopen toetst hij niet. Die beginnen op de eigen `bg`, en in licht liggen die bleke gronden per
     ontwerp binnen 10 van elkaar.
3. **Een uitgeschakelde gevulde knop was in licht te bleek.**
   - Licht is nu 0,75 in plaats van 0,55, en dan zonder verloop (`uitgeschakeldeDekking` in
     `src/shared/theme/knop.ts`). Op 0,75 haalt de effen vulling in alle zeven lichte paletten minstens 3,21:1 tegen het
     paneel en een afstand van 11,5 tot aan.
   - 📏 Met verloop haalde geen enkele dekking beide drempels. Vanaf 0,7 blijft de felle eerste tint van Pruim te dicht
     bij aan, en onder 0,72 haalt B geen 3:1.
   - Donker is niet veranderd: 0,55, met verloop.
   - ⚠️ **Twee componenten tekenen een gevulde knop:** `Button` en `Pictogramknop` (een hoofdknop met symbool). De eerste
     versie van de fix dekte alleen `Button`, en de afdruk vond het. `tests/render/uitgeschakelde-knop-qs8-1064.test.ts`
     toetst nu allebei.
