# Inspringen zoals de Status Tracker

**Datum:** 14-12-2026 · **Issue:** QS8-898 (epic QS8-896) · **Migratie:** geen

## Besluit van Quinten

Besloten op 14-12-2026 (QS8-896): de tekst in lijsten en kaarten staat "iets naar achteren", zoals in de Status
Tracker. Daarmee is **inspringen** bedoeld: links een vast vak voor een vinkje, een stip of een markering, daarachter
de tekst; en sectiekoppen die inspringen. Dit issue voert dat uit op Lijst, Doelen, het detail van een doel en
Meldingen, en neemt twee dingen over die QS8-897 doorschoof: de accentlijn boven het hoofdpaneel en de bredere
vervanging van sectiekoppen door `Sectiekop`.

De bron is de tracker op `83aaed7`, `src/index.css`.

## Wat er veranderd is

| Onderdeel | Waarde (tracker) | Waar in GoalBuddies |
|---|---|---|
| Vak links | 13 (`--stip-slot`, `:8`, `:782-790`) | `regel.vak` in `tokens.ts` |
| Ruimte vak - tekst | 8 (`.todo-regel`, `:4767`) | `regel.gap` |
| Titel, omschrijving, meta | één kolom, dezelfde x (`.todo-inhoud`, `:4764-4806`) | `Regel` in `src/shared/ui/Regel.tsx` |
| Sectiekop | 19 in, op aanraak 36 (`:2729-2731`, `:2849-2852`) | `inspringing` in `tokens.ts`, `Sectie` in `src/shared/ui/Sectie.tsx` |
| Lege staat en hulptekst | in lijn met de kop | `Sectie` (`hulp`, `leeg`, `fout`, `actie`) |
| Accentlijn hoofdpaneel | 2 in accent (`.panel.breed`, `:7356-7358`) | `<Card hoofd>`, `RAND_HOOFDPANEEL` |

Een scherm kiest geen padding: `tests/beloftes/geen-eigen-inspringing.test.ts` wordt rood zodra een bestand in `app/`
of `src/` (buiten het thema en de twee componenten) een `paddingLeft`, `paddingStart`, `marginLeft` of
`marginStart` zet, ook met een token als waarde.

## Keuzes en aannames (door deze bouwsessie, geen besluit van Quinten)

1. **Wat "weekdoelen in het detail van een doel" is.** Het doeldetail toont geen lijst van lopende weekdoelen. Hier
   zijn de **Mijlpalen** en de **Weekplan**-stappen regels geworden. `app/doel/weekdoelen/[id].tsx` en de overige
   detailschermen (groep, teamdoel, organisatie, mensen) staan nog op de oude vorm: vervolg.
2. **Geen vouwknop.** De tracker laat links van de sectiekop ruimte voor een vouwknop; GoalBuddies heeft geen
   inklapbare secties. 19 en 36 zijn hier puur inspringing. De regels onder een kop springen niet mee (net als in de
   tracker, waar de regeltekst op 21 staat en de kop op 19).
3. **Hulptekst en lege staat staan op de x van de kop (19 of 36), niet op de x van de regeltekst (21 of 31).** Twee
   x'en die 2 px verschillen is de stand van de tracker zelf. Wil Quinten één x, dan is dat één waarde in `Sectie.tsx`.
4. **Het vinkje in Lijst vervangt de knop Afvinken.** De staat blijft in woorden staan: de datum "afgerond op" in
   de meta, en `aria-checked`. De sleutels `lijst.afvinken` en `lijst.ontvinken` zijn vervallen.
5. **Een mijlpaal wordt geen vinkje maar een stip met knoppen.** "Zet gehaald" plaatst een onveranderlijk
   systeembericht in elke gekoppelde groep en de knoptekst waarschuwt daarvoor; een vakje zou die waarschuwing
   stil weghalen.
6. **Een melding krijgt een oranje ring** ("wacht op actie"). Vorm en tekst dragen de betekenis, kleur versterkt.
   De stip is voor hulpmiddelen verborgen.
7. **De stip op Doelen is de risicostand van de eigenaar** (vier vormen: cirkel, ring, driehoek, ruit), een doel
   zonder berekende stand krijgt een leeg vak. De stip komt nooit op een groepsscherm (domeinregel 7); `RisicoBadge`
   blijft in de meta staan, zodat de betekenis ook in tekst er is.
