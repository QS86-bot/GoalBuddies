# Een groep zonder leden gaat in het archief

**Datum:** 24-12-2026 · **Issue:** QS8-1077 · **Migratie:** 0446 (als voorlopige 0439 gebouwd, in batch R4b hernummerd) · **Besluit:** Quinten, reactie op QS8-1077

## Wat er gemeten is

📏 Orchestrator U, 24-12-2026: groep 24f0af is automatisch gevormd. Alle drie de leden verwijderden hun account, en de
groep staat op `active` met nul leden. 📏 Productie, alleen gelezen (24-12-2026): **één** groep die niet gearchiveerd is
en geen lid meer heeft met een status anders dan `inactive`. Dat is 24f0af.

## Waarom het gat er was

`verlaat_groep()` en `verwijder_mijn_account()` archiveren een groep als de vertrekker het laatste lid is (0102). Dat
gaat via `archiveer_groep()`, en die eist een actieve beheerder. Een automatisch gevormde groep heeft geen beheerder,
dus `archiveer_groep()` weigert met `not_admin`. Het resultaat wordt weggegooid (`perform`), en de groep blijft levend.
Hetzelfde gat had een gewoon lid dat als laatste vertrekt nadat de beheerder weg was, en een account dat buiten de app
om verwijderd wordt.

## Besluit

Quinten: een groep zonder leden wordt gearchiveerd zodra het laatste lid weg is. Dit geldt voor alle groepen, en er
wordt niets verwijderd.

## Wat er gebouwd is, en waarom zo

- **Een trigger op `group_members`** (`after delete or update of status`), en geen derde aanroep in een functie. "Het
  laatste lid is weg" is een eigenschap van de tabel. Er zijn minstens vier wegen naartoe, en de cascade vanaf
  `auth.users` loopt langs geen enkele functie.
- **De bestaande aanroepen blijven.** Een beheerde groep wordt nog steeds door `archiveer_groep()` gearchiveerd, met de
  vertrekker als `actor_id`. De trigger vindt daarna een archief en doet niets, dus er komt geen tweede rij in
  `group_events`.
- **Een eigen schrijfopdracht op de gepinde kolom `groups.status`**, en dus een rij in het register van
  `pin:controle`. Hergebruik van `archiveer_groep()` kan niet, want er is geen beheerder meer.
- **Eerst de groepsrij vergrendelen, dan tellen.** Anders ziet bij twee gelijktijdige vertrekken elke transactie de
  ander nog als lid, en archiveert geen van beide. Het slot is `for no key update`. De eerste versie had
  `for update`, en de securityreview speelde daarmee een deadlock na: `verwijder_mijn_account()` houdt sinds 0403 een
  `for key share` op al je groepen, en twee leden die tegelijk opzeggen wachtten dan op elkaar (40P01). Het advies om
  eerst zonder slot te tellen is níet overgenomen: dat brengt de race van hierboven terug.
- **Geen systeembericht en geen melding**: niemand leest ze meer. Het spoor staat in `group_events` met
  `actor_id null` en `reden: geen_leden`.

## ⚠️ Afwijking: een teamgroep blijft levend

Het besluit zegt "alle groepen". De trigger slaat een teamgroep (`organization_id is not null`) toch over. Dat is
dezelfde uitzondering als in 0403 (QS8-659, A1). Een team is van de organisatie, en een gearchiveerd team kan niemand
heropenen: `heropen_groep()` eist een actieve beheerder in de groep, en een organisatiebeheerder telt daar niet. Zonder
deze uitzondering zou de trigger dat besluit stil terugdraaien. Ik heb gekozen wat omkeerbaar is: teams erbij nemen kan
later, een gearchiveerd team terughalen kan nu niet. **Bevestigd door Quinten op 24-12-2026** (via Orchestrator B,
reactie op QS8-1077): teams blijven buiten de archivering.

## De groepen die al leeg waren: een eenmalige inhaalslag

De trigger vuurt alleen bij een vertrek, dus een groep die vandaag al zonder leden staat (📏 op productie één: 24f0af)
bleef levend. **Besluit van Quinten, 24-12-2026** (via Orchestrator B, reactie op QS8-1077): archiveer die in dezelfde
migratie eenmalig mee, behalve teams, en verwijder niets. Het blok onderaan 0446 gebruikt dezelfde definitie als de
trigger, schrijft per groep een spoorrij met `reden: geen_leden_inhaal`, en vindt bij een tweede run niets meer. Het
rollback-pad in de kop zet precies die groepen terug, met de sleutel die `archief_blijft_archief()` vraagt.

## Getoetst

`tests/rls/lege-groep-archief.test.ts`: vijf wegen, de teamgroep, twee leden die tegelijk opzeggen (met twee
sessies), en de inhaalslag uit het migratiebestand zelf, twee keer afgespeeld naast een team en een groep met een lid. De ijking staat in de kop van dat bestand, met één mutatie per
grendel.
