# Het antwoord op de gevoeligheidsvraag staat apart (QS8-955, deel a)

Besluiten van Quinten, 22-12-2026: q12 (de vraag bij het aanmaken), h12 (bestaande doelen krijgen haar één keer),
h17 (bevestiging per groep, vervalt bij ontkoppelen) en h18 (b).

## h18 wijkt af, en dat staat hier met opzet

Een gezondheids- of verslavingsdoel **mag** in een teamgroep, en via de matcher ook naar onbekenden, mits de
gebruiker daarvoor **per groep uitdrukkelijk** bevestigt (AVG art. 9; doorklikken telt niet). Dat wijkt af van de
regels "teamgroepen streng" en "onbekenden beschermd" (CLAUDE.md, domeinregel 4 en 7). Het advies was weigeren.
Voor teamgroepen hangt dit samen met de DPIA en de ondernemingsraad: een toestemming tegenover een werkgever is
niet vanzelf vrij. Dat is een open punt vóór zakelijk gebruik.

## Wat deel a doet, en wat niet

- Een eigen tabel `doel_gevoeligheid`, alleen leesbaar en schrijfbaar voor de eigenaar. Niet op `goals`: die rij
  leest de groep, en RLS kan geen kolommen beperken. Geen rij is "niet beantwoord".
- De vraag staat op *Nieuw doel* (verplicht, niets voorgeselecteerd) en op het doelscherm zolang er geen antwoord is.
- **Er wordt nog niets geweigerd.** De grens op `goal_group_links`, de bevestiging per groep, de matcher en de
  uitnodigingskaart zijn deel c. De tekst belooft daarom alleen dat het antwoord van de gebruiker alleen is.
- `/doel/plan` vraagt het hier niet: QS8-965 zet de vraag daar vóór de AI-aanroep. Zulke doelen krijgen haar op het
  doelscherm.

## Aannames

- De eigenaar mag zijn antwoord wijzigen (knop op het doelscherm), niet weghalen. **Open voor Quinten:** wissen,
  en een optie "zeg ik liever niet". Onder AVG art. 7 lid 3 moet intrekken even makkelijk zijn als geven; of een
  verplichte vraag een vrije toestemming geeft, is een juridische vraag.
- "Alleen jij" betekent: geen andere gebruiker. Beheer (service_role, dashboard) kan het lezen.
- Een mislukte opslag na het aanmaken houdt het doel; het doelscherm vraagt opnieuw.
- Er bestaat nog geen AVG-export. Komt die, dan hoort deze tabel erin. Accountverwijdering neemt de rij mee (cascade).
