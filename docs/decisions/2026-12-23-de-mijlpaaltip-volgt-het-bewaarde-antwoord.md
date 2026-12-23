# De mijlpaaltip staat weer aan, en volgt het bewaarde antwoord

QS8-974, vervolg. Besluit van Quinten op 23-12-2026 (reactie b59a8f4d op QS8-974, W1 op QS8-977): *"De tip mag pas aan als
laadTips() en doelcoach het bewaarde antwoord in doel_gevoeligheid lezen. Zet de vlag aan als onderdeel van dit issue en niet als
losse stap."* Geen migratie.

## 1. Wat er gebouwd is

- `TIP_ZONDER_TIK` staat op `true` (`src/shared/aitoestemming/index.ts`, via `npm run edge:sync` ook in `doelcoach`).
- **Eén regel voor twee kanten:** `tipBijAntwoord(antwoord)` is waar bij precies één antwoord, `nee`, en alleen als de vlag aan staat.
- **De app** (`laadTips()` op Vandaag) leest voor de doelen die nog een tip missen hun antwoorden in één verzoek
  (`fetchGevoeligheden()`, geen N+1) en vraagt alleen aan waar `tipBijAntwoord()` ja zegt. Lukt het lezen niet, dan vraagt hij niets
  aan en blijven de tips die er al zijn zichtbaar.
- **De server** (`doelcoach`) leest het antwoord voor een `milestone_tip`-job zelf uit `doel_gevoeligheid`, gefilterd op doel én
  eigenaar (`leestHetAntwoord()`), en weigert de job met `tip_zonder_nee` bij elk ander antwoord, en met `antwoord_onleesbaar` als
  het lezen mislukt. Een `toestemming` in de jobinvoer telt bij een tip niet.
- `laadTips()` start een hergebruikte job met `startAlsHijWacht()` (QS8-1005 §4 vroeg dat zodra de tip weer aan zou gaan).

## 2. Een aanname, en die staat hier met opzet

Het besluit van 22-12-2026 (punt 1 op QS8-974) zei: de tip gaat pas aan bij **"nee" én AI-toestemming**. Een AI-toestemming wordt
nergens bewaard, en een tip vertrekt zonder tik, dus er is geen moment waarop iemand hem kan geven. Het besluit van 23-12 noemt als
voorwaarde alleen dat beide kanten het bewaarde antwoord lezen, en zegt: zet de vlag aan.

**Gelezen als:** bij "nee" is er geen aparte toestemming nodig, net als bij de Doelcoach en de weekdoelen, waar "nee" de gewone knop
laat werken. Bij "ja" komt er nooit een tip, ook niet met een toestemming in de invoer. Dat is de strengste lezing die het besluit
van 23-12 uitvoert. Wie "AI-toestemming" anders bedoelde (een toestemming per gebruiker voor automatische AI), zet de vlag terug op
`false`; dat is één regel en een deploy.

## 3. Wat dit niet dicht

- **Een doel zonder antwoord krijgt geen tip.** Doelen van vóór 0367 hebben geen rij in `doel_gevoeligheid`; die krijgen pas een tip
  als de eigenaar de vraag beantwoordt (bij de Doelcoach of de weekdoelen). Dat is de bedoeling, geen fout.
- **Een titel die na "nee" verandert:** de tip volgt het bewaarde "nee". Opnieuw vragen bij een nieuwe titel is QS8-980.
- **De pogingenteller.** Tip-jobs die geweigerd werden terwijl de vlag uit stond, tellen als poging in `vraag_ai_job()`; na drie
  geeft die voor die mijlpaal blijvend `opgegeven`. Zo'n mijlpaal krijgt dus ook nu geen tip. Niet gemeten op productie.
- **De mijlpaaltekst valt buiten de vraag** (security-review, M2). Bij een doel met "nee" gaat ook de titel en omschrijving van
  de mijlpaal mee, en daar kan iets medisch in staan; 0395 laat het "nee" alleen vervallen bij een andere doeltitel. Dat is
  binnen de letterlijke belofte, maar het is een keuze onder grens 1 en is aan Quinten voorgelegd. Rij in `docs/ENGINEER-REVIEW.md`.
