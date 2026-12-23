# De microfoon staat naast het veld, niet eronder (QS8-1042)

**Datum:** 23-12-2026
**Aanleiding:** verzoek van Quinten, letterlijk: *"Wanneer er een tekstbalk is en er is de mogelijkheid om de tekst
in te spreken, dan wil ik de button met microfoontje rechts naast de tekstbalk, dus niet eronder."*

## Wat er was

QS8-1024 zette de knoppen van een blok in één `Knoppenrij`, en de microfoon stond daarin vooraan, links onder het
veld, naast Opslaan. De microfoon hoort bij het veld en niet bij de actierij.

## Wat er nu is

- `Microfoon` (in `src/shared/ui/Microfoon.tsx`) neemt het invoerveld als `invoer` en zet de microfoon er rechts
  naast, in één rij (`testID="veld-met-microfoon"`).
- **V1a:** bij een veld van meerdere regels staat de microfoon bovenaan, gelijk met de eerste regel. Hij schuift niet
  mee als het veld groeit.
- **V2a:** het is een losse symboolknop (`Pictogramknop` met `naastVeld`), even hoog en breed als een veld van één
  regel (`VELD_EEN_REGEL` in `raakmaat.ts`, 32 px). Op een aanraakscherm is hij nooit kleiner dan de raakmaat.
- **V3a:** de knoppen van het veld staan in hun eigen `Knoppenrij` eronder, links, ook als er maar één over is. Er
  komt geen tweede vorm bij voor een rij met één knop.

Er is maar één plek die de microfoon tekent, en die wordt alleen vanuit `Field` gebruikt. Elk scherm met een
inspreekbaar veld krijgt de wijziging dus tegelijk. Geen scherm bouwt hem zelf na.

## Een veld van meerdere regels groeit mee

Bevinding van Orchestrator B op de na-afdruk: bij een veld van meerdere regels viel de derde regel half weg. Dat was
er vóór deze wijziging ook al: react-native-web tekent een `textarea` met een vaste hoogte van twee regels. Sinds de
microfoon ernaast staat is het veld smaller, en dan loopt tekst sneller over. `Field` laat een veld van meerdere regels
op web nu meegroeien met zijn inhoud (`useMeegroeien`: `onContentSizeChange` geeft de hoogte van de inhoud, plus de rand
van 1 boven en onder). Op native groeit zo'n veld zelf.

⚠️ Het veld groeit mee, maar krimpt niet als je tekst weghaalt: de `scrollHeight` van een `textarea` is nooit kleiner
dan zijn eigen hoogte. Niet erg voor een formulier, en wel de reden dat dit geen vaste hoogte per regel is.

## Grendel

`tests/render/microfoon-naast-veld-qs8-1042.test.ts` rendert `Field` met een veld van één regel en een van meerdere
regels, en toetst op de DOM:
1. dat de microfoon in dezelfde rij staat als het invoerveld, en ná het veld;
2. dat die rij een rij is (`flex-direction: row`) en bovenaan uitlijnt;
3. dat de microfoon niet in een `Knoppenrij` staat;
4. dat een veld van meerdere regels de hoogte van zijn inhoud krijgt, plus de rand.

Met de hand gebroken, op vier manieren (knop terug in de rij, rij als kolom, knop vóór het veld, de meegroeistijl weg). Elke keer werd de
bedoelde toets rood. De ijking staat in de kop van de test.

## Besluit en afdrukken

**Besluit van Quinten, 23-12-2026:** 1a, 2a en 3a, via de MC van Orchestrator B. Dat is ook wat geadviseerd was.

Afdrukken staan in `docs/afdrukken/qs8-1042/` (`mc/` voor de keuze, `voor/` en `na/` voor `Field` in de vormen die
de schermen gebruiken), gemaakt met de echte componenten in react-native-web op 390 breed. Daarnaast staan in
`schermen/voor` en `schermen/na` drie echte schermen (Nieuw doel, Nieuwe groep, De Lijst) uit de webexport met de
nagebootste Supabase van de browsertest, in B en C-baai, licht en donker, op 390 breed. `lijst-omschrijving-*`
toont De Lijst met een lange taak ingevuld: voor valt de eerste regel weg, na groeit het veld mee.

Het vierkantje rechtsonder bij het wachtwoordveld in de eerste afdrukken was de stub van het oogsymbool in het
harnas, geen knop van de app. De afdrukken zijn opnieuw gemaakt met het echte oog.
