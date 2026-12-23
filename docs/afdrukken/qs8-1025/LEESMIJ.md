# Afdrukken QS8-1025: Statistiek blijft niet eindeloos laden

Links staat `main` (`9baf971e`), rechts deze tak (`57765aa6`). Breedte 390, schaal 2, Chromium; uiterlijk B en C-baai,
donker en licht. Beide kanten zijn de echte webexport, met een nagebootste Supabase erachter. De gegevens zijn
verzonnen, de plaatjes zijn tot 256 kleuren teruggebracht, en het afdrukscript is niet gecommit.

- **`statistiek-fout-*`**: het ophalen van `completions` geeft een serverfout (500). Links laadt het scherm eindeloos.
  Rechts staat de foutstaat van `AsyncView`, met "Opnieuw proberen" als symboolknop. De afdruk is ruim drie seconden na
  het laden gemaakt.
- **`statistiek-leeg-*`**: geen enkele voltooiing. Links en rechts zijn pixel voor pixel gelijk: de lege staat werkte
  op `main` al. Hij staat erbij omdat het issue hem noemt.

## Om zelf te beoordelen

- De foutstaat heeft geen symboolrondje. QS8-998 geeft dat rondje aan lege staten. De foutstaat is de gedeelde van
  `AsyncView`, dezelfde als op elk ander scherm, en die is hier niet veranderd.
