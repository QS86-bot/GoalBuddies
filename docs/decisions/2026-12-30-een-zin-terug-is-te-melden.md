# Een zin terug is te melden (QS8-1073)

**Datum:** 30-12-2026 · **Issue:** QS8-1073 · **Migratie:** 0452 (voorlopig nummer; de batch hernummert)
**Hoort bij:** QS8-1065 (K07), `docs/decisions/2026-12-24-de-sociale-lus-in-de-database.md`

## Aanleiding

Wie je week bevestigt, kan er een zin van hoogstens 200 tekens bij zetten die alleen jij leest (0439). De
security-review van QS8-1065 vond dat dit een privékanaal zonder meldknop was. `meld()` kent een persoon en een
chatbericht, `meld_uitdaging()` een afspraak, maar niets kende een goedkeuring. Een ongewenste zin kon je alleen
blokkeren. Quinten koos op 24-12-2026 voorlopig de strengste variant: in een groep die vindbaar is of was, staat er
geen zin (0443). Melden werd dit issue.

## Besluiten van Quinten, 30-12-2026 (via MC bij Orchestrator B, steeds optie A)

| | Vraag | Besluit |
|---|---|---|
| V1 | Wie leest de gemelde zin? | Een andere beheerder van de groep, met de platformbeheerder als terugval: de routes van de afspraak (0398). Vóór het versturen staat er "Een beheerder van je groep leest deze zin." |
| V2 | De schrijver verwijdert zijn account | De melding gaat mee (`reports.subject_id` cascade), zoals bij elke melding en in lijn met B3. Er blijft geen bewijs bewaard. |
| V3 | Wat ziet de melder daarna? | De zin verdwijnt meteen, de naam blijft, en de app vraagt "Ook blokkeren?". |
| V4 | Gaat de regel voor vindbare groepen weg? | Nee. In een groep die vindbaar is of was, blijft er geen zin, en dus ook niets te melden. |
| V5 | Melden nadat je de groep verlaten hebt? (uit de security-review) | Ja, ook in een gearchiveerde groep. De autorisatie is je eigen week; wie leest blijft zoals in V1. |

## Wat er gebouwd is

- **`reports.approval_id`**, een verwijzing naar `completion_approvals` met `on delete set null`, zoals `message_id`.
  Er geldt één melding per melder per zin (een unieke partiële index), en de CHECK `reports_goedkeuring_is_zin`
  bepaalt dat een goedkeuring alleen bij soort `zin_terug` hoort. `reports_soort_geldig` kent nu drie soorten.
- **`meld_zin_terug(p_approval_id, p_reden, p_toelichting)`**. De aanroeper noemt alleen de goedkeuring. De schrijver,
  de groep en de tekst komen uit de rij, en alleen uit een rij over de eigen week (`subject_id = auth.uid()`). De
  functie stelt dezelfde voorwaarden als de leeskant: de goedkeuring is `approved`, niet ingetrokken, heeft een zin,
  en de groep was nooit vindbaar. Daarna toetst ze de dagrem van `meld()`. Anders dan `meld_uitdaging()` vraagt ze
  geen lidmaatschap (V5): wie vertrok omdat hij lastiggevallen werd, ziet de zin nog en moet hem kunnen melden. Een tweede melding over dezelfde zin geeft `ok` zonder rij en kost geen quotum. Het antwoord
  noemt de schrijver (`onderwerp`) voor "Ook blokkeren?". Die id kon de eigenaar al lezen in `completion_approvals`
  (0100).
- **`mag_melding_als_afspraak()`** kent `zin_terug` naast `uitdaging` (route c). `openstaande_meldingen()` en
  `handel_melding_af()` volgen daar zonder herdefinitie uit.
- **`bevestigingen_van_mijn_weken()`** geeft de id van de goedkeuring mee en laat de zin weg zodra de lezer hem
  meldde. De naam blijft.
- **App.** Op de kaart "Je week is bevestigd" staat onder een zin "Meld deze zin". Die knop opent het bestaande
  `Meldpaneel` met een eigen uitleg. Na het melden staat er "Je melding staat er", met "Ook blokkeren?" en de
  bestaande `BlokkeerKnop`. Het meldingenscherm noemt de kopie "De gemelde zin terug".

## Domeinregel 7

De groep ziet niets: geen rij, geen bericht, geen teller. Wie beoordeelt, leert twee dingen die hij nog niet wist.

1. **Dat de schrijver deze week bevestigde.** Dat is een positief signaal en geen tegenslag.
2. **Wie meldde.** Alleen de eigenaar van de week kan een zin terug melden. Bij een chatbericht is dat anders, en
   daarom zegt de uitleg het met zoveel woorden. Wat de uitleg wel belooft, klopt: de schrijver ziet het nooit
   (`reports_select` en `openstaande_meldingen()` sluiten het onderwerp uit, ook als hij beheerder is).

De vraag van regel 7 ("is een gemiste week af te leiden?"): nee. Een zin bestaat alleen bij een bevestigde week.

## Getoetst

`tests/rls/zin-terug-melden.test.ts` heeft tien gevallen met echte JWT's via PostgREST. Elke grendel is met de hand
gebroken, en telkens viel precies de bedoelde test om:

| Mutatie | Rood |
|---|---|
| route (c) zonder `zin_terug` | "brengt hem bij de platformbeheerder…" |
| leeskant zonder de meldtoets | "meldt de zin over de schrijver… naam blijft (V3)" |
| `meld_zin_terug()` zonder `subject_id = auth.uid()` | "laat alleen de eigenaar van de week melden…" |
| `meld_zin_terug()` zonder de vraag aan de leeskant | "laat alleen de eigenaar…", "…vindbaar was (V4)" en "…niet na een blokkade" |
| `meld_zin_terug()` mét een lidmaatschapstoets | de twee V5-gevallen: na vertrek en in een gearchiveerde groep |

`src/modules/buddies/zin-melden.test.ts` toetst wat de app stuurt en hoe hij het antwoord leest.

## Uit de security-review

- **Middel, gerepareerd:** de functie had eerst een eigen lijst voorwaarden, en daar ontbraken er vier van de leeskant
  (een vervangen voltooiing, een week die niet `approved` is, de grens van vijf en een blokkade). Nu vraagt ze het aan
  `bevestigingen_van_mijn_weken()` zelf.
- **Middel, besloten (V5):** melden na vertrek uit de groep kon niet. Nu wel.
- **Laag, in `docs/ENGINEER-REVIEW.md`:** een melder die beheerder is, ziet zijn eigen melding in de wachtrij (zo sinds
  0297, voor elke soort); een latere beheerder leest een melding die nog openstaat.
