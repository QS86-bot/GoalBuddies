# Vijf antwoorden voor wie niets mag weten

| | |
|---|---|
| **Status** | ✅ Gebouwd 22-12-2026, migratie `0367_een_foutmelding_over_een_goedkeuring_straf_of_weekafsluiting_vertelt_een_ander_niets.sql`. Wacht op de volgende uitrol |
| **Linear** | QS8-994 (gevonden door de security-reviewer bij QS8-983) |
| **Raakt** | Domeinregel 3, 5 en 7; rij 4, 10, 20 en 48 van `docs/decisions/002-domeinregel7-oppervlakken.md` |

## 1. Wat er lekte

Een before-trigger loopt vóór de RLS-policy, en zijn foutmelding gaat naar wie het verzoek deed. 📏 Gemeten met
echte JWT's op de lokale stack, op `main` van 22-12-2026:

| Tabel | Wat een ander te weten kwam |
|---|---|
| `completion_approvals` | Vijf verschillende antwoorden: de voltooiing bestaat niet, ze is van deze persoon, deze persoon is wel of geen lid van deze groep, en er is opnieuw ingediend. De laatste stond niet in het issue |
| `commitments` | Of de aangewezen getuige de eigenaar van het doel is |
| `commitments`, op een teamaandeel | Wie een team verliet en zijn aandeel hield, zag of een gekozen getuige nog in dat team zit. Gevonden door de security-reviewer van dit issue |
| `week_reviews` | De huddledag. Ook via een UPDATE: wie een eigen weekafsluiting naar die groep verhuisde, zag hetzelfde verschil. Die route stond niet in het issue |

## 2. Wat er nu geldt

Wie de rij niet mag schrijven, krijgt wat de policy zou zeggen: 42501, met dezelfde tekst. Wie de reden mag weten,
houdt zijn eigen melding: de eigenaar van de voltooiing, een lid van de gekoppelde groep, de eigenaar van het doel en
een lid van de groep. Er wordt niets toegelaten wat eerst geweigerd werd, en wat een begunstigde mag zien verandert
niet. Zonder sessie (`service_role`) blijft elke melding zoals hij was.

**Twee triggers werpen en één zwijgt.**

- `fill_approval_subject()` en `bewaak_begunstigde()` zijn de grendels van domeinregel 3 en 5. Zwijgen zou ze
  openzetten voor een definer-functie onder iemands sessie, want daar staat geen policy achter. Ze weigeren dus zelf,
  met de tekst van de policy. Dat is dezelfde keuze als in 0319 en 0325.
- `bewaak_week_review_periode()` moet zwijgen. Bij een UPDATE antwoordt `pin_week_review()` erna met een eigen fout.
  Een 42501 op de zes andere dagen zou dan zelf het verschil zijn. 📏 Gemeten, zie §4.

**Een oud-teamlid is een apart geval.** Hij is wél de eigenaar van het aandeel, en leest nu bij een verkeerde getuige
de uitleg dat een teamafspraak in het team blijft. Die uitleg blijft. Blok 1c in `bewaak_teamstraf()` geeft hem ook als
de getuige nog wel in het team zit maar geen groep meer met hem deelt. De policy weigerde die al.

`weiger_zoals_de_policy(text)` draagt de tekst, en geen client mag hem aanroepen.

De app verandert niet mee: alle drie de schermen tonen bij een fout al een eigen, algemene tekst.

## 3. Afgewezen

- **De melding neutraler maken.** Twee neutrale teksten zijn nog steeds twee antwoorden, en wie de reden wél mag
  weten verliest zijn uitleg.
- **`auth.uid()` op `UPDATE` van `completion_approvals` toetsen.** Geen client heeft daar recht op. De enige UPDATE is
  de anonimisering bij een accountverwijdering, en die draait mét een sessie.

## 4. IJking

Met de hand gebroken op de lokale stack, telkens één ding:

| Gebroken | Rood |
|---|---|
| `fill_approval_subject()`: de weigering weg bij elk van de vijf `raise`-plekken apart | telkens 2: buitenstaander, lid en oud-lid |
| dezelfde, "vervangen" of "eigen voltooiing" altijd geweigerd | 1: wie het mag weten |
| `bewaak_begunstigde()`: elk van de twee plekken apart | telkens 1: andermans doel |
| `bewaak_begunstigde()`: iedereen telt als een ander | 1: de eigenaar |
| `bewaak_week_review_periode()`: het venster | 1: het niet-lid |
| dezelfde, de huddledag | 2: het niet-lid en de verhuizing |
| dezelfde, werpen in plaats van zwijgen | 1: de verhuizing |
| dezelfde, iedereen telt als een ander | 1: het lid |
| `bewaak_teamstraf()`: blok 1c | 1: het oud-teamlid, in `tests/rls/teamstraf.test.ts` |

De toets vergelijkt het hele antwoord (status, code, tekst, details en hint) en eist er één. Hij wordt dus ook rood op
een trigger die er later bij komt en wél praat.

## 5. Wat dit niet dekt

- `completions` (QS8-983) en `day_checkins` (QS8-944) hebben hun eigen migratie.
- Een oud-teamlid dat met iemand ook een andere groep deelt, kan nog zien of die persoon in het team zit: dan lukt de
  straf, en anders niet. Dat dichtzetten betekent een straf weigeren die vandaag mag, en dat is een besluit van
  Quinten. Het staat in `docs/ENGINEER-REVIEW.md`.
- Een nieuwe trigger op een ándere tabel. Daar geldt de les van QS8-983: een before-trigger die werpt, is een leespad.
