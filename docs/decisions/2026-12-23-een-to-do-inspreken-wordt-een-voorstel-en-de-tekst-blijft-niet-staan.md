# Een to-do inspreken wordt een voorstel, en de tekst blijft niet staan (QS8-902)

## Besluiten van Quinten

14-12-2026: de AI doet voorstellen, en de gebruiker keurt elk voorstel goed.
23-12-2026, na een meerkeuzevraag (steeds optie A):

1. De gezondheidsvraag komt bij elke aanvraag. Bij "nee" noemt het scherm Anthropic niet.
2. De knop "Splits met AI" staat in het invoerveld van De Lijst.
3. Vijf keer per dag.
4. "Volgende week" is de eerste dag van je volgende eigen week.
5. De teksten zijn akkoord.

## Hoe het loopt

`vraag_todo_voorstel()` maakt een job, de Edge Function `todo-voorstellen` laat de tekst splitsen, en
`neem_todo_voorstel()` geeft het voorstel één keer. Een taak ontstaat pas in de app, met `maakTaak()`, voor elk
voorstel dat de gebruiker zelf aanzette. Er staat niets voorgeselecteerd en er is geen knop "alles aan".

- **Wissen.** De database wist de tekst zodra de job klaar of mislukt is, en het voorstel zodra het is opgehaald. Wat
  blijft liggen, ruimt pg_cron op: na een uur, elk kwartier.
- **Datums.** Het model kiest een datumwoord ("vrijdag", "over 2 weken"). `datumUitWoord()` in `shared/time` rekent.
  Zonder woorden in de tekst is er geen datum. "Vrijdag" op een vrijdag is de vrijdag erna.
- **Verzonnen taken.** Elk voorstel noemt het stuk tekst waar het uit komt. Staat dat er niet in, dan vervalt het.

## Waarom een eigen RPC en een eigen Edge Function

`vraag_ai_job()` en `doelcoach` worden in QS8-974, QS8-1001 en QS8-1004 herschreven. Een vierde soort daarin was een
stille botsing. Slot, budget en kostenboeking zijn dezelfde. De prijs is een tweede bestand dat Anthropic aanroept;
`tests/beloftes/todo-voorstellen-edge.test.ts` wordt rood als model of prijs uit elkaar lopen.

`doelcoach` weigert nu elke soort die niet van hem is. Zonder dat kon een todos-job langs de Doelcoach, met het antwoord
op de gezondheidsvraag erbij en zonder de wisregels van hierboven (gevonden in de security-review).

## Aannames

- Een mislukte job kost geen beurt van de vijf, maar telt wel in het dagbudget.
- Een job kost ongeveer 2 cent. 📏 Niet gemeten: er is geen echte aanroep gedaan.
- Mislukt het toevoegen halverwege, dan stopt het daar. Wat al op de lijst staat, verdwijnt als voorstel.

## Niet gemeten

De gedeployde functie, een echt antwoord van het model, iOS en Android, en of pg_cron op productie de opruimer draait.

## Uitrollen

Migratie, dan `doelcoach` en `todo-voorstellen`, dan het web. Andersom geeft de knop een foutmelding; de rest van De Lijst
blijft werken.