8. **Geen nieuwe tekstgroottes.** Titel is `Body`, omschrijving en meta zijn `Caption`; niet de 13,5/13/12 van de tracker.
9. **Meta staat onder elkaar, één feit per regel**, en niet op één rij met 4 ertussen zoals in de tracker. Dat volgt
   de eerdere keuzes in Meldingen en het doeldetail, en `streepje:controle`.
10. **Het raakvlak van het vinkje is 32 via `hitSlop`**, niet via padding, zodat de x van de tekst niet verspringt.
    ⚠️ **Niet op een toestel gemeten.** Aanraak wordt (net als bij Button, Field en Choice) één keer per render gelezen.
11. **Sectiekoppen: 27 `Subheading`-koppen in `app/doel/[id].tsx` zijn `Sectie kop=…` geworden** (alleen kop, zonder
    inhoud). Titels en namen (`d.title`, `groep.name`) blijven `Subheading`. De andere detailschermen volgen. 📏 Vandaag
    staan er nog 158 `<Subheading` in de rest van `app/` en `src/`; de ratel `KOPSCHERMEN` in de naadtest groeit mee.
12. **`Card hoofd`** staat alleen op de kopkaart van het doeldetail. Ten hoogste één per scherm, getoetst per bestand.
    `accent` is hier een lijn en geen tekst; het niet-tekstcontrast van 3 geldt.

## Wat de tests bewaken

- `tests/render/regel.test.ts`: de structuur van `Regel` en `Sectie` (één vak, één kolom, knoppen in de kolom,
  vinkje is een checkbox, stip is verborgen) en de maten.
- `tests/render/lijst-en-meldingen-zijn-regels.test.ts`: **de echte grendel.** Lijst en Meldingen renderen hun items
  als `Regel`; breek je dat (ijking A, zie de kop van het testbestand) dan wordt alleen deze rood en de bronscan niet.
- `tests/beloftes/geen-eigen-inspringing.test.ts`: de bronscan, het register, ten hoogste één hoofdpaneel per
  scherm en geen sectiekop als `Subheading` in de schermen van `KOPSCHERMEN`.
- `src/shared/ui/raakmaat.test.ts`: 19/36 en 13/23 per platform.

## Buiten bereik

`src/shared/ui/Taakbalk.tsx` en `tabbladen.ts` (QS8-899, sessie B51). De naadtest zet de bestaande
`marginLeft: afstand.s` van `Taakbalk.tsx` in zijn register; dat verdwijnt zodra QS8-899 het menu omgebouwd heeft.

## Vervolg: QS8-910 (14-12-2026)

Besluit van Quinten: de uitleg onder een sectiekop springt mee in, op de x van de kop. Geen migratie.

- **Doeldetail:** 17 uitlegregels zijn van losse `Body` naar `Sectie hulp` gegaan; `Sectie` zelf is niet veranderd.
- **Groep en teamdoel:** de koppen in `app/groep/[id].tsx` en `app/teamdoel/[id].tsx` zijn `Sectie` geworden.
- **Taakbalk:** `paddingHorizontal`, `paddingRight` en `columnGap` in plaats van `paddingLeft` en `marginLeft`. De rij is uit het register: dat is kleiner (3 naar 2).
- **Bewaking:** `uitlegNaSectie` in `tests/beloftes/geen-eigen-inspringing.test.ts` wordt rood bij een losse uitleg onder een `Sectie`; `KOPSCHERMEN` kreeg groep en teamdoel.

Aannames (door deze bouwsessie): de uitleg is nu `Caption` (kleiner dan de oude `Body`); de statistiek en data-zinnen (aantal open mijlpalen) staan ook in `hulp`. Niet gedaan en dus vervolg: `weekdoelen/[id]`, organisatie, mensen, de kaarten van het groepsscherm in `src/schermen/groep`, en de ruim 130 andere `<Subheading>`'s.

**Uitzondering na de review van QS8-910:** vier bevestigteksten blijven `Body` onder de kop en springen dus niet mee: `deadline.verzoek_uitleg`, `straf.team.haal_niet_*`, `straf.bevestig_uitleg` en `stuurloos.afwikkelen_uitleg`. `Sectie.hulp` toont `Caption`, en een tekst die de gebruiker leest voordat hij een consequentie bevestigt (domeinregel 5) wordt niet kleiner of grijzer als bijvangst van een opmaakwijziging. Wil Quinten ze toch ingesprongen, dan is dat een `Body`-variant van `hulp` (een API-wijziging) en een eigen besluit. De volgorde in de Teambalk (uitleg vóór de teller) is bewust gewijzigd.
