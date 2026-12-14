# Knoppen als symbool: wat tekst bleef, wat een bevestiging kreeg en hoe Delen zich verhoudt tot domeinregel 7

QS8-912, besluit van Quinten van 14-12-2026 op de klikpagina (zie QS8-896). Dit document legt vast wat bij de uitvoering is afgewogen. De keuze per knop zelf staat in het issue.

## 1. Delen op de To-do (`lijst.deel_knop`) is alleen een symbool

Delen maakt een taak zichtbaar voor een groep (domeinregel 7). De opdracht was: het symbool mag alleen, mits de stap na de tik in tekst zegt wat er gedeeld wordt en met welke groep.

**Gemeten in de code, niet aangenomen:**

- Bij **één groep** deelt de tik meteen. Er stond vóór deze wijziging ook geen bevestiging; er is er geen bij gekomen. De stap na de tik is de regel "Gedeeld met {groep}" (`lijst.deel_aan`) met "Niet meer delen" ernaast. Dat noemt de groep in tekst. Wat gedeeld wordt is de taak waar de knop onder staat.
- Bij **meer groepen** opent de tik `Groepskeuze`, met de uitleg "Wat je deelt, ziet alleen de groep die je kiest" (`lijst.deel_uitleg`) en een keuzelijst. De doorzetknop daarin is ook alleen een symbool, en zijn label noemt de gekozen groep.
- Toegevoegd, en geen bevestiging: het label (en op web de tooltip) noemt bij één groep de groep al vóór de tik (`lijst.deel_met_label`, "Delen met {groep}").

**Niet gedaan, en dat is een aanname:** er is geen extra bevestigingsstap voor de één-groep-route bij gekomen. Dat is gedrag dat de opdracht niet vroeg en dat onder grens 1 van de beslisbevoegdheid (wat een gebruiker beloofd wordt) zou kunnen vallen; de huidige route is terug te draaien met één tik. Wil Quinten daar toch een bevestiging, dan is dat een eigen issue.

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

**Voor Quinten (een keuze, geen bug):**

- **Delen bij één groep deelt met één tik op een symbool.** Een ziende gebruiker ziet vóór de tik alleen "Niet gedeeld" en het symbool; de groepsnaam staat alleen in het label en op web in de tooltip. Hetzelfde symbool betekent in de Deelknop "stuur naar een andere app". Terug te draaien met één tik, geen bericht of melding aan de groep, en de oude tekstknop deelde bij één groep ook meteen. De goedkope oplossing is `tekst={t('lijst.deel_met_label', { groep })}` naast het symbool. Niet gedaan: Quinten koos voor alleen een symbool.
- **De uitleg bij een mijlpaal verwijderen zegt dat een gehaalde mijlpaal "niet meer meetelt in je voortgang".** Dat is het bestaande gedrag, maar het botst met domeinregel 10 (voortgang loopt alleen omhoog). Mag een gehaalde mijlpaal verwijderd worden, of alleen laten vallen?
- **Profielfoto verwijderen is `close`** (zo gekozen in het issue), terwijl `close` elders "uit dit plan halen" betekent en de prullenbak "echt weg". Er is geen bevestiging, en die was er ook niet.

**Niet aangetoond:** of een schermlezer de terugmelding van de Deelknop voorleest. Hij staat nu in een live region (`accessibilityLiveRegion="polite"`) zodat de zichtbare tekst die verschijnt wel opgepikt wordt; niet gemeten in VoiceOver of TalkBack.

**Technisch:**

- Vijf losse ververssymbolen dragen allemaal het label "Opnieuw proberen" en zijn 30 px groot. Labels per onderwerp vragen nieuwe sleutels; niet gedaan omdat Quinten alleen een symbool koos.
- Versturen in de chat is een stil symbool en visueel even zwaar als de bijlageknoppen (`Pictogramknop` kent geen primaire variant).
- Een eigen chatbericht weghalen heeft geen bevestiging (was al zo).
- `catalogus:controle` liet de dode sleutel `melden.titel` door. Of er meer zulke `*.titel`-sleutels doorglippen is niet onderzocht.
