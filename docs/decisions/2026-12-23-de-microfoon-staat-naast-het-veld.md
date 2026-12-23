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

## Grendel

`tests/render/microfoon-naast-veld-qs8-1042.test.ts` rendert `Field` met een veld van één regel en een van meerdere
regels, en toetst op de DOM:
1. dat de microfoon in dezelfde rij staat als het invoerveld, en ná het veld;
2. dat die rij een rij is (`flex-direction: row`) en bovenaan uitlijnt;
3. dat de microfoon niet in een `Knoppenrij` staat.

Met de hand gebroken, op drie manieren (knop terug in de rij, rij als kolom, knop vóór het veld). Elke keer werd de
bedoelde toets rood. De ijking staat in de kop van de test.

## Aanname

De varianten zijn op het advies van B173 gekozen (1a, 2a, 3a) tot het besluit van Quinten binnen is. Wijkt het
besluit af, dan wordt dit document aangepast.

Afdrukken staan in `docs/afdrukken/qs8-1042/` (`mc/` voor de keuze, `voor/` en `na/` voor `Field` in de vormen die
de schermen gebruiken). Ze zijn gemaakt met de echte componenten in react-native-web op 390 breed. Het zijn geen
afdrukken van hele schermen.
