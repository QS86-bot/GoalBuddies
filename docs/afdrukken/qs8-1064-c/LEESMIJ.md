# Afdrukken van deel c — QS8-1064, K54: een symbool per hoofdknop

Gemaakt op 24-12-2026. Op 24-12-2026 (reactie op QS8-1064, 13:19 UTC) besloot Quinten: B195 doet per knop een voorstel
voor een symbool, en Quinten beoordeelt elk voorstel apart.

## Wat je hier ziet

**`overzicht-licht.png` en `overzicht-donker.png`: alle 41 hoofdknoppen met hun voorgestelde symbool.** Per rij staan
het scherm of het bestand, de naam van het symbool en de knop met de tekst die hij nu draagt. Een knop die twee teksten
kan tonen, staat er twee keer in, bijvoorbeeld "Account maken" en "Inloggen". De nummers kun je gebruiken om per knop te
reageren, bijvoorbeeld "18: liever geen pijl".

⚠️ **Het overzicht is uit de code opgebouwd en is geen schermafdruk van de app.** Een tijdelijk script las elke
`<Button variant="primair" symbool=…>` uit de bron. Het nam de tekst uit de Nederlandse catalogus, het pictogram uit
dezelfde Lucide-bestanden als `lijnset.ts` en de kleuren uit `knopkleuren()` van uiterlijk B. Zo past alles op één
blad.

**`app-welkom-B-*.png` en `app-wachtwoord-vergeten-B-*.png`: twee echte schermen uit de build.** Dit zijn de twee
schermen die je zonder inloggen kunt openen. Ze laten zien dat het overzicht klopt met wat de app tekent: symbool en
tekst, en de knop even hoog als de knop ernaast.

## Wat er ook verandert

- **Een knop met symbool en tekst is nu 34 hoog, net als een knop met alleen tekst.** Met een muis was hij 24 (sinds
  K55), op een aanraakscherm 32, en op main 30. Dat geldt voor elke knop met symbool en tekst, ook de knoppen die al
  een symbool hadden. Deze reparatie zit in deel b.
- De knop in `proefplan/Meenemen.tsx` wisselt tussen primair en secundair. Daarom staat de tekst er nu uitdrukkelijk
  bij (`metTekst`). Anders was hij als secundaire knop alleen een symbool.

## Hoe de keuzes gemaakt zijn

Elk symbool komt uit de ene lijnset (K53). Waar dezelfde handeling op meer plekken voorkomt, krijgt hij hetzelfde
symbool:

| Handeling | Symbool |
|---|---|
| bevestigen, "Ja, …", "Klaar", "Aannemen" | `check` |
| naar een ander scherm, "Verder", "Naar …", "Bekijk …" | `arrow-right` |
| iets nieuws toevoegen, "Zelf … toevoegen", "Neem een aandeel" | `plus` |
| bewaren, "Opslaan" | `content-save-outline` |
| intrekken | `undo` |
| een account of persoon | `account-outline` |
| een doel beginnen | `bullseye-arrow` |
| een plan of lijst laten maken | `format-list-checks` |
| deelnemen aan een groep | `account-multiple-plus-outline` |

Eén keer elk: `send` (Stuur de link), `lifebuoy` (Vraag om hulp), `office-building-outline` (Lid worden van een
organisatie), `flag-checkered` (Afronding aanvragen), `calendar-check` (Naar de weekafsluiting) en
`comment-question-outline` (Vragen beantwoorden).
