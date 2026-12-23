# Afdrukken QS8-1042 na de merge met main (e61b41cb)

Dezelfde vier schermen als `../na/`, opnieuw gemaakt na de merge van `origin/main` (e61b41cb) in deze tak: de echte
webexport in Chromium, 390 breed, dubbele pixeldichtheid, uiterlijk B en C-baai, licht en donker, met een nagebootste
Supabase (elk verzoek krijgt een vast antwoord; de profielrij en de uiterlijkvoorkeur zijn verzonnen).

**Wat gelijk is.** Het veld met de microfoon ernaast is pixel-identiek aan `../na/` op alle zestien afdrukken: bij Nieuw
doel en Nieuwe groep van de kop tot en met het eerste veld, bij De Lijst het hele invoerveld, leeg en met drie regels tekst.

**Wat anders is, en waar het vandaan komt.** Alle verschillen staan ook op main zelf (zelfde afdruk van e61b41cb zonder
deze tak); geen ervan komt uit de merge:

- De Lijst heet **To-do**, en onder het veld staan de knoppen **Omschrijving**, **Datum** en **Splits met AI**, en daaronder
  **Foto kiezen** (batch M). Daardoor is de kaart hoger en schuift de rest omlaag. `lijst-omschrijving-*` is 1688 hoog in
  plaats van 1200: de goedgekeurde was bijgesneden.
- **Nieuw doel** vraagt direct onder de titel of het doel over gezondheid of een verslaving gaat (Ja / Nee / Zeg ik liever
  niet, QS8-1007). De rest van het formulier schuift omlaag.
- **Nieuwe groep**: de uitleg onder "Wat ziet de groep van elkaar?" is langer (wat de groep sinds QS8-923 ziet).

Het afdrukscript is niet gecommit, net als bij `../na/`.
