# Een klaargezet weekdoel verhuist mee met je startdag (QS8-1009, migratie 0405)

Besluit Quinten, 23-12-2026, via MC bij Orchestrator B: eerst meten; klopt het, dan verhuist het weekdoel mee.

## Het geval

De bevestiging na het verzetten zegt: "Weekdoelen die je nog moet doen gaan mee naar je nieuwe week, dus je raakt niets
kwijt." `zet_week_startdag()` verhuisde alleen de lopende week. Een open weekdoel voor volgende week bleef staan.

Gemeten op een lokale stack met alle 42 wissels van startdag, en zeven keer zonder wissel als controle:

- 42 van 42 keer bleef het op de oude weekdag staan.
- 42 van 42 keer viel het daarna buiten elke week die Vandaag opvraagt (berekend met `mogelijkeCyclusstarts()`, niet in
  het scherm bekeken). Zonder wissel is het gewoon te zien.
- 42 van 42 keer sloot de afsluiting het als gemist: een minpunt en een gebroken reeks. In 21 daarvan, als de week later
  gaat beginnen, een week te vroeg.

**Hoe zo'n weekdoel ontstaat.** De app heeft er geen knop voor. Het ontstaat door een tijdzonesprong naar het westen rond
je startdag (`src/modules/goals/cyclusgrens.ts`), of via de API: 0198 staat de volgende cyclus toe. Zeldzaam dus. Op
productie stond op 23-12-2026 geen enkel open weekdoel, dus er valt niets te herstellen.

## Hoe

- De `update` neemt `p_oude_start` en `p_oude_start + 7`, en schuift elke rij evenveel dagen op. De lopende week en de
  volgende komen dus nooit op een hoop. SQL kent geen eigen weekgrens (correctheidsregel 7).
- Alleen `todo`, om dezelfde redenen als in 0139. Een weekdoel van volgende week op `pending` of `cancelled` blijft staan.
- 0392 hield voor dit weekdoel een stuk adempauze vast op de oude datum. Dat vervalt, want het weekdoel gaat mee.
- Verder dan de volgende week kan een weekdoel niet liggen (`weekdoel_cyclus_klopt()`).
- Een weekdoel dat al naast het raster stond door een wissel van voor deze migratie, verhuist niet alsnog.

## IJking

`tests/rls/weekstart-klaargezet.test.ts` loopt van het verzetten tot de rij, de punten en de reeks. Met de hand gebroken,
een mutatie tegelijk, samen met `tests/rls/weekstart-adempauze.test.ts` (98 toetsen):

| gebroken | rood |
|---|---|
| functie van 0392 terug | 54 |
| allebei de weken naar `p_nieuwe_start` | 54 |
| alleen de lopende week in de `update` | 55 |
| pauzerest nog zoals in 0392 | 1 |
| statusfilter weg | 7 |
| eigenaarsfilter weg | 2 |
| ook de vorige week | 4 |

## Security-review

Akkoord, geen nieuwe route om een misser te ontlopen: 7000 willekeurige wissels gaven geen foute datum en geen verloren
pauze, en met de functie van 0392 zag dezelfde proef de fout wel. Twee dingen bestonden al. Een weekplanstap schuift na
een wissel een tweede keer in dezelfde week (`activated_cycle` verhuist niet mee); dat krijgt een eigen issue. En vaak
wisselen spreidt weekdoelen over meer weken; dat staat in `docs/ENGINEER-REVIEW.md`.

## "Loopt nu" tot en met de laatste dag

De lijst met adempauzes vergeleek `ends_cycle` met vandaag. Dat is de eerste dag van de laatste week, dus een pauze van
een week heette al op haar tweede dag "Voorbij". Besluit Quinten, 23-12-2026: "Loopt nu" tot en met de laatste dag, pas
daarna "Voorbij". `pauzeVoorbij()` staat naast `achterafIngesteld()` in `src/schermen/doel/adempauze-uitkomst.ts` en
deelt daarmee de laatste dag. De toets loopt het echte doelscherm na met twee week-starts; met de oude vergelijking
terug worden er vier rood.
