# Een niet-lid ziet via de uitnodiging alleen de groepsnaam en het aantal leden

**QS8-947, migratie 0371 (voorlopig nummer; wie als tweede merget, hernummert). Besluit Quinten 22-12: d1 b, d2 b, d3 a. Landt na prompt E.**

## Waarom

📏 Gemeten op de lokale stack (22-12-2026), bij de security-review van de deelkaart (QS8-931, bevinding K1): `invite_preview()` gaf een ingelogd niet-lid in een beschermde groep `detailed = true`, de volledige weergavenaam per lid en de doeltitel, en `join_group_with_code()` liet dezelfde persoon zonder goedkeuring binnen. Anon kreeg de voornaam. De deelkaart maakt de link scanbaar voor iedereen, dus wie een QR-code ziet, ziet ook namen en doelen van leden die zich nooit aan hem hebben voorgesteld. Dat raakt domeinregel 7 voor groepen van onbekenden.

## Wat dit verandert

- Een niet-lid (anon, ingelogd, genodigde) krijgt bij elke tak dezelfde tien sleutels, met `members = []` en `detailed = false`: groepsnaam, icoon, huddledag, zichtbaarheid, klassement, aantal leden en `group_id`.
- Een actief lid (`mag_groep_lezen()`; een blokkade tussen leden verandert dit niet) ziet wat hij vandaag ziet.
- `teamgroep` blijft `true` voor een actief organisatielid van die organisatie, zodat het scherm de teamvariant kan tonen.
- Eén `create or replace`, de handtekening en de grant van 0131 blijven; rollback staat in de kop van de migratie.

## Besluit Quinten 22-12-2026

- **d1 (b):** de voorvertoning voor niet-leden wordt ingeperkt (dit document).
- **d2 (b):** een actief organisatielid buiten de teamgroep **houdt de volle kaart**, zoals in QS8-807. Dat wijkt af van het advies (kale kaart), en de migratie volgt het besluit: de kale kaart geldt voor wie geen lid is én geen actief lid van de organisatie van die groep. Andermans aandeeltitel blijft uitgesloten (`is_aandeel_van_een_ander`).
- **d3 (a):** anon krijgt alleen groepsnaam en aantal leden, geen voornamen.

## Bijwerking

Anon leest geen voornamen meer. Een gewone groep geeft anon dus ook `members = []`; de zin "Waar ze aan werken zie je zodra je meedoet" is aangepast zodat hij ook zonder ledenlijst klopt.

## Samenhang met M1

De preview-limiet per groep blijft zoals ze was; de kale kaart verandert niets aan het aantal aanroepen dat een groep kan blokkeren (zie de rij in `docs/ENGINEER-REVIEW.md` bij QS8-931).

## Toetsen

`tests/rls/uitnodiging-niet-lid.test.ts` (echte JWT's: lid, niet-lid, genodigde, anon; beschermd, open en team). Geijkt met de hand: `lid := ingelogd` in plaats van `lid := ingelogd and public.mag_groep_lezen(g.id)` maakte alle drie de groepen rood; hersteld daarna groen. De bestaande toetsen die de oude volle kaart voor een niet-lid vastlegden zijn aangepast.
