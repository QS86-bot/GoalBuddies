# Knoppen in één blok staan in één rij (QS8-1024)

**Datum:** 23-12-2026
**Besluit:** Quinten, via orchestrator B (MC 1a, 2a, 3a)
**Afdrukken:** `docs/afdrukken/qs8-1024/`

## Aanleiding

Quinten zag knoppen die bij elkaar horen niet strak naast of onder elkaar staan. Zijn twee voorbeelden waren de
microfoon met opslaan (de microfoon rechts onder het veld, opslaan links in een eigen regel) en aanpassen met de
schuifpijlen (bij de mijlpalen verdween de pijl aan de rand, dus potlood en prullenbak stonden per regel elders).

📏 Gemeten vóór de bouw: ongeveer 93 knoppenblokken, met een tussenruimte van 5, 6, 8 of 11 px en ongeveer vijftien
eigen rijstijlen. De hoogtes waren al gelijk: een tekstknop en een `Pictogramknop` zijn allebei 30 px op desktop en
44 px op aanraak. `Button` en `Pictogramknop` zijn daarom niet aangeraakt.

## Besluit

1. **MC 1a: één rij, links, 8 px, op het midden.** Knoppen die bij elkaar horen staan in één rij, links uitgelijnd,
   8 px tussenruimte (`space.blokGap - 3`), op het midden uitgelijnd en met omslaan als de breedte op is. De
   microfoon staat vooraan in dezelfde rij als de knoppen van zijn veld.
2. **MC 2a: een pijl aan de rand is uit en niet weg.** De pijl omhoog bij het eerste item en omlaag bij het laatste
   staan er grijs (`disabled`), zoals de To-do al deed. Dat geldt voor de mijlpalen, de weekplanstappen, "vorige" in
   de uitleg en "vorige" in de vragenlijst.
3. **MC 3a: één gedeelde rij voor alles, plus een ratel.** `Knoppenrij` in `src/shared/ui/Knoppenrij.tsx` is het
   component, en `knoppenrij` is de stijl voor wie een `View` met een eigen `StyleSheet` houdt. `Field` kreeg
   `knoppen` (in de rij achter de microfoon) en `onderschrift` (een teller of hulpregel tussen veld en rij).

## Hoe het afgedwongen wordt

`npm run knoppenrij:controle` (`scripts/knoppenrij-controle.mjs`) leest elke `.tsx` in `app/` en `src/` en wordt
rood bij:

- een `View`, `Card` of `Sectie` met twee of meer knoppen die geen `Knoppenrij` of gedeelde stijl is;
- een `Field` met een losse knop of rij eronder (die hoort in `knoppen`);
- een fragment dat een component teruggeeft met twee of meer knoppen.

Het is een ratel met plafond 0, en hij is dus tweezijdig, zoals `regel15:controle`. Vier blokken staan met reden in
`UITZONDERINGEN`: twee keuzelijsten (onder elkaar op volle breedte), de maandbediening van `DatumKeuze` en de voet
van een chatbericht. Een uitzondering die niets meer uitzondert is rood.

De ijking per grendel staat in de kop van `tests/scripts/knoppenrij-controle.test.ts`. De naad, `Field` naar
`Microfoon` naar `Knoppenrij`, toetst `tests/render/knoppenrij-qs8-1024.test.ts` in de DOM. MC 2a toetst
`tests/beloftes/knoppenrij-qs8-1024.test.ts`.

## Wat de controle niet ziet

- Een eigen component dat zelf twee knoppen tekent, telt in zijn eigen bestand en niet waar het gebruikt wordt.
- Een knop als prop (`acties`, `knoppen`) telt niet bij het blok. Die keuze ligt bij het ontvangende component, en
  `Kopregel` en `Field` gebruiken de rij.
- Een knoppenrij die visueel klopt maar inhoudelijk geen blok is (twee knoppen die toevallig naast elkaar staan),
  vindt hij als blok. Dat is gewild, want ze horen dan ook in één rij te staan.

## Aanname

De schuifpijlen van de mijlpalen staan nu altijd in beeld. Dat maakt elke regel twee knoppen breder bij één
mijlpaal. Bij een smal scherm slaat de rij om; dat is in de afdrukken op 390 px bekeken en niet op 320 px.
