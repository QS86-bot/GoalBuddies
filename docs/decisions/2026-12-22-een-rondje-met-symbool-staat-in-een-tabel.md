# Een rondje met symbool staat in een tabel, niet in een scherm

**22-12-2026, QS8-996.** De keuzes voor symbool en toon zijn van Quinten (QS8-995); dit gaat over de vorm in de code.

## Wat er gekozen is

1. **Eén tabel**, `src/shared/ui/kaartsymbolen.ts`. Een scherm noemt de kaart (`symbool="deadline"`), niet het symbool of
   de kleur. De kaart Deadline bestaat in drie toestanden; los ingevuld zouden die uit elkaar lopen.
2. **Vijf tonen**, `src/shared/theme/symbooltoon.ts`, allemaal bestaande kleurwaarden. `merk` is `knop` en niet `accent`:
   `accent` haalt op zijn eigen tint in B (licht) 2,84:1, onder de eis van 3:1. Blauw is `blauwRand` van de pictogrammen,
   want geen palet heeft een blauw. Er is geen rood: dat is alleen deadline-risico.
3. **Het rondje staat in de bestaande inspringing.** 30 breed plus 6 ruimte is de 36 waar een kop op een aanraakscherm al
   stond, dus daar verspringt niets. Met een muis gaat een sectie met rondje van 19 naar 36.
4. **Het rondje is versiering.** Het is weg voor een schermlezer en zegt nooit iets wat de titel niet zegt.

## Afgevallen

- **Symbool en toon als losse props per scherm:** flexibeler, maar dan is de tabel van Quinten nergens meer terug te vinden.
- **Zoeken op de tekst van de kop** (zo werkte het prototype): breekt stil bij een andere taal of een nieuwe formulering.

## Wat het bewaakt

`src/shared/theme/symbooltoon.test.ts` meet 3:1 op alle veertien paletten. `tests/render/symboolrondje-qs8-996.test.ts` toetst
dat het rondje weg is voor een schermlezer, dat elke rij uit de tabel op een kaart staat en dat oranje alleen staat waar iets op
jou wacht. Alle vier de beloftes zijn met de hand gebroken en werden rood.
