# Een openstaande week vraagt een ja, en het indienmoment is van de eigenaar

| | |
|---|---|
| **Status** | Gebouwd 22-12-2026 (QS8-969), nog niet op productie |
| **Migratie** | 0369, na 0367 (QS8-925) en 0368 (QS8-954) |
| **Raakt** | domeinregel 7 · besluit A41 · rij 3, 4, 5 en 71 van `002-domeinregel7-oppervlakken.md` |

## Wat er mis was

QS8-925 bouwde de toestemming per lid: "nog niets gedaan deze week" is alleen te zien van wie ja zei. De
tabel zelf gaf het al weg.

- `weekly_goals_select` liet een week op `todo` zien aan elke groepsgenoot van een gekoppeld doel, in een
  beschermde en in een open groep.
- `completions.submitted_at` en `completion_approval_rules.created_at` gaven allebei het moment van indienen,
  op de microseconde gelijk.

De security-review vond er twee plekken bij, en die zijn nagemeten of in de definitie nagelezen:

- **`goals.updated_at`**, ook in `goal_dashboard`. `recalc_goal_max_points()` schrijft bij elke statuswijziging van
  een week in `goals`, en `goals_touch` stempelde mee. Dat gaf het indienmoment, en in een beschermde groep ook het
  moment waarop de rollover een week op `missed` zette.
- **De bestandsnaam van een bewijsfoto** begon met de klok, en de beoordelaar krijgt dat pad.

📏 Lokaal gemeten met een JWT per testgebruiker op het schema van 0366. Op productie alleen gelezen: de policy,
de helpers en de grants zijn gelijk, en er stonden nul koppelingen met een ander actief lid. Er is daar dus
niets gelekt, wel een open deur.

## Besluiten van Quinten (22-12-2026, reacties op QS8-969)

1. In een open groep zonder ja verdwijnt **alleen** "te doen". Gemiste weken blijven zichtbaar (A41).
2. Een beschermde groep ziet "te doen" **nooit**, ook niet met een ja.
3. De beoordelaar krijgt **geen** indientijdstip. De wachtrij sorteert op week.
4. Het chatbericht `completion_pending` **blijft**. Zijn tijdstip is dus nog te lezen.

Het ja is het ja van QS8-925: per groep, standaard uit, in te trekken in Instellingen.

## Hoe het is afgedwongen

- **`todo`: in de policy**, via `mag_open_week_zien(week-id)`. Dat is een rijbeperking, dus een policy volstaat.
- **Waarom die helper een week-id vraagt en geen doel-id.** Een policy draait met de rechten van de lezer, dus de
  helper heeft een client-grant nodig. Op een doel-id zou `false` betekenen "dit lid zei geen ja". Op een week-id
  kan `false` ook "bestaat niet" of "staat niet open" zijn.
- **Het moment: een kolomgrant**, want RLS kan geen kolommen beperken. Een grant kent geen eigenaar, dus je eigen
  momenten lees je via `mijn_voltooiingsmomenten()`; die heeft geen parameter voor een persoon.
- **`openstaande_beoordelingen()`** geeft in `submitted_at` nu de week. De kolomnaam bleef, want de cursor van de
  client hangt eraan en een nieuwe naam breekt de oude webclient.
- **`goals_touch` stempelt alleen nog als het doel zelf wijzigt** (titel, streefdatum, status en zo). Een grant
  intrekken zou ook werken, maar de webclient van vóór 0369 leest de kolom bij elk doel en zou dan geen doelen
  meer tonen.
- **De bestandsnaam is alleen toeval.** Paden van vóór deze wijziging houden hun tijd.
- `groep_deze_week()` (QS8-927, QS8-958) is `security definer` met haar eigen poort en is niet aangeraakt.

## Wat er voor de gebruiker verandert

"x van y weekdoelen afgerond" op het doelscherm telt alleen weken die je mag lezen, en valt voor een groepsgenoot
dus anders uit. Akkoord van Quinten, dezelfde dag.

De teksten bij koppelen en bij "beschermd" zeiden "je lopende en goedgekeurde weken". Dat is nu "je ingediende en
goedgekeurde weken", op vijf plekken in het Nederlands en het Engels (besluit Quinten, dezelfde dag).

## Wat er te zien blijft

- **Het tijdstip van het chatbericht** (besluit 4). Dat zegt wanneer iemand indiende, van iedereen in de groep.
- **De ontbrekende rij.** Een open groep ziet elke status behalve `todo`. Ziet ze voor deze week niets, dan is de week
  open zonder ja, of er is niets gepland. Verschijnt later `missed`, dan was het het eerste. Zo valt te vermoeden wie
  geen ja gaf, ook tijdens de week. Dat volgt uit besluit 1; de vraagkaart van QS8-925 waarschuwt ervoor.
- **De uploadtijd van een bewijsfoto** (`storage.objects.created_at`), voor de beoordelaar en zolang de week op een
  oordeel wacht. Storage beheert die tabel, dus een kolomgrant kan niet. **Geaccepteerd door Quinten** (22-12-2026): ongeveer hetzelfde moment staat al in de chat.
- **De held `stilte`** in een open groep (`groep_helden()`, rij 37): "drie dagen niets gedaan", zonder ja. Bestond al
  onder A41. **Besluit Quinten (22-12-2026): voortaan ook alleen met een ja**, in een vervolgissue en niet hier.
- **Een oude `goals.updated_at`.** De migratie herschrijft geen gegevens; een stempel van vóór 0369 blijft staan tot
  het doel wijzigt.
- **Het moment van een live bericht.** Wie op dat moment meekijkt, ziet een week binnenkomen.

## Aannames

1. **Realtime is gelezen en niet gemeten.** De lokale stack heeft geen Realtime. Dat het de policy en de kolomgrant
   volgt, komt uit de definitie van `realtime.apply_rls()` die bij QS8-954 is gelezen.
2. De uitsluiting van andermans aandeel in `mag_open_week_zien()` is vandaag een dubbel slot: een aandeel blijft in
   zijn teamgroep, en een teamgroep komt nooit door de toestemmingspoort. Weghalen maakte geen test rood.

## IJking

Elke grens is lokaal met de hand gebroken, en van elke is gekeken wélke test rood werd.

| Gebroken | Rood |
|---|---|
| `todo` terug in de beschermde tak | 9, waaronder "een beschermde groep ziet hem nooit" |
| `todo` terug in de open tak | 7, waaronder "een open groep ziet zonder ja alles van A41" |
| de eis `zichtbaarheid = 'open'` in de helper | 2 |
| het ja uit een willekeurige groep | 5, waaronder "een ja in de ene groep opent niets via een andere" |
| `status = 'todo'` uit de helper | 1, "de helper onderscheidt geen ja niet van geen openstaande week" |
| de grant op `submitted_at` | 1 |
| de grant op `created_at` | 1 |
| `auth.uid()` uit `mijn_voltooiingsmomenten()` | 1 |
| `goals_touch` zonder voorwaarde | 1, "het doel zelf verklapt het moment niet" |
| de eigen `todo`-tak | 5, waaronder "met een ja in die open groep ziet ze hem wel" |
