# Een vloer in dagen mag zonder plafond

**23-12-2026 (QS8-991, migratie 0391).** Besluit van Quinten; de uitwerking eronder is besloten onder
*Beslisbevoegdheid*.

## Wat er aan de hand was

Een week kan dagen tellen met een vloer (`floor_days`) en een plafond (`ceiling_days`). De CHECK
`weekly_goals_dagen_geordend` (0140) moest een vloer zonder plafond weigeren en deed dat niet: `null between 1 and 7`
is NULL, en een CHECK keurt NULL goed. `niveau_uit_dagen()` keek alleen naar het plafond en deed bij zo'n week niets.

📏 Gemeten op 23-12-2026 op de oude CHECK, met echte JWT's en met een week vanaf maandag en vanaf zondag:

| | uitkomst |
|---|---|
| vloer 3, geen plafond, nul dagen afgevinkt, plafond geclaimd, buddy keurt goed | **+2** |
| vloer 8 of 99, geen plafond | de rij werd bewaard |
| vloer 0, geen plafond | geweigerd |

Op productie stonden die dag nul zulke weken. De app bood de keuze niet aan; via de API kon het.

## Wat Quinten besloot

Het advies was: weigeren. Quinten koos anders: **een vloer zonder plafond mag, en de week wordt op de vloer
beoordeeld.**

| dagen afgevinkt | uitkomst |
|---|---|
| onder de vloer | niet in te dienen |
| de vloer of meer | `floor`, +1 |
| plafond, +2 | niet te halen, ook niet met zeven dagen |

| | besluit |
|---|---|
| V1 | De knop "Geen plafond" staat naast 1 t/m 7. Daarna volgt "Hoeveel dagen wil je minstens halen?", met eronder wat de week oplevert. |
| V2 | "Geen plafond" zonder vloer wordt niet bewaard: "Kies hoeveel dagen je minstens wilt halen." |
| V3 | De kaart zegt "2 dagen afgevinkt. Je vloer is 3." De cirkel wordt hooguit half vol. Extra dagen afvinken blijft kunnen. |
| V4 | Overal hetzelfde: ook in het weekplan van de coach en bij het potlood. |
| R1 | De Risico-radar telt een gehaalde week zonder plafond niet als "alleen de vloer". |

R1 kwam tijdens het bouwen boven. 📏 Vier gehaalde weken met vloer 3 gaven "Oppassen", met de zin "Alleen schuift je
plafond zo wel steeds verder weg". Die gebruiker heeft geen plafond. Staat er in dezelfde week ook een weekdoel mét een
plafond op de vloer, dan blijft de waarschuwing.

Wat blijft (V3 van QS8-990): wie bij "Weekdoel toevoegen" geen dagen kiest, maakt een gewone week.

## Keuzes in de uitwerking

- **"Telt deze week dagen?" is één vraag met één antwoord: `teltDagen()`.** Een vloer óf een plafond is genoeg. Wie het
  aan `ceiling_days` alleen vraagt, maakt precies de fout van hierboven.
- **De CHECK schrijft elk geval uit**, voor `weekly_goals` en voor `weekly_plan_steps`: elk veld leeg of 1 t/m 7, en
  de volgorde alleen als beide gevuld zijn. Vloer 0, 8 en 99 worden nu geweigerd, met en zonder plafond.
- **`goals.max_points` telt zo'n week voor `points_floor`.** Dat is wat ze op haar best oplevert (domeinregel 10).
- **De functie zwijgt tegen wie niet de eigenaar is.** Een before-trigger antwoordt vóór de RLS-policy, en "2 van de 3
  dagen" vertelt een ander hoe jouw week loopt.
- **`GEEN_PLAFOND` is iets anders dan `GEEN_DAGEN`.** Het eerste is een keuze, het tweede is "nog niets gekozen".
- **De regel in het weekplan** ("Vloer: 3 dagen, geen plafond") stond niet in de voorgelegde teksten. Hij volgt de vorm
  van de regel die er al stond.

