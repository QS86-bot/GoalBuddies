# De melder mag zijn eigen melding afsluiten

**Datum:** 22-12-2026
**Issue:** QS8-939 (gevonden door Orchestrator U; vervolg op QS8-586)
**Besluit:** Quinten, 22-12-2026, via een meerkeuzevraag: **"Zo laten"**. Het staat ook als reactie op QS8-939.
**Migratie:** geen. De functies veranderen niet.

## Het besluit

Een groepsbeheerder mag zijn eigen melding afsluiten. `openstaande_meldingen()` en `handel_melding_af()` blijven
zoals ze zijn, en er komt geen migratie.

Het issue gaf drie opties. Quinten koos de derde:

1. Weigeren, met escalatie naar de platformbeheerder (het advies van de hoofdorchestrator).
2. Alleen weigeren.
3. **Vastleggen dat het mag**, als benoemde uitzondering met een onderbouwing.

Dit is een autorisatiebesluit, en daarom is het van Quinten (grens 1 van *Beslisbevoegdheid*). Dit document legt
het vast. De afweging staat in het issue en in de reactie van Quinten; hier staat de meting eronder.

## De meting (nagemeten in de migraties op `main`, 22-12-2026)

De laatste definitie van beide functies staat in
`supabase/migrations/0297_de_escalatie_was_breder_dan_de_kop_beloofde.sql`. Geen latere migratie herdefinieert ze.
`supabase/migrations/0300_de_koppelfunctie_die_groepen_vormt_uit_de_wachtrij.sql` herdefinieert op r767 alleen
de helper `mag_melding_als_escalatie()`, en die kijkt ook niet naar de melder.

**Beide functies toetsen alleen `subject_id` en niet `reporter_id`.**

| Waar | Wat er staat |
|---|---|
| 0297 r309, `openstaande_meldingen()` | De poort op r371 is `r.subject_id <> (select auth.uid())`, plus route (a) of (b). Er staat geen toets op `reporter_id`. |
| 0297 r390, `handel_melding_af()` | De poort op r424 is `v_mag := v_rij.subject_id <> v_mij`, plus dezelfde twee routes. Er staat geen toets op `reporter_id`. |
| 0297 r205, `mag_melding_als_beheerder()` | Route (a): een actieve beheerder van de groep. De helper kijkt niet naar de melder. |
| 0297 r240, `mag_melding_als_escalatie()` | Route (b): de platformbeheerder, als het onderwerp de enige actieve beheerder is. De helper kijkt niet naar de melder. |
| 0145 r358, `reports_niet_jezelf` | `check (reporter_id <> subject_id)`. De CHECK dekt alleen dat je jezelf niet meldt. Melder en afhandelaar mogen dezelfde persoon zijn. |

Wie kan zijn eigen melding dus afsluiten?

* Een **groepsbeheerder** die een ander lid van zijn groep meldt (route a).
* De **platformbeheerder** die de enige beheerder van een groep meldt (route b).

📏 Volgens het issue is dit op productie gebeurd, in een testgroep, met rij `b9b9b0…`. Die meting is van
Orchestrator U, gedaan met `pg_get_functiondef()`. Ik heb haar niet zelf herhaald, want deze sessie heeft geen
toegang tot productie. Met "zo laten" blijft die rij staan zoals ze is: afhandelingen zijn append-only, en het
besluit zegt dat het mocht.

## Waarom het zichtbaar blijft: het auditspoor

**Zijn melder en afhandelaar dezelfde persoon, dan is dat zichtbaar in het auditspoor.** Het auditspoor is de
rij in `public.reports` zelf:

* `reporter_id` staat erop sinds 0145 (r347).
* `afgehandeld_door` en `afgehandeld_op` kwamen erbij in
  `supabase/migrations/0296_een_melding_krijgt_een_lezer_en_een_afhandeling.sql` (r131).
  `handel_melding_af()` vult ze op 0297 r442 met `afgehandeld_door = v_mij`.
* Je ziet het geval dus als `reporter_id = afgehandeld_door` op een rij met `status <> 'open'`.

⚠️ **Wie dit spoor kan lezen.** Een groepslid of beheerder kan het niet lezen: `reports_select` (0297 r149–151)
geeft alleen de melder zijn eigen rij, en `openstaande_meldingen()` geeft `reporter_id` met opzet niet terug.
Het spoor is dus te lezen met databasetoegang, niet vanuit de app.

⚠️ **Wat het spoor kan verliezen.** Dit spoor geldt alleen zolang beide accounts bestaan:

* `reporter_id` heeft `on delete cascade` (0145 r347). Zegt de melder zijn account op, dan verdwijnt de hele rij.
* `afgehandeld_door` heeft `on delete set null` (0296 r131). Sinds 0297 K4 (r161–170) eist de CHECK
  `reports_afhandeling_is_heel` bij een afgehandelde melding alleen nog `afgehandeld_op`. Zegt de afhandelaar zijn
  account op, dan blijft de rij staan, maar zie je niet meer wie haar afhandelde.

Daarom staat de rij in `docs/ENGINEER-REVIEW.md` op **Laag** en niet op opgelost. De voorwaarden waaronder het
zwaarder wordt, staan in die rij.

## Wat dit besluit niet is

* **Geen verruiming van wie een melding ziet.** De poorten van 0297 blijven zoals ze zijn. Het onderwerp
  beoordeelt nooit zijn eigen melding (K1, r371 en r424).
* **Geen gevolg voor het onderwerp.** Een afgesloten melding blokkeert niemand en verwijdert niets. Zou dat
  veranderen, dan beslist de melder over een gevolg voor een ander. Dan hoort dit besluit opnieuw voorgelegd te
  worden.
* **Geen besluit over teamgroepen of groepen van onbekenden.** Het besluit geldt voor de meldingen zoals ze nu
  bestaan.

Zie ook `docs/decisions/2026-09-22-een-melding-die-nergens-aankomt.md` (QS8-586) voor het oppervlak zelf.
