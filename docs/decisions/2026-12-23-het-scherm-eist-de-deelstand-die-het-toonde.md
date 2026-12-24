# Het scherm eist de deelstand die het toonde

QS8-908, 23-12-2026. Uit de securityreview van het To-do-scherm.

**Het geval.** Telefoon en laptop tonen allebei "omschrijving niet gedeeld". Op de laptop zet je delen aan. Op de
telefoon pas je de tekst aan en typt er iets bij dat alleen voor jou is. De update liet `gedeeld_met` staan, dus de
groep las het meteen.

**Wat er nu geldt.** `schrijfOmschrijving()` neemt de deelstand die het scherm toonde en eist hem in de update
(`gedeeld_met is null` of `= groep`). Klopt hij niet, dan raakt de update nul rijen en zegt het scherm dat de taak
elders gewijzigd is. Na elke wijziging, ook een mislukte, leest het scherm opnieuw. Het bewerkformulier zegt dat de
groep meeleest zolang dat zo is.

**Gesloten groepen.** `leesGeslotenGroepen()` stelt dezelfde vier vragen als de policy van 0367 (team, automatisch,
vindbaar, ooit vindbaar). De database blijft de grendel; dit bepaalt alleen wat het scherm aanbiedt en belooft.
`tests/rls/taakdetails.test.ts` houdt de twee naast elkaar.

**Wat dit niet is.** Een wijziging van de tekst zelf op een ander toestel wordt niet gemerkt: de laatste wint, zoals
elders in de app.
