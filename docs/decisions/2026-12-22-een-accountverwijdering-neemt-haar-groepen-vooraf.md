# Een accountverwijdering neemt haar organisaties, verzoeken en groepen vooraf

**Datum:** 22-12-2026
**Issue:** QS8-963 (gevonden in de securityreview van QS8-892, bevinding M1)
**Migratie:** `supabase/migrations/0403_een_accountverwijdering_vergrendelt_eerst_de_organisaties_en_dan_de_groepen.sql` (nummer voorlopig)

## Wat er mis was

Wie een lid uitzet of een organisatie archiveert, neemt eerst de organisatie of de groep en daarna een rij van dat
lid. `verwijder_mijn_account()` deed het andersom. Vielen die twee samen, dan brak Postgres er een af met `40P01`.
Er ging niets verloren, maar iemand kreeg een onbegrijpelijke fout.

## De meting

Lokale stack op `main` (369 migraties), twee sessies en een rem die de verwijdering halverwege laat stilstaan.

| Tegenspeler | Voorwaarde | 0322 | alleen groepen vooraf | 0403 |
|---|---|---|---|---|
| `archiveer_organisatie()` | open afrondaanvraag | 40P01 | 40P01 | goed |
| `zet_organisatielid_uit()` | open afrondaanvraag | 40P01 | 40P01 | goed |
| `verwijder_lid()` in een team | open afrondaanvraag | 40P01 | goed | goed |
| `verwijder_lid()` in een gewone groep | het lid maakte de groep | 40P01 | goed | goed |
| `beslis_lidmaatschapsverzoek()` | maker met een open verzoek | 40P01 | 40P01 zonder het verzoekenblok | goed |
| `archiveer_groep()` met de trigger van QS8-892 | open afrondaanvraag | 40P01 | niet gemeten | goed |

Het issue noemde alleen het archiveren. De andere drie kwamen bij het nameten boven.

## Besluit

**De volgorde is: organisatie → verzoek → groep → profiel en rijen van het lid.** De verwijdering neemt de eerste drie
nu vooraf, elk op volgorde van id.

- **De organisatie hoort erbij**, anders dan het voorstel in het issue. Een foreign key neemt ook een lock, en Postgres
  controleert hem opnieuw zodra dezelfde transactie een rij twee keer wijzigt. Dat gebeurt met `team_goals`: eerst de
  set null, daarna `afronding_vervalt_bij_vertrek()` (0361).
- **`for key share` en niets zwaarders.** Dat is wat de foreign keys toch al nemen. `slaap_stille_groepen()` houdt
  meerdere groepen ongeordend vast; een zwaardere lock op alle groepen zou daarmee een nieuwe cyclus geven
  (beredeneerd, niet gemeten).
- **Opnieuw proberen in de client is afgewezen.** Dat verbergt de fout per scherm en laat de volgorde staan.

Voor een nieuwe functie die een groep `for update` neemt en daarna een rij van een ander lid raakt: zet haar als geval
in `tests/rls/accountverwijdering-lockvolgorde.test.ts`.

## Wat dit niet oplost

Bij het plannen gevonden, afgeleid uit de migraties en **niet gemeten**. Alles bestond al en raakt andere functies.
De rij staat in `docs/ENGINEER-REVIEW.md`.

- Twee mensen die elk de sologroep van de ander maakten en tegelijk hun account verwijderen.
- `vorm_buddygroepen()` neemt de wachtrijrij vóór het profiel; de verwijdering andersom.
- `zet_huddledag()` in een groep die het lid al verliet.
- `maak_straffen_verschuldigd()` en `beslis_weekbeloftes()` nemen het commitment vóór het profiel.
- `slaap_stille_groepen()` tegen `groups.created_by`.

Het gat in `herbereken_reeks()` (rij van 09-12-2026) is iets anders: een verloren update en geen deadlock.
