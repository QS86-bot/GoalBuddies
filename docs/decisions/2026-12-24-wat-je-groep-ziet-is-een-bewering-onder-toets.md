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

### Open punten, voorgelegd aan orchestrator B

1. **De samenvatting "nooit een gemiste week" (K09) en de kernzin van de uitnodiging (K10).**
   - Wie ja zei, krijgt een eigen samenvatting: `privacy.samenvatting.beschermd_ja`.
   - De kernzin staat niet op de uitnodiging van een groep die standaard meer laat zien. Daar is hij onwaar.
   - Ook zonder ja valt uit een herstartende reeks af te leiden dát er iets gemist is. Of de zin van Quinten dan blijft, is zijn keuze.
2. **Een doel dat aan een beschermde én een open groep hangt.** Wie in beide zit, ziet de gemiste week via de open groep. De lijst van de beschermde groep zegt dat niet. Dat oplossen vraagt een blik over groepen heen, en die heeft deze lijst niet.

### K08: één keer per week, onthouden op het toestel

- De sleutel is de cyclusstart van het weekdoel. Die heeft `shared/time` al bepaald, dus hier wordt niets uitgerekend.
- Een onleesbare opslag telt als al gevierd.
- "Week {n} op rij" verschijnt alleen als `user_streaks.last_cycle_start` deze week is.
- Of er een nieuwe prestatie is, lezen we af aan de badges vóór en ná de handeling, niet aan de tijd. De klok van het toestel loopt niet gelijk met die van de database.

### K10, K34, K37

- **K10:** de naam op het aanmeldscherm komt uit `invite_preview()` met de bewaarde code, en niet uit de link.
- **K34:** het blok "Nu" bundelt de weekafsluiting, de chat en de verzoeken. De inhoudsopgave staat er alleen voor schermlezers.
- **K37:** de standaard huddledag is je eigen week-startdag, via `standaardHuddledag()` in `shared/time`.

## Rollback

Geen migratie. Terugdraaien is de commits van QS8-1066 terugdraaien.
