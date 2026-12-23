# Een grote batch goedkeuringen kan een timeout krijgen, en de app stuurt er geen

QS8-904. Geen migratie en geen productcode.

## 1. De vraag

Op productie hebben `authenticator` en `authenticated` een `statement_timeout` van 8 s (📏 alleen gelezen, 23-12-2026, `pg_roles.rolconfig`; `authenticator` ook `lock_timeout` 8 s). Een POST met meer goedkeuringen dan het dagplafond van 200 hoort `23514` te geven. Komt hij eerst bij de 8 s, dan is het `57014`.

## 2. De meting

📏 Lokaal, Postgres 16 en PostgREST 12.2.12, 4 vCPU.

| Verzoek | Uitslag | Duur |
|---|---|---|
| 200 goedkeuringen | toegelaten | 0,66 – 0,94 s |
| 201 | `23514` (dagplafond) | 0,49 – 1,5 s |
| 400 | `23514` (dagplafond) | 1,5 s |
| 500 t/m 5000 | `23514` (noodgrens bij rij 401) | 0,34 – 0,49 s |
| 1000 voltooiingen | `23514` | 0,7 s |
| 1000 dagzetten | `23514` | 35 ms |

- **Meer dan 400 rijen werk per verzoek bestaat niet.** De rem uit 0200/0207 breekt af bij twee keer het plafond.
- **Een rij kost ongeveer 5 ms**, vooral in de triggers `completion_approvals_award`, `_systeembericht` en `_risico`. De duurste batch is dus 201 t/m 400 rijen: die doet al dat werk en wordt dan pas geweigerd.
- **De duur hangt sterk aan de toestand van de database.** Dezelfde POST van 201 duurde 0,8 s als zijn testbestand alleen draaide en 11,8 s binnen de volle RLS-suite; vlak na die suite 5,5 s en de keer erna 0,9 s. In CI op `main` 0,75, 1,2, 3,3, 5,9 en 10,3 s (vijf runs van 23-12).
- **Waarschijnlijke oorzaak, niet per queryplan bewezen:** verouderde planner-statistieken en lege pagina's nadat eerdere testbestanden hun rijen wisten. `vacuum analyze` op de leeggeveegde database gaf 3,1 en 1,4 s; `vacuum full` plus `analyze` 0,86 s. Het plan van de trage run is er niet: `auto_explain` logt een geweigerd statement niet.
- **Een afbreking laat niets achter.** Met een grens van 200 ms: HTTP 500 met `57014`, nul goedkeuringen, nul punten en geen extra bericht. Eén verzoek is één transactie.

## 3. Aanname

Niet gemeten, want daarvoor moet je op productie schrijven: op de gratis tier kan een zelfgemaakte batch van 201 t/m 400 goedkeuringen boven de 8 s komen en dan `57014` krijgen in plaats van de dagplafondfout. Geweigerd wordt hij in beide gevallen.

## 4. Het besluit

Orchestrator B koos op 23-12-2026 de kleinste vorm: **de app kan hier niet komen, en dat ligt vast in een test.** `beoordeel()` stuurt één goedkeuring per verzoek en is de enige schrijver in `src/`, `app/` en `supabase/functions/`. `tests/beloftes/goedkeuring-gaat-per-een.test.ts` wordt rood als dat verandert.

📏 Met de hand gebroken: de insert als lijst maakt alleen de eerste toets rood; een tweede schrijver met `upsert` in een ander bestand maakt alleen de tweede rood.

Afgewezen:
- `57014` in de client vertalen: nieuwe tekst voor een pad dat de app niet heeft.
- Een migratie die vóór de triggers weigert: raakt goedkeuring en punten voor een geval met risico Laag.

## 5. Wat de test niet ziet

Een tweede schrijver die de tabelnaam in een variabele zet, een RPC die in de database zelf in bulk goedkeurt, of een lus die `beoordeel()` vaak aanroept. Het laatste geeft geen `57014`: elk verzoek is dan nog steeds één rij.
