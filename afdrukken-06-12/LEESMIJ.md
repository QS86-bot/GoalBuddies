# Afdrukken voor de review van 06-12-2026

Gemaakt door sessie B5 (onder Orchestrator B). Er is niets gebouwd en niets geclaimd.

## Hoe ze gemaakt zijn

- **Bron:** een lokale `expo export --platform web` van `origin/main` op **`a607bd4`** (Merge QS8-821). Die commit bevat 793, 795, 799 en 817. De live site (stand 22-11) is **niet** gebruikt, behalve voor de meting van de og-tags bij 706.
- **Vóór 733:** dezelfde export van **`334c0245`**. Dat is de ouder van `99f98aa5` ("QS8-733: vragenlijst als één vraag per scherm").
- **Browser:** Playwright met de voorgeïnstalleerde Chromium, `deviceScaleFactor: 2`, `locale nl-NL`, tijdzone Europe/Amsterdam. Een png is dus twee keer de genoemde breedte in pixels.
- **Data:** er draait geen backend. De nepgebruiker "Sanne" heeft een sessie in localStorage. Elke Supabase-aanroep wordt in Playwright onderschept en krijgt een vaste testwaarde. Onbekende tabellen krijgen een lege lijst. Het uiterlijk is **stijl B** (accountvoorkeur en lokale kopie), weergave `donker` of `licht`.
- ⚠️ **De bestaande browsertests in `tests/browser/` hebben geen mocks voor ingelogde schermen.** Ze bundelen één component in een harnas. Dit nep-Supabase-harnas is daarom nieuw gemaakt en staat niet in de repo. Het is te vinden in de werkmap van B5 (`/home/user/afdruk/*.mjs`), maar die verdwijnt met de container.
- **Datum:** zondag 06-12-2026, behalve waar "woensdag-02-12" staat. Daar is de klok met `clock.setFixedTime` vastgezet op 02-12 12:00 Amsterdamse tijd.

## QS8-728: menu restylen en inklapbaar (map `728/`)

Volgens het besluit van Quinten van 22-11 is alleen uiterlijk B nodig: 390, 899 en 900 breed, donker en licht. Het scherm is Vandaag (`/`), met commit `a607bd4`. De hoogte is 844 bij 390 en 900 bij 899 en 900.

| Bestand | Wat het laat zien | AC |
|---|---|---|
| `b-donker-390-dicht.png`, `b-licht-390-dicht.png` | telefoon, menu dicht: één regel met de huidige pagina en een chevron | 5, 4 (actieve pagina zichtbaar als het menu dicht is) |
| `b-donker-899-dicht.png`, `b-licht-899-dicht.png` | net onder het breekpunt: nog de dichte kop | 5, 2 (breekpunt 900) |
| `b-donker-900.png`, `b-licht-900.png` | vanaf 900: de kolom links, zonder inklapknop | 5, 2 |
| `b-*-390-open.png`, `b-*-899-open.png` | na een tik: vijf knoppen, het actieve onderdeel met accentrand | 1 (alleen tokens, zichtbaar als accent), 4 |
| `b-*-390-focus-na-enter.png`, `b-*-899-focus-na-enter.png` | kop met toetsenbordfocus, na Enter weer dicht | 4 (toetsenbord) |

📏 **Gemeten in de browser** (stijl B, beide weergaven gelijk):

- dichte kop: navigatiegebied **69 px** hoog, knop 44 px;
- open: **329 px**;
- `aria-expanded`: `false` → `true` na een klik → `false` na Enter;
- label: "Hoofdmenu: Vandaag";
- vanaf 900: kolom van 220 px breed, zonder `aria-expanded`.

Niet afgedrukt, en waarom:

