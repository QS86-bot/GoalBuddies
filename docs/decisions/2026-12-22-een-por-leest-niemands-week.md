# Een por leest niemands week

**Datum:** 22-12-2026 · **Issue:** QS8-928 · **Migratie:** 0368, gestapeld op 0367 (QS8-925)

## Besluit

Een por is een vast bericht zonder tekst van het ene lid aan het andere. Alleen de ontvanger ziet hem.

| Keuze | Wat | Waarom |
|---|---|---|
| Wie porbaar is | `lid_deelt_met_groep()` uit 0367, zonder eigen regels ernaast | Levende groep, geen organisatie, geen onbekenden, ja van de ontvanger, geen blokkade |
| Waar de knop staat | Bij elk porbaar lid, ook wie al iets deed | Een knop alleen bij wie niets deed vertelt wie dat is |
| Weigeren | Geen ja, blokkade, geen lid en volle ontvanger: alle `nu_niet` | Uitsplitsen verraadt een blokkade of andermans porren |
| Limieten | 1 per paar en 3 per ontvanger per dag van de ontvanger; 5 per gever per dag van de gever, hoogstens 10 per 24 uur | Regel 5; de 24-uursgrens tegen zonewissel |
| Leesbevestiging | Geen; de tabel heeft geen grant | De gever zou anders `gezien_op` lezen |
| Bewaren | Een pg_cron-taak wist elke nacht rijen ouder dan 7 dagen; accountverwijdering neemt alles mee | Opruimen binnen `por()` gaf een deadlock met accountverwijdering, en liet rijen staan van wie nooit meer gepord werd |
| Volle ontvanger | Valt uit `porbare_leden()`, behalve voor wie al porde | Anders is "knop en toch nu_niet" een teller van andermans porren |
| Intrekken | `mijn_porren()` leest het ja opnieuw | Het intrekken geldt ook voor wat al klaarstond |

## Wat niet gebouwd is

- **De push.** Een nieuwe uitgaande stroom (grens 1). Komt apart, achter een vlag die `false` geeft, met opt-in en
  alleen bij meldingsrust `direct`.
- **De terugmelding aan de gever** ("die is aan de slag", plus applaus), die het issue wel noemt. Dan wordt het
  uitblijven ervan een signaal over andermans week. Voorgelegd aan Quinten via de orchestrator.

## Aannames

- De gever hoeft zelf geen ja te geven.
- Porren valt onder het ja van tekstversie 1 (QS8-925). Quinten moet dat nog bevestigen.
- De limieten zijn akkoord bevonden door de orchestrator, niet door Quinten.

## Restsignaal

Bij een lid zonder knop weet je niet welke van drie het is: geen ja, een blokkade, of vandaag al vol. Maar verdwijnt
iemand voor jou in twee gedeelde groepen tegelijk, of ziet een groepsgenoot de knop wel, dan wijst dat op een
blokkade. Toestemming is per lid en per groep; dit is niet weg te bouwen zonder knoppen die niet werken. Voorgelegd
aan Quinten.

Ook open voor Quinten: dezelfde persoon kan je elke dag opnieuw porren. De rem is blokkeren of het ja intrekken; er
is geen knop om alleen porren uit te zetten.
