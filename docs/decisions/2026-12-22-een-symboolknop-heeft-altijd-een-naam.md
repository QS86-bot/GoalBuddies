# Een symboolknop heeft altijd een naam (QS8-1000)

**Datum:** 22-12-2026. **Besluit van Quinten:** keuze 7 tot en met 11 bij QS8-995, op de lijst van 340 knoppen
(`KNOPPEN.md` op de voorstelbranch van QS8-995).

## Wat er geldt

- Opslaan, versturen, toevoegen, annuleren, vorige, volgende, meer laden en de ingangen naar een ander scherm zijn een
  symbool.
- Woorden blijven bij: afronden, de knoppen zonder herkenbaar symbool, bevestigen, goedkeuren, stoppen, uit een groep
  gaan, account en toestemming, en alles rond een straf of belofte.
- Delen en verwijderen zijn een symbool met de tekst ernaast. De prullenbak is rood omlijnd.
- Een losse symboolknop staat in de kop van zijn kaart (`Sectie acties`) of naast de paginatitel (`Screen acties`,
  `Paginakop acties`).

## Hoe

`Button` kreeg `symbool` en `metTekst`. De tekst blijft verplicht en wordt de naam voor de schermlezer en de tooltip. Een
symboolknop zonder naam kan zo niet bestaan, en de knoppen hoefden niet herschreven te worden naar `Pictogramknop`.

`tests/beloftes/symboolknoppen-qs8-1000.test.ts` bewaakt de uitzonderingen op twee manieren: een lijst met sleutels voor
de knoppen van vandaag, en woorden (weggooien, intrekken, goedkeuren) voor de knop van morgen.

## Waar dit afwijkt van de lijst

| Knop | Lijst | Gebouwd | Waarom |
|---|---|---|---|
| Annuleren in de gedeelde bevestigingsvraag | symbool | tekst | Quinten noemt bevestigen als uitzondering, en `Bevestiging.tsx` legt vast dat annuleren daar een volwaardige knop is en geen kruisje |
| Afronding aanvragen (teamdoel) | symbool | tekst | valt onder afronden |
| Buddy's zoeken, ook opnieuw | symbool | tekst | is ergens aan beginnen met anderen |
| Naar de groep of profiel afmaken (uitnodiging) | symbool | tekst | dezelfde knop heeft twee namen, en één daarvan gaat over je account |
| Een held kiezen | symbool | tekst | de tekst is de naam van de held |
| Nodig iemand uit | symbool | symbool met tekst | delen heeft altijd de tekst ernaast |

De knop onderaan een pagina (terug, of naar het overzicht) blijft onderaan staan en gaat niet naast de titel. Daar staat
al de pijl terug, en onderaan een lange pagina heb je hem juist nodig.

## Wat de tests leerden

`knoppen()` in `tests/render/scherm.ts` gaf alleen zichtbare tekst. Een toets als "deze knop staat er niet" bleef daardoor
groen zodra de knop een symbool werd. De hulpfunctie geeft nu de naam terug.
