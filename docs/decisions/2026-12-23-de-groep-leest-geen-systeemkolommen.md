# De groep leest geen systeemkolommen (QS8-1014, migratie 0421)

**Datum:** 23-12-2026. **Status:** gebouwd, wacht op de uitrol.

## 1. Besluit

Elke tabel die een groepsgenoot kan lezen, geeft zijn SELECT per kolom en nooit tabelbreed. Migratie 0421 doet
dat voor de twintig tabellen waar het nog niet zo was. Alle gewone kolommen blijven leesbaar.

## 2. Wat er lekte

Een tabelbrede SELECT geeft ook `xmin` en `xmax` vrij, en PostgREST levert ze uit met `select=xmin,xmax`.

- `xmin` is het nummer van de transactie die de rij het laatst schreef.
- `xmax` is ook het nummer van de laatste transactie die de rij vergrendelde. Een insert in een tabel met een
  foreign key vergrendelt de rij waar hij naar wijst. Een privétabel laat zo een spoor na op een leesbare rij.

📏 Gemeten op 23-12-2026 op de lokale stack, met echte JWT's via PostgREST. Bob leest, een ander handelt:

| Handeling van een ander | Spoor op een rij die Bob leest |
|---|---|
| Carol meldt een bericht van Bob | `xmax` op dat bericht (`chat_messages`) |
| Alice dempt de groep | `xmax` op haar lidmaatschap (`group_members`) |
| Alice vinkt een dag af, of schrijft een privé-Dagzet bij een weekdoel | `xmax` op `weekly_goals` |
| Alice stelt een straf in met deze groep als begunstigde, stand `set` | `xmax` op `groups` |
| Carol trekt een goedkeuring in | `xmax` op `completions` |
| Alice krijgt een mijlpaaltip, of zet een weekstap bij een mijlpaal | `xmax` op `milestones` |
| Alice wijzigt de titel van een weekdoel of mijlpaal | `xmin` op die rij |

Het tijdstip volgt uit Bobs eigen berichten: die dragen een nummer en een tijd. In de meting lag een afvinking zo
tussen twee berichten met anderhalve seconde ertussen.

Productie had op dezelfde tabellen dezelfde tabelbrede SELECT (alleen gelezen, 23-12-2026).

## 3. De twee vragen van domeinregel 7

**Kan hieruit iemands gemiste week worden afgeleid?** Uit `xmin` en `xmax` niet rechtstreeks: het minpunt en
het weekpasvenster wijzen naar `goals`, en die tabel las al per kolom. Wel indirect: wie elke dag kijkt, ziet op welke
dagen iemand niet afvinkte.

⚠️⚠️ **Uit een gewone kolom wel, en dat lost 0421 niet op.** 📏 Sluit de rollover een week als gemist, dan verspringt
`goals.updated_at`, en Bob leest die kolom op `goals` en in `goal_dashboard`. De trigger
`weekly_goals_recalc_max_points` werkt het doel bij, en `goals_touch` zet de tijd. Gevonden in de security-review; het
bestond al. Zie §6.

**Kan iemand het met één API-verzoek uitlezen buiten de UI om?** Ja, tot 0421.

De melding valt buiten domeinregel 7 en weegt het zwaarst. Wie gemeld is, kon dat zien, en in een kleine groep is dan
te raden door wie.

## 4. Waarom kolomrechten en geen view

Er hoeft geen gewone kolom dicht. Een view per tabel vraagt andere namen in elke query, en Realtime luistert op de
tabel. Kolomrechten veranderen niets aan de app: 📏 de RLS-suite bleef groen (265 bestanden, 2903 toetsen), en `kolomrechten:controle` ook, dus elke
`select('*')` mag nog.

⚠️ **De prijs:** een nieuwe kolom op deze tabellen is dicht tot de migratie hem erbij zet. Vergeet je dat, dan geeft
elke `select('*')` op die tabel 42501. 📏 `kolomrechten:controle` wordt daar rood op.

**Geen vaste kolomlijst in de migratie.** Er wachten takken met migraties op dezelfde tabellen. Een vaste lijst zou een
kolom weer openen die een eerdere migratie dichtzette (QS8-954, de notitie op `completions`), en een nieuwe kolom sluiten
(QS8-925, QS8-926). De migratie zet daarom om wat er op dat moment tabelbreed leest, en slaat een tabel met kolomrechten
over. Welke kolommen leesbaar horen te zijn, staat in `CENSUS`.

**Realtime** is niet live getest. De functie `realtime.apply_rls` op productie toetst per kolom met
`has_column_privilege` en eist leesrecht op de primaire sleutel. Dat blijft.

## 5. Wat het bewaakt

- `groepskolommen:controle` telt voortaan elk leesrecht, ook per kolom, en wordt rood op een groepszichtbare tabel waarvan
  `authenticated` `xmin` kan lezen, langs welke grant ook. Zonder die verbreding vielen de twintig tabellen uit de census, en stelde niemand de vraag van
  domeinregel 7 nog bij een nieuwe kolom.
- `tests/rls/systeemkolommen.test.ts` toetst de belofte met een JWT, met de melding en de demping als naad.

📏 Met de hand gebroken op 23-12-2026: `grant select` tabelbreed terug op `chat_messages` maakte de controle rood en
twee toetsen, en op `group_members` de controle en drie. Een nieuwe kolom met kolomgrant op `groups` maakte de controle
rood; zonder grant werd `kolomrechten:controle` rood.

⚠️ **Grens.** `groepszichtbaar` in de census is een bewering van een mens. Wie een nieuwe tabel ten onrechte op `false`
zet, krijgt geen melding over systeemkolommen.

## 6. Wat open blijft

✅ Gesloten op 23-12-2026 in migratie 0422 (QS8-1019): **`goals.updated_at`** (§3) weegt zwaarder dan wat hier dichtging, want het raakt een gemiste week. Het vraagt een
eigen wijziging: de kolom uit de grant van `goals` en uit `goal_dashboard`, en de app die hem nu opvraagt.

Realtime stuurt bij een update van `weekly_goals`, `completions` of `chat_messages` het tijdstip mee aan wie de rij mag
lezen. Dat gaat over wijzigingen aan de rij zelf en niet over privéhandelingen eromheen. Het staat in
`docs/ENGINEER-REVIEW.md`.
