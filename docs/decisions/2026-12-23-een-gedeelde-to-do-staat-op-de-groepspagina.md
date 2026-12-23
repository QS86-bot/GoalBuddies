# Een gedeelde to-do staat op de groepspagina

**Datum:** 23-12-2026 · **Issue:** QS8-1013 · **Leunt op:** QS8-906 (migratie 0367), landt samen met QS8-908

## Aanleiding

Sinds 0248 kun je een to-do met een groep delen, en sinds 0367 ook zijn omschrijving. Een groepsgenoot mocht die rijen
lezen, maar geen enkel scherm toonde ze. Delen deed dus niets wat iemand zag.

## Besluiten van Quinten (23-12-2026, op afdrukken)

| | Gekozen |
|---|---|
| Plek | Een kaart op de groepspagina met de bovenste drie, en een eigen scherm met alles |
| Welke | Open en klaar, open eerst. Klaar zonder tijdstip |
| Eigen taken | Staan erbij, als "Jij" |
| Omschrijving | Eén afgekapte regel; een tik klapt hem uit |
| Niets gedeeld | Geen kaart |
| Teamgroep | Geen gedeelde to-do's: niet te delen en niet te zien |
| Vindbaar maken | De bevestiging zegt dat wie erbij komt ook ziet wat al gedeeld is |

De groep ziet de afhandeldatum nooit (QS8-900) en de omschrijving niet in een teamgroep, een automatisch gevormde groep
of een groep die vindbaar is of ooit was (QS8-906).

## Eigen keuzes

- **Migratie 0368 voor de teamgroep.** De grens staat in de leespolicy en in de RPC, en niet alleen in het scherm. De
  RPC toetst eerst het lidmaatschap, zodat een buitenstaander niet hoort dat een groep een team is. Wat al met een team
  gedeeld was, wordt weer privé; op productie was dat op 23-12-2026 niets.
- **Het leesverzoek staat los** in `src/modules/todos/groepstaken-lezen.ts`, zodat `tests/rls/groepstaken.test.ts` het echte verzoek afspeelt.
- **De eigenaar ziet zijn omschrijving hier alleen als de groep hem leest.** RLS geeft een eigenaar altijd zijn eigen
  omschrijving, ook als de groep later vindbaar werd en de policy hem voor de rest sloot. `leesOmschrijvingDeelbaar()`
  stelt daarom dezelfde vraag als de policy. Dat is een tweede plek voor één regel; de test legt de twee antwoorden per
  soort groep naast elkaar en wordt rood als ze uiteenlopen. Het is geen grendel: die staat in de database.
- **Een eigen verzoek en niet in `laadGroep()`.** Een storing bij de to-do's maakt de groepspagina niet leeg.
- **Bladeren op positie.** De volgorde heeft een kolom die leeg kan zijn (`done_at`), en dan is een sleutelcursor
  ingewikkelder dan het oplevert. Deelt iemand iets terwijl je bladert, dan kan een regel dubbel staan of ontbreken tot
  je herlaadt.

## Domeinregel 7

Een open taak in deze lijst is een regel die de eigenaar zelf aanwees, zonder datum. Rij 36 en 70 in
`docs/decisions/002-domeinregel7-oppervlakken.md` zijn bijgewerkt. Het verzoek vraagt `done_at` op om te sorteren en te
weten of iets klaar is; het moment gaat niet naar het scherm. Een groepsgenoot kon het via de API al lezen (rij 36).
