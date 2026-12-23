# De groep leest niet wanneer een doel veranderde (QS8-1019, migratie 0422)

**Datum:** 23-12-2026. **Status:** gebouwd, wacht op de uitrol.

## 1. Besluit

`updated_at` van een doel is dicht voor de groep, op `goals` en in `goal_dashboard`. De eigenaar leest hem nog in
`mijn_doelvelden`, de view die alleen zijn eigen rijen geeft.

## 2. Wat er lekte

📏 Gemeten op 23-12-2026 op de lokale stack, met echte JWT's via PostgREST, in een beschermde groep. Een
groepsgenoot las alle 56 relaties uit `CENSUS`, vóór en na `sluit_verstreken_weken_af()`. Dit verschilde:

| Wat | Oordeel |
|---|---|
| `goals.updated_at` en `goal_dashboard.updated_at` kregen het tijdstip van de sluiting | het lek |
| de gesloten week verdween uit `weekly_goals`, en `weekly_total` telde er een minder | bekend, 002 §4 |
| `group_visible_streaks` | bekend, A15 |

De keten: een weekdoel gaat naar `missed`, `weekly_goals_recalc_max_points` werkt het doel bij, en `goals_touch` zet de
tijd. Elke andere wijziging aan het doel gaf hetzelfde spoor, ook een privéwijziging zoals `identity_statement`.

**De twee vragen van domeinregel 7.** Kan hieruit een gemiste week worden afgeleid? Ja: een tijdstempel op het
moment dat de rollover sluit. Kan iemand het met één verzoek uitlezen? Ja, tot 0422.

## 3. Wie de kolom gebruikte

Niemand. `src/modules/goals/api.ts` vroeg hem op bij het aanmaken en wijzigen van je eigen doel, en geen scherm las de
waarde. Geen RPC geeft hem terug, behalve `koppelbare_doelen()` via het rijtype van de view, en die geeft alleen
eigen doelen. De kolom is uit alle drie de plekken weg.

## 4. Afwegingen

- **De kolom weg, niet gemaskeerd.** Maskeren in `goal_dashboard` vraagt `security_invoker = false`, en dan telt
  `weekly_total` verborgen weken mee (0236).
- **De trigger blijft.** Hem overslaan bij een sluiting laat elke volgende schrijver het lek weer openen.
- **De eigenaar houdt hem, zonder dat een scherm hem leest.** Dat vroeg het issue. Het zijn zijn eigen gegevens.

## 5. Andere kolommen met dezelfde vorm

`weekly_goals`, `milestones` en `group_members` hebben geen `updated_at`. Van de kolommen die een groep leest:

- `todo_items.updated_at` blijft open. Alleen de eigenaar schrijft die rij en er hangt geen week aan. Wel leest de
  groep wanneer hij een gedeelde taak voor het laatst wijzigde. Rij in `docs/ENGINEER-REVIEW.md`.
- `groups.last_activity_at` verspringt bij een bericht, een schakel, een weekafsluiting, een reactie of een nieuw
  lid. Dat ziet de groep al. In de meting verschoof hij niet bij een gemiste week.
- `profiles.updated_at` en `user_streaks.updated_at` leest alleen de eigenaar.

## 6. Volgorde bij de uitrol

⚠️⚠️ **0422 gaat pas na `deploy-web`.** De oude bundel vraagt `updated_at` terug bij het aanmaken en wijzigen van een
doel. 📏 Op het nieuwe schema geeft dat `permission denied for table goals`, en het doel wordt niet opgeslagen. De
nieuwe bundel werkt op allebei de schema's. Een tabblad dat nog open staat, heeft de fout tot het herladen is.

## 7. Wat het bewaakt

`tests/rls/gemiste-week-zonder-spoor.test.ts` vergelijkt alles wat een groepsgenoot leest vóór en na een echte
sluiting. Een volgende kolom die mee verspringt, is daar rood, onder welke naam ook.

📏 Met de hand gebroken op 23-12-2026:

| Mutatie | Rood |
|---|---|
| leesrecht op `goals.updated_at` terug | de toets op elke weg, en `groepskolommen:controle` |
| hetzelfde, met `CENSUS` bijgewerkt | de vergelijking, de toets op elke weg, en de unittoets op een wijzigingstijd in de census |
| `weekly_goals_select` laat de gemiste week door | de vergelijking |
| de `where` uit `mijn_doelvelden` | alle drie, waaronder `doelkolommen.test.ts` |
| de kolom terug in `goal_dashboard`, met leesrecht | de toets op elke weg, de must-allow, en de controle |
| de kolom terug in de view, zonder leesrecht | vijf toetsen, want de view geeft dan 42501 aan iedereen |

⚠️ **De rijvolgorde blijft open.** Een select zonder `order` geeft een net bijgewerkt doel achteraan. Dat is een vage
aanwijzing zonder tijdstip, en het vraagt een wijziging in `recalc_goal_max_points()`, waar twee wachtende takken aan
raken. Het staat als Middel in `docs/ENGINEER-REVIEW.md`.

⚠️ **Grens.** De toets doet één route: een beschermde groep, van `todo` naar `missed`, zonder weekpas, adempauze of
belofte. De vergelijking loopt over `CENSUS` en dus over tabellen en views. Wat een RPC, een melding of Realtime
geeft, valt erbuiten.