⚠️ **QS8-983 (#982) herdefinieert `niveau_uit_dagen()` ook, en git ziet daar geen conflict.** Dit lichaam draagt de
stilte van QS8-983 al. Landt QS8-983 later, dan moet dát lichaam de regel over een leeg plafond overnemen; anders wordt
`tests/rls/vloer-zonder-plafond.test.ts` rood.

⚠️⚠️ **QS8-984 (#979) moet vóór of samen met deze webversie landen.** `schuif_weekdoel_door()` neemt de dagen vandaag
niet mee. 📏 Een gemiste week met vloer 3 werd na doorschuiven een gewone week, en die leverde +2 op zonder één
afvinking (security-review, 23-12). Dat gat bestond al sinds 0140, ook met een plafond. #979 kopieert beide kolommen.

## Uitrol

⚠️ **Eerst de migratie, dan de webversie, en dat is verplicht.** Andersom biedt het formulier "Geen plafond" aan terwijl
de database er nog +2 voor geeft zonder één afvinking.

⚠️ **De migratie faalt op een rij met een vloer buiten 1 t/m 7.** Tel daarom vlak ervoor, alleen lezend. Op 23-12 was het
nul:

```sql
select count(*) from weekly_goals
 where floor_days is not null and ceiling_days is null;
```

Een oude webversie op de nieuwe database toont een week met alleen een vloer als een gewone week. Indienen onder de
vloer geeft dan de algemene melding, tot de gebruiker de pagina herlaadt.

De volgorde: #984 (QS8-990) eerst, want deze branch bouwt erop; #979 (QS8-984) vóór of samen met de webversie.

## IJking

Met de hand gebroken op 23-12-2026, elke keer één grendel vanaf een groene stand.

`tests/rls/vloer-zonder-plafond.test.ts`, `ritme.test.ts` en `planstap-dagen.test.ts` samen:

| gebroken | wat er rood werd |
|---|---|
| `niveau_uit_dagen()` kijkt alleen naar het plafond | 8: elk aantal dagen, beide week-starts |
| een leeg plafond telt als gehaald | 6: "+1, ook als de client het plafond claimt" en "database en scherm zijn het eens" |
| de stilte weg bij de vloer | 2: "vertelt een groepsgenoot niet hoeveel dagen" |
| CHECK `weekly_goals` zonder grens op de vloer | 6: vloer 0, 8 en 99 |
| CHECK `weekly_goals` zonder volgorde | 2: vloer 5, plafond 4 |
| `max_points` telt altijd het plafond | 2: het puntenplafond |
| de trigger luistert niet naar de dagkolommen | 2: het puntenplafond |
| de planstap eist een plafond | 1: "neemt genoegen met alleen een vloer" |
| CHECK `weekly_plan_steps` zonder grens op de vloer | 3: vloer 0 en 99 |

`tests/rls/risicoradar.test.ts` en `vloerverhouding.test.ts` samen:

| gebroken | wat er rood werd |
|---|---|
| de voorwaarde uit de vloerteller | 1: "alles gehaald zonder plafond in dagen" |
| `bool_and` in plaats van `bool_or` | 1: "met ernaast een weekdoel op de vloer" |

`tests/render/planstap-dagen.test.ts`, `tests/render/vandaag-coulance.test.ts` en de toetsen naast de code:

| gebroken | wat er rood werd |
|---|---|
| "Geen plafond" wordt een gewone week | 5: formulier, coach, potlood en de invoerregel |
| de vloer ontbreekt nooit | 3: formulier, coach en de invoerregel |
| het potlood vergeet "Geen plafond" | 1: "houdt hem bij een titelcorrectie" |
| geen regel in het weekplan | 1: dezelfde toets |
| de kaart telt alleen bij een plafond | 6: 2, 3 en 7 dagen, beide week-starts |
| de kaart toont "x van y dagen" | 6: dezelfde |
| `teltDagen()` kijkt alleen naar het plafond | 10: kaart, coach, potlood en nachtuil |
| `niveauUitDagen()` ziet een leeg plafond als gehaald | 6: 3 en 7 dagen |
| nachtuil: vol bij nul, of "af te ronden" | 1 en 1: "afvinkbaar tot de week vol is" |
| het formulier bewaart ondanks de melding, of houdt de melding vast | 1 en 1: "bewaart 'Geen plafond' pas met een vloer" |
| het formulier eist altijd dagen | 1: "bewaart zonder dagkeuze een gewone week" |
