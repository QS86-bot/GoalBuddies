# Afdrukken QS8-1068 — expertronde T7

Vóór (`voor/`, `main` e37558f5, ná T1, T2 en T6) en na (`na/`, deze tak). Elk scherm in uiterlijk **B** en **C-baai**, donker en
licht, 390 breed, schaal 2. Gemaakt met `maak-afdrukken.mjs` in deze map: de echte webexport, een nagebootste
Supabase en verzonnen gegevens. Er ging geen verzoek de machine uit.

| Bestand | Keuze | Wat je ziet |
|---|---|---|
| `vandaag-nieuw-*` | K05 | Een account zonder doel. Vóór: "Nog geen weekdoelen" met uitleg over vloer en plafond. Na: "Begin met één doel", de knop "Mijn eerste doel maken" naar de Doelcoach en "Liever zelf invullen" als stille knop |
| `vandaag-fout-*` | K28 | De weekdoelen, de keuringen en de weekpassen falen. Na: één melding bovenaan, "Een deel van je dag kon niet geladen worden.", met één knop "Opnieuw proberen" die alles opnieuw laadt. De keuringskaart zegt wat er nu waar is: "We konden niet nagaan of er iets op je wacht. Open Bevestigen om het zelf te zien." |
| `doelen-leeg-*` | K05 | Doelen zonder doel. Na: de knop naar de Doelcoach eerst, zelf invullen als stille knop; de knop "Liever zelf invullen" bovenaan is weg zolang de lijst leeg is |
| `groep-leeg-*` | K05 | Groep zonder groep. Na: "Groep aanmaken" en daaronder "Ik heb een uitnodigingslink" als stille knop |
| `nieuwdoel-*` | K30 | `/doel/nieuw`. Na: geen gezondheidsvraag meer, en bij uren per week "Zo kunnen we je waarschuwen als het krap wordt." |
| `lijst-kort-*`, `lijst-lang-*` | K45 | Het invoerveld van To-do. De teller staat er pas vanaf 400 van de 500 tekens, de plusknop is een knop "Toevoegen", en "Splits met AI" verschijnt alleen als er tekst staat |
| `plan-voorstel-*` | K31 | Het voorstel van de Doelcoach. Na: "Je kunt elke stap later nog wijzigen." en de knop "Zo is het goed, ik pas het straks nog aan" |
| `doel-delen-*` | K30 | Een doel zonder antwoord dat je met een groep wilt delen. Vóór: de vraag bovenaan het doelscherm. Na: de vraag verschijnt na "Delen met Hardloopclub", in de kaart van die groep |

⚠️ **De knoppen hebben nog allemaal dezelfde omlijnde vorm.** De gevulde hoofdknop komt met K02 (QS8-1064); deze tak
geeft de hoofdknop al `variant="primair"` en de tweede knop `variant="stil"`, zodat hij meeverandert zodra K02 landt.

⚠️ **Opnieuw gemaakt na de merge van T1 (QS8-1062, 24-12-2026).** Elk scherm heeft nu de onderbalk van T1, en Vandaag
staat in drie zones. De lege staat zonder doel staat in "Nu doen". Weekstrook en tellers staan in "Jouw week" (de
zijkolom); de foutbundel omvat die zijkolom ook, dus `vandaag-fout` toont nog steeds één melding en geen losse
foutzinnen.

⚠️ **Opnieuw gemaakt na de merge van T2 (QS8-1063, 24-12-2026).** Alleen `groep-leeg` veranderde: de uitlegkaart
"Je groep kijkt mee" van T2 staat nu boven de lege staat. De tekst en de knoppen van K05 zijn gelijk gebleven.
