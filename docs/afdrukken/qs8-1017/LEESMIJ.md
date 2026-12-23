# Afdrukken QS8-1017

Het scherm Vandaag met het blok "Wacht nog op je buddy", 390 breed, dubbele pixeldichtheid, uiterlijk B en C-baai, licht en
donker. Sanne heeft twee eerdere weken ingediend. De week van 14-12 hoort bij een doel dat nog gedeeld is met een groep met een
actieve buddy. De week van 07-12 hoort bij een doel dat ze daarna zelf ontkoppeld heeft.

- `vandaag-*`: de kop van het blok met de eerste week.
- `regel-*`: de tweede week, met eronder de nieuwe regel en de knop "Naar het doel".

**Wat dit is:** de echte webexport van deze tak in Chromium, met de lokale database (alle 369 migraties) en haar RLS erachter.
Het doel is ontkoppeld met `ontkoppelDoelVanGroep()` en het JWT van de eigenaar.

**Wat dit niet is:** aanmelden is nagebootst, en de mensen en doelen zijn verzonnen. iOS en Android zijn niet afgedrukt. Het
afdrukscript is niet gecommit: dit zijn afdrukken voor een review en geen test.

**Niet van deze wijziging:** op de weekkaart zelf staat ook bij de ontkoppelde week nog "Gehaald: wacht op je buddy". Die regel
komt uit `WeekdoelKaart` en verandert hier niet.
