# Opnieuw indienen zet de klok van de eigenaar niet terug

**Datum:** 23-12-2026
**Issue:** QS8-1015 (gevonden door B124 bij QS8-1011)
**Besluit:** Quinten, 23-12-2026, reactie op QS8-1015: 1a en 2a.
**Migratie:** `0367_een_vastgelopen_week_telt_vanaf_haar_eerste_indiening.sql`

## Wat er mis was

Dien een week in, haal zelf je buddy weg, wacht ruim zeven dagen en dien opnieuw in. Zeven dagen later stond de week op
`approved` met 2 punten, zonder stem van een buddy.

`vastgelopen_goedkeuringen()` vergeleek het moment waarop de eigenaar zijn buddy weghaalde (0147) met `submitted_at` van de
actieve voltooiing. `dien_opnieuw_in()` geeft een nieuwe `submitted_at`. De eigenaar schoof zo zijn eigen handeling uit het
venster van zeven dagen. Beide onderdelen klopten los; de naad ertussen was niet getoetst.

## De meting

Lokale stack, 23-12-2026, echte JWT's, klok teruggezet. "Goedgekeurd" is: door de termijn, +2, nul stemmen.

| Weg | Voor 0367 | Na 0367 |
|---|---|---|
| indienen, zelf ontkoppelen, na 8 dagen opnieuw indienen | goedgekeurd | open, 0 |
| idem, via de groep archiveren | goedgekeurd | open, 0 |
| idem, via de buddy eruit zetten | goedgekeurd | open, 0 |
| idem, nadat de buddy om toelichting vroeg | goedgekeurd | open, 0 |
| idem, nadat de buddy zijn goedkeuring introk | goedgekeurd | open, 0 |
| ontkoppelen en niet, of meteen, opnieuw indienen | open, 0 | open, 0 |
| doel zonder groep | goedgekeurd | goedgekeurd |
| ontkoppeld, 8 dagen later voor het eerst ingediend | goedgekeurd | goedgekeurd |
| de buddy vertrekt zelf, met of zonder opnieuw indienen | goedgekeurd | goedgekeurd |
| de buddy vertrekt zelf, de eigenaar ontkoppelt daarna, niets meer | open, 0 | open, 0 |
| idem, en na 8 dagen opnieuw indienen | goedgekeurd | **open, 0** |
| de groep valt in slaap | goedgekeurd | goedgekeurd |
| een actieve buddy die niets doet | open, 0 | open, 0 |

Op productie (schema 0366, alleen gelezen) was er geen enkele automatische goedkeuring. Er valt niets te herstellen.

## Wat er besloten is

- **1a: alleen dit lek gaat dicht.** De database vergelijkt met de eerste indiening van die week.
- **2a: zo'n week blijft open.** Geen punten, geen minpunt, geen gebroken reeks. Na opnieuw koppelen kan een buddy haar alsnog
  goedkeuren. Een weekbelofte op die week telt als gehouden, zoals bij elke open week (domeinregel 11, pad 1).

**Niet gekozen.** De tekst van het issue vroeg om alleen goed te keuren als er nog een actieve buddy is. Dan krijgen een
solo-gebruiker en iemand van wie de buddy vertrok geen punten meer. Dat draait QS8-178 (31-08) en QS8-941 (22-12) terug.
Pad 3 van domeinregel 11 bestaat dus nog en is smaller geworden; er is geen vierde pad bij gekomen.

**Wat blijft openstaan:** wie zijn doel ontkoppelt en zeven dagen wacht, krijgt nieuwe weken wel vanzelf goedgekeurd. Dat is
de afkoeling van 0147 en staat als rij van 02-09-2026 in `docs/ENGINEER-REVIEW.md`.

## Hoe het in elkaar zit

- Eén voorwaarde in `vastgelopen_goedkeuringen()`. `keur_vastgelopen_goedkeuringen_goed()` verandert niet, dus QS8-981 (die
  dat lichaam herschrijft) botst hier niet mee.
- De termijn van zeven dagen loopt nog steeds vanaf de actieve voltooiing. Opnieuw indienen kan het goedkeuren alleen uitstellen.
- De eerste indiening is die van de **week** en niet van het doel. Anders telt een oude week mee en krijgt iemand die al
  lang solo werkt nooit meer punten.
- Een client kan een eerdere indiening niet weghalen of terugdateren: `authenticated` heeft op `completions` geen UPDATE of
  DELETE, en `submitted_at` zit niet in de INSERT-grant (0147).

## Tests en ijking

`tests/rls/vastgelopen.test.ts`, blok "opnieuw indienen zet de klok van de eigenaar niet terug (0367)": 42 tests in het
bestand, groen. Met de hand gebroken op 23-12-2026, telkens één mutatie:

| Mutatie | Rood |
|---|---|
| het lichaam van 0147 | de vijf wegen van het lek, en geen andere |
| `max` in plaats van `min` | dezelfde vijf |
| de eerste indiening van het hele doel | "een eerdere week van hetzelfde doel telt niet mee", en geen andere |
| venster van 1000 in plaats van 7 dagen | drie solo-toetsen |
| altijd "de beurt is aan de eigenaar" | 14 toetsen, waaronder "vertrok de buddy zelf" |

⚠️ **De testhulp `verouder()` spoelde alleen de laatste voltooiing terug.** De eerste indiening bleef dan op haar oude plek, na
de handeling die er in het echt op volgde. De eerste proef leek daardoor te mislukken. Hij spoelt nu de hele week terug.

## Gezien en niet gerepareerd

Uit de security-review van 23-12-2026. De eerste drie zijn daarna zelf nagespeeld; de laatste twee alleen door de reviewer.
Alle vijf staan in `docs/ENGINEER-REVIEW.md`.

✅ **1, 2 en 3 zijn gerepareerd in QS8-1021 (0368).** Zie `docs/decisions/2026-12-23-een-week-zonder-buddy-is-niet-opnieuw-te-maken.md`.

1. **Twee koppelingen tegelijk loslaten zet geen stempel.** Hangt het doel aan twee groepen en stuurt de eigenaar twee verzoeken
   tegelijk, dan ziet elk de koppeling van het andere nog staan. Gemeten via PostgREST: 40 van 40 keer geen stempel; na elkaar,
   of in één verzoek, 0 van 40. De week wordt dan goedgekeurd zonder opnieuw indienen. Bestond al sinds 0147.
2. **Dezelfde week een tweede keer aanmaken.** Na het ontkoppelen en acht dagen wachten maakt de eigenaar in hetzelfde doel en
   dezelfde week een nieuw weekdoel. Dat is dan "voor het eerst ingediend" en wordt goedgekeurd. Bestond al. Of dit onder 1a
   valt, is een vraag voor Quinten.
3. **Wie opruimt nadat zijn buddy zelf vertrok, krijgt ook een stempel.** `noteer_ontkoppeling()` kijkt of er ná het ontkoppelen
   nog een beoordelaar is, niet of er ervóór een was. Zonder opnieuw indienen bleef zo'n week al open. Met opnieuw indienen kwam
   ze er toevallig wel door, en **die uitweg sluit 0367**. Er valt geen minpunt; een nieuwe buddy kan haar nog goedkeuren.
4. **Een deel van een quorum eruit zetten** geeft geen stempel zolang iemand die al stemde lid blijft.
5. **Een tweede groep met een inactieve buddy** houdt de stempel tegen; valt die groep later in slaap, dan volgt goedkeuring.
