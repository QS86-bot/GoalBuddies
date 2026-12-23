# Een beschermde week op je eigen kalender (QS8-936)

Functie 9 van QS8-923, variant (b). Besluit en bouw op 22-12-2026. **Geen migratie.**

Besluit Quinten 22-12: afdrukken akkoord, lege staat (a).

## Wat

Een week met een adempauze of een verbruikte weekpas krijgt op de eigen weekkalender van het scherm Statistiek een
gearceerde tegel. Een week is `actief`, `beschermd` of `rustig`; `actief` gaat voor (er is dan iets ingediend).

## Bronnen en waarom geen migratie

- `breathers` (`starts_cycle`, `ends_cycle`): eigenaar-only sinds 0307.
- `week_pass_events` met `event = 'spent'`: eigenaar-only sinds 0003/0122.
- Beide hebben een index met `user_id` voorop, en een client kan er niet in schrijven.
- Niet `weekly_goals.status = 'excused'`: die kolom is sinds 0047 dicht, en na 0353 is een teruggegeven pas altijd
  gedekt door een pauze. Wordt `week_pass_events` ooit groot per gebruiker: partiële index op `event = 'spent'`.

## Domeinregel 7: eigen tegenvaller, alleen voor jezelf

Een verbruikte pas is het spoor van een gemiste week. Dat mag op je eigen scherm. Er komt **niets** bij wat de groep
ziet. `tests/beloftes/de-statistiekpagina-blijft-van-jezelf.test.ts` laat `fetchEigenBeschermdeWeken` alleen toe op
`app/statistiek.tsx`. `tests/rls/statistiek-eigen-bescherming.test.ts` legt vast dat een groepsgenoot, anders dan bij
`completions`, nul rijen krijgt. Zie `docs/decisions/2026-11-19-statistiek-leest-completions.md`.

## Keuzes (aannames, door de bouwer)

1. Een beschermde week telt niet als echte week: lege staat, tijdstippen en het begin van "alles" kijken alleen naar
   voltooiingen. Een periode met alleen beschermde weken toont dus de lege staat.
2. Union-type `Weekstaat` in plaats van twee booleans: actief én beschermd kan niet bestaan.
3. Mislukt een bron, dan toont de pagina de foutstaat en geen kalender met een stil gat.
4. Een pauze op een oud raster rondt via `userCycleOn` af op de weken die begin en eind raken.
5. Een pauze geldt per doel; ook een week zonder weekdoel wordt gearceerd.
6. De arcering is SVG (`react-native-svg`, werkt op web en native), met geometrie in het token `arcering` en kleur in
   de rol `beschermd` (3:1 tegen `panel` en `bg`, per palet getoetst). Geen kleur of getal in een scherm.

## Omvang

17 bestanden (meer dan 15): token, component, fetcher, vorm, hook, scherm, teksten en tests horen bij één ondeelbare
wijziging. De spec-planner stelde een splitsing in drie issues voor; die is niet gedaan omdat het één issue is.

## Ongemeten

De RLS-test (`tests/rls/statistiek-eigen-bescherming.test.ts`) is geschreven maar niet gedraaid: er is hier geen stack.
De weergave op native is niet gemeten; de afdrukken zijn webafdrukken van een voorbeeldpagina uit de echte tokens.
