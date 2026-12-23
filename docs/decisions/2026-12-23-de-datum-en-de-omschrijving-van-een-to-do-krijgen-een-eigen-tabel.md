# De datum en de omschrijving van een to-do krijgen elk een eigen tabel

**Datum:** 23-12-2026
**Issue:** QS8-906 (deel 1 van QS8-900). **Migratie:** 0383.
**Status:** datamodel en datalaag gebouwd. Het scherm volgt in QS8-907 en QS8-908.

## Wat Quinten besloot (14-12-2026, op QS8-900)

- **V1.** De groep ziet de afhandeldatum van een to-do nooit.
- **V2.** De omschrijving deel je met een eigen schakelaar per to-do. Standaard
  uit, en de database dwingt het af.

## Wat er gebouwd is

| Tabel | Inhoud | Wie leest |
|---|---|---|
| `todo_details` | `afhandeldatum` | alleen de eigenaar |
| `todo_omschrijvingen` | `tekst`, `gedeeld_met` | de eigenaar, en de groep in `gedeeld_met` |

## De keuzes

**Eigen tabellen, geen kolommen op `todo_items`.** Die rij leest de groep zodra
de taak gedeeld is, en RLS kan geen kolommen beperken. Een kolomgrant helpt niet:
eigenaar en groepsgenoot zijn dezelfde rol. Het zijn er twee, omdat de datum
altijd dicht blijft en de omschrijving open kan.

**Geen tijdstempel op de omschrijving.** De groep zou lezen wanneer iemand aan
zijn taak zat. Om dezelfde reden verandert `todo_items.updated_at` niet mee.

**Leesrecht per kolom, ook op `todo_items`.** Een tabelbrede SELECT geeft ook de
systeemkolommen `xmin` en `xmax` vrij. 📏 Gevonden in de security-review: een
datum toevoegen zet via de foreign key een nieuwe `xmax` op de taak, en een
groepsgenoot zag dat met `select=xmin,xmax`. `select=*` blijft werken. Andere
groepszichtbare tabellen, zoals `chat_messages`, hebben dit ook; zie
`docs/ENGINEER-REVIEW.md`.

**De sleutel is `(todo_id, user_id)`.** Alleen als de sleutel gelijk is aan de
foreign key ziet PostgREST een relatie een-op-een. 📏 Zonder dat gaf sorteren op
de datum PGRST118. Het paar sluit ook een orakel: met `todo_id` alleen zou de
foutcode aan een groepsgenoot verklappen of een taak een datum heeft.

**De insert-policy zoekt de taak zelf op, ook al doet de foreign key dat ook.**
Een foreign key wordt pas aan het eind van het verzoek getoetst. 📏 5000
omschrijvingen met verzonnen taak-ids lieten de tabel groeien van 24 kB naar
10912 kB, met nul rijen erin. Met de toets in de policy bleef hij op 24 kB.

**Een rem van twintig omschrijvingen per verzoek.** De sleutel begrenst de rijen
en niet het schrijven. 📏 Met 200 eigen taken schreef een PATCH van 8 kB 1,6 MB,
onbeperkt te herhalen. Ook delen en intrekken tellen mee. Wat een andere trigger
schrijft telt niet, zodat een groep verlaten nooit stukloopt.

**Geen statistiek op de twee tabellen.** Met `count=planned` las een ander de
schatting van de planner, en die was precies het aantal datums. 📏 `*/24` bij 24.

**Delen is een kolomgrant met een policy en geen RPC.** Dat wijkt af van de taak
zelf (`zet_taakzichtbaarheid()`). De policy laat alleen de groep toe waar de taak
al mee gedeeld is. De vraag staat op de agenda in `docs/ENGINEER-REVIEW.md`.

**`deelOmschrijving()` krijgt de groep en geen `true`.** Is de taak intussen op
een ander toestel met een andere groep gedeeld, dan weigert de database. Met een
`true` zou de tekst opengaan voor een groep die niet op het scherm stond.

**Niet in een teamgroep en niet in een automatisch gevormde groep.** Besluit van
Quinten op 23-12-2026 (optie B). De taak zelf delen kan daar wel. De
UPDATE-policy weigert het delen, en de SELECT-policy stelt dezelfde vraag: een
deling die er toch staat, blijft dicht.

**Ook niet in een groep die vindbaar is of ooit was.** Tweede besluit van Quinten
op 23-12-2026. 📏 In de security-review las een onbekende na toelating een
omschrijving die eerder met vrienden gedeeld was. Een eerdere deling gaat dus
dicht zodra de groep vindbaar wordt, en blijft dat als de beheerder het weer
uitzet: de toegelaten leden blijven. "Ooit" komt uit `group_events`, waar elke
wissel een `discoverable_changed` schrijft; er is geen nieuwe kolom bij gekomen.

**De trigger sluit bij elke wissel van groep, ook van prive naar een groep.**
📏 Nagespeeld met twee sessies: loopt het intrekken van de taak nog terwijl het
delen van de omschrijving binnenkomt, dan blijft `gedeeld_met` staan op een prive
taak. Niemand leest hem dan, maar bij opnieuw delen ging hij vanzelf open.

**Geen upsert in de datalaag.** Die vraagt een UPDATE-recht op `todo_id` en
`user_id`, en die liggen vast. 📏 42501. Het is dus invoegen, en bij 23505
bijwerken.

## Wat dit betekent voor de gebruiker

- Wie een gedeelde omschrijving aanpast, laat de groep de nieuwe tekst lezen.
- Wie hem leegmaakt en later opnieuw schrijft, deelt hem niet meer.
- Wie de taak met een andere groep deelt, moet de omschrijving opnieuw delen.

## Wat er nog open staat

- In een gearchiveerde groep kan een al gedeelde taak nog zijn omschrijving
  delen; een nieuwe taak delen kan daar niet. Het publiek wordt niet groter.
- `src/lib/database.types.ts` kent de tabellen pas na de uitrol. Tot dan leest
  `src/modules/todos/taakvelden.ts` ongetypeerd, met een wekker in
  `tests/beloftes/typebrug-register.ts`.
- Er is nog geen scherm waarop een groepsgenoot een gedeelde taak ziet; dat is
  QS8-1013. Tot dan heeft een gedeelde omschrijving geen lezer in de app.
- QS8-908 toont de schakelaar niet bij een teamgroep, een automatisch gevormde
  groep of een groep die vindbaar is of was. De database weigert daar met 42501.
