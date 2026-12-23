# Een nieuwe of bewerkte mijlpaal vraagt de gezondheidsvraag opnieuw

**Datum:** 23-12-2026 · **Issue:** QS8-1049 (vervolg op QS8-974) · **Migratie:** 0419 (voorlopig nummer) · **Besluit:** Quinten,
23-12-2026, reactie e6107a97 op QS8-974: M2 uit de security-review van #1074, optie (b).

Met QS8-974 krijgt een doel met "nee" op de gezondheidsvraag een automatische mijlpaaltip. `doelcoach` stuurt dan de titel
en omschrijving van de mijlpaal naar Anthropic. Het "nee" ging over het doel. "Afbouwen antidepressiva met huisarts" onder
"Fitter worden" ging dus zonder tik mee.

## Wat er gebeurt

- Komt er een mijlpaal bij, of krijgt een mijlpaal een andere titel of omschrijving, dan wist de database "nee" of "liever
  niet". Het doel is dan niet beantwoord: geen automatische tip, geen weekdoel-AI en geen nieuwe groepskoppeling tot er
  opnieuw geantwoord is. Het doelscherm stelt de vraag (QS8-955).
- Een "ja" blijft staan. Het is het strengste antwoord, en het laten vervallen zou een doel losser maken.
- Afvinken, herordenen, een streefdatum en verwijderen tellen niet: er gaat geen nieuwe tekst mee. Hoofdletters en witruimte
  ook niet, met dezelfde normalisatie als 0395.

## Aannames (zichtbaar gemaakt, niet voorgelegd)

1. **De omschrijving telt mee**, anders dan bij een doel (QS8-980, T3 b afgewezen). Bij de mijlpaal gaat de omschrijving wél
   naar de AI: `doelcoach` leest `title, description` van de mijlpaal. Strenger lezen is hier de conservatieve kant.
2. **Elke nieuwe mijlpaal telt, ook een die de Doelcoach voorstelde.** De server ziet niet of een titel van de AI kwam, en de
   gebruiker kan hem vóór het toepassen aanpassen. De prijs: na het toepassen van een coachvoorstel vraagt de weekdoel-AI
   het opnieuw. `/doel/plan` bewaart zijn antwoord daarom ná de mijlpalen van het plan, anders verviel het al bij het
   aanmaken (`src/modules/ai/plan-toepassen.ts`, met een test op de volgorde).
3. **`doel_deelbevestiging` blijft staan**, anders dan 0395. Het besluit gaat over het "nee"; een bevestiging per groep hoort
   bij een "ja", en dat blijft hier staan. De groep ziet een mijlpaaltitel niet via deze bevestiging.

## Waarom de rij weggaat en er geen vlag komt

Zelfde reden als 0395: "geen rij is niet beantwoord" (0367), en elke lezer leest het al zo: `doelcoach`, de koppeling,
`bevestig_delen()`, de matcher en `zoek_buddies_aan()`.

## Volgorde bij het uitrollen

Voor de app geen. Zonder 0419 werkt de app zoals vóór dit issue (het lek van M2 staat dan open); de nieuwe volgorde in
`plan-toepassen.ts` is zonder 0419 onschuldig. Wel: 0419 hoort mee met of vóór QS8-974 live gaat, anders is M2 open.

## IJking

Met de hand gebroken op de lokale stack, en elk geval wordt rood waar het hoort (19 tests):

| Breuk | Rood |
|---|---|
| insert-trigger weg | 3: de nieuwe mijlpaal en de koppeling daarna |
| update-trigger weg | 4: andere titel, andere omschrijving, omschrijving erbij, omschrijving weg |
| ook "ja" wissen | 1: "een ja blijft staan" |
| `when` zonder normalisatie | 2: hoofdletters/spaties in titel en omschrijving |
| ook `doel_deelbevestiging` wissen, zoals 0395 | 1: "bij een ja blijft ook de bevestiging per groep staan" |

Herstel door 0419 nog eens af te spelen: 19 groen, wat ook de idempotentie toont. De test staat in
`tests/rls/mijlpaal-laat-antwoord-vervallen.test.ts`.

## Wat 0419 niet doet (security-review)

- **Oude antwoorden vervallen niet met terugwerkende kracht.** Een eenmalige wis van "nee" bij doelen met mijlpalen is een
  bulkdelete op gebruikersdata (grens 2). **Besluit Quinten, 23-12-2026: niet wissen.** Vlak vóór de uitrol komt een telling
  van "nee" en "liever niet" bij doelen met mijlpalen (de query staat in `docs/DEPLOY.md`); is die groter dan 0, dan eerst een
  melding aan Quinten. 📏 Productie had op 23-12-2026 **0** rijen in `doel_gevoeligheid`.
- **`doelcoach` leest het antwoord vóór de mijlpaaltekst.** Besluit Quinten: een eigen vervolg-PR na #1074 laat `doelcoach`
  het antwoord vlak vóór de aanroep van Anthropic opnieuw lezen.
- De rest staat als rijen van 23-12-2026 in `docs/ENGINEER-REVIEW.md`.
