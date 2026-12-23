# Het puntenplafond wordt bij het lezen geteld, en niets schrijft het doel nog

**Datum:** 23-12-2026 · **Issue:** QS8-1040 · **Migratie:** 0433 (nummer voorlopig, ronde 2) ·
**Besluit:** Quinten, 23-12-2026, optie C (reactie op QS8-1040; MC van B177, onderdeel 3) ·
**Bouwt voort op:** #1054 (QS8-1022), waarvan de migratie op deze tak 0424 heet

## 1. Het spoor

De security-review van #1054 vond het. `plan_adempauze()` zet een gemiste week op `excused`. Die telt niet mee in
het puntenplafond, dus de som daalde, `recalc_goal_max_points()` schreef het doel, `goals_touch` zette `updated_at`
op `now()`, en de nieuwe rijversie stond achteraan. Een groepsgenoot in een beschermde groep die
`GET /rest/v1/goals?select=id,updated_at` deed, zag het doel verspringen en wist dat er een week gemist was. 0424
(QS8-1022) sloot alleen het pad waarop de som gelijk bleef (`todo` naar `missed` bij de rollover).

De security-review van QS8-1041 vond daarna hetzelfde kanaal vanaf de andere kant: zonder 0424 schreef ook elke
rollover het doel, en `updated_at` sprong alleen bij een gemiste of gepauzeerde week.

`max_points` zelf leest een groepsgenoot al sinds 0236 niet (kolomgrant, 002 rij 34). Wat overbleef was dát het doel
geschreven werd.

## 2. Het besluit

Optie C: het plafond wordt bij het lezen geteld, in `mijn_doelvelden`. Een adempauze en een herberekening schrijven
`goals` niet meer. Er is dan geen opgeslagen getal meer dat kan veranderen, en dus ook geen schrijfactie die de rij
verplaatst.

## 3. Hoe het gebouwd is

1. **Het slot blijft, en alleen het slot.** QS8-981 (0404) leunt erop dat een wijziging van een weekdoel het doel
   `for no key update` neemt vóór de reeks herberekend wordt. `vergrendel_doel_van_weekdoel()` doet precies dat, op
   dezelfde gebeurtenissen als de oude trigger. Een rijslot maakt geen nieuwe rijversie: 📏 de ctid blijft gelijk
   (getoetst). Op naam sorteert de nieuwe trigger op dezelfde plek tussen de andere triggers van `weekly_goals`.
2. **De som staat alleen in de view.** `mijn_doelvelden` blijft een definer-view met `where owner_id = auth.uid()`
   en `security_barrier`, zoals in 0236; `max_points` is nu een subquery over `weekly_goals` met dezelfde regel
   als de oude functie (bij een vloer zonder plafond de vloerpunten, `excused` telt niet). Er komt geen functie
   `doel_puntenplafond(goal)` voor `authenticated`: die gaf voor andermans doel precies het getal dat 0236
   dichtzette. Het werk per lezing is één indexscan per doel van de eigenaar op een index die met `goal_id` begint (📏 de planner koos `weekly_goals_vers_idx`).
3. **De kolom gaat weg.** Laten staan zonder schrijver is een tweede waarheid die stil veroudert. Ze is afgeleid en
   dus terug te rekenen; het rollback-pad in de kop doet dat.

De client leest het plafond al sinds 0236 uit `mijn_doelvelden` (`src/modules/goals/api.ts`), dus daar verandert
niets.

## 4. Aannames

- **`src/lib/database.types.ts` is niet hergegenereerd.** Het afschrift volgt productie, en daar staat 0433 nog niet.
  `goals.Row` draagt dus nog `max_points`. Geen code leest dat veld van `goals` (de client leest de view); na de
  deploy hoort `npm run types:db` het weg te halen. Met de hand bijwerken mag niet (QS8-569).
- **Wat het doel zélf schrijft, verschuift het nog steeds.** Nagelopen in `pg_proc`: `zet_doelstatus`,
  `rond_doel_af`, `zet_streefdatum`, `beslis_deadline_verzoek` (A7, en die ziet de groep), `noteer_ontkoppeling`
  en de twee `noteer_beoordelaar_weg_*`. Geen daarvan hangt aan een gemiste week. Zie 002 rij 96.
- **Productie is niet gemeten.** Of daar dezelfde `touch_updated_at` en kolomgrant op `goals.updated_at` staan, is
  op de lokale stack nagemeten en niet op productie.

## 5. Grendels

`tests/rls/plafond-bij-het-lezen.test.ts` (Bram leest de doelen vóór en na de echte rollover en de echte
`plan_adempauze()`, met zijn eigen JWT, zonder `order` en zonder filter), plus de bijgewerkte
`tests/rls/rijvolgorde-na-sluiting.test.ts` en `tests/rls/doelkolommen.test.ts`. Met de hand gebroken, 23-12-2026:

| Mutatie | Rood |
|---|---|
| de schrijvende herberekening van 0424 (QS8-1022) terug | de naadtest, op "na de adempauze" |
| een herberekening die altijd schrijft (de vorm van vóór 0424) | de naadtest, al op "na de rollover" |
| het slot weg uit `vergrendel_doel_van_weekdoel()` | de QS8-981-toetsen in beide bestanden |
| `mijn_doelvelden` zonder `where owner_id = auth.uid()` | de naadtest en twee toetsen in `doelkolommen.test.ts` |
