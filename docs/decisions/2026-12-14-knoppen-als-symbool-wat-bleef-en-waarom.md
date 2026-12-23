# Knoppen als symbool: wat tekst bleef, wat een bevestiging kreeg en hoe Delen zich verhoudt tot domeinregel 7

QS8-912, besluit van Quinten van 14-12-2026 op de klikpagina (zie QS8-896). Dit document legt vast wat bij de uitvoering is afgewogen. De keuze per knop zelf staat in het issue.

## 1. Delen op de To-do (`lijst.deel_knop`) is symbool met tekst

Delen maakt een taak zichtbaar voor een groep (domeinregel 7). Quinten koos eerst alleen een symbool, mits de stap na de tik in tekst zegt wat er gedeeld wordt en met welke groep. Bij de beoordeling van deel 3 kwam daar een tweede besluit bij: **symbool plus de tekst "Delen met {groep}"**, zodat de groepsnaam vóór de tik zichtbaar is (`lijst.deel_met_label`, nl en en).

**Gemeten in de code:**

- Bij **één groep** deelt de tik meteen. Er stond vóór deze wijziging ook geen bevestiging; er is er geen bij gekomen. De knop noemt nu de groep in zijn tekst, en de stap erna is de regel "Gedeeld met {groep}" (`lijst.deel_aan`) met "Niet meer delen" ernaast. Wat gedeeld wordt is de taak waar de knop onder staat.
- Bij **meer groepen** opent de tik `Groepskeuze`, met de uitleg "Wat je deelt, ziet alleen de groep die je kiest" (`lijst.deel_uitleg`) en een keuzelijst. Zolang er niets gekozen is, zegt de knop "Delen"; daarna "Delen met {groep}" met de gekozen groep.

**Niet gedaan, en dat is een aanname:** er is geen extra bevestigingsstap voor de één-groep-route bij gekomen. Dat is gedrag dat niet gevraagd is en dat onder grens 1 van de beslisbevoegdheid zou kunnen vallen; de route is terug te draaien met één tik.

## 2. Een mijlpaal verwijderen vraagt nu om bevestiging

Bij de afdrukken van deel 1 vroeg Quinten erom ("net als in de To-do"). Het prullenbaksymbool opent `Bevestiging` met `bevestiging.mijlpaal_verwijderen`; pas "Weggooien" roept `verwijderMijlpaal()` aan. De uitleg noemt de prijs: de mijlpaal komt niet terug, weekdoelen die eraan hangen blijven bestaan en horen daarna bij het hele doel (de `on delete set null` uit `src/modules/goals/mijlpalen.ts`), en een gehaalde mijlpaal telt dan niet meer mee in de voortgang.

Een test (`tests/render/mijlpaal-verwijderen-qs8-912.test.ts`) rendert het echte blok en toetst dat de eerste tik niets verwijdert, annuleren niets verwijdert, en alleen de bevestiging precies die mijlpaal verwijdert.

## 3. Wat bewust tekst bleef

- `coach.opnieuw` en `weekcoach.opnieuw` in de **resultaatstand** (een nieuw voorstel vragen) blijven tekst: die tik kost een AI-call en telt mee in het quotum. Een ververssymbool belooft "dezelfde handeling opnieuw", niet "nog een betaalde aanvraag". In de **foutstand** zijn ze wel een symbool, zoals de andere ververs-knoppen.
- `laden.opnieuw` in `Sectie` (de laadfout van het weekplan op het Doelscherm) blijft tekst: het is het `actie`-label van `Sectie`, niet van een eigen knop.
- Alles onder "Blijven bewust tekst" in de inventaris van QS8-896: commitments, straffen, goedkeuring, account verwijderen, groep verlaten, beheer en alle Choice-knoppen.

## 4. De Deelknop

De uitnodigingslink is een symbool. De terugmelding "Gekopieerd" of "Delen lukte niet" blijft tekst, naast het symbool, en is tegelijk het label, zodat een schermlezer hem hoort.

## 5. Open punten uit de lichte reviews

**Besloten door Quinten op 14-12-2026 (via Orchestrator B):**

- **Delen:** symbool plus "Delen met {groep}" (zie §1).
- **Profielfoto verwijderen:** de prullenbak in de gevaarvariant, niet het kruisje. De foto is echt weg; `close` blijft voor "uit dit plan of voorbeeld halen". Er is geen bevestiging bijgekomen.
- **Een gehaalde mijlpaal verwijderen:** wordt niet verwijderbaar. Dat vraagt een databasegrendel, dus een migratie, en hoort in een eigen issue. In deze PR blijft de bevestigingstekst zoals ze is; ze zegt dat een gehaalde mijlpaal "niet meer meetelt in je voortgang", wat tot dat issue klopt maar botst met domeinregel 10.
- **Verstuurknop onder foto en document** is goed zo, en een eigen chatbericht weghalen vraagt nu om bevestiging.

**Niet aangetoond:** of een schermlezer de terugmelding van de Deelknop voorleest. Hij staat nu in een live region (`accessibilityLiveRegion="polite"`) zodat de zichtbare tekst die verschijnt wel opgepikt wordt; niet gemeten in VoiceOver of TalkBack.

**Technisch:**

- Vijf losse ververssymbolen dragen allemaal het label "Opnieuw proberen" en zijn 30 px groot. Labels per onderwerp vragen nieuwe sleutels; niet gedaan omdat Quinten alleen een symbool koos.
- Versturen in de chat is een stil symbool en visueel even zwaar als de bijlageknoppen (`Pictogramknop` kent geen primaire variant).
- Een eigen chatbericht weghalen heeft geen bevestiging (was al zo).
- `catalogus:controle` liet de dode sleutel `melden.titel` door. Of er meer zulke `*.titel`-sleutels doorglippen is niet onderzocht.
