# css-what nagekeken, geen override naar een ESM-major — 10-12-2026 (QS8-894)

**Beslist door:** een bouwsessie, onder *Beslisbevoegdheid*. Geen commitment device, kost geen geld, onomkeerbaar is het niet (een rij in een register, met `git revert` terug). Raakt geen auth, RLS, punten of groepsoppervlak.

## Het probleem

`npm run audit:controle` was op 10-12-2026 rood op `main` (6c39f49) zonder dat een commit iets veranderd had: npm meldde drie nieuwe advisories voor `css-what` (1252497, 1252498, 1252499; moderate, `<8.1.0`).

## Gemeten

| Vraag | Antwoord |
|---|---|
| Pad (`npm ls css-what`) | `react-native-svg@15.15.4 > css-select@5.2.2 > css-what@6.2.2`, één exemplaar |
| Gebruikt eigen code het? | Nee: `src/` en `app/` importeren `SvgCss`, `SvgUri`, `css-select` of `css-what` niet. react-native-svg gebruikt css-select alleen voor die twee componenten |
| In de webbundel? | Nee. Verse `expo export --platform web` met dummy-waarden: **0** treffers op `Attribute selector didn't terminate` en **0** op `ColumnCombinator`; `supabase` als positieve controlegrep geeft wel een treffer |
| Gepatcht? | Ja, `css-what@8.1.0`, maar dat is `type: module` en een major |

## Afweging

Volgorde uit QS8-821: update binnen de major, dan `overrides`, dan een rij.

1. **Update binnen de major:** `css-what@6.x` heeft geen vaste versie. `react-native-svg@15.16.2` (laatste 15.x) vraagt nog `css-select@^5.1.0`. Niets te updaten.
2. **Override naar `css-what@8.1.0`:** `css-select@5` laadt `css-what@^6` met `require`; een ESM-only major eronder breekt dat pakket zonder dat een test of de bundel het ziet, want het wordt niet geladen. Een override die een pakket stilzwijgend kapot maakt is erger dan een gedocumenteerde rij. Afgewezen.
3. **Upgrade van react-native-svg:** `npm audit` biedt 10.0.0 aan, een downgrade over vijf majors. Afgewezen.
4. **Rij in `NAGEKEKEN`**, met de bundelmeting en een "Wordt zwaarder als". Gekozen.

## Aanname

Dat `SvgCss` en `SvgUri` nergens in de app staan is gegrept op de bronmappen en niet in de bundel bewezen; de bundelmeting (nul treffers) is het bewijs dat de code er niet in zit. Dat het pakket in Node-tooling dieper in de keten nog elders gebruikt wordt, is niet gemeten.
