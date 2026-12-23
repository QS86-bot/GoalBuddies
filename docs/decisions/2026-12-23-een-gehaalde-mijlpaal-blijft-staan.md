# Een gehaalde mijlpaal blijft staan

**23-12-2026 (QS8-914, migratie 0367).** Besluit van Quinten, 14-12-2026: alleen een open mijlpaal kan weg.

## Waarom

Voortgang loopt alleen omhoog (domeinregel 10). Een gehaalde mijlpaal weggooien liet hem dalen.

## Welke routes er zijn

📏 Gemeten op productie, 23-12-2026: geen enkele functie doet zelf `delete from milestones`, en geen geplande taak noemt
mijlpalen of doelen.

| Route | Hoe | Gehaalde mijlpaal |
|---|---|---|
| losse verwijdering | `DELETE` via PostgREST | geweigerd |
| `verwijder_doel()` | cascade vanaf `goals` | gaat mee |
| `neem_aandeel()` bij een dubbel aandeel | cascade vanaf `goals` | gaat mee (het doel is dan net gemaakt en leeg) |
| accountverwijdering | cascade via `profiles` en `goals` | gaat mee |

## De grendel

Een `before delete`-trigger, en geen policy: een policy weigert stil en geldt niet voor `service_role`. Hij weigert als de
mijlpaal gehaald is **en het doel nog bestaat**. Bij een cascade is de doelrij al weg, dus "bestaat het doel nog" scheidt
de vier routes zonder naar de triggerdiepte te kijken, zoals 0320 doet.

📏 Afvinken en verwijderen tegelijk, in twee sessies: de verwijdering wacht op het afvinken en wordt daarna geweigerd.

De app herkent de weigering aan de tekst, want 0320 (een getelde mijlpaal in een teambalk) geeft dezelfde code. Die
houdt de algemene melding *"Verwijderen lukte niet."*, zoals nu.

Teksten, gekozen door Quinten op 23-12-2026: *"Deze mijlpaal is gehaald en blijft staan."* voor wie een oud scherm open
heeft, en de zin over de voortgang is uit de bevestigingsvraag weg.

## Ijking

| Gebroken | Wat rood werd |
|---|---|
| de toets op `done` weg | "een open mijlpaal gaat gewoon weg" (`todo` en `dropped`) |
| de toets op het doel weg | "een doel weggooien" en "een account verwijderen" |
| de trigger weg | de drie weigeringen (eigenaar, `service_role`, bulk) |
| de tekst van de `raise` anders | "de app zegt waarom" |
| scherm: de prullenbak altijd tonen | "alleen de open mijlpaal heeft een prullenbak", en twee tests die daarop wachten |
| scherm: de open vraag niet verbergen | "elders gehaald" |
| scherm: niet verversen na een fout | "elders gehaald" |
| scherm: de vraag niet wissen bij een statuswissel | "de vraag komt niet terug" |

## Wat dit niet doet

- **Terugzetten en dan weggooien kan nog.** Het terugzetten is QS8-919, een eigen besluit: tot 24 uur na het afvinken.
  Zolang dat niet geland is, is die omweg onbegrensd.
- Een mislukte statuswissel ververst de lijst nu ook, zodat een oud scherm zich herstelt.
- `neem_aandeel()` met een dubbel aandeel is niet apart getoetst. Het is dezelfde cascade, op een doel zonder mijlpalen.
- **De serversleutel kan er nog omheen.** 📏 `service_role` kan een mijlpaal naar een ander doel verhuizen en dat doel dan
  verwijderen; een client heeft geen recht op `goal_id`. Geen servercode doet dit vandaag. Ook `truncate` slaat een
  rijtrigger over; dat is via de API niet bereikbaar.
- De trigger leest `goals` onder de RLS van de aanroeper. Daarom staan een gearchiveerd en een afgerond doel onder test.
