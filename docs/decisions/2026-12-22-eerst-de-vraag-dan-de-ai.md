# Eerst de gezondheidsvraag, dan pas de AI

**Datum:** 22-12-2026
**Issue:** QS8-965
**Besluit:** Quinten, h16 (a): eerst de vraag, dan eventueel de AI-stap. Bij ja geen AI-aanroep zonder uitdrukkelijke toestemming.

**Tweede besluit van Quinten, 22-12-2026, na de security-review:**

1. De automatische mijlpaaltip op Vandaag gaat tijdelijk uit, tot QS8-955 er is.
2. De toestemmingstekst is akkoord. De jurist kijkt hem mee bij de voorwaarden. Het voorbeeld van andere AI-hulp is daarna,
   met akkoord van Quinten, van de mijlpaaltip naar de Doelcoach gegaan, want de tip staat uit.

## Wat er was

`/doel/plan` stuurde de zin van de gebruiker na één tik naar de AI-provider. Niemand had gevraagd of die zin over gezondheid of
een verslaving ging. Het voorbeeld in het veld was zelf een gezondheidsdoel.

## Wat er nu geldt op `/doel/plan`

| Antwoord | Wat er kan |
|---|---|
| geen | "Maak mijn plan" staat uit; er gaat niets naar de AI |
| nee, of liever niet (QS8-1007) | "Maak mijn plan" werkt zoals voorheen; liever niet telt als gewoon doel |
| ja | die knop verdwijnt. Er staat een toestemming met een eigen knop, en een even zware knop "Nee, ik vul het zelf in" |

- Er is geen voorselectie. Een andere zin wist het antwoord.
- De knop is de toestemming, voor deze ene aanvraag. Er is geen vinkje dat aan blijft staan.
- De vraag is sinds QS8-1007 dezelfde als op `/doel/nieuw` (`GevoeligKeuzeVeld`), met dezelfde keuzes en uitleg (besluit
  Quinten, 23-12-2026). Sinds QS8-1007 (besluit W2 = a, 23-12-2026) bewaart
  `pasPlanToe()` het antwoord in `doel_gevoeligheid` zodra het doel er is, met dezelfde `zetGevoeligheid()` als `/doel/nieuw`.
  Mislukt dat, dan vraagt het doelscherm het opnieuw. `/doel/sjablonen` vraagt niets en geeft `null` mee.

## De grendel aan de serverkant, zonder migratie

Het antwoord gaat als `toestemming` mee in de jobinvoer. `doelcoach` weigert een plan-job zonder geldig antwoord, vóór de prompt en
vóór de aanroep. De regel staat één keer, in `src/shared/aitoestemming/index.ts`, en gaat met `npm run edge:sync` mee.

- Een geweigerde job gaat op `failed`. Op `queued` zou `vraag_ai_job()` hem bij een nieuwe poging teruggeven, en dan loopt hij nooit.
- Alleen de zin en de datum gaan in de prompt. Het antwoord op de vraag gaat niet naar de provider.
- **Wat deze grendel niet bewijst:** dat de gebruiker de vraag eerlijk of zelf beantwoord heeft. Hij bewijst dat er een antwoord is.
- Weigeren in `vraag_ai_job()` zelf is strenger, want dan komt er ook geen rij. Dat vraagt een migratie en is niet gedaan.

## DPIA-notitie

Dit is een notitie voor de DPIA en geen juridisch oordeel. De jurist toetst de tekst en de grondslag.

| Punt | Stand |
|---|---|
| Gegeven | de zin en de streefdatum; bij ja mogelijk een gezondheidsgegeven (AVG art. 9) |
| Ontvanger | Anthropic, via de Edge Function `doelcoach` |
| Grondslag bij ja | uitdrukkelijke toestemming, per aanvraag, met een eigen knop |
| Zonder toestemming | geen rij in `ai_jobs` en geen aanroep |
| Bewaren | zin, antwoord en plan staan in `ai_jobs` tot het account verwijderd wordt (0344). Een doel verwijderen wist ze niet |
| Intrekken | niet mogelijk na versturen, behalve door het account te verwijderen. **Open** |

**Wat QS8-965 niet dekte.** Drie andere AI-routes stuurden een doel nog zonder deze vraag. ⚠️ Punt 1 en 2 vragen het sinds QS8-974 zelf
ook; zie `docs/decisions/2026-12-22-de-doelcoach-en-de-weekdoelen-vragen-het-ook.md`.

1. de Doelcoach (`milestones`), na een tik;
2. de weekdoelen (`weekly_goals`), na een tik;
3. de mijlpaaltip (`milestone_tip`). Die vertrok **automatisch** bij het laden van Vandaag en staat sinds dit besluit uit.

