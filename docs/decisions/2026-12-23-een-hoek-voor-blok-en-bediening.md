# Eén hoek voor het blok en voor alles wat je aantikt of invult

**Datum:** 23-12-2026 · **Issue:** QS8-1026 · **Migratie:** geen

## Het verzoek

Quinten, 23-12-2026: *"Ik wil dat de hoeken van de knoppen en dropdown menu's dezelfde radius hebben als de blokken."*

## Gemeten op `main` (`9baf971`)

De hoeken waren in alle zeven uiterlijken, licht en donker, gelijk. Ze kwamen uit `radius` en `vorm` in
`src/shared/theme/tokens.ts` (QS8-897), en `uiterlijken.ts` kent geen eigen hoek.

| Onderdeel | Hoek |
|---|---|
| Blok (`Card`, paneel), modal | 4 |
| Kaart in een kaart, melding | 3 |
| Invoerveld (`Field`) en uitklaplijst (`Keuzelijst`, dicht en open) | 3 |
| Knop, pictogramknop (ook de microfoon), keuzeknop (`Choice` tot drie) | 2 |
| `MeerKnop` en de vakjes van `DatumKeuze` | 2, uit `radius.sm` en niet uit `vorm` |
| Badges, avatar, schakelaar, afvinkrondje, stippen, balken | rond (`radius.pill`) |

Er was geen ronde pictogramknop.

## Het besluit (MC via Orchestrator B, alle vier de aanbevolen opties)

- **(a)1** Alles wat je aantikt of invult krijgt de hoek van het blok: knop, pictogramknop, keuzeknop, invoerveld en
  uitklaplijst. De uitklaplijst ziet eruit als een veld en klapt open onder een veld. Kreeg alleen hij 4, dan stonden
  er twee hoeken in één formulier.
- **(b)1** Wat rond is, blijft rond. Een pil is een status of een persoon en geen knop.
- **(c)1** Een knop binnen een kaart krijgt ook 4. Een concentrische hoek is de hoek van het blok min de binnenruimte,
  dus 4 − 10. Dat komt onder nul uit, dus bij deze kleine hoeken bestaat concentrisch niet.
- **(d)1** Eén token, `vorm.hoek` (= `radius.md`, 4). De kaart in een kaart en de melding gaan ook naar 4.

## Wat er gebouwd is

- `vorm` heeft één sleutel: `hoek`. De oude sleutels `knop`, `chip`, `merkteken`, `veld`, `kaart`, `melding`, `paneel`
  en `modal` zijn weg. Zo is er geen tweede naam die later weer een eigen waarde kan krijgen.
- `vorm.hoek` wordt gelezen door `Button`, `Pictogramknop`, `MeerKnop`, `Choice`, `Keuzelijst` (veld en lijst), `Field`,
  `Card` (paneel en kaart), `DatumKeuze` (paneel en dagvakjes, die je aantikt), `Taakbalk`, `Document`, `Foto`, `Viering`,
  `RootVangnet`, de tellers op Vandaag, de rijen van Instellingen, de voorvertoning van Uiterlijk en de startmelding.
- **Niet meegegaan, met reden:**
  - De chatbubbel (`ChatRegel`, 3 met één hoek op 2). Dat is een bericht met een staartje, geen blok en geen
    bedieningselement.
  - `RisicoBadge` (3). Dat is een label.
  - De kleine merktekens die je niet aantikt (`radius.sm`): voortgangsbalkjes, stipjes, de vakjes van de ritmestrook
    en de kalender.
  Valt een van deze later toch onder het verzoek, dan is dat een eigen besluit.

## De afwijking van de Status Tracker

QS8-897 nam de hoeken **exact** over van de tracker: knop 2, veld 3, paneel 4. Op dit punt wijkt GoalBuddies daar nu
bewust van af, op verzoek van Quinten zelf. De rest van de vormtaal van QS8-897 blijft staan: randen, ruimte, schaduw
en raakmaat. Sinds QS8-722 mogen de Status Tracker en GoalBuddies uit elkaar lopen (CLAUDE.md, *Visuele richting*).

## De grendels

- `src/shared/theme/vormtaal.test.ts`: `vorm` is precies `{ hoek: radius.md }`.
- `tests/render/een-hoek-qs8-1026.test.ts`: in de DOM, per uiterlijk en modus (14 rijen), heeft elk onderdeel op alle
  vier de hoeken de gemeten hoek van het paneel waarin het staat. De open uitklaplijst wordt apart gemeten, en de badge
  moet rond blijven. Met de hand geijkt per grendel (A tot en met I in de kop van de toets).
- `tests/beloftes/geen-eigen-afronding.test.ts` blijft staan: geen getal als hoek in een scherm of component.

## Afdrukken

`docs/afdrukken/qs8-1026/` (voorstel vóór de keuze, en definitief na de bouw).