- **De vóór-afdruk van AC5** (de stand vóór #734): Quinten vroeg op 22-11 alleen de zes afdrukken van B.
- **Uiterlijk A en C:** volgens hetzelfde besluit niet nodig.
- **Een echt toestel en een schermlezer** (AC4): de chevron, de 69 px op een telefoon en wat VoiceOver of TalkBack voorleest kunnen in een sandbox niet gemeten worden. Gemeten zijn alleen de attributen in Chromium.

## QS8-733: vragenlijst (map `733/`)

AC10 vraagt een afdruk van elke stap, vóór en ná. Het scherm is `/onboarding/vragenlijst`, 390 breed, donker en licht. Een lange stap is als hele pagina afgedrukt: het venster wordt eerst zo hoog gemaakt als de inhoud.

- **Vóór (`334c0245`):** `voor-334c0245-{donker,licht}-390-stap01..09.png`. ⚠️ Ook vóór 99f98aa5 was het al een vragenlijst in stappen ("Vier korte vragen") met Volgende en Sla over. Er was geen voortgangsstreep, geen "Vraag x van 9", geen vraag "Hoe wil je je voelen?" en geen voorbeeld van de herinnering. Het waren 9 schermen.
- **Ná (`a607bd4`):** `na-a607bd4-{donker,licht}-390-stap01..11.png`, 11 schermen.

| Stap ná | Inhoud | AC |
|---|---|---|
| 01 | focusgebieden, "Vraag 1 van 9", lege streep | 2, 3 |
| 02 | tijd | 2, 3 |
| 03 | moment | 2, 3 |
| 04 | valkuil | 2, 3 |
| 05 | "Hoe wil je je voelen?": zes voorstellen en zelf omschrijven | besluit 19-11 |
| 06–09 | heldvragen | 3 |
| 10 | "Zo ziet je herinnering eruit": het voorbeeld vóór de pushvraag | 4 |
| 11 | samenvatting met "Bewaren en verder" | 2, 7 |

Extra afdrukken, alleen in donker:

- `na-…-stap02-antwoord-gekozen.png` en `na-…-stap02-na-terug-antwoord-staat-er-nog.png`: kies "5 minuten", ga naar stap 3 en dan terug. Het antwoord staat er nog (AC2, "terug gaan verliest geen antwoord").

Het script koos bij elke stap het **eerste** antwoord. Waar Volgende niet geblokkeerd was, liet het een stap soms leeg. In de vóór-samenvatting staat focus daarom op "Overgeslagen".

Niet afgedrukt, en waarom:

- **De Engelse versie** (AC4 en AC9, beide talen): alleen nl is afgedrukt.
- **De laad- en foutstaat** (AC7) en **hervatten na afhaken**: niet nagebootst.
- **Native**: daar vraagt Pushwacht de toestemming al bij de eerste start. Dat staat al als aanname op het issue.

Waarneming, geen oordeel: in de ná-samenvatting (stap 11) staat het focusgebied twee keer, als knop "Sport" en daaronder als chip "Sport" met pictogram. In de vóór-samenvatting stond het één keer.

## QS8-761: beloftescherm (map `761/`)

Route `/doel/belofte/<id>`, commit `a607bd4`, 390 breed. Het nepdoel is "Halve marathon lopen", de nepgroep "Woensdagclub" met leden Mila en Joris.

| Bestand | Wat het laat zien | AC |
|---|---|---|
| `1-geen-getuige-lege-staat-donker-390.png` | geen groep en geen getuige: "Nog geen getuige", alleen de knop "Naar je groepen", geen verzendknop | 1 |
| `2a-formulier-leeg-niets-voorgeselecteerd-*.png` | het formulier; 📏 0 keuzes staan aan | 2 |
| `2b-formulier-ingevuld-*.png` | gevolg ingevuld, "Een hele groep" en "Woensdagclub" gekozen | 2 |
| `2c-bevestigstap-*-woensdag-02-12-390.png` | **de bevestigtekst zoals op een gewone dag**: gevolg, periode, wanneer, wie het ziet en wanneer, intrekken, punten, startdag, geen geld | 2 (de zware review) |
| `2c-bevestigstap-*-zondag-06-12-390.png` | dezelfde stap op de laatste dag van de week, met de waarschuwing "je week eindigt over minder dan een dag" (QS8-799) | 2 |
| `2d-na-ja-belofte-loopt-*.png` | na "Ja, ik beloof dit voor deze week": de stand Loopt | 2 |
| `3-lopend-intrekken-{a,b,c}-donker-390.png` | lopende belofte, dan de tweede bevestiging, dan "Je belofte is ingetrokken." | 5 (`set` → `cancelled`) |
| `4-al-beslist-intrekken-{a,b,c}-donker-390.png` | intrekken terwijl de server nul rijen raakt: de melding `al_afgegaan` ("…ze is intussen beslist") en "Bekijk de uitslag" | 5 |
| `5-in-werking-a-stand-donker-390.png` | een belofte op `due`: "In werking", zonder intrekknop | 5 |

📏 **Gemeten bij AC2:** vóór "Ja" ging er **0** POST naar `commitments`, ná "Ja" precies **1**. Dat gold in alle vier de varianten (donker en licht, zondag en woensdag). De body van die POST bevat `periode_start: 2026-11-30`, `confirmed_at: now` en `beneficiary_group_id`.

Niet afgedrukt, en waarom:

- **AC3, AC4, AC7:** dat zijn codetoetsen, geen schermen.
- **Laden en fout** (AC6): niet nagebootst; leeg wel.
- **Een getuige als één persoon:** niet afgedrukt; de groep wel.
- **Engels:** niet afgedrukt.

Waarneming: na intrekken (3c) toont het scherm meteen weer het formulier voor dezelfde week. Dat is zo bedoeld in de code: `belofteaanbod()` telt een `cancelled` niet mee als "deze week al". In de mock is het intrekspoor leeg, dus de uitslagregel van QS8-815 staat er niet. Met echte `commitment_events` hoort daar "Je hebt je belofte … ingetrokken" te staan.

## QS8-706: uitnodiging delen (map `706/`)

- `groepsscherm-knop-nodig-iemand-uit-donker-390.png`: `/groep/<id>` met de knop "Nodig iemand uit" (commit `a607bd4`).
- 📏 **Wat de knop aan `navigator.share` geeft** (opgevangen in de browser):
  - `title`: `Sanne nodigt je uit voor GoalBuddies`
  - `text`: `Sanne nodigt je uit voor de groep “Woensdagclub” op GoalBuddies, een app waarmee je samen met anderen aan je doelen werkt. Open de link om de groep te zien en mee te doen:` + nieuwe regel + `https://goalbuddies.q-projects.tech/uitnodiging/K7MQ9XPR`
- ⚠️ **De groepsnaam staat in de berichttekst, en dat is besloten.** Quinten koos op 19-11 en 20-11 optie A met afzender. Alleen het **linkvoorbeeld** en het **mailonderwerp** zijn zonder groepsnaam.

📏 **og-tags, gemeten met curl op 06-12 rond 17:41 UTC** (user-agent WhatsApp, `https://goalbuddies.q-projects.tech/uitnodiging/K7MQ9XPR` en `/`, allebei HTTP 200):

- `og:title` "GoalBuddies";
- `og:site_name` "GoalBuddies";
- `og:type` website;
- `og:description` en `description`: "Werk samen met anderen aan je doelen. GoalBuddies helpt je volhouden, met een groep die meekijkt en je aanmoedigt. Work on your goals together with others. …" (nl en en in één tekst);
- `og:image` `https://goalbuddies.q-projects.tech/icon-512.png`, 512×512. Het bestand geeft HTTP 200, image/png, 9660 bytes;
- `twitter:card` summary, met dezelfde titel, beschrijving en afbeelding.

Geen groepsnaam en geen code in de tags. De tags van de export van `a607bd4` zijn **regel voor regel gelijk** aan die van de live site (diff leeg). Twee kleine waarnemingen:

- `<title>` is **leeg** (`<title data-rh="true"></title>`). Een dienst die de `<title>` leest in plaats van `og:title`, toont dus misschien geen titel.
- Er staat geen `og:url`.

AC2 (de kaart in WhatsApp en Outlook zelf) kan alleen op een echt toestel. Daarvoor is dit klikpad.

### Klikpad voor Quinten (AC2, handwerk op je telefoon)

1. Open `goalbuddies.q-projects.tech` op je telefoon, log in, tik op **Groep** en dan op **Woensdagclub**.
2. Tik op **Nodig iemand uit**. Het deelvenster van je telefoon gaat open. *(Op een computer zonder deelvenster wordt de tekst gekopieerd: "Gekopieerd. Plak hem in je chat".)*
3. Kies **WhatsApp** en een chat met een tweede nummer. **Je hoort te zien:** "‹jouw weergavenaam› nodigt je uit voor de groep “Woensdagclub” op GoalBuddies, een app waarmee je samen met anderen aan je doelen werkt. Open de link om de groep te zien en mee te doen:", met daaronder de link. Je weergavenaam staat erin als afzender. De groepsnaam mag hier staan; dat is jouw besluit van 20-11.
4. Wacht vóór het versturen tot WhatsApp de kaart laadt. **Je hoort te zien:** het app-logo, de titel "GoalBuddies" en de algemene zin "Werk samen met anderen aan je doelen…". **Niet** "Woensdagclub", geen ledental en geen code in de kaart; de code staat alleen in de URL.
5. Verstuur en open het bericht bij de ontvanger. **Je hoort te zien:** dezelfde kaart. Tikken opent de uitnodigingspagina.
6. Tik in de app opnieuw op **Nodig iemand uit** en kies **Outlook**. **Je hoort te zien:** het onderwerp "‹jouw weergavenaam› nodigt je uit voor GoalBuddies", **zonder** groepsnaam. Is het onderwerp leeg, noteer dat dan: dan neemt Outlook het titelveld van het deelvenster niet over.
7. **Je hoort te zien in de tekst:** dezelfde zin met afzender en link. Stuur de mail naar een tweede adres van jezelf.
8. Open de mail in Outlook. **Je hoort te zien:** een linkvoorbeeld met logo en de algemene zin, zonder groepsnaam. Komt er geen kaart, noteer dan per app: kaart ja of nee, logo ja of nee. Outlook toont alleen een linkvoorbeeld als dat in Outlook aanstaat.
