# Eén lijnset, een raakmaat van 44 op drie plekken, en het verloop van C — QS8-1064 deel b

Datum: 24-12-2026. Issue: QS8-1064 (hoofdissue QS8-1043, expertronde T3). Deel a staat in
`docs/decisions/2026-12-24-een-lettertype-en-een-typeschaal.md`.

De keuzes zijn van Quinten (bundel QS8-1043, 24-12-2026): K53 A, K54 A, K55 A, K57 A, K59 A. Dit document legt vast
hoe ze gebouwd zijn en welke aannames daarbij gedaan zijn.

## K53: één lijnset

**Gekozen:** Lucide (`lucide-react-native`, ISC) in plaats van MaterialCommunityIcons. `@expo/vector-icons` is uit
`package.json` gehaald; niets gebruikte het nog.

**Waarom Lucide.** Het is een set van alleen lijnen met één lijndikte, en dat is wat K53 vraagt ("één lijnset").
MaterialCommunityIcons mengt gevulde en omlijnde tekens. Lucide tekent met `react-native-svg`, en dat stond er al
(`Pictogram`, `Afvinkcirkel`). Er komt dus één pakket bij en er gaat er één af.

**Hoe.**

- `src/shared/ui/lijnset.ts` is de enige plek die Lucide kent. De sleutels zijn de glyphnamen die de schermen al
  gebruikten. Zo blijven de keuzes van Quinten per knop (QS8-912), per kaart (QS8-996) en per gebied (A55) staan. Alleen
  het stelsel verandert. Een scherm schrijft nog steeds `glyph="pencil-outline"`.
- Elke import is los (`lucide-react-native/icons/<naam>`). Metro schudt geen bomen, en via de hoofdingang zou de hele set
  in de webbundel komen.
- `Lijnpictogram` tekent alles met lijndikte 2.

**Eén pictogram per betekenis.**

- In de lijnset wijst geen enkel paar namen naar hetzelfde pictogram.
- In `KAARTSYMBOLEN` kregen vijf rijen een eigen pictogram:

  | Rij | Pictogram nu | Had hetzelfde pictogram als |
  |---|---|---|
  | `openstaand` | zandloper | `deadline` |
  | `gedaan` | badge met vinkje | `prestaties` |
  | `getuigenis` | oog met kader | `zoZietJeGroepJe` |
  | `verlaten` | open deur | `uitloggen` |
  | `stand` | staafdiagram | `statistiek` |

- **Aanname:** `gedeeldMet` behoudt het pictogram van `groep`. Het gaat om de groep waar het doel in staat, dus om
  dezelfde betekenis.
- De knop voor sjablonen op Doelen kreeg een sjabloonpictogram. Het vergrootglas betekent nu alleen nog zoeken, en dat
  was precies het voorbeeld uit de bundel.

**Een cirkel alleen om een actie.** `Symboolrondje` tekent geen gevuld rondje meer. Het symbool staat los in zijn
toonkleur, in een vak van dezelfde maat, dus de titel ernaast verschuift niet. Een cirkel of rand staat alleen nog om
`Pictogramknop`.

**Aanname:** het meerkleurige `Pictogram` van de prestaties en de helden is een illustratie en geen pictogram. Het
blijft zoals het is (zie de kop van `Pictogramknop.tsx`).

## K54: de hoofdknop altijd met tekst

Deel a zorgde ervoor dat een primaire symboolknop altijd zijn tekst toont. De primaire knoppen die alleen tekst
hadden, zijn in deel b niet aangevuld. Het kiezen van een symbool per knop is een visueel besluit (zie de kop van
`kaartsymbolen.ts`), en het is als vraag teruggelegd bij orchestrator B.

**Deel c (besluit Quinten 24-12-2026, 13:19 UTC):** B195 doet per knop een voorstel, en Quinten beoordeelt elk voorstel
in `docs/afdrukken/qs8-1064-c/`.
- 📏 **Het zijn er 41 en niet ongeveer zestig.** De eerste telling las de props met een regex. Een `=>` in `onPress`
  sloot daar de tag af, zodat een `variant` die erna stond wegviel. De standaardvariant is `secundair`.
- Dezelfde handeling krijgt overal hetzelfde symbool. De tabel staat in de LEESMIJ van de afdrukken.
- Zes tekens uit de lijnset mogen nu ook op een knop (`PICTOGRAMKNOP_GLYPHS`): `lifebuoy`, `format-list-checks`,
  `account-multiple-plus-outline`, `office-building-outline`, `flag-checkered` en `comment-question-outline`.
