# Het antwoord op de gevoeligheidsvraag staat apart (QS8-955, deel a)

Besluiten van Quinten, 22-12-2026: q12 (de vraag bij het aanmaken), h12 (bestaande doelen krijgen haar één keer),
h17 (bevestiging per groep, vervalt bij ontkoppelen) en h18 (b).

## h18 wijkt af, en dat staat hier met opzet

Een gezondheids- of verslavingsdoel **mag** in een teamgroep, en via de matcher ook naar onbekenden, mits de
gebruiker daarvoor **per groep uitdrukkelijk** bevestigt (AVG art. 9; doorklikken telt niet). Dat wijkt af van de
regels "teamgroepen streng" en "onbekenden beschermd" (CLAUDE.md, domeinregel 4 en 7). Het advies was weigeren.
Voor teamgroepen hangt dit samen met de DPIA en de ondernemingsraad: een toestemming tegenover een werkgever is
niet vanzelf vrij. Dat is een open punt vóór zakelijk gebruik.

## "Zeg ik liever niet" telt als nee

Besluit van Quinten, 22-12-2026, tegen het advies in. **Een gezondheidsdoel met "liever niet" kan dus zonder
uitdrukkelijke bevestiging gedeeld worden**, ook in een teamgroep of met onbekenden. Dat is een bewuste keuze.
De waarde blijft als eigen antwoord bewaard; wie iets weigert leest de afgeleide kolom `gevoelig`, die alleen bij
"ja" waar is. Deel c toetst dat de koppeltrigger en de matcher met "liever niet" hetzelfde doen als met "nee".

## Wat deel a doet, en wat niet

- Een eigen tabel `doel_gevoeligheid`, alleen leesbaar en schrijfbaar voor de eigenaar. Niet op `goals`: die rij
  leest de groep, en RLS kan geen kolommen beperken. Geen rij is "niet beantwoord".
- De vraag staat op *Nieuw doel* (verplicht, niets voorgeselecteerd) en op het doelscherm zolang er geen antwoord is.
- **Er wordt nog niets geweigerd.** De grens op `goal_group_links`, de bevestiging per groep, de matcher en de
  uitnodigingskaart zijn deel c. De tekst belooft daarom alleen dat het antwoord van de gebruiker alleen is.
- `/doel/plan` stelt de vraag vóór de AI-aanroep (QS8-965) en bewaart het antwoord sinds QS8-1007 bij het nieuwe doel.
  Doelen uit `/doel/sjablonen` krijgen haar op het doelscherm.

## Aannames

- De eigenaar mag zijn antwoord wijzigen (knop op het doelscherm), niet weghalen. Een wisoptie komt er niet
  (besluit Quinten, 22-12-2026). Of dat onder AVG art. 7 lid 3 volstaat, is niet juridisch getoetst.
- "Alleen jij" betekent: geen andere gebruiker. Beheer (service_role, dashboard) kan het lezen.
- Een mislukte opslag na het aanmaken houdt het doel; het doelscherm vraagt opnieuw.
- Er bestaat nog geen AVG-export. Komt die, dan hoort deze tabel erin. Accountverwijdering neemt de rij mee (cascade).