- **Geldt pas na de deploy van `doelcoach`.** Tot dan weigert de gedeployde functie elke tip (`tip_staat_uit`), en vraagt een nieuwe
  app wel aan: die job kost een plek uit het dagbudget, en na drie weigeringen is de tip van die mijlpaal voorgoed `opgegeven`
  (security-review, M1). Volgorde: eerst `doelcoach`, dan de web.

### 3a. Vervolg: het antwoord vlak vóór het versturen (QS8-1054)

`doelcoach` las het antwoord vóór de mijlpaaltekst, met de claim en het profiel ertussen. Wie in dat venster een nieuwe
mijlpaaltekst opsloeg, kreeg zijn "nee" gewist door de migratie `…_het_nee_vervalt_bij_een_nieuwe_of_bewerkte_mijlpaal.sql` (QS8-1049; in de batch 0433, eerder 0419), maar de tekst ging toch mee. Besluit van Quinten
(23-12-2026, M1 uit de review van #1078): `weigerTipVlakVoorHetVersturen()` leest het antwoord opnieuw ná `laadTipGegevens()`
en vóór Anthropic. Wat dan nog meegaat, stond er al toen het "nee" gold: die migratie wist het antwoord in dezelfde transactie als de
tekstwijziging, en PostgREST leest read committed. Dezelfde weigering als de eerste lezing, maar op een job die al `running` is
en zonder `meld()`.

⚠️ **Wat het niet dicht:** een tekstwijziging die committet nádat de tweede lezing gedaan is maar vóór Anthropic antwoordt.
Dan gaat de oude tekst mee, en die viel nog onder het "nee". Zonder die migratie op productie (controleer op de bestandsnaam, niet op het nummer) helpt deze tweede lezing niets: dan wist
niemand het "nee".

Getoetst in `tests/beloftes/tip-volgt-het-bewaarde-antwoord.test.ts` (*het antwoord verandert terwijl de tip-job loopt*): de
nagemaakte database verandert het antwoord op het moment dat `doelcoach` de mijlpaal leest. Met de hand gebroken op twee
manieren: de aanroep weg, en de aanroep vóór `laadTipGegevens()`. Beide keren worden precies de drie weigergevallen rood.
Na de security-review ook: de nagemaakte database legt de filters per update vast, en `queued` in plaats van `running` wordt
rood op dezelfde drie gevallen (zo'n update raakt op een lopende job nul rijen en laat hem een uur hangen). Een mislukte
update gaat naar `meld()`; de weigering zelf niet. Twee Laag-rijen van 23-12-2026 in `docs/ENGINEER-REVIEW.md`.

## 4. Hoe het getoetst is

`tests/beloftes/tip-volgt-het-bewaarde-antwoord.test.ts` is de naad: `laadTips()` draait echt, zijn aanvraag legt een job neer, en
de échte `doelcoach`-handler werkt hem af. De spy op `fetch` naar `api.anthropic.com` telt. Acht gevallen (nee, ja, liever niet,
geen antwoord, onbekende waarde, een "nee" van een ander, een "nee" op een ander doel, een mislukte lezing): alleen "nee" geeft
één verzoek, de rest nul, en de app vraagt dan ook niet aan. Een tweede blok slaat de app over en toetst de server alleen.

📏 Met de hand gebroken, per grendel apart, en telkens werd de bedoelde toets rood:

- **App:** in `laadTips()` de toets `tipBijAntwoord()` vervangen door alleen de vlag → 7 rood, allemaal in "Vandaag → doelcoach,
  samen" (de server weigerde nog, dus het was de teller van aanvragen die rood werd).
- **Server:** in `tipWeigering()` altijd `null` → 7 rood, allemaal in "doelcoach alleen". De mislukte lezing bleef groen, want die
  vangt de grendel ervóór.

- **Server, de mijlpaal:** in `laadTipGegevens()` de filter op `goal_id` weg → alleen "een mijlpaal van een ander doel dan de
  job" rood; de toets op de eigenaar weg → alleen "een mijlpaal op een doel van een ander" rood. (Gat uit de security-review, L2:
  de nagemaakte `milestones` negeerde eerst de filters.)

De oude wekker (`tip-staat-uit-tot-qs8-955.test.ts` in `tests/beloftes/`) is weg, zoals b59a8f4d vroeg; zijn rol neemt de test hierboven over.
