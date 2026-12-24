# Wat je groep ziet, is een bewering onder toets (QS8-1066, T5)

**Datum:** 24-12-2026 · **Issue:** QS8-1066 · **Besluiten:** Quinten, 24-12-2026, keuzes K08, K09, K10, K34, K37, K38, K41, K42 (alle optie A)

## Wat er besloten is en wat hier is afgewogen

Quinten koos de vorm. Wat hieronder staat, zijn de uitvoeringskeuzes die daaruit volgden, met waarom.

### K09: de lijst is een register, en elke regel heeft een proef

- De regels staan in één register, `REGELS` in `src/modules/buddies/privacyregels.ts`. Per regel staat erbij wanneer hij geldt: zichtbaarheid, teamgroep, je ja op "meer laten zien" en of je in het klassement staat.
- Die stand komt van de server: `mijn_groepstoestemmingen()` en `groups`. Een ja telt alleen waar `kan_vragen` waar is, net als in de database.
- `tests/rls/privacyregels.test.ts` geeft elke regel een proef tegen de echte policies en RPC's. Een regel zonder proef is rood, ook zonder database.
- **"Ziet nooit" moet strikt waar zijn.** De eerste versie zei "Een gemiste week". Dat is niet strikt waar, om twee redenen:
  - de groep ziet je reeks, ook als die opnieuw begint (A15);
  - na een ja ziet de groep "Weekpas" (QS8-958).

  De regel zegt nu "In welke week je iets miste, of bij welk doel". Het "ziet"-deel van de reeks zegt "ook als die opnieuw begint".
- **"Ziet" mag een tikje ruim zijn, "ziet nooit" nooit.** Op de uitnodiging weet het voorbeeld niet of een groep onder de oude klassementregel valt (QS8-959). Daarom staat het klassement erbij zodra het aanstaat.
- Een onbekende zichtbaarheid wordt geen "beschermd". De lijst toont dan een foutstaat, want een belofte over een stand die je niet kent is erger dan geen lijst.

### Besloten door Quinten op 24-12-2026, via orchestrator B

1. **De samenvatting hangt af van je eigen ja.** Zonder ja is het Quintens zin, met ja `privacy.samenvatting.beschermd_ja`. De uitnodiging krijgt de voorgestelde zin: "tenzij je later zelf kiest om meer te delen".
2. **K40, optie (a).** Het is geen vierde route voor tegenslag. De migratie staat in een eigen commit.
3. **K08, definitief (tweede besluit van 24-12-2026, na een gecorrigeerde lezing):** de weekviering komt één keer per eigen week; het toestel onthoudt dat en de tekst wisselt. Een mijlpaal of een doel vier je één keer per gebeurtenis, op het moment zelf. Een nieuwe badge geeft "Je hebt een nieuwe prestatie · Bekijken", zonder getal. Het eerdere besluit (de weekgrens alleen voor de mijlpaal) is daarmee vervangen.
4. **K09, na de security-review: optie (a).** De samenvattingen noemen de reeks en beloven alleen het gemiste weekdoel zelf: "Beschermd: je groep ziet je voortgang en je reeks, nooit je gemiste weekdoel zelf." en, met ja, "… Na een gemiste week ziet ze 'Weekpas', nooit het weekdoel zelf." De kernzin van de uitnodiging (K10) is op dezelfde manier aangepast.

### Security-review van 24-12-2026

- **H1, gemeten in de bron:** `group_overview()` (0327) geeft `current_streak` en `last_cycle_start` per doel, ook aan een beschermde groep. Wie elke week kijkt, ziet bij één doel 3 en daarna 0, en weet dan bij welk doel en in welke week. Daarom:
  - zegt "ziet nooit" nu alleen "Het weekdoel van een week die je miste, en wat je erbij schreef";
  - zegt "ziet" van de reeks het eerlijk;
  - staat er een proef voor 3 → 0.

  De twee eerste samenvattingen ("nooit een gemiste week", "nooit welk doel") klopten daardoor strikt genomen niet. Quinten koos optie (a): eerlijke zinnen, geen migratie (zie hierboven).
- **H2:** een straf of weekbelofte met deze groep als begunstigde is bij verschuldigd leesbaar, met doel en periode. Dat is de uitzondering van domeinregel 7 die je zelf instelt, en staat nu als eigen regel onder "ziet".
- **M1:** de lijst is per groep. De koppen zeggen "Deze groep". Wat een lid via een andere groep ziet, staat als rij in `docs/ENGINEER-REVIEW.md`.

### Nog open

- **Een doel dat aan een beschermde én een open groep hangt.** Wie in beide zit, ziet de gemiste week via de open groep. De lijst van de beschermde groep zegt dat niet. Dat oplossen vraagt een blik over groepen heen, en die heeft deze lijst niet.

### K08: de weekviering één keer per eigen week

- De sleutel is de cyclusstart van het weekdoel, die `shared/time` al bepaald heeft. Hier wordt niets uitgerekend.
- Een onleesbare opslag telt als al gevierd.
- "Week {n} op rij" verschijnt alleen als `user_streaks.last_cycle_start` deze week is.
- Of er een nieuwe prestatie is, lezen we af aan de badges vóór en ná de handeling, niet aan de tijd. De klok van het toestel loopt niet gelijk met die van de database.

### K10, K34, K37

- **K10:** de naam op het aanmeldscherm komt uit `invite_preview()` met de bewaarde code, en niet uit de link.
- **K34:** het blok "Nu" bundelt de weekafsluiting, de chat en de verzoeken. De inhoudsopgave staat er alleen voor schermlezers.
- **K37:** de standaard huddledag is je eigen week-startdag, via `standaardHuddledag()` in `shared/time`.

### K40: een antwoord op een por

- Twee kolommen op `porren` en twee functies (0445; als voorlopige 0439 gebouwd en in batch R4b hernummerd). Geen eigen tabel: een antwoord leeft precies zo lang als de por, en de opruimtaak van 0378 wist beide.
- **Alleen de gever leest het antwoord, nooit `gezien_op`.** Een antwoord is een handeling van de ontvanger; gezien worden niet. Daarom markeert de gever een antwoord als gezien op zijn eigen toestel en niet in de database: anders zou de ontvanger een leesbevestiging krijgen die niemand heeft toegezegd.
- Een antwoord zet de por ook op gezien. Hij is dan afgehandeld.
- Dezelfde filters als `mijn_porren()`: een blokkade, porren uitzetten, een ingetrokken ja of vertrek na het antwoord haalt het weg bij de gever.
- Eén vage weigering (`nu_niet`), net als `por()`, zodat er geen por-id's af te tasten zijn.

## Rollback

K08 tot en met K42 zonder K40: geen migratie, de commits terugdraaien. K40: het rollback-pad in de kop van 0445, daarna de commit terugdraaien.
