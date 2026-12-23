# Een weekplanstap verhuist mee met je startdag (QS8-1010, migratie 0369)

Besluit Quinten, 23-12-2026, via MC bij Orchestrator B: eerst meten, dan bouwen. De volgende stap uit je plan komt na het
verzetten pas aan het begin van je volgende week, ook als de stap van deze week al klaar of weg is.

## Het geval

Een plan geeft per doel hoogstens één stap per week. De grendel daarvoor is `weekly_plan_steps.activated_cycle`: de datum
van de week waarin de stap gestart is. `zet_week_startdag()` verhuisde het weekdoel wel en die datum niet.

Gemeten op een lokale stack met alle 42 wissels van startdag, 21 keer later en 21 keer eerder:

- Stap 1 stond open: 42 van 42 keer zette `activeer_weekplanstap()` stap 2 in dezelfde week. Liep die week af, dan kostte
  dat 42 van 42 keer twee punten.
- Stap 1 was ingediend, goedgekeurd of weggegooid: 42 van 42 keer kwam stap 2 er meteen bij, niet pas de week erna.

## Hoe

- `zet_week_startdag()` schuift `activated_cycle` van de lopende en de volgende week evenveel dagen op, net als de
  weekdoelen in 0368. SQL kent geen eigen weekgrens (correctheidsregel 7).
- De status van het weekdoel telt niet mee. De volgende stap komt dan net zo laat als zonder verzetten.
- `weekplanstap_naar_weekdoel()` weigert een week die niet op de startdag van de eigenaar begint, met de reden
  `ongeldige_cyclus` die de app al kent. De rollover leest de startdag aan het begin van een ronde, en kan dus nog de
  oude week sturen. Het achtergebleven merkteken hield dat tegen; nu het verhuist, is er een eigen grendel nodig. Het
  slot op het profiel (`for share`) laat zo'n ronde wachten tot het verzetten klaar is.
- Ligt er al een merkteken op de nieuwe datum (een rest van vóór 0369), dan blijft het andere staan. Die week is dan al
  gemerkt, en een botsing op de unieke index zou het hele verzetten laten mislukken.

## IJking

`tests/rls/weekstart-weekplanstap.test.ts` loopt van het verzetten via het starten van een stap tot `points_ledger`. Met de
hand gebroken, een mutatie tegelijk (64 toetsen):

| gebroken | rood |
|---|---|
| merkteken blijft staan | 52 |
| alleen de lopende week | 2 |
| allebei de weken naar `p_nieuwe_start` | 2 |
| alleen als de stap nog openstaat | 6 |
| eigenaarsfilter weg | 2 |
| `not exists` weg | 2 |
| ook de vorige week | 2 |
| toets op de startdag weg | 3 |
| slot op het profiel weg | 1 |
| slot op het doel weg | 1 |

## Security-review

De eerste versie nam het slot op het profiel vóór dat op het doel, en `bevries_belofteperiode()` doet het andersom. Een
stap starten terwijl je een weekbelofte aangaat, gaf dan een deadlock (gemeten met de twee sloten uit de trigger, niet met
een echte weekbelofte). De volgorde is nu doel, profiel, stap, en daar staat een toets met twee sessies onder.

Wat dit niet oplost, en wat al bestond: wie steeds opnieuw verzet, haalt nog altijd stappen naar voren of schuift een
minpunt voor zich uit. Gemeten door de reviewer: zeven dagen achter elkaar verzetten geeft zeven stappen. Nieuw is dat het
plan stilstaat bij wie elke week een open stap vooruitschuift: na 42 dagen een stap in plaats van zeven. Dat volgt uit een
stap per week. De rij staat in `docs/ENGINEER-REVIEW.md`; een rem op het aantal wissels is een eigen besluit.
