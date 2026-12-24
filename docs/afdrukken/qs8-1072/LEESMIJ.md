# Afdrukken QS8-1072: één foutvorm met "Opnieuw proberen" in de rest van de app (K28 vervolg)

Elk scherm laat zien wat er staat als zijn deelverzoeken mislukken. B en C-baai, donker en licht, 390 breed.
Vóór (`voor/`) komt van `main` dab985fd, na (`na/`) van deze tak. Gemaakt met `maak-afdrukken.mjs` op een echte
webexport met een nagebootste Supabase. Alle gegevens zijn verzonnen.

| Scherm | Wat er mislukt | Vóór | Na |
|---|---|---|---|
| `vandaag-fout` | weekdoelen, beoordelingen, weekpassen | (ongewijzigd t.o.v. #1099) | één melding bovenaan, ook voor de zijkolom |
| `groep-deel` | alles behalve de groep en de leden | een rij rode zinnen en losse refresh-pictogrammen per blok | één melding "Een deel van deze groep kon niet geladen worden." met één knop |
| `groep-een` | het klassement | idem, voor wat er in de nabootsing misgaat | één melding |
| `groep-hoofd` | de groep zelf | de gedeelde foutvorm (al zo) | de gedeelde foutvorm met de nieuwe tekst |
| `leden` | porren | een rode zin zonder knop | de gedeelde vorm met "Opnieuw proberen" |
| `prestaties` | XP en niveau | een zin met een refresh-pictogram | de gedeelde vorm |
| `profiel` | meldingen | een zin met een refresh-pictogram | de gedeelde vorm |
| `privacy` | blokkades | "Dat lukte niet" met een refresh-pictogram in plaats van een knop | de gedeelde vorm met "Opnieuw proberen" |
| `todo` | de fotostrook | een rode zin met een pictogram | de gedeelde vorm; de zin zegt dat je taken er gewoon staan |
| `doel` | het weekplan | een rode zin met een onderstreepte link | de gedeelde vorm in de weekplankaart |
| `geen-profiel` | het profiel (op `/overzicht`) | "Dat lukte niet" met een refresh-pictogram | de gedeelde vorm, met de tekst dat er niets verloren gaat |

Twee kanttekeningen:

- In `groep-een` mislukt in de nabootsing ook de teller ("De teller kon niet geladen worden"). Die zin blijft staan
  zoals het plan zegt; alleen zijn eigen knop is weg.
- Op Vandaag staat bij de Dagzet nog een rode zin met een refresh-pictogram ("Een nieuwe Dagzet is nu alleen voor
  jou"). Dat is bewust: die zin zegt wat er nu waar is, en de knop ververst alleen de groepskeuze. Hij staat met
  reden in het register van de grendel.

Niet afgedrukt, wel getoetst: Groepsbeheer (een directe sprong naar de route belandt in deze nabootsing op Vandaag),
het deelpaneel van Week delen (opent pas na een tik) en `TabFout` (alleen bij een renderfout). Die drie staan in
`tests/render/blokfout-qs8-1072.test.ts`, `tests/render/verzoekenkaart-fout-qs8-1023.test.ts` en
`tests/render/week-delen.test.ts`.
