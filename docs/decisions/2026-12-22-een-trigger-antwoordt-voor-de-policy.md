# Een trigger antwoordt vóór de policy

| | |
|---|---|
| **Status** | ✅ Gebouwd 22-12-2026, migratie `0415_een_foutmelding_vertelt_een_ander_niets_over_je_week.sql`. Wacht op de volgende uitrol |
| **Linear** | QS8-983 (gevonden door de security-reviewer bij QS8-944) |
| **Raakt** | Domeinregel 7; rij 27 van `docs/decisions/002-domeinregel7-oppervlakken.md` |

## 1. Wat er lekte

De groep ziet nooit welke dagen iemand afvinkte: `day_checkins` is alleen voor de eigenaar leesbaar. 📏 Een
groepsgenoot zag inderdaad nul rijen, maar kreeg op een poging om een voltooiing op die week in te voegen:

> Deze week staat op 2 van de 3 dagen en haalt de vloer niet

Een before-trigger loopt vóór de RLS-toets. Hij is `security definer`, leest alles, en zijn foutmelding gaat naar
wie het verzoek deed. Het id van de week kan een groepsgenoot gewoon lezen. Wie dit elke dag herhaalt, ziet welke
dagen iemand oversloeg.

## 2. Wat er nu geldt

Is er een sessie en is het weekdoel niet van die gebruiker, dan zwijgt de trigger. De policy weigert de rij daarna
met 42501. Er gaat geen handhaving verloren, want die policy eist het eigenaarschap toch.

- **Drie triggers, niet één.** De belofte is dat een ander voor elke week hetzelfde antwoord krijgt.
  `enforce_evidence_policy()` noemde de bewijseis van de groep, en `pin_completion_cycle()` verklapte of een id
  bestaat. De derde stond niet in het issue; zonder haar bleef er een verschil over.
- **Bij elke `raise`, niet bovenaan de functie.** Deze triggers vullen ook de weekstart en het niveau in. 📏 In de
  eerste versie stond de regel bovenaan, en toen gebeurde dat vullen niet meer als er onder andermans sessie met
  verhoogde rechten geschreven werd: 3 RLS-tests rood (`opruiming`, `naam-in-de-body`).
- **Eén helper.** `weekdoel_van_een_ander(uuid)` draagt de regel, en geen client mag hem aanroepen.
- **Voor de eigenaar en voor `service_role` verandert er niets.** Zonder sessie blijft elke toets gelden.
- `rem_voltooiingen()` werpt ook, maar telt alleen de rijen in je eigen verzoek. Die blijft zoals hij was.

## 3. Afgewezen

- **De melding neutraler maken.** Een andere tekst voor "onder de vloer" dan voor "gehaald" is nog steeds het lek,
  en de eigenaar verliest er zijn uitleg mee.
- **De toets naar een after-trigger verplaatsen.** `niveau_uit_dagen()` vult `achieved_level`, en dat kan alleen
  ervoor.

## 4. IJking

Met de hand gebroken op de lokale stack, telkens één ding:

| Gebroken | Rood |
|---|---|
| zwijgregel weg bij één `raise`, elk van de vijf apart | telkens 1 |
| helper altijd waar | 1: de eigenaar krijgt zijn reden niet meer |
| helper zonder sessietoets | 3, in `bewijseis` en `ritme` |
| de regel bovenaan de functies | 3, in `opruiming` en `naam-in-de-body` |

De toets legt negen pogingen naast elkaar en eist hetzelfde antwoord. Hij wordt dus ook rood op een trigger die
later bijkomt en wél praat over een van die weken.

## 5. Wat dit niet dekt

- **Een tweede schrijver.** Vandaag schrijft één definer-functie in `completions`, `dien_opnieuw_in()`, en die toetst
  het eigenaarschap zelf. Komt er een bij die voor een ander schrijft, dan staat er geen policy achter en slaat hij de
  bewijseis en de dagentelling over.
- **Drie andere tabellen** met een kleiner lek van dezelfde soort: `completion_approvals`, `commitments` en
  `week_reviews`. Ze staan in `docs/ENGINEER-REVIEW.md`.
- `day_checkins` had het ook. Dat gaat dicht in QS8-944.

## 6. De les

**Een before-trigger die werpt, is een leespad.** Komt er een bij op een tabel waar een ander in mag proberen te
schrijven, vraag dan wat zijn foutmelding zegt tegen iemand die de rij niet mag zien.
