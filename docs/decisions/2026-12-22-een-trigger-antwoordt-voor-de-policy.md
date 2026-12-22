# Een trigger antwoordt vóór de policy

| | |
|---|---|
| **Status** | ✅ Gebouwd 22-12-2026, migratie `0367_een_foutmelding_vertelt_een_ander_niets_over_je_week.sql`. Wacht op de volgende uitrol |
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
| zwijgregel uit `niveau_uit_dagen()` | 1 |
| zwijgregel uit `enforce_evidence_policy()` | 1 |
| zwijgregel uit `pin_completion_cycle()` | 1 |
| helper altijd waar | 1: de eigenaar krijgt zijn reden niet meer |
| helper zonder sessietoets | 8, in `bewijseis` en `ritme` en andere |

De toets legt vijf pogingen naast elkaar en eist hetzelfde antwoord. Hij wordt dus ook rood op een trigger die
later bijkomt en wél praat over een van die weken.

## 5. De les

**Een before-trigger die werpt, is een leespad.** Komt er een bij op een tabel waar een ander in mag proberen te
schrijven, vraag dan wat zijn foutmelding zegt tegen iemand die de rij niet mag zien.