- `tests/beloftes/hoofdknop-met-symbool-qs8-1064.test.ts` houdt het zo, en leest met de TypeScript-parser.
- **Aanname:** wat Quinten per knop afwijst, wordt een ander symbool en geen knop zonder symbool. K54 A zegt dat elke
  hoofdknop er een draagt.

**Een knop met symbool en tekst is 34 hoog**, net als een knop met alleen tekst. `Pictogramknop` had met tekst geen
verticale opvulling, en daardoor deed K55 hem met een muis zakken naar 24. 📏 In de build stond "Stuur de link" op 24
naast "Terug naar inloggen" op 34. Met tekst krijgt hij nu de opvulling van `knopmaat.norm`
(`tests/render/knophoogte-qs8-1064.test.ts`).

## K55: 44 voor de dagelijkse handelingen, 32 elders, 24 met een muis

- `RAAKMAAT_DAGELIJKS = 44` en `RAAKMAAT_MUIS = 24` zijn erbij gekomen, naast `RAAKMAAT_GROF = 32`.
- `raakminimum()` geeft met een muis nu 24 in plaats van geen minimum. Een knop van de norm is al 34 hoog, dus je ziet
  dat nergens.
- `raakDagelijks()` geeft 44 op een aanraakscherm. Hij staat op twee plekken, en `raakmaat.test.ts` legt die vast:
  1. het vinkje in een lijst (`Regel`): 44 bij 44, met negatieve marges, zodat de tekstkolom niet verschuift;
  2. de afvinkcirkel (`AANRAAK_MIN`, die al 52 was).
- **De tabbladen** hebben hun eigen besluit van Quinten uit T1 (QS8-1062, K01): `RAAKMAAT_TAB`, 44, ook met een muis.
  - Deel b gaf de tabs eerst `raakDagelijks()`, en met een muis is dat 24.
  - Bij de merge van T1 is de versie van K01 gehouden. Die gaat over precies die plek en is strenger.
  - De onderbalk van T1 heeft geen kopknop meer.
- Dit verruimt het besluit van 14-12-2026 (`2026-12-14-de-vormtaal-van-de-status-tracker.md`) op die drie plekken,
  samen met K01.
  Elders geldt het nog.

## K57: een vinkje vóór de gekozen optie

`Choice` toont een vinkje in het accent vóór de tekst van de gekozen knop. `Keuzelijst` had het vinkje al, maar erachter.
Daar staat het nu ook ervoor. `Meerkeuzelijst` gebruikt vakjes, en die zijn al zonder kleur te lezen.

## K59: het verloop van C op scherm, hoofdknop en kopbalk

- **Scherm:** `Screen` tekent in C het achtergrondverloop van boven naar beneden. In A en B blijft het de vlakke `bg`.
  Dat tekst ook halverwege het verloop 4,5:1 haalt, toetste `uiterlijken.test.ts` al.
- **Hoofdknop:** gebouwd in deel a (`Knopvulling`).
- **Kopbalk:** `Kopbalk` is een streep van 4 px in het accentverloop boven de kop van elk scherm. In A en B tekent hij
  niets.

## Testopstelling

Vitest laadt `lucide-react-native` nu inline (`vitest.config.mts`). Zonder die instelling haalt Node het pakket zelf op.
Dan lopen de `react-native`-imports langs de mocks, en elke rendertoets valt om op Flow. De SVG-mocks in
`tests/render/scherm.ts` en `tests/browser/harnas/svg-stub.tsx` kennen nu ook `Svg`, `G`, `Rect`, `Line`, `Polygon` en
`Ellipse`.

## Wat niet gemeten is

- iOS en Android: daar is niets gedraaid. Lucide tekent native met `react-native-svg`, net als `Pictogram`.
- De omvang van de webbundel ten opzichte van `main` is niet gemeten. Wel gemeten, met een verse `expo export --platform
  web --source-maps`:
  - het lettertype van MaterialCommunityIcons staat niet meer in `dist`;
  - de maps bevatten 107 losse Lucide-modules: de 103 imports plus 4 aliasbestanden van Lucide.

## Bijvangst: de auditcontrole

`npm audit` biedt voor `css-what` en `domutils` geen reparatie meer aan. Eerst bood het een brekende aan: een downgrade
van `react-native-svg` naar 10.0.0. Die valt weg omdat Lucide `react-native-svg` ≥12 vraagt. Het pad en het risico
veranderen niet.

De verse bouw geeft:

- **nul** treffers op beide markers;
- 388 treffers op de controlegrep `supabase`;
- geen bron uit `css-select`, `css-what` of `domutils` in de maps.

De rijen in `scripts/audit-controle.mjs` staan op `reparatie: 'geen'`, met die meting erbij.