De microfoon bij het zinsveld gebruikt de spraakherkenning van de browser. Die kan de spraak naar de browsermaker sturen, en dat gebeurt
vóór de vraag. Dat is hier niet gemeten en niet veranderd.

Wie hier nee zegt en zijn doel zelf invult, kan dat doel later alsnog naar de provider sturen, maar alleen door zelf op een AI-knop te
tikken, en sinds QS8-974 pas na een eigen antwoord en zo nodig een eigen toestemming. De toestemmingstekst op `/doel/plan` zegt dat.

## De mijlpaaltip staat uit, met een wekker

> ⚠️ **Achterhaald sinds QS8-974 (23-12-2026):** de vlag staat aan, en de tip volgt het bewaarde antwoord. Zie
> `docs/decisions/2026-12-23-de-mijlpaaltip-volgt-het-bewaarde-antwoord.md`. De wekker hieronder is verwijderd.

`TIP_ZONDER_TIK` in `src/shared/aitoestemming/index.ts` staat op `false`, voor de app en voor `doelcoach` tegelijk. Tips die er al zijn blijven
zichtbaar, want lezen kost geen aanroep. Zonder tip toont de kaart de vaste regel die er al was.

De wekker was `tip-staat-uit-tot-qs8-955.test.ts` in `tests/beloftes/`. Hij keek tot QS8-955 of de tabel `doel_gevoeligheid` bestond. Die
is er nu, maar een AI-toestemming wordt nergens bewaard, en die is ook nodig (besluit van Quinten, 22-12-2026). De wekker eist nu dat
de vlag uit staat. Wie hem aanzet, laat `laadTips()` en `weigering()` eerst allebei lezen.

**Ook de server is dicht** (besluit van Quinten, 22-12-2026, na de tweede security-review). `doelcoach` zet elke `milestone_tip`-job op
`failed`, vóór er een doeltitel opgehaald wordt. Een oud tabblad of een eigen aanroep van `vraag_ai_job()` stuurt dus niets meer weg.

**Grens:** dit geldt pas als `doelcoach` gedeployd is. Een oude app legt nog wel een job neer; die telt als voorschot voor het daglimiet,
en na drie van zulke jobs geeft `vraag_ai_job()` voor die mijlpaal blijvend `opgegeven`. Wie de tip weer aanzet, houdt daar rekening mee.

## Wat de schermtekst niet zegt

Vastgelegd en niet veranderd; een tekstwijziging is een besluit van Quinten.

- De toestemmingstekst zegt dat de zin en het plan bewaard worden. Dat het antwoord op de gezondheidsvraag ook in `ai_jobs.input`
  staat, zegt hij niet.
- "Tot je je account verwijdert" klopt niet meer zodra QS8-971 een bewaartermijn invoert.

## Deployvolgorde

Eerst `doelcoach`, direct daarna de app. Andersom stuurt de oude functie de hele invoer naar de provider, ook het antwoord op de
gezondheidsvraag, en is er geen grendel. Met de nieuwe functie en een oude app krijgt de gebruiker een weigering en kan hij het doel
zelf invullen.

## IJKING

Elke grendel met de hand gebroken op een groene basis, 22-12-2026.

| Mutatie | Rood |
|---|---|
| de knop werkt zonder antwoord | `doelplan-vraagt-eerst`: "er is geen voorselectie…" en "een andere zin vraagt een nieuw antwoord" |
| "ja" start meteen de AI | "bij ja verstuurt het antwoord zelf niets…" |
| de gewone knop blijft staan bij ja | "bij ja verstuurt het antwoord zelf niets…" |
| het antwoord overleeft een andere zin | "een andere zin vraagt een nieuw antwoord" |
| voorselectie "nee" | "er is geen voorselectie…" |
| zelf invullen vraagt toch de AI | "ja zonder toestemming: geen AI…" |
| de servergrendel weg | `doelcoach-toestemming`: beide gevallen zonder geldig antwoord |
| het antwoord gaat mee in de prompt | beide gevallen met antwoord |
| de weigering schrijft geen reden | beide gevallen zonder geldig antwoord |
| de tip-vlag aan | `vandaag-vraagt-geen-ai`: "vraagt geen AI-job aan…" en de wekker |
| de tip-vlag wordt genegeerd | "vraagt geen AI-job aan…" |
| de servergrendel voor de tip weg, of alleen op de server aan | `doelcoach-toestemming`: beide gevallen "een mijlpaaltip" |

📏 De voorselectie bleef eerst groen: de test typte de zin vóór hij keek, en typen wist het antwoord. De test kijkt nu eerst.

**Niet gemeten:** de gedeployde functie, native, en een echte aanroep naar de provider.
