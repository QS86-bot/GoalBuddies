# Een herberekening schrijft het doel alleen als de som verandert (QS8-1022)

**Datum:** 23-12-2026 · **Besluit:** Quinten, optie A (MC via Orchestrator B) · **Migratie:** 0424 (nummer van de batch van ronde 2; was 0369)

## Wat er lekte

`recalc_goal_max_points()` schreef het doel bij elke wijziging van een weekdoel, ook als de som gelijk bleef. Sluit een
week als gemist (`todo` → `missed`), dan verandert de som niet, maar de UPDATE zette toch een nieuwe rijversie achteraan.
Een groepsgenoot die `goals` zonder `order` leest (één API-verzoek, buiten de app om) zag het doel met de gemiste week
naar het eind springen, ook in een beschermde groep. Dat is de tweede vraag van domeinregel 7.

📏 Gemeten door de security-reviewer van QS8-1019: ZZ1, ZZ2, ZZ3 werd ZZ2, ZZ3, ZZ1. Hier nagemeten op de lokale stack, met de oude functie:
één UPDATE zet A1 van ctid `(0,54)` op `(0,57)`, achter A2 `(0,55)` en A3 `(0,56)`.

## Wat er verandert

- De functie schrijft alleen als `max_points is distinct from` de nieuwe som.
- Het slot op het doel blijft, als eigen `for no key update` vóór de som gelezen wordt. QS8-981 (`herbereken_reeks()`)
  rekent erop dat een wijziging van een weekdoel het doel vergrendelt. Dat deed de onvoorwaardelijke UPDATE als
  bijwerking. Een slot schrijft geen nieuwe rijversie, dus de volgorde blijft staan.
- De som komt van QS8-991 (#1006): een week met een vloer en zonder plafond telt op de vloer.

## Waarom niet in de client

Een `order` in `fetchDoelen()` verandert alleen wat de app toont. De groepsgenoot die het lek gebruikt, laat de `order`
weg. De rijvolgorde is een eigenschap van de tabel, dus de reparatie zit in de database.

## Wat hiermee niet dicht is

- ⚠️⚠️ **Een week die op `excused` gaat, verschuift de rij nog, en dat lekt.** Een adempauze met terugwerkende kracht
  (`plan_adempauze()`) zet alleen weken op `missed` of `carried` op `excused`. De som daalt, het doel wordt geschreven
  en springt achteraan. Een pauze is vandaag níet zichtbaar voor de groep: 0307 (besluit Quinten) draaide dat terug,
  en QS8-923 is nog niet gebouwd (QS8-929). Een groepsgenoot leest dus nog steeds dát er een gemiste week was.
  📏 Gevonden door de security-review van deze tak en nagemeten: `weekly_goals_select` verbergt `excused` voor een
  groepsgenoot, `breathers_select` is eigenaar-only. Dichtzetten vraagt `max_points` buiten het leesrecht van de groep
  (een eigen tabel of berekend bij het lezen). Dat is een eigen keuze en staat in `docs/ENGINEER-REVIEW.md`.
- Een plafond aanpassen of een privéwijziging aan `goals` verschuift de rij ook. Dat doet alleen de eigenaar, en er
  volgt geen gemiste week uit.
- Het `xmax`-spoor van het slot. Dat dicht QS8-1019 (#1037, 0422 in de batch), niet deze tak. Op deze tak is ook
  `goals.updated_at` nog leesbaar voor de groep; dat sluit #1037.
- ⚠️ **Een sterker spoor staat er los van:** een week die Bram als `todo` zag, verdwijnt na de rollover uit
  `weekly_goals` als hij `missed` of `excused` werd. Bestond al, en staat ook in `docs/ENGINEER-REVIEW.md`.

## De meting achter de toets

`tests/rls/rijvolgorde-na-sluiting.test.ts` leest als Bram, met zijn eigen JWT, langs PostgREST.

⚠️ Twee eerdere versies van de toets waren groen met de grendel eruit, en dat staat hier omdat het de vorm is van de
fout zelf (regel 18, vraag 3):

1. De week voor ZZ1 werd ingevoegd nadat alle drie de doelen bestonden. Dat invoegen schrijft ZZ1 al, dus ZZ1 stond vóór
   de meting al achteraan en kon niet meer zichtbaar verschuiven. Nu komt de week direct na ZZ1, en een anker eist dat
   ZZ1 vóór de sluiting niet achteraan staat.
2. De toets filterde op `id=in.(…)`. Postgres kiest dan een indexscan, en na een HOT-update wijst de index nog naar de
   oude plek: dezelfde volgorde, ook met de grendel eruit. Een kale select loopt langs de policy, die niet te indexeren
   is, dus een seq scan, en daar verschuift de rij. Dat is het verzoek dat een groepsgenoot doet.

📏 Met de hand gebroken, elk drie keer: zonder `is distinct from` is de volgordetoets rood; zonder het slot is de
sloottoets rood. Hersteld zijn alle drie groen.

## Samen met #1037

De toets van QS8-1019 op #1037 (het testbestand `gemiste-week-zonder-spoor`, dat op deze tak nog niet bestaat) eist `de sluiting schrijft het doel`
(de `xmin` verspringt). Na deze migratie gebeurt dat niet meer. Landen ze allebei, dan moet die regel om. Dat hoort bij
ronde 2, en ook de ENGINEER-REVIEW-rij *De rijvolgorde van `goals` verraadt welk doel net is bijgewerkt* (op #1037) gaat
dan naar opgelost.
