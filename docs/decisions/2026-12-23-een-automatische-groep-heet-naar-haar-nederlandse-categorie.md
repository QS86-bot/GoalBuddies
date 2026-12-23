# Een automatische groep heet naar haar Nederlandse categorie, en geen datum is geen verstreken datum

**Issue:** QS8-1029 · **Migratie:** 0426 (batch ronde 2; was 0419) · **Besluit:** Quinten, 23-12-2026 (F1 = A, F2 = A)

## Wat er mis was

B155 vond twee dingen bij het lezen van de matcher, voor het testplan van #855.

- **F1.** `vorm_een_buddygroep()` maakte de naam met
  `'Buddygroep ' || initcap(replace(category, '_', ' '))`. 📏 Gemeten op een lege
  lokale database met 0418: drie rijen met `fitness` gaven "Buddygroep Fitness",
  en `self_care` gaf "Buddygroep Self Care". Dat is de Engelse sleutel en geen
  label, in een Nederlandse app en ook in een Engelse.
- **F2.** `zoek_buddies_aan()` gaf bij `target_date is null` de reden `expired`,
  en het scherm zei dan "De streefdatum van dit doel is verstreken" over een
  datum die er niet was.

## Wat besloten is

- **F1 = A.** De naam is "Buddygroep <categorie>", vast in het Nederlands, met
  de Nederlandse categorienaam uit `categorie.*` in `src/shared/i18n/nl.ts`
  ("Buddygroep Sport"). Bestaande automatische groepen krijgen die naam ook.
- **F2 = A.** De RPC geeft een eigen reden `no_target_date`, met de melding
  `buddyzoek.geen_streefdatum` (NL en EN woordelijk uit het besluit).

## Hoe het gebouwd is, en waarom zo

1. **`buddygroepnaam(text)`**, een `immutable` SQL-functie met de twaalf labels.
   De database kan `nl.ts` niet lezen, dus de catalogus staat twee keer. Die
   naad staat onder test: `tests/rls/buddygroepnaam.test.ts` leest de
   categorieën uit `goals_category_valid` (niet overgetypt) en legt elke naam
   naast `nl.ts`. Een nieuwe categorie zonder rij in de functie geeft geen fout
   maar "Buddygroep Overig", want de matcher mag niet op een naam stoppen; de
   test vangt hem. Niet uitvoerbaar voor `authenticated`.
2. **De matcher** roept die functie aan in plaats van `initcap`. Verder is het
   lichaam woordelijk dat van 0368.
3. **De hernoeming** is één `update` die alleen een naam omzet die nog exact de
   oude, gegenereerde vorm draagt, en alleen bij `automatisch`. Een tweede run
   vindt niets, en een groep die sindsdien anders heet, blijft staan.
4. **Het rollback-pad** heeft geen opgeslagen oude naam nodig: beide catalogi
   zijn injectief, dus elke nieuwe naam hoort bij precies één oude. De
   omgekeerde `update` staat in de kop van 0426 en is met de hand gemeten (drie
   groepen terug naar "Buddygroep Fitness", "Other" en "Self Care"). Een dump
   van `groups` vóór productie blijft de regel (docs/DEPLOY.md); een tabel met
   oude namen erbij was een tabel met RLS, vier policies en een opruimvraag voor
   iets wat een functie al kan uitrekenen.

## ⚠️ Wat een meting is en wat een aanname

- 📏 **`goals.target_date` is NOT NULL, sinds 0001.** Een doel zonder
  streefdatum bestaat vandaag dus niet, en de tak `no_target_date` kan langs
  geen enkele client afgaan. B155 heeft F2 uit de code gelezen, niet in de app
  gezien. De tak is gebouwd omdat F2 = A gekozen is, en de test meet hem in een
  transactie die de NOT NULL tijdelijk weghaalt. Een tweede toets legt vast dat
  de NOT NULL er nog staat: valt die om, dan is de tak niet meer stil.
- **Vast Nederlands, ook in een Engelse app**, is het besluit en geen omissie:
  de naam is een rij in `groups`, en de leden van één groep kunnen elk een andere
  taal hebben.
- Domeinregel 7 verandert niet: de groepsnaam was er al en bevat geen persoon,
  geen titel en geen tegenslag.
- **Eén grens die we laten staan** (security-review, laag). Een automatische
  groep kan een beheerder krijgen (opvolging bij vertrek), en die kan de naam
  wijzigen. Zette hij hem vóór 0426 met de hand op exact "Buddygroep Fitness",
  dan wordt dat ook "Buddygroep Sport". Dat is precies de gegenereerde tekst en
  lekt niets; de omgekeerde rollback heeft dezelfde grens.
