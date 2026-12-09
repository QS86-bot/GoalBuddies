# Een gedeeltelijke index dekt een foreign key alleen met `kolom IS NOT NULL` — QS8-868

**Datum:** 08-12-2026 · **Migratie:** 0349 (hernummert bij het landen; zie de PR) · **Gevonden in:** de audit van week 49

## 1. Wat er gemeten is

`indexdekking_bewaking()` (0097) is de grendel van onwrikbare regel 11: elke foreign key staat vooraan in een index. Hij keek alleen naar de kolommen van een index, niet naar zijn voorwaarde (`pg_index.indpred`). Elke gedeeltelijke index telde dus als dekking.

📏 Op een lokale Postgres 16 (schema t/m 0348) worden **26** foreign keys alleen door een gedeeltelijke index "gedekt". Met `set enable_seqscan = off` en `explain delete from only <kind> where <fk> = $1`, de vorm van een cascade:

| Voorwaarde van de index | Plan | Aantal |
|---|---|---|
| `<fk-kolom> IS NOT NULL` | Index Scan | 23 |
| `completions.weekly_goal_id`: `superseded_by IS NULL` | **Seq Scan** | 1 |
| `notifications_sent.user_id`: drie indexen op `kind` en `ref_id`, die samen elke rij dekken | **Seq Scan** | 1 |
| `weekpas_vensters.user_id`: `herberekend_op IS NULL` | **Seq Scan** | 1 |

## 2. Wat er besloten is

1. **Drie volledige indexen erbij**, naast de bestaande gedeeltelijke. Die dienen hun eigen query's: de open vensters, de actieve voltooiing en de ontdubbeling van meldingen.
2. **De bewaking accepteert een gedeeltelijke index alleen als zijn voorwaarde precies `<fk-kolom> IS NOT NULL` is**, bij een foreign key van één kolom. Elke andere voorwaarde is rood.

## 3. Waarom zo smal

- **`kolom IS NOT NULL` is gemeten goed.** De planner leidt uit `kolom = $1` af dat de kolom niet null is, en gebruikt de index (23 van de 26).
- **Een algemene implicatietoets hoort niet in een catalogusquery.** Of een voorwaarde volgt uit `kolom = $1`, is een vraag voor de planner. Een bewaking die het zelf probeert te beredeneren, is precies de vorm die hier misging: hij nam aan dat een index dekt, in plaats van het te meten.
- **Indexen die samen elke rij dekken, tellen niet.** `notifications_sent` had er drie, en een cascade-lookup draagt hun voorwaarden niet. De planner kan ze dus niet combineren. Gemeten: seq scan.

Komt er een vorm bij die wél goed is, dan is de weg: eerst een `explain` met `enable_seqscan = off`, dan de bewaking bewust verruimen, met de meting erbij.

## 4. Getoetst

- `tests/rls/indexdekking-gedeeltelijk.test.ts`, via `psql` in een teruggedraaide transactie:
  - een andere voorwaarde wordt gemeld;
  - `kolom IS NOT NULL` en een volledige index tellen als dekking;
  - `IS NOT NULL` op een andere kolom telt niet;
  - zonder de drie nieuwe indexen verschijnen precies die drie;
  - het schema is leeg.
- **Met de hand gebroken:**
  - het lichaam van 0097 teruggezet: 3 rood;
  - elke `… IS NOT NULL)` geaccepteerd in plaats van die op de fk-kolom: alleen *"telt IS NOT NULL op een andere kolom niet als dekking"* rood.
- `tests/rls/indexdekking.test.ts` toetst via PostgREST dat de bewaking leeg is en dat `authenticated` hem niet mag aanroepen; die blijft zoals hij was.

## 5. Wat dit niet doet

- **De bewaking meet geen plannen.** Ze toetst een vorm die gemeten goed is. Verandert de planner ooit van gedrag, dan ziet deze bewaking dat niet.
- **Er wordt niets opgeruimd.** `weekpas_vensters` groeit met elke gemiste week zonder pas. Dat is een eigen vraag en hoort niet bij deze index.
