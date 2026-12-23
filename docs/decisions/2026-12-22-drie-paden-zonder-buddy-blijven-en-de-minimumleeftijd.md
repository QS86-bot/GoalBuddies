# Drie paden zonder buddy blijven, en de minimumleeftijd wordt niet afgedwongen

**Datum:** 22-12-2026
**Issue:** QS8-941 (gevonden door B66 bij het plannen van QS8-926); het leeftijdsbesluit hoort bij QS8-924
**Besluit:** Quinten, 22-12-2026, via de keuzepagina. Allebei optie (b).
**Migratie:** geen.

## Besluit 1: de drie paden blijven zoals ze zijn

Het besluit van 21-12-2026 (QS8-923) zegt: een straf of weekbelofte vervalt alleen na goedkeuring van een buddy.
Op de drie paden hieronder geldt dat niet. Ze staan als benoemde uitzondering in domeinregel 11 van `CLAUDE.md`.

Bij pad 2 week Quinten af van het advies, dat was dichtzetten.

## De meting

Gemeten met `pg_get_functiondef` op een lokale stack, opgebouwd vanaf `main` (`ad83ed09`, 369 migraties,
Postgres 16). Productie is niet nagemeten. Er is geen gedrag nagespeeld: dit is het lezen van de definities en
de rechten.

### 1. Een weekbelofte met een lopende keuring is gehouden

`beslis_weekbeloftes(uuid, timestamptz)`, migratie
`0313_een_weekbelofte_wordt_verschuldigd_of_gehouden_aan_het_einde_van_haar_week.sql`, regel 104; de voorwaarde
op regel 133: `h.status in ('approved', 'pending')`. Zo'n week maakt de belofte niet gebroken, en ze eindigt op
`cancelled`. De functie wordt aangeroepen door `maak_straffen_verschuldigd(uuid)` (0313, regel 253).

**Waarom het zo is:** een keuring die nog loopt kan de week alsnog laten tellen, en een `due` is niet terug te
draaien. De afweging staat in `2026-11-20-een-weekbelofte-beslist-aan-het-einde-van-haar-week.md`.

### 2. Een doelstraf vervalt als de eigenaar zelf afrondt

`rond_doel_af(uuid)`, migratie `0057_commitments_afwikkelen.sql`, regel 356. De enige toets op het werk staat op
regel 385 tot 390: er mag geen mijlpaal meer op `todo` staan. Daarna roept hij
`wikkel_commitments_af()` aan. De geldende definitie daarvan staat in 0313, regel 279; op regel 334 tot 338 gaat
de doelstraf naar `cancelled` als `(now() at time zone c.tz)::date <= target_date + 1`.

Gemeten rechten: `authenticated` mag `rond_doel_af` uitvoeren en mag `milestones.status` bijwerken. De policy
`milestones_write` laat de eigenaar dat doen. Nergens in dit pad wordt een goedkeuring gelezen. Uit dezelfde
toets volgt dat een doel zonder mijlpalen meteen af te ronden is.

`maak_straffen_verschuldigd(uuid)` (0313, regel 195) leest ook geen goedkeuring.

**Waarom het zo is:** het besluit van 21-08-2026 dat afronden de handeling is die je straf laat vervallen.

**Wat de grens wel is:** alleen op tijd. Te laat afronden laat de straf staan (0238, 0280).

### 3. Een vastgelopen week wordt na zeven dagen goedgekeurd

`keur_vastgelopen_goedkeuringen_goed(integer, uuid[])`, migratie
`0267_een_week_draagt_hoogstens_een_goedkeuringsboeking_per_ronde.sql`, regel 292; de status gaat op regel 377
naar `approved`. De standaardtermijn is zeven dagen vanaf het indienen. De rollover roept hem aan
(`supabase/functions/rollover/index.ts`); `authenticated` mag hem niet uitvoeren.

"Vastgelopen" is smaller dan "zeven dagen niet bekeken": `vastgelopen_goedkeuringen()` geeft alleen weken waarvoor
niemand meer kán keuren (geen koppeling, geen actieve groep, geen ander lid dat nog niet gestemd heeft). Ligt de
beurt bij de eigenaar, dan wordt de week overgeslagen (0147).

**Waarom het zo is:** anders blijft zo'n week voorgoed `pending`, door iets wat de eigenaar niet in de hand
heeft (0135).

⚠️ **Smaller sinds 23-12-2026 (QS8-1015, 0393):** opnieuw indienen opent dit pad niet meer voor wie zijn buddy zelf
weghaalde. Zie `docs/decisions/2026-12-23-opnieuw-indienen-zet-de-klok-niet-terug.md`.
Sinds QS8-1021 (0368) ook een kopie van die week niet, en wie de buddy zag vertrekken en daarna opruimt, valt er wél
onder. Zie `docs/decisions/2026-12-23-een-week-zonder-buddy-is-niet-opnieuw-te-maken.md`.

⚠️ **Op een weekbelofte verandert dit pad vandaag niets rechtstreeks:** `pending` telt al als gehouden (pad 1).
Het zou pas een eigen gat zijn als pad 1 dichtging. Indirect doet het wel iets: een goedgekeurde week telt mee
voor weekpassen (`verdien_weekpassen()`), en een bestede weekpas houdt een gemiste week buiten "gebroken".

## Wat dit niet is

* Geen verruiming voor een nieuw pad. Een vierde is een nieuw besluit onder grens 1.
* Geen uitspraak over een groep waarin goedkeuren uit staat (QS8-926, nog niet gebouwd). De open vraag 10 in
  `2026-12-21-habit-huddle-niveau.md` §5 wordt hier alleen beantwoord voor de drie bestaande paden.

## Besluit 2: minimumleeftijd 16, alleen in de voorwaarden

De minimumleeftijd van 16 staat in de voorwaarden en wordt niet afgedwongen. Geen geboortedatum, geen vinkje,
geen toets in de database.

⚠️ **Er is in deze repository nog geen voorwaardentekst gevonden** (gezocht in `app/`, `src/` en `docs/`). Dit
besluit zet de leeftijd er dus niet in; dat moet gebeuren zodra de voorwaarden geschreven worden. De jurist
toetst de AVG-punten nog (`docs/research/vragen-voor-de-jurist-organisaties-en-teamdoelen.md`).
