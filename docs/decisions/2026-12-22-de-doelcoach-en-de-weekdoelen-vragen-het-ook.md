# De Doelcoach en de weekdoelen vragen het ook, en de server leest het antwoord zelf

**Datum:** 22-12-2026
**Issue:** QS8-974
**Vervolg op:** `docs/decisions/2026-12-22-eerst-de-vraag-dan-de-ai.md` (QS8-965) en migratie 0367 (QS8-955)

## Besluiten van Quinten, 22-12-2026

1. "Zeg ik liever niet" telt hier als **nee**: de gewone knop werkt. Bij de mijlpaaltip betekent het geen tip.
2. De toestemming bij "ja" geldt **per aanvraag**, ook bij "Opnieuw". Geen migratie.
3. De AI-schermen tonen vóór de knop de titel, het antwoord en "Antwoord wijzigen". Opnieuw vragen bij een nieuwe titel is QS8-980.
4. De server weigert de mijlpaaltip (gebouwd bij QS8-965).
5. De toestemmingstekst is akkoord; de jurist kijkt mee.

## Wat er nu geldt

| Bewaard antwoord | Scherm (`src/schermen/doel/AiPoort.tsx`) | `doelcoach` |
|---|---|---|
| geen | de vraag, geen AI-knop | weigert |
| niet te lezen | een fout met opnieuw proberen, geen AI-knop | weigert |
| nee, liever niet | de gewone knop | mag |
| ja | alleen de toestemming, met een even zware knop "Nee, ik doe het zelf" | mag alleen met `gevoelig_met_toestemming` in de job |

- **De server leest het antwoord uit `doel_gevoeligheid`** en niet uit de job, op doel én eigenaar. De invoer van een job schrijft de
  client; een "nee" daarin is een bewering. Bij `/doel/plan` kan dat niet, want daar bestaat het doel nog niet.
- **Dicht tenzij.** Een onbekende soort job wordt ook geweigerd. `weigering()` liet die door.
- **Alleen bekende velden gaan in de prompt** (`doelVoorDeAi()`). Het antwoord en de toestemming gaan dus niet naar de provider.
- **"Opnieuw" gaat terug naar de poort** en leest het antwoord vers, ook bij "nee". Dat kost bij een gewoon doel één tik meer.

## Wat dit niet dekt

- **Of de gebruiker klopt.** Wie "nee" zegt bij een doel over verslaving, of in het interview iets over zijn gezondheid typt, stuurt dat mee.
- **Een oud antwoord bij een nieuwe titel.** Dat is QS8-980. Tot dan staan titel en antwoord naast elkaar vóór de knop.
- **De database.** `vraag_ai_job()` maakt de rij wel aan, met de tekst erin; `doelcoach` weigert hem daarna en maakt de invoer leeg. Weigeren in de RPC vraagt een
  migratie. De app zelf vraagt zonder antwoord geen job aan.
- **Het daglimiet.** Een geweigerde job telt als voorschot. De nieuwe app komt daar niet, een oud tabblad wel.
- **De tekst in de job.** Titel en mijlpaal komen van de client. Wie de RPC zelf aanroept, kan het antwoord van zijn ene doel bij de tekst van
  zijn andere zetten. Dat raakt alleen zijn eigen gegevens.
- **Wijzigen tijdens het versturen.** De functie leest het antwoord, claimt de job en verstuurt. Een "ja" in die milliseconden komt te laat.
- **Wat het scherm zegt bij "nee" en "liever niet".** Daar staat niet dat de tekst naar Anthropic gaat. Dat is een vraag aan Quinten.
- **Plan en daarna zelf invullen.** Wie op `/doel/plan` antwoordt en dan zelf invult, krijgt de vraag bij *Nieuw doel* nog een keer.

## Bewaren

De toestemmingstekst zegt: "We bewaren wat we versturen en het antwoord tot je je account verwijdert." Dat klopt vandaag: `ai_jobs.goal_id`
is `on delete set null` (0182), dus een doel verwijderen wist de rij niet. ⚠️ Zodra QS8-971 een bewaartermijn invoert, moet deze zin mee.

## Deployvolgorde

1. migratie 0367 (tabel `doel_gevoeligheid`), en daarna nakijken dat `service_role` haar mag lezen (het commando staat in `docs/DEPLOY.md`);
2. de Edge Function `doelcoach`;
3. direct daarna de webexport.

- Functie vóór migratie: elke aanvraag van de Doelcoach en de weekdoelen wordt geweigerd, want het antwoord is niet te lezen. Er lekt niets.
- App vóór functie: de oude functie stuurt de hele invoer door, dus ook het veld `toestemming`, en er is geen grendel.
- Functie zonder nieuwe app: elk doel zonder antwoord krijgt een weigering. Daarom de webexport er direct achteraan.

## IJKING

Elke grendel met de hand gebroken op een groene basis, 22-12-2026. `C` is `tests/beloftes/doelcoach-toestemming.test.ts`, `P` is
`tests/render/aipoort-vraagt-eerst.test.ts`. Elke rij gaf rood bij allebei de soorten, tenzij de mutatie er maar één raakt.

| Mutatie | Rood |
|---|---|
| geen rij mag door | C: "zonder antwoord", "een ander doel of van een ander", "zonder doel" |
| een leesfout mag door, in de regel of in de functie | C: "een mislukte lezing is geen nee" |
| "ja" zonder toestemming mag door, of met `niet_gevoelig` | C: "alleen de uitdrukkelijke toestemming telt" |
| een onbekende soort mag door | C: "een onbekende soort job" |
| het filter op eigenaar weg, of dat op doel | C: "een antwoord op een ander doel of van een ander" |
| de promptknip weg | C: de drie gevallen die wel mogen |
| het scherm toont de knop zonder antwoord | P: "zonder antwoord", "beantwoorden bewaart" |
| het scherm toont de gewone knop bij "ja" | P: "geen gewone knop" en de drie andere gevallen met "ja" |
| "ja" verstuurt zonder toestemming, of de toestemming valt weg in `jobs.ts` | P: "geen gewone knop" |
| het antwoord bewaren start de AI | P: "beantwoorden bewaart" |
| "Nee, ik doe het zelf" start toch | P: "ja en dan nee zeggen" |
| een geweigerde job houdt zijn tekst | C: alle weigeringen bij een bestaand doel |
| de eigenaarstoets, de statustoets of de claimtoets weg | C: "wordt niet nog eens verstuurd", alleen het bedoelde geval |
| na wijzigen telt het oude antwoord | P: "van nee naar ja wijzigen" |
| "Opnieuw" slaat de poort over, na een resultaat of na een fout | P: "Opnieuw na …", alleen het bedoelde geval |

Dat de service-role de tabel echt kan lezen, staat in `tests/rls/doel-gevoeligheid.test.ts`, gemeten op een lokale stack.

**Niet gemeten:** de gedeployde functie, native, en een echte aanroep naar de provider.
