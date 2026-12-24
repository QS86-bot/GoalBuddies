# Afdrukken van de gedeelde to-do's in een groep (QS8-1013)

Gemaakt op 23-12-2026: de webexport op 390 px, schaal 2, Chromium. Stijl C is de variant `baai`. De rijen komen uit de
lokale PostgREST onder een echt token van Anna, dus de RLS beslist wat er staat. De mensen en de taken zijn verzonnen.

| bestand | wat je ziet |
|---|---|
| `A-kaart-op-groepspagina-*` | variant A: de kaart met drie taken en de knop naar alles |
| `B-alleen-een-knop-*` | variant B: alleen de knop (nagebootst door de regels te verbergen) |
| `eigen-scherm-*` | alle gedeelde taken; in de donkere versies is een omschrijving uitgeklapt |
| `vindbaar-bevestiging-*` | de bevestiging bij vindbaar maken, met de zin over gedeelde to-do's (besluit V8) |
| `leeg-B-licht` | het eigen scherm als niemand iets deelt |

Anna's eigen taak "Trainingsschema uitprinten" heeft een omschrijving die ze niet deelt. Die staat er dus niet.

Quinten koos op 23-12-2026 variant A.

## Voor en na: geen teamgroep in het Deelblok (23-12-2026, besluit Quinten 17:47)

De bestanden met `voor-` komen van `main` @ 99ed3e7 en de bestanden met `na-` van deze tak. Ze zijn gemaakt met de webexport en een nagebootste
Supabase (geen echte rijen), op 390 px, schaal 2, Chromium. In B en C (`baai`), licht en donker.

| bestand | wat je ziet |
|---|---|
| `voor-6-*` / `na-6-*` | To-do met alleen een teamgroep: voor kon je delen met Team Marketing, na staat er alleen "Niet gedeeld" |
| `voor-7-*` / `na-7-*` | een gewone groep en een teamgroep: na is de gewone groep de enige keuze ("Delen met Loopmaatjes") |
| `na-8-*` | twee gewone groepen en een teamgroep, met de keuze open: Team Marketing staat er niet bij |
| `voor-4-*` / `na-4-*` | het lege eigen scherm van een teamgroep: na zonder verwijzing naar delen ("Hier staan geen to-do's") |
