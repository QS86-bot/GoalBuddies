# Een melding noemt een vertrokken onderwerp "Een oud-lid"

**Datum:** 30-12-2026 · **Issue:** QS8-1089 · **Migratie:** 0451 (voorlopig nummer) · **Besluit:** Quinten, 30-12-2026

## Wat er lekte

📏 Bevinding M1 van de security-review van QS8-1082: `openstaande_meldingen()` haalde `display_name` uit `profiles`
zonder te toetsen of het onderwerp nog lid is.

Het scenario:
1. B start een uitdaging met een afspraak.
2. B vertrekt, wordt onvindbaar en verandert zijn naam.
3. Beheerder A meldt de afspraak zelf. Dat mag: een afspraak van een vertrokken lid blijft meldbaar (besluit 30-12).
4. A leest in de meldingenlijst de naam van **nu**, en blijft dat doen zolang hij de melding openlaat, ook na het
   einde van de uitdaging.

QS8-1082 sloot de deur alleen voor gewone leden. De rij van 24-12 in ENGINEER-REVIEW stond op Laag met precies deze
voorwaarde ("een beheerder kan een melding zelf uitlokken of openhouden").

## Wat er gebouwd is

Dezelfde toets als QS8-1082. `onderwerp_naam` is alleen gevuld zolang er een niet-inactieve rij in `group_members`
van de groep van de melding is. Er is een nieuwe kolom `onderwerp_vertrokken`, en de app toont dan "Een oud-lid". Dit
geldt voor elke route, ook voor de platformbeheerder: de toets hangt aan het onderwerp en de groep, niet aan de lezer.
De beoordelaar houdt `subject_id`, dus afhandelen kan nog.

Er wordt **geen naam vastgelegd** op het moment van melden. Dat zou een extra persoonsgegeven opslaan dat het wisrecht
moet overleven.

### Typen

`types:db` leest productie, en daar staat 0451 nog niet. Er zijn twee aparte dingen:

- **`onderwerp_vertrokken`** zit in een typebrug in `src/modules/buddies/veiligheid.ts`, met een ingang in
  `BRUGGEN`. Het register wordt rood zodra de hergeneratie de kolom meebrengt; dan gaat de brug weg.
- **`onderwerp_naam: string | null`** is een correctie in `database.types.correcties.ts`: een `returns table`-kolom
  draagt geen nullability, ook niet na de uitrol.

## Gekeken en niet veranderd

Het issue vroeg om ook naar deze twee te kijken. Ze krijgen de toets niet, en dat is een keuze:

| functie | waarom niet |
|---|---|
| `getuigenissen()` | De rij staat er alleen zolang `deelt_groep_met_eigenaar()`. Vertrekt de eigenaar uit elke gedeelde groep, dan verdwijnt de hele rij, naam en al. Er is niets te sluiten. |
| `aanvragers_van_groep()` | Gaat per definitie over iemand die geen lid is, en de naam hoort bij zijn eigen open verzoek (0425, besluit van Quinten). Dezelfde toets zou elke aanvrager naamloos maken. Trekt hij het verzoek in, dan is de naam weg. |

Daarmee gaat de rij van 24-12 in ENGINEER-REVIEW dicht. De meldingen zijn gerepareerd, en de andere twee hangen aan
een handeling van de persoon zelf.

## Wat dit niet is

- Geen verandering aan wie een melding ziet of afhandelt.
- Komt het onderwerp terug in de groep, dan staat de naam er weer.
