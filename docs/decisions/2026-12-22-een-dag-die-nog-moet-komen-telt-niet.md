# Een dag of week die nog moet komen telt niet (QS8-944)

Migratie 0418. Besluit Quinten op 22-12-2026, bouw op dezelfde dag.

## Wat er misging

📏 Gemeten op 22-12-2026 (dinsdag), als ingelogde gebruiker op de lokale stack:

| Geval | Uitkomst vóór 0418 |
|---|---|
| woensdag t/m zondag afvinken en meteen indienen | `ceiling`, na goedkeuring +2 |
| hetzelfde voor de week die de maandag erna begint | `ceiling`, na goedkeuring +2 |
| een gewoon weekdoel (zonder dagen) van die volgende week indienen | `pending`, klaar om goed te keuren |

`afvinking_binnen_de_cyclus()` (0140) toetste alleen of de dag in de week viel. Op `completions` keek niets naar de start
van de week. Het derde geval stond niet in het issue; alleen de afvinking dichtzetten had het opengelaten.

## Besluiten van Quinten (22-12-2026)

1. **Geen speling.** Morgen afvinken wordt geweigerd, vandaag en eerder mag. De "één dag speling" uit het issue vervalt.
2. **Een week die nog niet begonnen is, is ook niet in te dienen.** Dat zit in dezelfde migratie.
3. **Bestaande toekomstige rijen blijven staan.** 📏 Op productie waren het er die dag nul; `day_checkins` en
   `completions` waren daar nog leeg.
4. **De meldingen:** "Deze dag is nog niet begonnen." en "Deze week is nog niet begonnen.", ook in het Engels.

## Waarom geen speling nodig is

De client bepaalt "vandaag" met `profiles.tz`, via `shared/time`. De database doet dat met `eigenaarsdatum()`, die dezelfde
kolom leest. Een zone die achterloopt op de werkelijkheid, loopt aan beide kanten evenveel achter.

## Wat dit niet tegenhoudt

- **Wie zijn tijdzone zelf op UTC+14 zet, wint hooguit ongeveer een dag.** Geaccepteerd: hij kan nog steeds geen
  week vooruit scoren.
- **Een apparaatklok die voorloopt** kan rond middernacht een weigering geven. De melding zegt dan wat er is.
- **Na een reis naar het westen** kan de lopende week lokaal nog moeten beginnen. Indienen lukt weer zodra ze begint.
- **Een gewone week op haar eerste dag indienen mag.** Wie zijn weekdoel op maandag haalt, is klaar.
- **Achteraf afvinken blijft kunnen**, ook een hele voorbije week in één keer. Afvinken is een eigen verklaring en een
  buddy keurt goed. 0418 stopt vooruit scoren, niet verzinnen.
- **`service_role` valt buiten de toekomsttoets**, zoals in 0198.

Opnieuw indienen (`dien_opnieuw_in()`) wordt ook geweigerd, maar met de algemene zin "Opnieuw indienen lukte niet.". Die
RPC herdefiniëren voor één zin was de moeite niet: het kan alleen bij een week die al ingediend was en toch nog moet
beginnen.

## Zwijgen tegen een ander

Een before-trigger antwoordt vóór de policy. Beide triggers zwijgen daarom als de invoerder niet de eigenaar is, en dan
weigert de policy met 42501. Dat dicht ook een bestaand lek: de zevendagentoets uit 0140 noemde een ander de startdatum
van je week.

⚠️ **Dit geldt voor deze twee triggers en niet voor de hele tabel.** 📏 `niveau_uit_dagen()` (0140) antwoordt op `completions`
nog wel een niet-eigenaar, met het aantal afgevinkte dagen. Dat is een bestaand lek met een eigen rij (Hoog) in
`docs/ENGINEER-REVIEW.md`.

## IJking

Met de hand gedraaid op 22-12-2026, één mutatie per grendel, tegen `tests/rls/niet-vooruit.test.ts` (26 toetsen):

| Mutatie | Rood |
|---|---|
| dagtoets weg | 11 |
| dagtoets met één dag speling | 10 |
| dagtoets op `current_date` | 5 |
| zwijgregel bij de afvinking weg | 1 |
| sessietoets bij de afvinking weg | 1 |
| weektoets weg | 14 |
| weektoets met één dag speling | 4 |
| weektoets op `current_date` | 2 |
| zwijgregel bij de voltooiing weg | 1 |
| sessietoets bij de voltooiing weg | 1 |

⚠️ De mutatie "weektoets met één dag speling" gaf eerst **nul** rood: geen enkel geval toetste een week die precies
morgen begint. Die toets is daarom toegevoegd.

⚠️ De twee mutaties op `current_date` hangen af van het uur waarop je ze draait: ze worden rood in de zones waar het al
een andere dag is dan in UTC. Kiritimati of Niue is dat op elk moment.

## Bestaande tests die vooruit afvinkten

`afvinkgrens`, `dagplafond-batch`, `quota-conjunct-schrijft-niet` en `alleenlezen` gebruiken nu voorbije dagen of de vorige
week. `dagplafond-batch` toetst ook de melding: met alleen de code was hij groen gebleven op de verkeerde trigger.
