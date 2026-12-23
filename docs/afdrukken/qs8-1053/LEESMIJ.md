# Afdrukken QS8-1053

Het scherm Vandaag met het blok "Wacht nog op je buddy". 390 breed, dubbele pixeldichtheid, uiterlijk B en C-baai, licht en
donker.

Sanne heeft twee weken van 14-12 ingediend:

- **"Drie lessen Duolingo"** hangt aan Taalmaatjes (quorum 2). Femke keurde goed. Daarna zette Sanne Ruben eruit, die nog niet
  gestemd had. Daarmee is de bevroren drempel niet meer te halen, en 0428 zet de stempel.
- **"Twee keer hardlopen"** hangt aan een andere groep en wacht gewoon op Joris.

- `vandaag-*`: de kop van het blok met de eerste week.
- `regel-*`: dezelfde week. Eronder staan tekst A en de knop "Naar het doel", en daaronder de gewone tweede week, zonder regel.

**Wat dit is:** de echte webexport van deze tak (`expo export --platform web`) in Chromium. De lokale database draait erachter,
met alle migraties tot en met 0431 en haar RLS. Ruben is eruit gezet met `verwijder_lid()` en het JWT van Sanne. Wat er onder
de week staat, komt uit `mijn_weken_zonder_termijn()`.

**Wat dit niet is:**

- Aanmelden is nagebootst: het JWT is lokaal getekend.
- De mensen en doelen zijn verzonnen.
- iOS en Android zijn niet afgedrukt.
- Het afdrukscript is niet gecommit. Dit zijn afdrukken voor een review, geen test.
